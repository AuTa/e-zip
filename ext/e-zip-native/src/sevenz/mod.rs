use std::{
    collections::HashMap,
    num::NonZeroUsize,
    path::{Path, PathBuf},
    process::{Command, Output},
    sync::{
        atomic::{AtomicBool, Ordering},
        LazyLock, Mutex, MutexGuard, OnceLock,
    },
};

use codepage::{
    is_halfwidth_katakana, is_latin_capital_letter, is_replacement_character, Codepage,
    OptionalCodepage,
};
use lru::LruCache;
use serde::{Deserialize, Serialize};
use strum::{Display, EnumIter, IntoEnumIterator, VariantNames};
use jiff::{civil::DateTime, tz::TimeZone, ZonedDateTime};

use crate::config;
use error::SevenzError;
use fs_tree::ArchiveContents;
use multi_volume::{archive_multi_volume, get_first_volume};

pub mod codepage;
pub mod delete;
pub mod download;
pub mod error;
pub mod fs_tree;
pub mod multi_volume;
pub mod unzip;

/// 解压取消标志。开始一批解压时清零，cancel_unzip 置位；解压线程在阻塞点轮询它。
static UNZIP_CANCELLED: AtomicBool = AtomicBool::new(false);

pub fn reset_unzip_cancel() {
    UNZIP_CANCELLED.store(false, Ordering::SeqCst);
}

pub fn request_unzip_cancel() {
    UNZIP_CANCELLED.store(true, Ordering::SeqCst);
}

pub fn unzip_cancelled() -> bool {
    UNZIP_CANCELLED.load(Ordering::SeqCst)
}

static SEVENZ_COMMAND: LazyLock<Mutex<Option<String>>> = LazyLock::new(|| {
    let command = if cfg!(windows) {
        "7z".to_string() // Windows 路径
    } else if cfg!(unix) {
        "7zz".to_string() // Linux, macOS 路径
    } else {
        panic!("Unsupported operating system");
    };
    Mutex::new(match Command::new(&command).output() {
        Ok(_) => Some(command),
        Err(_) => None,
    })
});

/// Returns the local path of the 7z command.
///
/// If the 7z command was not found in the system path, it will look for the 7z command in the
/// `config_dir` directory. If the 7z command is found, it will be stored in the `SEVENZ_COMMAND`
/// global variable.
///
/// # Note
///
/// The 7z command will be looked for in the following directories:
///
/// - Windows: `config_dir/7z-windows/7z.exe`（完整版，支持 RAR）
/// - macOS: `config_dir/7z-macos/7zz`
/// - Linux: `config_dir/7z-linux/7zz`
///
/// # Errors
///
/// If the 7z command is not found in the system path or in the `config_dir` directory, it will
/// return `None`.
pub(crate) fn sevenz_command_local(config_dir: &Path) -> Option<String> {
    let mut command = SEVENZ_COMMAND.lock().unwrap();
    if (*command).is_none() {
        let path = if cfg!(windows) {
            config_dir.join("7z-windows").join("7z.exe")
        } else if cfg!(target_os = "macos") {
            config_dir.join("7z-macos").join("7zz")
        } else if cfg!(target_os = "linux") {
            config_dir.join("7z-linux").join("7zz")
        } else {
            panic!("Unsupported operating system");
        };
        if Command::new(&path).output().is_ok() {
            *command = Some(path.to_str().unwrap().to_string())
        }
    };
    command.clone()
}

/// Returns a `Command` instance with the path of the 7z command.
///
/// If the 7z command is not found in the system path, it will search for the 7z command in the
/// `config_dir` directory. If the 7z command is found, it will be stored in the `SEVENZ_COMMAND`
/// global variable.
///
/// # Errors
///
/// If the 7z command is not found in the system path or in the `config_dir` directory, it will
/// return `Err(SevenzError::NotFound7z)`.
pub fn sevenz_command() -> Result<Command, SevenzError> {
    let Some(sevenz_command) = SEVENZ_COMMAND.lock().unwrap().clone() else {
        return Err(SevenzError::NotFound7z);
    };
    Ok(Command::new(sevenz_command))
}

static MAP: OnceLock<Mutex<HashMap<PathBuf, bool>>> = OnceLock::new();
/// 保存压缩文件是否有根文件夹.
/// 如果没有根文件夹, 会在解压时自动创建根文件夹.
pub fn archives_have_root_dir() -> MutexGuard<'static, HashMap<PathBuf, bool>> {
    // https://www.reddit.com/r/rust/comments/18x9nxg/how_do_i_make_a_global_mutable_hashmap/
    MAP.get_or_init(|| Mutex::new(HashMap::new())) // can use `Default::default`.
        .lock()
        .expect("Let's hope the lock isn't poisoned")
}

type FilesModified = HashMap<String, Option<ZonedDateTime>>;

