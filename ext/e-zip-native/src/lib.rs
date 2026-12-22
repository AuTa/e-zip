//! The app's Rust, an nshm of its own (`nsh.json` `"dependencies"`): what
//! `App.tsx` imports from `e-zip-native`. Their TypeScript declarations are
//! generated from these types into `.nsh/types/e-zip-native.d.ts`.

use std::{
    path::{Path, PathBuf},
    process::Command,
    sync::{LazyLock, Mutex},
    time::Duration,
};

use nsh_base::theme;
use nsh_core::{file_dialog::OpenDialog, prelude::*};

mod config;
mod history;
mod sevenz;

static CONFIG: LazyLock<Mutex<config::AppConfig>> = LazyLock::new(|| {
    // app_dirs 版本不依赖 reactive runtime：CONFIG 由前端 initConfig 读取密码列表/target_dir，
    // 这条路径要保持对调用时机无依赖，避免 ambient data_dir 在 runtime 外 panic 毒化 LazyLock。
    let dir = nsh_core::data_dir().unwrap_or_else(|| PathBuf::from("."));
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("config.toml");
    let loaded = config::AppConfig::load_from_file(&path);
    if !path.exists() {
        let _ = loaded.save_to_file(&path);
    }
    Mutex::new(loaded)
});

/// Data exchanged with TSX.
#[derive(Debug, Clone, JsObject)]
pub struct TargetDto {
    pub dir: String,
    pub can_input: bool,
}

/// Persisted app settings.
#[derive(Debug, Clone, JsObject)]
pub struct AppConfigDto {
    pub target: TargetDto,
    pub passwords: Vec<String>,
}

/// One recently extracted top-level entry, for the history view.
#[derive(Debug, Clone, JsObject)]
pub struct HistoryEntryDto {
    /// Final destination path; display name and open-in-finder both derive from it.
    pub destination: String,
    /// Source archive path; the file may have been deleted by AutoDelete.
    pub source_archive: String,
    /// Whether the source archive still exists at read time; the UI omits the
    /// "may have been deleted" hint when it does.
    pub source_exists: bool,
    /// Unix milliseconds when the extraction completed.
    pub at_ms: u64,
}

/// 本地 7-Zip 版本与 GitHub 最新版的对比结果。
#[derive(Debug, Clone, JsObject)]
pub struct SevenZipVersionDto {
    /// 已安装版本号，如 "24.09"；未安装时为空字符串。
    pub installed: String,
    /// GitHub 发布的最新版本号，如 "26.06"；获取失败时为空字符串。
    pub latest: String,
    /// GitHub 最新版获取失败时的提示，成功时为 None；有值时不应下载。
    pub latest_error: Option<String>,
    /// 已安装版本落后于最新版本，且最新版可用。
    pub update_available: bool,
}

/// One archive selected for listing or extraction.
#[derive(Debug, Clone, JsObject)]
pub struct ArchiveDto {
    pub path: String,
    pub password: Option<String>,
    pub codepage: Option<u16>,
}

/// A multi-volume archive.
#[derive(Debug, Clone, JsObject)]
pub struct MultiVolumeDto {
    pub volumes: Vec<String>,
    pub actual_path: String,
}

/// One node of an archive's file tree.
#[derive(Debug, Clone, JsObject)]
pub struct FileTreeNodeDto {
    pub value: FsNodeDto,
    pub children: Vec<FileTreeNodeDto>,
}

/// A file or directory inside an archive.
#[derive(Debug, Clone, JsObject)]
#[prop(tag = "type")]
pub enum FsNodeDto {
    None,
    Dir {
        name: String,
        parent: Option<String>,
        modified: Option<String>,
    },
    File {
        name: String,
        parent: Option<String>,
        modified: Option<String>,
    },
}

/// The contents of an archive.
#[derive(Debug, Clone, JsObject)]
pub struct ArchiveContentsDto {
    pub path: String,
    pub contents: Vec<FileTreeNodeDto>,
    pub password: Option<String>,
    pub codepage: Option<u16>,
    pub multi_volume: Option<MultiVolumeDto>,
    pub has_root_dir: bool,
}

/// The result of listing or refreshing an archive.
#[derive(Debug, Clone, JsObject)]
pub struct ContentsEventDto {
    pub result: ContentsResultDto,
}

#[derive(Debug, Clone, JsObject)]
#[prop(tag = "status")]
pub enum ContentsResultDto {
    Ok { data: ArchiveContentsDto },
    Error { message: String },
}

