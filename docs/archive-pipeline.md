# 列目录与解压流水线

压缩包从拖入到解压完成经过两阶段：先由 7z 列出内容构建文件树，再解压到临时目录并逐个文件回报进度。两个阶段都用 `Callback` 把结果送回 TSX。

## 7z 命令的探测

`sevenz/mod.rs:34` 的 `SEVENZ_COMMAND` 缓存可用命令：Windows 用 `7z`，其他 Unix 平台用 `7zz`；系统 PATH 找不到时，再查 `data_dir()` 下 `7z-windows/7z.exe`、`7z-macos/7zz` 或 `7z-linux/7zz`。三平台缓存的都是支持 RAR 的完整版命令。

下载逻辑在 `sevenz/download.rs`，三平台统一从 ip7z 的 GitHub Release 取包：版本号从 GitHub API 的 `tag_name` 读取，失败时返回错误、不回退到内置版本；`plan_for(os, arch, version)` 按平台与架构拼出文件名并生成下载计划（纯函数，有三平台单测）。Linux 支持 `x64`/`arm64`/`arm`/`x86`，macOS 支持 `aarch64`/`x86_64`，两者下 `.tar.xz` 用 tar 解到固定目录；Windows 按架构下完整版 `.exe` 安装包（`x64`/`arm64`/`arm`/`x86`），用 `/S` + `/D=目录` 静默装到 `7z-windows/`。下载安装后刷新 `SEVENZ_COMMAND` 缓存。旧实现里 Windows 下 `extra.7z` 解出的是不支持 RAR 的 `7za.exe`，且用 tar 解 7z 本身就是错的；Windows/Linux 抓 7-zip.org 页面正则取最新文件名的做法也已移除。

`check7zVersion` 现在返回 `SevenZipVersionDto`：`installed` 是本地 `7z -h` 输出里解析出的版本号（如 `24.09`，解析不到或没装时为空字符串），`latest` 是 GitHub API 的最新版本（取不到时为空字符串），`latestError` 是取不到最新版时给用户的提示（成功时为 `None`），`updateAvailable` 由 `version_is_older` 按数字段逐段比较得出（未安装时也为 true），且仅在 `latestError` 为空时为真——debug 构建下强制可更新的逻辑也受这条约束。解析与比较都是纯函数，有单测覆盖。UI 据此显示版本；有更新时显示 `Update <latest>` 按钮，未安装时显示 Download，两者都调用 `download7z` 后重新检测。GitHub 不可达时 UI 显示红色 `latestError`，不渲染 Update/Download；`download7z` 本身也因 `latest_version()` 返回错误而中止。旧实现只返回本地版本字符串、UI 无从得知是否有新版。

`lib.rs:148` 增加了 `ensure_7z_command()`：列目录和解压前都检查一次。原实现只在 `check7zVersion` 时填充缓存，而 NSH 下首次列目录可能先于版本检查发生，缓存为 `None` 会静默失败。

## 列目录

入口是 TSX 调用的 `EZip.showArchivesContents` 和 `EZip.refreshArchiveContents`（对应 `lib.rs:226`、`lib.rs:248` 的 `show_archives_contents` / `refresh_archive_contents`），命令参数为 `l -slt -sccUTF-8`，密码用 `-p<password>` 传入，代码页用 `-mcp=<n>`。

失败时按顺序重试，逻辑在 `sevenz/mod.rs:274`：

1. `NeedPassword`（退出码 255 且输出含 `Enter password`，或退出码 2 且 stderr 含 `Wrong password?`）逐个尝试 `config.passwords`。
2. `InvalidUtf8` 逐个尝试 `Codepage::iter()`，即 932、936、950、65001。

编码是否可疑由启发式判断（`mod.rs:419`）：路径里替换字符 U+FFFD、半角片假名 U+FF61–U+FF9F 或 U+0080–U+02FF 的字符占比超过 50% 就判定为乱码，触发换代码页重试。自动重试之外，用户也能在 `CodepageButton` 里选预设值或输入 0–65001 的数字，写入 `ArchiveStore.codepage` 后触发一次 `refreshArchiveContents`；非法输入只提示，不写回。

输出以 `----------` 分界：之前的部分读 `Volumes = N`，N ≥ 2 时生成分卷信息；之后按空行分组，从 `Path`、`Folder`、`Attributes`、`Modified` 组装 `OutputFile`，再逆序插入 `ego-tree`（`fs_tree.rs:95`）。文件名按 `name` 排序后转 DTO。

