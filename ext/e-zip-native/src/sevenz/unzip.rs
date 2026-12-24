use std::{
    collections::HashSet,
    fs::{self, File, FileTimes},
    path::{Component, Path, PathBuf},
    process::{Command, Stdio},
    sync::mpsc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use notify::{RecursiveMode, Watcher, event};
use notify_debouncer_full::{DebounceEventResult, Debouncer, FileIdCache, new_debouncer};
use serde::{Deserialize, Serialize};
use unicode_normalization::UnicodeNormalization;
use walkdir::WalkDir;

use super::{
    Archive, FilesModified, PasswordCommand, archives_have_root_dir, sevenz_command,
    unzip_cancelled,
};
use crate::config;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub enum UnzipedArchiveStatus {
    Running,
    Testing,
    Failed(String),
    Cancelled,
    /// 解压成功，携带最终落地的顶层路径（供 UI 即时追加历史）与源包此刻是否仍存在。
    Completed(Vec<PathBuf>, bool),
}

/// 单个条目落地的事实，与包生命周期状态分开。
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct UnzipedFile {
    pub path: PathBuf,
    pub is_dir: bool,
}

/// 解压线程发往引擎线程的统一事件；两类状态共用一条有序通道。
#[derive(Serialize, Deserialize, Debug, Clone)]
pub enum UnzipEvent {
    Archive(UnzipedArchiveStatus),
    File(UnzipedFile),
}

pub fn unzip(
    archive: Archive,
    target_dir: &PathBuf,
    global_password: &Option<String>,
    app_config: &config::AppConfig,
    sender: &mpsc::Sender<(PathBuf, UnzipEvent)>,
) {
    let mut changed = false;
    let target = target_dir
        .iter()
        .map(|s| {
            let bytes = s.as_encoded_bytes();
            let mut iter = bytes.iter();
            let index = iter.rposition(|&b| b != b' ');
            if let Some(i) = index {
                changed = true;
                &bytes[..=i]
            } else {
                bytes
            }
        })
        .collect::<Vec<_>>();
    let target_dir = if changed {
        &PathBuf::from_iter(
            target
                .into_iter()
                .filter_map(|b| String::from_utf8(b.to_vec()).ok()),
        )
    } else {
        target_dir
    };

    sender
        .send((
            archive.path.to_owned(),
            UnzipEvent::Archive(UnzipedArchiveStatus::Running),
        ))
        .unwrap();

    let password = match archive.password {
        None => global_password.to_owned(),
        _ => archive.password.clone(),
    };
    let mut last_error = String::new();
    let mut ok = sevenz_extract(&archive, target_dir, password, sender, &mut last_error);
    if !ok && !unzip_cancelled() {
        for password in app_config.passwords() {
            if unzip_cancelled() {
                break;
            }
            if sevenz_extract(&archive, target_dir, password.into(), sender, &mut last_error) {
                ok = true;
                break;
            }
        }
    }
    if unzip_cancelled() {
        let _ = sender.send((
            archive.path.to_owned(),
            UnzipEvent::Archive(UnzipedArchiveStatus::Cancelled),
        ));
    } else if !ok {
        let _ = sender.send((
            archive.path.to_owned(),
            UnzipEvent::Archive(UnzipedArchiveStatus::Failed(last_error)),
        ));
    }
}

const EXTRACT_COMMAND_ARGS: [&str; 3] = ["x", "-aou", "-sccUTF-8"];
const TEST_COMMAND_ARGS: [&str; 2] = ["t", "-sccUTF-8"];

struct ArchiveCount {
    folder: usize,
    file: usize,
}

const FOLDERS_LINE: &str = "Folders: ";
const FILES_LINE: &str = "Files: ";

fn test_error(output: &std::process::Output) -> String {
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    let text = [stderr.trim(), stdout.trim()]
        .into_iter()
        .find(|line| !line.is_empty())
        .unwrap_or("");
    let detail = text.lines().last().unwrap_or("").trim();
    if detail.is_empty() {
        format!("7z t 校验失败（退出码 {:?}）", output.status.code())
    } else {
        format!("7z t 校验失败：{detail}")
    }
}

fn sevenz_test(archive: &Archive, password: Option<String>) -> Result<ArchiveCount, String> {
    let mut command = sevenz_command().map_err(|e| e.to_string())?;
    command.args(TEST_COMMAND_ARGS);
    if let Some(password) = password.filter(|p| !p.is_empty()) {
        command.set_password(&password);
    }
    command.arg(&archive.path);
    // 用 spawn + 轮询代替 output()，让取消信号能在校验期间打断 7z t。
    let mut child = command
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("无法运行 7z t：{e}"))?;
    loop {
        if unzip_cancelled() {
            let _ = child.kill();
            let _ = child.wait();
            return Err("7z t 校验已取消".to_string());
        }
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => std::thread::sleep(Duration::from_millis(50)),
            Err(e) => return Err(format!("7z t 校验出错：{e}")),
        }
    }
    let output = child
        .wait_with_output()
        .map_err(|e| format!("读取 7z t 输出失败：{e}"))?;
    if !matches!(output.status.code(), Some(0)) {
        return Err(test_error(&output));
    }
    let mut archive_count = ArchiveCount { folder: 0, file: 0 };
    let output = String::from_utf8_lossy(&output.stdout);
    output.lines().for_each(|line| {
        if line.starts_with(FOLDERS_LINE) {
            archive_count.folder = line.replace(FOLDERS_LINE, "").parse().unwrap();
        } else if line.starts_with(FILES_LINE) {
            archive_count.file = line.replace(FILES_LINE, "").parse().unwrap();
        }
    });
    // 只有一个文件时, 7z test 不输出 Folders 和 Files.
    if archive_count.folder == 0 && archive_count.file == 0 {
        archive_count.file = 1;
    }
    Ok(archive_count)
}