/// 解压事件：包生命周期与文件落盘分流成两类，但仍走同一条有序通道。
#[derive(Debug, Clone, JsObject)]
#[prop(tag = "type")]
pub enum UnzipEventDto {
    /// 压缩包生命周期状态。
    Archive {
        archive_path: String,
        status: UnzipArchiveStatusDto,
    },
    /// 一个条目落地：相对路径 + 是否为文件夹，前端据此分别统计。
    File {
        archive_path: String,
        path: String,
        is_dir: bool,
    },
}

/// 压缩包生命周期状态。文件落盘不写这里，避免两类状态复用同一字段。
#[derive(Debug, Clone, JsObject)]
#[prop(tag = "type")]
pub enum UnzipArchiveStatusDto {
    Running,
    Testing,
    Failed { message: String },
    Cancelled,
    Completed {
        /// 本次解压最终落地的顶层路径，供内存中的历史列表即时刷新。
        destinations: Vec<String>,
        /// 源包此刻是否仍存在；UI 据此决定是否显示"源文件可能已删除"。
        source_exists: bool,
    },
}

/// The result of deleting one archive.
#[derive(Debug, Clone, JsObject)]
pub struct DeleteEventDto {
    pub path: String,
    pub error: Option<String>,
}

fn err<E: std::fmt::Display>(error: E) -> String {
    error.to_string()
}

/// 在系统文件管理器中打开路径：目录直接打开，文件则打开并选中它。
/// 目标可能被用户删除或改名，不存在时返回错误给 UI，绝不 panic。
fn open_in_file_manager(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Err("路径不存在或已被删除".to_owned());
    }
    #[cfg(target_os = "macos")]
    let result = Command::new("open").arg("-R").arg(path).status();
    #[cfg(target_os = "windows")]
    let result = Command::new("explorer").arg(format!("/select,{}", path.display())).status();
    #[cfg(target_os = "linux")]
    let result = Command::new("xdg-open")
        .arg(if path.is_dir() {
            path.to_path_buf()
        } else {
            path.parent().unwrap_or(path).to_path_buf()
        })
        .status();
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    let result = Command::new("open").arg(path).status();
    result.map(|_| ()).map_err(err)
}

fn config_path() -> Result<PathBuf, String> {
    let dir = data_dir().ok_or_else(|| "no app data directory".to_owned())?;
    std::fs::create_dir_all(&dir).map_err(err)?;
    Ok(dir.join("config.toml"))
}

// 原 Tauri 在 check7zVersion 时填充本地命令缓存；NSH 首列目录可能先发生，
// 所以这里在列目录/解压前都找一次本地 7z，避免 SEVENZ_COMMAND 缓存为 None 导致静默失败。
fn ensure_7z_command() -> Result<(), String> {
    let dir = data_dir().ok_or_else(|| "no app data directory".to_owned())?;
    sevenz::sevenz_command_local(&dir).ok_or_else(|| "7-Zip 未安装".to_owned())?;
    Ok(())
}

fn codepage_from_code(code: u16) -> sevenz::codepage::Codepage {
    sevenz::codepage::Codepage::from_repr(code)
        .unwrap_or(sevenz::codepage::Codepage::Other(code))
}

fn archive_from_dto(dto: ArchiveDto) -> sevenz::Archive {
    sevenz::Archive {
        path: PathBuf::from(dto.path),
        password: dto.password,
        codepage: dto.codepage.map(codepage_from_code),
    }
}

fn contents_event(result: Result<ArchiveContentsDto, String>) -> ContentsEventDto {
    ContentsEventDto {
        result: match result {
            Ok(data) => ContentsResultDto::Ok { data },
            Err(message) => ContentsResultDto::Error { message },
        },
    }
}

/// NSH counterpart of the old Tauri commands + events:
/// - `invoke("...")` -> `EZip` methods;
/// - `emit(...)` / `listen(...)` -> `Callback<...>` params;
/// - Specta `Type` DTOs -> `JsObject` DTOs with camelCase props.
#[module]
pub struct EZip;

#[module]
impl EZip {
    /// 原 `commands.check7zVersion`；对比已安装版本与 GitHub 最新版。
    pub async fn check7z_version() -> Result<SevenZipVersionDto, String> {
        let dir = data_dir().ok_or_else(|| "no app data directory".to_owned())?;
        sevenz::check_7z_version(&dir).await.map_err(err)
    }

    /// 原 `commands.download7z`；macOS 按架构选择 GitHub 发布包。
    pub async fn download7z() -> Result<(), String> {
        let dir = data_dir().ok_or_else(|| "no app data directory".to_owned())?;
        sevenz::download_7z(&dir).await.map_err(err)
    }