static FILES_MODIFIED: LazyLock<Mutex<LruCache<PathBuf, FilesModified>>> =
    LazyLock::new(|| Mutex::new(LruCache::new(NonZeroUsize::new(1_000).unwrap())));

/// 从 7-Zip 帮助输出里提取版本号。版本行可能含 "(z)" 等标记，
/// 如 "7-Zip (z) 24.08 (x64) : ..." 或 "7-Zip 24.09 : ..."，取第一个数字.数字 token。
/// 纯函数，便于覆盖各种帮助文本格式。
fn parse_installed_version(output: &str) -> Option<String> {
    let line = output.lines().find(|line| line.starts_with("7-Zip"))?;
    line.split_whitespace()
        .find(|token| {
            let mut segments = token.split('.');
            let first = segments.next().unwrap_or("");
            let second = segments.next();
            !first.is_empty()
                && first.chars().all(|c| c.is_ascii_digit())
                && second.is_some_and(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit()))
                && segments.next().is_none()
        })
        .map(str::to_owned)
}

/// 按数字段比较版本：installed 严格小于 latest 时返回 true。
/// 纯函数，便于覆盖位数不等、前导零等边界。
fn version_is_older(installed: &str, latest: &str) -> bool {
    let parse = |s: &str| -> Vec<u64> {
        s.split('.').filter_map(|p| p.parse::<u64>().ok()).collect()
    };
    let a = parse(installed);
    let b = parse(latest);
    for i in 0..a.len().max(b.len()) {
        let av = a.get(i).copied().unwrap_or(0);
        let bv = b.get(i).copied().unwrap_or(0);
        if av != bv {
            return av < bv;
        }
    }
    false
}

/// GitHub 最新版获取失败时展示给用户的提示；此时不能下载。
const LATEST_UNAVAILABLE: &str = "无法连接 GitHub，无法检查更新";

/// 只有成功拿到最新版时才允许更新/下载；debug 构建下也遵守这条约束。
fn update_is_available(installed: &str, latest: &str, latest_error: Option<&str>) -> bool {
    latest_error.is_none()
        && (cfg!(debug_assertions) || installed.is_empty() || version_is_older(installed, latest))
}

/// 检查已安装版本并与 GitHub 最新版对比。
pub async fn check_7z_version(config_dir: &Path) -> Result<crate::SevenZipVersionDto, SevenzError> {
    let (latest, latest_error) = match download::latest_version().await {
        Ok(version) => (version, None),
        Err(err) => {
            log::debug!("读取 7-Zip 最新版本失败: {err}");
            (String::new(), Some(LATEST_UNAVAILABLE.to_owned()))
        }
    };
    let installed = {
        let binding = SEVENZ_COMMAND.lock().unwrap().clone();
        let command = match binding {
            Some(command) => command,
            None => match sevenz_command_local(config_dir) {
                Some(command) => command,
                // 未安装：installed 留空，交给 UI 显示 Download。
                None => String::new(),
            },
        };
        if command.is_empty() {
            String::new()
        } else {
            match Command::new(command).arg("-h").output() {
                Ok(output) if output.status.success() => {
                    let text = String::from_utf8_lossy(&output.stdout);
                    parse_installed_version(&text).unwrap_or_default()
                }
                _ => String::new(),
            }
        }
    };
    let update_available = update_is_available(&installed, &latest, latest_error.as_deref());
    log::debug!(
        "7-Zip 版本检查: installed={installed}, latest={latest}, latest_error={latest_error:?}, update_available={update_available}, debug={}",
        cfg!(debug_assertions)
    );
    Ok(crate::SevenZipVersionDto {
        installed,
        latest,
        latest_error,
        update_available,
    })
}

#[cfg(test)]
mod version_tests {
    use super::*;

    #[test]
    fn parses_version_from_help_output() {
        let help = "7-Zip 24.09 (x64) : Copyright (c) 1999-2024 Igor Pavlov\n\nUsage";
        assert_eq!(parse_installed_version(help).as_deref(), Some("24.09"));
        let mac = "7-Zip 26.06 : Copyright (c) 1999-2026 Igor Pavlov : 2026-11-07";
        assert_eq!(parse_installed_version(mac).as_deref(), Some("26.06"));
        // 7zz 实际输出在 "7-Zip" 后带 "(z)" 标记
        let zz = "7-Zip (z) 24.08 (x64) : Copyright (c) 1999-2024 Igor Pavlov";
        assert_eq!(parse_installed_version(zz).as_deref(), Some("24.08"));
        assert_eq!(parse_installed_version("no version here"), None);
        assert_eq!(parse_installed_version("7-Zip"), None);
    }