fn sevenz_extract(
    archive: &Archive,
    target_dir: &PathBuf,
    password: Option<String>,
    sender: &mpsc::Sender<(PathBuf, UnzipEvent)>,
    last_error: &mut String,
) -> bool {
    let _ = sender.send((
        archive.path.to_owned(),
        UnzipEvent::Archive(UnzipedArchiveStatus::Testing),
    ));
    let archive_count = match sevenz_test(archive, password.to_owned()) {
        Ok(count) => count,
        Err(err) => {
            *last_error = err;
            return false;
        }
    };
    let mut command = match sevenz_command() {
        Ok(command) => command,
        Err(e) => {
            *last_error = e.to_string();
            return false;
        }
    };
    command.args(EXTRACT_COMMAND_ARGS);

    let temp_dir = TempTargetDir::new(archive.path.to_owned(), target_dir.to_owned());
    command.output_dir_arg(&temp_dir);

    if let Some(password) = password.filter(|p| !p.is_empty()) {
        command.set_password(&password);
    }

    if let Some(mcp) = &archive.codepage {
        println!("mcp: {}", mcp);
        command.arg(mcp.to_string());
    }

    command.arg(&archive.path);

    let (_watcher, rx) = temp_dir.watcher();

    let mut child = match command
        .stdin(Stdio::null()) // 阻止输入密码.
        .stdout(Stdio::null())
        .spawn()
    {
        Ok(child) => child,
        Err(e) => {
            *last_error = format!("无法启动 7z 解压：{e}");
            temp_dir.delete();
            return false;
        }
    };

    let mut watcher_floder_paths = HashSet::new();
    let mut watcher_file_paths = HashSet::new();
    loop {
        if unzip_cancelled() {
            let _ = child.kill();
            let _ = child.wait();
            temp_dir.delete();
            return false;
        }
        match child.try_wait() {
            Ok(Some(status)) if !status.success() => {
                break;
            }
            // zip maybe lower folder.
            Ok(Some(_))
                if watcher_floder_paths.len() >= archive_count.folder
                    && watcher_file_paths.len() == archive_count.file =>
            {
                break;
            }
            Ok(_) => (),
            Err(_) => {
                break;
            }
        }

        match rx.recv_timeout(Duration::from_millis(1000)) {
            Ok(Ok(res)) => {
                for event in res {
                    let create_kind = match event.kind {
                        event::EventKind::Create(create_kind) => create_kind,
                        _ => continue,
                    };
                    let path = event.paths.first().unwrap();
                    if *path == temp_dir.path {
                        continue;
                    }
                    if watcher_floder_paths.contains(path) || watcher_file_paths.contains(path) {
                        continue;
                    }
                    let is_dir = match create_kind {
                        event::CreateKind::Folder => true,
                        event::CreateKind::File => false,
                        event::CreateKind::Any => path.is_dir(),
                        _ => true,
                    };
                    {
                        if is_dir {
                            &mut watcher_floder_paths
                        } else {
                            &mut watcher_file_paths
                        }
                    }
                    .insert(path.to_owned());
                    sender
                        .send((
                            archive.path.clone(),
                            UnzipEvent::File(UnzipedFile {
                                path: temp_dir.relative_path(path),
                                is_dir,
                            }),
                        ))
                        .unwrap();
                }
            }
            _ => continue,
        };
    }

    let output = child.wait_with_output().unwrap();
    if output.status.success() {
        let landed = temp_dir.remove();
        // 落库不在这里做：nsh_core::data_dir() 在解压线程（非引擎线程）返回 None。
        // 由 EZip::unzip_archives 在引擎线程收到 Completed 事件时写 history.json。
        let source_exists = archive.path.exists();
        sender
            .send((
                archive.path.to_owned(),
                UnzipEvent::Archive(UnzipedArchiveStatus::Completed(landed, source_exists)),
            ))
            .unwrap();
        // if let Some(actual_path) = actual_path {
        //     let actual_dir = TempTargetDir {
        //         path: actual_path,
        //         has_root_dir: temp_dir.has_root_dir,
        //     };
        //     let mut binding = FILES_MODIFIED.lock().unwrap();
        //     let modified = binding.get(&archive_path.as_ref().to_path_buf());
        //     if modified.is_some() {
        //         let modified = modified.unwrap().clone();
        //         tokio::spawn(async { water_actual_dir(actual_dir, modified).await });
        //     }
        // }
        true
    } else {
        *last_error = test_error(&output);
        temp_dir.delete();
        false
    }
}