    /// 原 `dialog.open({ directory: true })`；NSH 返回 `None` 表示取消。
    pub async fn pick_target_dir() -> Result<Option<String>, String> {
        let picked = pick_paths(OpenDialog::folders().title("选择解压目录")).await?;
        Ok(picked
            .and_then(|paths| paths.into_iter().next())
            .map(|path| path.to_string_lossy().into_owned()))
    }

    /// 原 `commands.getConfig`；异步返回 DTO，避免同步模块调用时构造 JS 对象。
    pub async fn init_config() -> AppConfigDto {
        CONFIG.lock().unwrap().clone().into()
    }

    /// 在系统文件管理器中打开历史落地路径；目录直接打开，文件打开并选中。
    pub async fn open_path(path: String) -> Result<(), String> {
        open_in_file_manager(Path::new(&path))
    }

    /// 最近解压历史，最新在前。历史是运行数据，存在 data_dir()/history.json。
    pub async fn load_history() -> Result<Vec<HistoryEntryDto>, String> {
        let dir = nsh_core::data_dir().ok_or_else(|| "no app data directory".to_owned())?;
        Ok(history::load(&dir)
            .into_iter()
            .map(|entry| HistoryEntryDto {
                destination: entry.destination.to_string_lossy().into_owned(),
                source_archive: entry.source_archive.to_string_lossy().into_owned(),
                // AutoDelete 在 TSX 侧晚于落库触发，存在性要在读取时判断才准确。
                source_exists: entry.source_archive.exists(),
                at_ms: entry.at_ms as u64,
            })
            .collect())
    }

    /// 原 `commands.updateConfig`；异步以避免同步模块调用时缺少响应式运行时。
    pub async fn update_config(config: AppConfigDto) -> Result<(), String> {
        let next: config::AppConfig = config.clone().into();
        let mut current = CONFIG.lock().unwrap();
        if *current != next {
            let path = config_path()?;
            next.save_to_file(path).map_err(err)?;
            *current = next;
        }
        Ok(())
    }

    /// 原 `commands.showArchivesContents` + `showArchiveContentsEvent`。
    /// 结果通过 `Callback<ContentsEventDto>` 回传，替代 Tauri emit/listen。
    pub async fn show_archives_contents(
        paths: Vec<String>,
        password: String,
        #[args(event)] on_event: Callback<ContentsEventDto>,
    ) -> Result<(), String> {
        ensure_7z_command()?;
        let app_config = CONFIG.lock().unwrap().clone();
        for path in paths {
            let result = sevenz::show_archive_content(
                PathBuf::from(&path),
                &password,
                None,
                &app_config,
            )
            .map(|contents| contents.to_dto())
            .map_err(err);
            let _ = on_event.call_async(contents_event(result)).await;
        }
        Ok(())
    }

    /// 原 `commands.refreshArchiveContents` + `showArchiveContentsEvent`。
    pub async fn refresh_archive_contents(
        archive: ArchiveDto,
        password: String,
        #[args(event)] on_event: Callback<ContentsEventDto>,
    ) -> Result<(), String> {
        ensure_7z_command()?;
        let app_config = CONFIG.lock().unwrap().clone();
        let codepage = archive
            .codepage
            .map(codepage_from_code);
        let result = sevenz::show_archive_content(
            PathBuf::from(&archive.path),
            &password,
            codepage,
            &app_config,
        )
        .map(|contents| contents.to_dto())
        .map_err(err);
        let _ = on_event.call_async(contents_event(result)).await;
        Ok(())
    }

