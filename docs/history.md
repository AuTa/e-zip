# 最近解压历史

记录一次解压的**落地结果**，不是包内每个文件；一条历史对应一个顶层落地条目。入口在侧边栏，在主区的"解压视图"和"历史视图"间切换；历史视图接管整个主区内容区，不受 `2fr:3fr` 布局约束。

## 数据层

- **来源**：`TempTargetDir::remove()` 把临时目录里的顶层条目移到目标目录，返回全部最终落地路径（此前只返回最后一个）。重名加 `.1` / `.2` 后缀，只有 `rename` 成功的条目才计入历史。**文件夹穿透**：判定只看记录历史这一刻的实际落地结构，不看解压时的 `has_root_dir` 标记——顶层条目是文件夹就穿透一层、记录它的直接子项（两层路径），是文件就记录它本身。例如落地结构是"文件夹→文件夹→文件s"时，记录 `A/B`（两层），不再往下穿透 `B`；散文件记录顶层文件。空文件夹不产生历史条目。见 `remove_penetrates_one_level_for_folder_chain` 与 `remove_records_top_level_files_and_penetrates_dirs` 测试。
- **落库**：`EZip::unzip_archives` 在引擎线程取好 `nsh_core::data_dir()`，收到解压线程的 `Completed { destinations }` 事件后写 `data_dir()/history.json`。**必须在引擎线程落库**：`nsh_core::data_dir()` 依赖 `engine_context`，在非引擎线程（如 `std::thread::spawn` 开的解压线程）返回 `None`，写在那里会静默跳过，导致运行时有历史、重启后全丢。一条 `HistoryEntry` 存 `destination`（最终路径）、`source_archive`（源包路径）、`at_ms`（完成时间戳）。最新在前，按 `destination` 去重（同一目的地只留最新），上限 100 条。读写失败静默忽略，不影响解压主流程。历史是运行数据，不进 `config.toml`。模块在 `ext/e-zip-native/src/history.rs`，有单测覆盖空文件、坏文件、追加去重、上限。
- **读取**：`EZip.loadHistory()` 返回 `HistoryEntryDto[]`（camelCase：`destination` / `sourceArchive` / `sourceExists` / `atMs`）。入口 `App.tsx` 顶层 `await loadUnzipHistory()` 填入 `src/store.ts` 的 `unzipHistory` signal；**读不到数据或读取失败时保留内存历史，不清空**——曾因点击"历史"时重新读取、而磁盘上还没有 history.json，把运行时刚追加的历史清掉，表现为"不显示历史"。`sourceExists` 在读取时用 `Path::exists()` 判断源包是否还在——AutoDelete 在 TSX 侧晚于落库触发，落库时判断会误报，必须在读取时判断。
- **实时刷新**：`UnzipedArchiveStatus::Completed` 携带本次落地的 `Vec<PathBuf>` 与 `source_exists`，经 `UnzipEventDto::Archive { status: UnzipArchiveStatusDto::Completed { destinations, sourceExists } }` 回传；`handleUnzipedFile` 在 archive 分支的 completed 路径调 `appendUnzipHistory`，按 `destination` 去重、最新在前、上限 100，与 Rust `history::append` 一致。运行中解压完成后历史视图即时可见，不必重启。侧栏只切视图，不重新读取，避免读到空磁盘覆盖内存历史。`src/store.test.ts` 覆盖去重、上限与 `sourceExists` 传递。

## UI

- **入口**：`AppSidebar` 的"解压"和"历史"两个可点击 `View` 写 `currentView` signal（`"unzip" | "history"`），选中项用 `colors.secondary` 背景，点击只切视图不读磁盘。用 `View` 而非 `Button`：Button 的内容布局 `BUTTON_CONTENT` 强制 `justifyContent: center`（style 压过 class），会把图标+文字居中；`View` 用 `flexDirection: row` 左对齐，折叠时由父容器 `items-center` 居中。`App.tsx` 按 `currentView` 切换：解压视图保留原三块网格，历史视图渲染 `HistoryView` 独占主区。
- **显示名**：主标题显示落地完整路径，副标题小字显示源包完整路径，仅当 `sourceExists === false` 时追加" · 源文件已删除"（AutoDelete 可能已删源包；源文件还在时不写），再下一行显示完成时间。路径直接用 Rust 传来的原始值，不截断成文件名。
- **点击直达**：点击条目调 `EZip.openPath(destination)`，native 用系统文件管理器打开——macOS `open -R`（目录直接打开、文件打开并选中）、Windows `explorer /select,<path>`、Linux `xdg-open`（目录直接打开、文件打开其父目录）。目标可能被用户删除或改名，`open_in_file_manager` 先检查 `path.exists()`，不存在时返回错误字符串；TSX 侧 `.catch` 显示"打开失败：路径不存在或已被删除"，链路无 panic。
- **空状态**：无历史时显示"暂无解压历史"。

UI 回归在 `src/components/HistoryView/HistoryView.test.tsx`（显示名、点击传参、路径不存在）与 `App.test.tsx`（侧栏切换视图），纯函数在 `src/utils.test.ts` 与 `src/store.test.ts`。