    #[test]
    fn compares_versions_numerically() {
        assert!(version_is_older("24.09", "26.06"));
        assert!(version_is_older("26.06", "26.07"));
        assert!(!version_is_older("26.06", "26.06"));
        assert!(!version_is_older("26.06", "24.09"));
        assert!(!version_is_older("26.6", "26.06")); // 数字段相等
        assert!(version_is_older("26.06", "26.06.1"));
    }

    #[test]
    fn github_unavailable_disables_update_even_in_debug() {
        assert!(!update_is_available("24.09", "", Some(LATEST_UNAVAILABLE)));
        assert!(!update_is_available("", "", Some(LATEST_UNAVAILABLE)));
        assert!(update_is_available("24.09", "26.06", None));
    }
}

/// 三平台统一从 ip7z GitHub Release 下载，实现在 `download` 子模块。
pub use download::download_7z;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct Archive {
    pub path: PathBuf,
    pub password: Option<String>,
    pub codepage: OptionalCodepage,
}

// 显示压缩文件内容.
pub fn show_archive_content<P: AsRef<Path>>(
    archive_path: P,
    password: &str,
    codepage: OptionalCodepage,
    app_config: &config::AppConfig,
) -> Result<ArchiveContents, SevenzError> {
    let mut file_path = archive_path.as_ref().to_path_buf();
    // 判断文件是否是文件夹.
    if !file_path.is_file() {
        return Err(SevenzError::UnsupportedFile(file_path));
    }

    let first_volume = get_first_volume(&file_path);
    if let Some(multi_volume) = first_volume {
        file_path = multi_volume;
    }

    let wrap_result = |mut result: ArchiveContents| {
        if result.is_multi_volume() {
            result.set_actual_path(archive_path.as_ref().to_path_buf());
        }
        Ok(result)
    };

    let mut current_password = password.to_owned();
    let mut result = sevenz_list_command(&file_path, &current_password, codepage.clone());
    if let Ok(result) = result {
        return wrap_result(result);
    }

    let mut passwords = app_config.passwords().into_iter().peekable();
    let mut codepages = Codepage::iter().peekable();

    loop {
        match result {
            Ok(result) => return wrap_result(result),
            Err(e) => match e {
                SevenzError::NeedPassword(_) if passwords.peek().is_some() => {
                    let password = passwords.next().unwrap();
                    current_password = password;
                    result = sevenz_list_command(&file_path, &current_password, codepage.clone());
                }
                SevenzError::InvalidUtf8(ref s) if codepages.peek().is_some() => {
                    println!("error string: {}", s);
                    let codepage = codepages.next().unwrap();
                    result = sevenz_list_command(&file_path, &current_password, codepage.into());
                }
                _ => return Err(e),
            },
        }
    }
}

const LIST_COMMAND_ARGS: [&str; 3] = ["l", "-slt", "-sccUTF-8"];

pub struct OutputFile {
    path: String,
    is_dir: bool,
    modified: Option<ZonedDateTime>,
}

impl OutputFile {
    pub fn cache_modified(&self, archive_path: PathBuf) {
        let mut binding = FILES_MODIFIED.lock().unwrap();
        let map = binding.get_or_insert_mut(archive_path, FilesModified::new);
        map.insert(self.path.clone(), self.modified.clone());
    }
}

#[derive(Display, EnumIter)]
enum Prefix {
    Path,
    Folder,
    Attributes,
    Modified,
    Volumes,
}

#[derive(Display, VariantNames)]
enum LineType {
    Path(String),
    Folder(bool),
    Attributes(bool),
    Modified(ZonedDateTime),
    Volumes(usize),
}

impl LineType {
    /// Creates a new `LineType` based on the line's prefix.
    ///
    /// This function iterates over the defined prefixes and checks if the given line
    /// starts with any of them. If a match is found, it returns the corresponding
    /// `LineType` by invoking the `_new` function with the matched prefix and line.
    ///
    /// # Arguments
    ///
    /// * `line` - A string slice that holds the line to be evaluated.
    ///
    /// # Returns
    ///
    /// * `Option<LineType>` - Returns `Some(LineType)` if a prefix match is found,
    ///   otherwise returns `None`.
    fn new(line: &str) -> Option<LineType> {
        Prefix::iter().find_map(|prefix| {
            let prefix_s = prefix.to_string();
            if !line.starts_with(&prefix_s) {
                return None;
            }

            let prefix_full = format!("{} = ", prefix_s);
            let value = line.replace(&prefix_full, "");
            Some(match prefix {
                Prefix::Path => LineType::Path(value),
                Prefix::Folder => LineType::Folder(value == "+"),
                Prefix::Attributes => LineType::Attributes(value.starts_with("D")),
                Prefix::Modified => {
                    let date = value.replace(" ", "T");
                    // 7z 输出的是本地时间（无时区），按系统时区解释成带时区的时刻。
                    let datetime: DateTime = date.parse().unwrap();
                    let zoned = datetime
                        .to_zoned_datetime(TimeZone::system())
                        .unwrap();
                    LineType::Modified(zoned)
                }
                Prefix::Volumes => LineType::Volumes(value.parse().unwrap()),
            })
        })
    }
}