`FsTree` 的根节点是虚拟的 `FsNode { type: "none" }`。如果根下只有一个子节点且它是目录，就判定 `hasRootDir = true`（`fs_tree.rs:136`），并写入进程级 `archives_have_root_dir` map，供解压阶段读取。列目录同时把每个文件的修改时间存入容量 1000 的 `FILES_MODIFIED` LRU 缓存；目前只写不读。

## 分卷压缩包

`sevenz/multi_volume.rs` 用正则识别三种卷后缀：`.partN.rar`、`.rNN`、`.7z.NNN` / `.zip.NNN`。列目录时从任意一卷定位到第 1 卷再执行命令，避免从中间卷解析失败。`MultiVolumeDto` 同时携带 `volumes`（全部卷路径）和 `actual_path`（用户实际选中的卷）。

TSX 侧把整组分卷当作一个条目：展示路径取 `volumes[0]`，匹配条目时用 `path`、`actualPath` 和 `volumes.includes(path)`，删除和标记完成也按整组处理（`ArchiveContents/index.tsx`）。Rust 对每个拖入的卷各回传一份结果，`path` 都是第 1 卷、`actualPath` 是当前卷，所以列目录回调要先合并去重：`utils.ts` 的 `mergeMultiVolume` 在第 1 卷条目已存在且当前卷不是它时，删掉当前卷的独立条目，只留第 1 卷；若第 1 卷不存在（只拖入第 2 卷），则保留当前卷，由 `applyContents` 把 path 改写成第 1 卷。这一步曾随 Tauri→NSH 迁移丢失，导致拖入多卷出现多个空条目，现已恢复并有纯函数单测覆盖。为避免"先创建独立条目、异步合并后删除"的闪烁，`addPaths` 先用 `utils.ts` 的 `firstVolumePath` 按 Rust 三种分卷后缀规则解析出第 1 卷，同组第 1 卷已在列表时不再创建新条目，只把当前卷交给列目录去更新已有条目。

## 解压

`EZip.unzipArchives` 在一个 Rust 线程里顺序处理所有包。每个包的流程（`sevenz/unzip.rs`）：

1. 发送 `Running`。目标目录尾部的空格会被裁掉，因为 `-o` 参数靠字符串拼接。
2. 密码优先级是包自身的 `password`，其次全局输入；失败后再遍历 `config.passwords`。解压命令是 `x -aou -sccUTF-8`，`-aou` 表示覆盖不询问。
3. 先运行 `7z t` 校验，并从输出的 `Folders:` / `Files:` 读取期望条目数；单文件包没有这两行，兜底为 1。校验前发 `Testing` 状态，UI 显示"校验中 ⏳ Ns"，表示 7z 在后台线程执行、未阻塞界面。失败时从 stdout/stderr 提取末行错误文本，换密码重试全失败后发 `Failed { message }`，UI 显示失败标记和红色错误内容。7z 启动/读取失败用 `map_err` 转成 `Failed`，不再 `unwrap` panic 导致 UI 永远停在 Testing。此前校验失败完全静默、UI 一直停在 Running。不加定时器和超时：校验大包可能很慢，耗时数字或自动 kill 都无法区分"慢"与"卡死"；是否在校验由状态旁的 `⏳ Ns` 计时是否跳动判断，而不是靠后端上报。曾短暂加过 `Tested` 状态在 7z t 通过后提示"校验完成"，但它只存在一瞬间、马上被解压进度覆盖，已移除。
4. 解压到 `_EZ<毫秒时间戳>` 临时目录。没有根文件夹的包在输出路径后附加 `*`，避免多套一层目录。7z 命令缺失或 `spawn()` 启动失败时不再 panic：`sevenz_command()` 的错误写进 `last_error`，`spawn()` 失败先删临时目录再写 `last_error`（"无法启动 7z 解压"），都返回 `false`，最终由 `unzip` 发 `Failed { message }`，UI 显示红色错误而不是卡死。
5. `notify-debouncer-full` 递归监听临时目录的 `Create` 事件（1 秒 debounce）。事件去重后发送 `Ok { path, is_dir }`：相对路径 + 是否为文件夹，所以进度是"哪个条目已落盘、是文件还是文件夹"，而不是百分比。`is_dir` 由 `CreateKind::Folder/File` 判定（Any 时查 `path.is_dir()`），前端据此把文件/文件夹分开统计——之前概览把文件夹也算进"已解压数"的 bug 由此消除。
6. 子进程退出，且收集到的目录数和文件数都达到期望值时视为完成；失败则删除临时目录。
7. 成功时 `TempTargetDir::remove()` 把临时目录里的条目移到目标目录，重名加 `.1`、`.2` 后缀，返回全部最终落地路径，然后删掉临时目录。历史记录按此刻的实际落地结构决定：顶层是文件夹就穿透一层、记直接子项（两层路径），是文件就记本身，与解压时的 `has_root_dir` 无关。这些路径随 `Completed { destinations }` 发回引擎线程，由 `EZip::unzip_archives` 写入 `data_dir()/history.json` 并转成 TSX 事件，供即时刷新历史视图。落库不能在解压线程做——`nsh_core::data_dir()` 在非引擎线程返回 `None`。见 `docs/history.md`、`docs/nsh-base.md`。