    /// 原 `commands.unzipArchives` + `unzipEvent`。
    /// Rust 线程发进度，引擎线程轮询并回调 JS。
    pub async fn unzip_archives(
        archives: Vec<ArchiveDto>,
        target_dir: String,
        global_password: Option<String>,
        #[args(event)] on_event: Callback<UnzipEventDto>,
    ) -> Result<(), String> {
        ensure_7z_command()?;
        sevenz::reset_unzip_cancel();
        let app_config = CONFIG.lock().unwrap().clone();
        // data_dir 只能在引擎线程取（解压线程取到 None）。在这里取好，收到 Completed 时落库。
        let history_dir = nsh_core::data_dir();
        let target_dir = PathBuf::from(target_dir);
        let archives = archives.into_iter().map(archive_from_dto).collect::<Vec<_>>();
        let (tx, rx) = std::sync::mpsc::channel();

        std::thread::spawn(move || {
            for archive in archives {
                if sevenz::unzip_cancelled() {
                    break;
                }
                sevenz::unzip::unzip(
                    archive,
                    &target_dir,
                    &global_password,
                    &app_config,
                    &tx,
                );
            }
        });

        loop {
            match rx.try_recv() {
                Ok((path, event)) => {
                    let archive_path = path.to_string_lossy().into_owned();
                    let dto = match event {
                        sevenz::unzip::UnzipEvent::Archive(status) => {
                            let status = match status {
                                sevenz::unzip::UnzipedArchiveStatus::Running => {
                                    UnzipArchiveStatusDto::Running
                                }
                                sevenz::unzip::UnzipedArchiveStatus::Testing => {
                                    UnzipArchiveStatusDto::Testing
                                }
                                sevenz::unzip::UnzipedArchiveStatus::Failed(message) => {
                                    UnzipArchiveStatusDto::Failed { message }
                                }
                                sevenz::unzip::UnzipedArchiveStatus::Cancelled => {
                                    UnzipArchiveStatusDto::Cancelled
                                }
                                sevenz::unzip::UnzipedArchiveStatus::Completed(
                                    destinations,
                                    source_exists,
                                ) => {
                                    // 引擎线程写 history.json；读写失败静默忽略，不影响解压主流程。
                                    if let Some(dir) = &history_dir {
                                        history::append(dir, &path, destinations.clone());
                                    }
                                    UnzipArchiveStatusDto::Completed {
                                        destinations: destinations
                                            .into_iter()
                                            .map(|path| path.to_string_lossy().into_owned())
                                            .collect(),
                                        source_exists,
                                    }
                                }
                            };
                            UnzipEventDto::Archive {
                                archive_path,
                                status,
                            }
                        }
                        sevenz::unzip::UnzipEvent::File(file) => UnzipEventDto::File {
                            archive_path,
                            path: file.path.to_string_lossy().into_owned(),
                            is_dir: file.is_dir,
                        },
                    };
                    let _ = on_event.call_async(dto).await;
                }
                Err(std::sync::mpsc::TryRecvError::Empty) => {
                    timer(Duration::from_millis(16)).await;
                }
                Err(std::sync::mpsc::TryRecvError::Disconnected) => break,
            }
        }
        Ok(())
    }

    /// 请求取消当前正在进行的整批解压。
    pub fn cancel_unzip() {
        sevenz::request_unzip_cancel();
    }

    /// 原 `commands.deleteArchives` + `deleteEvent`。
    pub async fn delete_archives(
        paths: Vec<String>,
        #[args(event)] on_event: Callback<DeleteEventDto>,
    ) -> Result<(), String> {
        for path in paths {
            let result = sevenz::delete::delete_archive(&PathBuf::from(&path));
            let _ = on_event
                .call_async(DeleteEventDto {
                    path,
                    error: result.err(),
                })
                .await;
        }
        Ok(())
    }
}

/// What the nshm exports to TSX, imported from `e-zip-native`.
#[native_module("e-zip-native")]
fn native(registry: &mut Registry) {
    registry
        .register::<Badge>()
        .module::<Format>()
        .class::<Counter>()
        .module::<EZip>();
}

// A component: `<Badge label="…" onPress={…} />`. The function's doc comment
// is the component's in TS, the fields' its props'.
/// The props of [`Badge`].
#[derive(Debug, Clone, PartialEq, Props)]
pub struct BadgeProps {
    /// The text.
    pub label: Prop<SharedString>,
}

/// The events of a [`Badge`].
#[derive(Debug, Clone, PartialEq, Event)]
pub enum BadgeEvent {
    /// The badge was pressed.
    Press,
}

/// A pill with a label; pressing it reports `onPress`.
#[component]
pub fn Badge(props: BadgeProps, cx: Scope<BadgeEvent>) -> impl IntoElement {
    view()
        .px_4()
        .py_2()
        .rounded_full()
        .bg(move || theme().primary)
        .active(|s| s.bg(move || theme().primary.opacity(0.9)))
        .on_press(move || cx.emit(BadgeEvent::Press))
        .child(text(props.label).text_color(move || theme().primary_foreground))
}

/// Text helpers.
#[module]
pub struct Format;

// A module: `Format.times(3)`. The struct's doc comment is the module's in
// TS (`#[module]` on it and on this block).
#[module]
impl Format {
    /// "once", "twice", "3 times".
    pub fn times(count: u32) -> String {
        match count {
            1 => "once".to_owned(),
            2 => "twice".to_owned(),
            n => format!("{n} times"),
        }
    }
}

/// A count kept in Rust.
#[class]
pub struct Counter {
    count: u32,
}

// A class: `new Counter()`, `counter.increment()`, `counter.count`.
#[class]
impl Counter {
    /// A counter at 0.
    pub fn new() -> Self {
        Counter { count: 0 }
    }

    /// Adds one; the new count.
    pub fn increment(&mut self) -> u32 {
        self.count += 1;
        self.count
    }

    /// The count.
    #[getter]
    pub fn count(&self) -> u32 {
        self.count
    }
}
