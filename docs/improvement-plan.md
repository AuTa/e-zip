# 功能盘点与优化优先级

这里记录 e-zip 的功能现状判断和优化优先级，供讨论"还能加什么、先做什么"时对齐。不是使用说明，也不是待办清单；涉及具体已知边界见 [known-limits.md](known-limits.md)，架构与命令见 [architecture.md](architecture.md)。

## 定位

e-zip 是解压/分卷查看器，不是完整的压缩包管理器。核心流程是"拖入压缩包 → 列目录树 → 设置目标目录/密码/代码页 → 解压并逐文件显示进度 → 可删除源压缩包"。所有业务都围绕 7z 的 `l`（列目录）、`t`（校验）、`x`（解压），没有创建/编辑压缩包的能力。见 `ext/e-zip-native/src/lib.rs:201-357`、`ext/e-zip-native/src/sevenz/mod.rs:303`、`src/components/ArchiveContents/index.tsx:302-454`。

所以"缺压缩功能"不是补洞，而是要不要扩张产品定位的问题，单独决策。

## 已实现

目录树预览、解压、密码列表与逐个重试、codepage 自动重试、分卷识别与合并、多包拖入、目标目录选择与持久化、主题/明暗、7z 版本检查与下载、删除源包、状态与计时显示。详见 `docs/README.md` 各文档。

## 优化优先级

### P0：正确性与可控性（先做）

- **取消/中断解压**：`7z t` 和 `7z x` 都没有中断入口，卡住只能杀进程。加取消按钮 + 子进程 kill，比再细化状态提示更解决根本问题。见 `ext/e-zip-native/src/sevenz/unzip.rs:83-84,109-181`。
- **密码错误分类**：列目录/解压遇到错误密码只是继续试列表里的下一个，全失败后报一段 7z 原始输出。用户分不清是密码错、包损坏还是编码问题。这是最高频的失败路径，却是最模糊的反馈。见 `docs/known-limits.md:12`、`ext/e-zip-native/src/sevenz/unzip.rs:64-77`。
- **时间戳恢复**：`water_actual_dir` 已实现但调用被注释，解出的文件 mtime 全是当前时间。对备份、归档场景是硬伤，代码已就绪，低成本高收益。见 `docs/known-limits.md:5-7`。
- **覆盖策略**：固定 `7z x -aou`，同名文件自动改名成 `.1/.2`，没有"覆盖/跳过/重命名"选择。见 `ext/e-zip-native/src/sevenz/unzip.rs:83`。
- **启动失败不 panic**：`sevenz_extract` 的 `spawn()` 用 `expect`，7z 出问题直接崩。见 `docs/known-limits.md:13`。

### P1：体验打磨

- **进度用字节级而非数文件**：现在靠文件系统事件 + 1 秒 debounce 数文件，少量大文件时几乎不动。改成解析 7z 的 stdout 进度输出更准，也少一层事件竞态。见 `docs/known-limits.md:20`。
- **相对目标目录**：目标路径不支持相对于压缩包所在目录，批量解压到各自目录做不到。见 `docs/known-limits.md:11`。
- **密码明文**：密码列表 UI 明文显示、配置明文存储，至少 UI 该遮罩。见 `ext/e-zip-native/src/config.rs:15-25`、`src/components/Password/index.tsx:38-47`。
- **文件树操作**：没有搜索、排序、勾选，"只解压选中的几个文件"做不到。见 `ext/e-zip-native/src/sevenz/fs_tree.rs:156-168`、`src/components/ArchiveContents/ArchiveContent.tsx:27-89`。
- **并行解压**：多包现在串行，可并行但要权衡磁盘与 UI 复杂度。见 `docs/known-limits.md:24`。

### P2：扩张定位（单独决策）

- **压缩/打包**：最大增量，会把产品从"解压器"变成"压缩管理器"，UI 与 Rust 命令都要重做一轮。
- **内容预览**：图片/文本不解压直接看。
- **最近使用历史**：现在只有内存中的 `recentlyUnzipedPath`，不持久化。见 `src/components/ArchiveContents/index.tsx:43-51`。
- **右键菜单、快捷键、i18n**：`nsh.json` 已声明 8 个 locale，但应用文本全硬编码。见 `nsh.json:11-20`、`src/components/ArchiveContents/index.tsx:293`。

## 排序理由

先做 P0 的"取消解压"和"错误分类"：状态显示做得再细，不能中断、说不清原因依然不解决根本问题。时间戳恢复和覆盖策略紧随其后。P2 的压缩功能不混进这轮优化。