事件经 `mpsc` 回到 async 循环，16ms 轮询一次并转成顶层联合 `UnzipEventDto`：`{ type: "archive", status }` 走包生命周期，`{ type: "file", path, isDir }` 走文件落盘，两类共用一条有序通道。TSX 的 `handleUnzipedFile` 先按 `event.type` 分流：`archive` 分支处理 `Running`（更新 `unzipStatus` 并记录 `unzipStartedAt`）、`Testing`（切到"校验中"，不重置计时）、`Failed` / `Cancelled` / `Completed`（记录 `unzipFinishedAt` 冻结计时）；`file` 分支只把原始事件追加到 `unzipTicks`（`update` 时复制整表），不回写 `archiveStates`。第一个文件落盘后 `unzipStatus` 仍是 `Testing`，但 `runningLabel` 用 ticks 派生的当前文件判断已离开校验阶段、显示"解压中"，避免两类状态复用同一字段。`Completed` 还检查是否全部解压完成并把携带的 `destinations` 追加到历史 signal。文件树不再被回写；右栏的节点高亮、单包计数与完成判定由 `ArchiveItem` 在组件函数体内用 `computed` 从 `unzipTicks()` 派生，概览计数由 `UnzipSetting` 的 computed 派生且只数文件。派生 computed 必须写在组件函数体内，不能用模块级工厂或游标增量。`fileRunning` 把 `Testing` 算作运行中，校验期间及其后到解压完成前都不显示刷新按钮、也不允许移除。各计数链路互不依赖，见 `docs/ui-state.md`。

**取消**：解压期间 `UnzipButton` 原地变成 `Cancel`（`props.running` 由 `archives().some(fileRunning)` 派生），点击调用 `EZip.cancelUnzip()`，置位 Rust 侧全局 `UNZIP_CANCELLED`。开始一批解压时清零该标志。`7z t` 用 `spawn()` + 50ms 轮询 `try_wait()` 代替阻塞的 `output()`，`7z x` 循环和 `unzip` 的密码重试、`unzip_archives` 的批次循环都检查该标志；取消时 kill 当前 7z 子进程、删掉当前包的临时目录、跳过剩余包，并发 `Cancelled` 状态让 UI 显示"已取消"。之前已完成的包保留在目标目录。取消是整批语义，一次 Unzip 就是一个批次。

标题行的状态槽位和展开、移除按钮都放在右侧固定区（`flexShrink: 0`），左侧文件名区设 `flexShrink: 1; minWidth: 0` 收缩让位，窄宽度下状态与按钮不会被挤出隐藏。展开中、校验中、解压中是同一条流水线的三档进行态，共用一个状态槽位（`runningLabel`）：最初的 `Running`（还没文件落盘）显示"展开中 ⏳ Ns"，`Testing` 显示"校验中 ⏳ Ns"，第一个文件落盘（ticks 派生出当前文件）显示"解压中 ⏳ Ns"，`Failed` 显示"解压失败"，`Cancelled` 显示"已取消"；完整文件名在中栏"当前文件"行显示，不重复计时。计时只有这一处，进行中取 `clock() - unzipStartedAt`，结束后取 `unzipFinishedAt - unzipStartedAt` 冻结。`clock` 是模块级 signal，由 `setInterval` 每秒推进，数字持续跳动用来证明界面没有冻结——这是纯前端展示，不参与解压逻辑；Rust 侧仍只在 7z 退出时发状态，不做定时上报。

## 删除

`sevenz/delete.rs` 先调用 `trash::delete`，失败时回退到 `fs::remove_file`。TSX 侧有两种模式：`Manual` 由用户点击删除已解压包，`Auto` 通过 `effect` 监听 `recentlyUnzipedPath`，新包完成后自动删除（`ArchiveButtons/DeleteUnzipedArchiveButton.tsx:35`）。Auto/Manual 开关是纯 UI 状态，存 Storage 的 `e-zip-ui`，不进 config.toml（见 `config-and-theme.md`）。