fn sevenz_list_command<P: AsRef<Path>>(
    archive_path: P,
    password: &str,
    codepage: OptionalCodepage,
) -> Result<fs_tree::ArchiveContents, SevenzError> {
    let output = sevenz_list_command_output(&archive_path, password, codepage.clone());
    match output {
        Ok(s) => {
            let mut archive = ArchiveContents::new(archive_path.as_ref().to_path_buf());

            let mut lines = s.lines();
            lines
                .by_ref()
                .take_while(|line| *line != "----------")
                .for_each(|line| {
                    let line_type = LineType::new(line);
                    if let Some(LineType::Volumes(volumes @ 2..)) = line_type {
                        let multi_volume = archive_multi_volume(&archive_path, volumes);
                        archive.set_multi_volume(multi_volume);
                    }
                });

            let groups = lines
                // TODO: take_while skip_while 是否包含 "----------"?
                // .skip_while(|line| *line != "----------")
                // .skip(1) // 跳过 "----------".
                .fold(vec![vec![]], |mut groups, line| {
                    if line.is_empty() {
                        groups.push(vec![]);
                    } else {
                        groups.last_mut().unwrap().push(line);
                    }
                    groups
                });
            let output_files = groups.iter().map(|group| {
                let mut path: String = "".to_string();
                let mut is_dir: bool = false;
                let mut modified: Option<ZonedDateTime> = None;
                for line in group {
                    match LineType::new(line) {
                        Some(LineType::Path(s)) => {
                            let check = s
                                .chars()
                                .filter(|c| {
                                    is_replacement_character(*c)
                                        || is_halfwidth_katakana(*c)
                                        || is_latin_capital_letter(*c)
                                })
                                .count();
                            let chars_count = s.chars().count();
                            if check as f64 / chars_count as f64 > 0.5 {
                                return Err(SevenzError::InvalidUtf8(s.to_owned()));
                            };
                            path = s;
                        }
                        Some(LineType::Folder(b) | LineType::Attributes(b)) => {
                            is_dir |= b;
                        }
                        Some(LineType::Modified(datetime)) => {
                            modified = Some(datetime);
                        }
                        Some(LineType::Volumes(_)) | None => {}
                    };
                }
                Ok(OutputFile {
                    path,
                    is_dir,
                    modified,
                })
            });

            output_files.rev().try_fold(
                // NOTE: try_fold
                &mut archive,
                |tree, file| match file {
                    Ok(file) => {
                        file.cache_modified(archive_path.as_ref().to_path_buf());
                        tree.append_file(file);
                        Ok(tree)
                    }
                    Err(e) => Err(e),
                },
            )?;
            archive.sort();
            archive.set_password(password);
            archive.set_codepage(codepage);
            archive.set_has_root_dir();

            Ok(archive)
        }
        Err(e) => Err(e),
    }
}

fn sevenz_list_command_output<P: AsRef<Path>>(
    archive_path: P,
    password: &str,
    codepage: OptionalCodepage,
) -> Result<String, SevenzError> {
    let mut command = sevenz_command()?;
    command.args(LIST_COMMAND_ARGS);
    if !password.is_empty() {
        command.set_password(password);
    }
    if let Some(mcp) = codepage {
        println!("mcp: {}", mcp);
        command.arg(mcp.to_string());
    }
    command.arg(archive_path.as_ref());
    let output = command.output();
    match output {
        Ok(output) => {
            if output.status.success() {
                Ok(String::from_utf8_lossy(&output.stdout).to_string())
            } else if need_password(&output) || wrong_password(&output) {
                Err(SevenzError::NeedPassword(
                    archive_path.as_ref().as_os_str().into(),
                ))
            } else {
                Err(SevenzError::CommandError(
                    String::from_utf8_lossy(&output.stderr).to_string(),
                ))
            }
        }
        Err(err) => Err(SevenzError::CommandError(err.to_string())),
    }
}

trait PasswordCommand {
    fn set_password(&mut self, password: &str);
}

impl PasswordCommand for Command {
    fn set_password(&mut self, password: &str) {
        let password = format!(r#"-p{password}"#);
        self.arg(password);
    }
}

// 判断是否需要密码输入.
fn need_password(output: &Output) -> bool {
    let output_str = String::from_utf8_lossy(&output.stdout);
    output.status.code() == Some(255) && output_str.contains("Enter password")
}

fn wrong_password(output: &Output) -> bool {
    let output_str = String::from_utf8_lossy(&output.stderr);
    output.status.code() == Some(2) && output_str.contains("Wrong password?")
}