#[allow(dead_code)]
async fn water_actual_dir(target_dir: TempTargetDir, files_modified: FilesModified) {
    println!("water actual dir: {}", target_dir.path.display());
    for e in WalkDir::new(&target_dir.path) {
        let entry = e.unwrap();
        let metadata = entry.metadata().unwrap();
        let reletive_path = target_dir
            .archive_relative_path(&entry.path().into())
            .to_string_lossy()
            .nfc()
            .collect::<String>();
        let archive_modified = files_modified.get(&reletive_path);
        if let Some(Some(archive_modified)) = archive_modified {
            let archive_modified = archive_modified.timestamp().as_nanosecond();
            let system_time =
                UNIX_EPOCH + Duration::from_nanos((archive_modified as u128).try_into().unwrap());
            let filetimes = FileTimes::new();
            let mut changed = false;
            if let Ok(modified) = metadata.modified() {
                println!("system time: {:?} modified: {:?}", system_time, modified);
                if modified > system_time {
                    filetimes.set_modified(system_time);
                    changed = true;
                }
            };
            if let Ok(accessed) = metadata.accessed() {
                println!("system time: {:?} accessed: {:?}", system_time, accessed);
                if accessed > system_time {
                    filetimes.set_accessed(system_time);
                    changed = true;
                }
            };
            if cfg!(any(target_os = "windows", target_os = "macos")) {
                #[cfg(target_os = "macos")]
                use std::os::macos::fs::FileTimesExt;
                #[cfg(target_os = "windows")]
                use std::os::windows::fs::FileTimesExt;

                if let Ok(created) = metadata.created() {
                    println!("system time: {:?} created: {:?}", system_time, created);
                    if created > system_time {
                        filetimes.set_created(system_time);
                        changed = true;
                    }
                }
            }
            if changed {
                File::options()
                    .write(true)
                    .open(entry.path())
                    .unwrap()
                    .set_times(filetimes)
                    .unwrap();
            }
        }
    }
    let (_watcher, rx) = target_dir.watcher();
    if let Ok(Ok(res)) = rx.recv() {
        for event in res {
            println!("{:?}", event);
        }
    };
}

struct TempTargetDir {
    pub path: PathBuf,
    has_root_dir: bool,
}

impl TempTargetDir {
    fn new(path: PathBuf, target_dir: PathBuf) -> TempTargetDir {
        // TODO: 支持相对压缩文件的路径.
        let mut temp_dir: PathBuf = if *target_dir != PathBuf::new() {
            target_dir.to_path_buf()
        } else if path.is_file() {
            path.parent().unwrap().to_path_buf()
        } else {
            path.to_path_buf()
        };
        let temp = format!(
            "_EZ{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_millis()
        );
        temp_dir.push(temp);

        if !temp_dir.exists() {
            std::fs::create_dir_all(&temp_dir).unwrap();
        }

        TempTargetDir {
            path: temp_dir,
            has_root_dir: *archives_have_root_dir().get(&path).unwrap_or(&false),
        }
    }

    fn output_path(&self) -> PathBuf {
        if self.has_root_dir {
            self.path.to_owned()
        } else {
            let mut path = self.path.to_owned();
            path.push("*");
            path
        }
    }

    fn delete(&self) -> bool {
        fs::remove_dir_all(&self.path).is_ok()
    }

    /// 把临时目录里的顶层条目移到目标目录，返回全部最终落地路径：一条历史对应一个条目。
    /// 判定只看记录历史这一刻的实际落地结构，不看解压时的 has_root_dir 标记：
    /// 顶层条目是文件夹就穿透一层、记录它的直接子项（两层路径），是文件则记录它本身。
    fn remove(&self) -> Vec<PathBuf> {
        let temp_dir = &self.path;
        let parent_folder = temp_dir.parent().unwrap();
        let mut result = Vec::new();
        for entry in fs::read_dir(temp_dir).unwrap() {
            let entry = entry.unwrap();
            let path = entry.path();
            let sub_name = path.file_name().unwrap();
            // 如果文件夹名重复, 需要加后缀.
            let mut sub_path = parent_folder.join(sub_name);
            let mut extension = 0;
            while sub_path.try_exists().unwrap_or(false) {
                extension += 1;
                if extension == 1 {
                    // TODO: unstable add_extension
                    sub_path.as_mut_os_string().push(format!(".{extension}"));
                } else {
                    sub_path.set_extension(extension.to_string());
                }
            }
            if fs::rename(path, &sub_path).is_ok() {
                if sub_path.is_dir() {
                    // 文件夹穿透一层：记录它的直接子项，得到两层路径。
                    if let Ok(children) = fs::read_dir(&sub_path) {
                        for child in children.flatten() {
                            result.push(child.path());
                        }
                    }
                } else {
                    result.push(sub_path);
                }
            }
        }
        self.delete();
        result
    }

    fn watcher(
        &self,
    ) -> (
        Debouncer<impl Watcher, impl FileIdCache>,
        mpsc::Receiver<DebounceEventResult>,
    ) {
        let (tx, rx) = mpsc::channel();
        let mut debouncer = new_debouncer(Duration::from_millis(1000), None, tx).unwrap();
        debouncer
            .watch(&self.path, RecursiveMode::Recursive)
            .unwrap();
        (debouncer, rx)
    }

    fn relative_path(&self, path: &PathBuf) -> PathBuf {
        _relative_path(&self.path, path)
    }

    fn archive_relative_path(&self, path: &PathBuf) -> PathBuf {
        if !self.has_root_dir {
            self.relative_path(path)
        } else {
            let parent = self.path.parent().unwrap().to_path_buf();
            _relative_path(&parent, path)
        }
    }
}

fn _relative_path(dest: &Path, path: &PathBuf) -> PathBuf {
    let path = if dest.is_relative() {
        let itc = path.components();
        let to_parent = itc.skip_while(|c| *c != Component::ParentDir);
        &PathBuf::from_iter(to_parent)
    } else {
        path
    };
    if let Ok(relative_path) = path.strip_prefix(dest) {
        relative_path.to_owned()
    } else {
        path.clone()
    }
}

trait SevenzOutput<T> {
    fn output_dir_arg(&mut self, dir: T) -> &mut Self;
}

impl SevenzOutput<&TempTargetDir> for Command {
    fn output_dir_arg(&mut self, dir: &TempTargetDir) -> &mut Self {
        let output_dir = format!(r#"-o{}"#, dir.output_path().to_string_lossy());
        {
            self.arg(output_dir)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch_dir(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("ezip-remove-{name}-{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn remove_records_top_level_files_and_penetrates_dirs() {
        let root = scratch_dir("all");
        let temp = root.join("_EZtest");
        fs::create_dir_all(temp.join("folder_a")).unwrap();
        fs::write(temp.join("folder_a/inner.txt"), b"a").unwrap();
        fs::write(temp.join("loose.txt"), b"b").unwrap();
        let dir = TempTargetDir {
            path: temp.clone(),
            has_root_dir: false,
        };

        let mut landed = dir.remove();
        landed.sort();
        // 文件夹按落地结构穿透一层，文件记录本身；与 has_root_dir 无关。
        assert_eq!(landed, vec![root.join("folder_a/inner.txt"), root.join("loose.txt")]);
        assert!(!temp.exists(), "临时目录应被清理");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn remove_penetrates_one_level_for_folder_chain() {
        let root = scratch_dir("penetrate");
        let temp = root.join("_EZtest");
        // 落地结构是 文件夹 -> 文件夹 -> 文件s，只穿透一层、记录直接子项（两层路径）。
        fs::create_dir_all(temp.join("folder-a/sub")).unwrap();
        fs::write(temp.join("folder-a/inner.txt"), b"a").unwrap();
        fs::write(temp.join("folder-a/sub/deep.txt"), b"b").unwrap();
        let dir = TempTargetDir {
            path: temp.clone(),
            has_root_dir: true,
        };

        let mut landed = dir.remove();
        landed.sort();
        // folder-a 的直接子项：inner.txt 与 sub，不继续穿透 sub。
        assert_eq!(
            landed,
            vec![root.join("folder-a/inner.txt"), root.join("folder-a/sub")]
        );
        assert!(root.join("folder-a/sub/deep.txt").exists(), "内容仍完整落地");
        assert!(!temp.exists(), "临时目录应被清理");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn remove_adds_suffix_on_name_collision() {
        let root = scratch_dir("collision");
        let temp = root.join("_EZtest");
        fs::create_dir_all(&temp).unwrap();
        fs::write(temp.join("dup.txt"), b"new").unwrap();
        fs::write(root.join("dup.txt"), b"old").unwrap();
        let dir = TempTargetDir {
            path: temp,
            has_root_dir: false,
        };

        let landed = dir.remove();
        assert_eq!(landed, vec![root.join("dup.txt.1")]);
        assert_eq!(fs::read_to_string(root.join("dup.txt")).unwrap(), "old");
        assert_eq!(fs::read_to_string(root.join("dup.txt.1")).unwrap(), "new");
        fs::remove_dir_all(root).unwrap();
    }
}
