# 功能盘点与优化优先级

这里记录 e-zip 的功能现状判断和优化优先级，供讨论"还能加什么、先做什么"时对齐。不是使用说明；条目用 checkbox 标记完成状态（`[x]` 已实现、`[ ]` 未实现），一眼看清哪些落地、哪些待做。涉及具体已知边界见 [known-limits.md](known-limits.md)，架构与命令见 [architecture.md](architecture.md)。

## 定位

e-zip 是解压/分卷查看器，不是完整的压缩包管理器。核心流程是"拖入压缩包 → 列目录树 → 设置目标目录/密码/代码页 → 解压并逐文件显示进度 → 可删除源压缩包"。所有业务都围绕 7z 的 `l`（列目录）、`t`（校验）、`x`（解压），没有创建/编辑压缩包的能力。见 `ext/e-zip-native/src/lib.rs:201-357`、`ext/e-zip-native/src/sevenz/mod.rs:303`、`src/components/ArchiveContents/index.tsx:302-454`。

所以"缺压缩功能"不是补洞，而是要不要扩张产品定位的问题，单独决策。

## 已实现

- [x] 目录树预览
- [x] 解压
- [x] 密码列表与逐个重试
- [x] codepage 自动重试
- [x] 分卷识别与合并
- [x] 多包拖入
- [x] 目标目录选择与持久化
- [x] 主题/明暗（含 Auto 删除，界面设置存 Storage）
- [x] 7z 版本检查与下载
- [x] 删除源包
- [x] 状态与计时显示
- [x] 取消/中断解压（结论见 `docs/archive-pipeline.md` 的"取消"段）

详见 `docs/README.md` 各文档。

Codepage 按钮是双态的：关闭时自动显示"代码页"、非自动显示代码值（预设显示名称如 Shift-JIS、自定义显示数字），左右内边距收到 4（sm 默认 8）、`minWidth: 88` 让两态宽度一致、卡片宽度稳定；点击向下展开 Popover 卡片，按钮原地变成"刷新"，再点按钮应用并关闭——卡片内不再有独立刷新键。应用只发生在 `onOpenChange` 收到 `reason === "triggerPress"` 且关闭时（点外部/Escape 或值非法只关闭不应用，并把输入框重置回已应用的代码页，避免下次展开残留未生效的选择），且只调一次 `onApply`，由调用方 patch + refresh 一次——之前 `onRefresh` 二次 refresh 用旧 archive 把 codepage 冲回 null（"选完跳回自动"），已去掉。卡片宽度跟随按钮（`onLayout` 量按钮宽度传给 `PopoverContent`），内部只有类似 password 的 Combobox（输入框 + 下拉预设）。Combobox 的 field 写死 `width: 260 / minWidth: 160` 会撑破窄卡片，用 `ComboboxContent style={{ width: "100%", minWidth: 0 }}` 覆盖成卡片宽；卡片 `padding: 4`、下拉箭头宽 18、下拉浮层 `minWidth={40}` 与输入框同宽。输入框 `inputStyle={{ fontSize: 12 }}` 与 sm 按钮同字号（`inputClass` 无效），占位"数字"；只有点了下拉"自动"项才显示"自动"（`parseCodepage` 识别空串和"自动"为 null）。Combobox 的 `open` 受控：选中即收起下拉，避免 base 在 query 变化时把 hover 高亮跳回首项。Combobox 的 `value` 从输入框 `query` 推导（`comboboxValue`），不绑外部 `codepage`——外部值要点"刷新"才更新，直接绑定会让下拉选中态与输入框数字错位。`filterable={false}` 时 base 会把任何输入的高亮锁在第一项，且没有 prop 能改。用 `itemsForQuery` 让第一项跟着输入变：输入纯数字无匹配时把第一项换成该数字（高亮与 ✓ 都落在它上面），命中预设或输入"自动"时第一项恢复"自动"，列表其余项顺序不变。不重排列表、不改高亮样式。shadcn 把选中项的 `title` 显示为输入框文本（prompt），所以传给 `ComboboxContent` 的 items 用数字当 `title` 让输入框显示数字，下拉行再用 `renderItem` 把 `title` 换回 `Shift-JIS` 等可读名称，两者靠 `value` 对齐。下拉项字号在默认 `ComboboxOption` 里写死为 body 字号，改用自定义 `CodepageOption` 渲染（字号 12、单行不换行，勾选标记绝对定位不占文字宽度，避免窄卡片里挤到换行）。

## 优化优先级

### P0：正确性与可控性（先做）

- [ ] **密码错误分类**：列目录/解压遇到错误密码只是继续试列表里的下一个，全失败后报一段 7z 原始输出。用户分不清是密码错、包损坏还是编码问题。这是最高频的失败路径，却是最模糊的反馈。见 `docs/known-limits.md:12`、`ext/e-zip-native/src/sevenz/unzip.rs:64-77`。
- [ ] **时间戳恢复**：`water_actual_dir` 已实现但调用被注释，解出的文件 mtime 全是当前时间。对备份、归档场景是硬伤，代码已就绪，低成本高收益。见 `docs/known-limits.md:5-7`。
- [ ] **覆盖策略**：固定 `7z x -aou`，同名文件自动改名成 `.1/.2`，没有"覆盖/跳过/重命名"选择。见 `ext/e-zip-native/src/sevenz/unzip.rs:83`。
- [x] **启动失败不 panic**：已修复，7z 命令缺失或 `spawn()` 失败走 `Failed` 状态，见 `docs/archive-pipeline.md` 的"解压"段。

### P1：体验打磨

- [ ] **进度用字节级而非数文件**：现在靠文件系统事件 + 1 秒 debounce 数文件，少量大文件时几乎不动。改成解析 7z 的 stdout 进度输出更准，也少一层事件竞态。见 `docs/known-limits.md:20`。
- [ ] **相对目标目录**：目标路径不支持相对于压缩包所在目录，批量解压到各自目录做不到。见 `docs/known-limits.md:11`。
- [ ] **密码明文**：密码列表 UI 明文显示、配置明文存储，至少 UI 该遮罩。见 `src/components/Password/index.tsx`。
- [ ] **文件树操作**：没有搜索、排序、勾选，"只解压选中的几个文件"做不到。见 `ext/e-zip-native/src/sevenz/fs_tree.rs:156-168`、`src/components/ArchiveContents/index.tsx` 的 `toTreeItems`。
- [ ] **并行解压**：多包现在串行，可并行但要权衡磁盘与 UI 复杂度。见 `docs/known-limits.md:24`。

### P2：扩张定位（单独决策）

- [ ] **压缩/打包**：最大增量，会把产品从"解压器"变成"压缩管理器"，UI 与 Rust 命令都要重做一轮。
- [ ] **内容预览**：图片/文本不解压直接看。
- [x] **最近解压历史**：`data_dir()/history.json` 持久化，侧栏入口切换历史视图，落地路径落库并即时刷新内存。见 `docs/history.md`。
- [ ] **右键菜单、快捷键、i18n**：`nsh.json` 已声明 8 个 locale，但应用文本全硬编码。见 `nsh.json:11-20`、`src/components/ArchiveContents/index.tsx:293`。

## 排序理由

先做 P0 的"错误分类"：状态显示做得再细，说不清失败原因依然不解决根本问题。时间戳恢复和覆盖策略紧随其后。取消/中断解压已实现，结论见 `docs/archive-pipeline.md` 的"取消"段。P2 的压缩功能不混进这轮优化。

## 侧边栏规划

侧边栏空是因为这是单视图解压器，没有多视图导航需求，硬塞导航菜单是错的。适合放这里的是持久入口：

- [x] **最近解压历史**：侧栏"历史"入口，见 `docs/history.md`。
- [x] **假"设置"项换成视图入口**：原 `sidebar-settings` 只是带图标和"设置"文字的假入口，已替换为"解压"和"历史"两个真实 Button，写 `currentView` 切换主区视图。
- [x] **全局概览已移到中栏**：包数/文件数/已解压/进度属于解压工作流，跟着状态实时变，和中栏放一起更顺；不再放侧栏。

可做但不急：清空列表、打开目标目录、密码管理等常驻入口；7-Zip 状态丰富；快捷键帮助（前提是得先有快捷键）。

不建议放侧栏：搜索、排序、文件内容预览——这些作用于文件树，属于主区，放侧栏会割裂操作上下文；多视图导航——没有多视图。

## 中栏优化与新 page 结构

主区三列布局用根视图的 `@container` + `@5xl:` class（窗口宽 ≥ 1024 时 `2fr auto 3fr`，见 `src/components/App.tsx`）。**已实现**中栏内容充实，宽度本轮保持 `2fr:3fr` 不动。新 page（最近解压历史）替换的是整个主区，先把默认视图的中栏做实。

- [x] **状态抽到独立 store**（`src/store.ts`）：只把跨组件共享的数据源（`archives`、`unzipedPaths`、`recentlyUnzipedPath`、`clock`）和原生回调分发点 `unzipTicks` 放 store，解压事件处理也从 `ArchiveContents/index.tsx` 抽出。这样新 page 替换整个主区时状态不中断；`UnzipSetting` 重绘不会打断右栏文件树。派生统计（概览与单包计数、完成判定）和纯 UI 状态（Collapsible 与 Tree 展开态、拖放高亮）按"signal 尽量下沉到组件"的原则留在各自组件内，计数全部从 `unzipTicks` 派生，文件树保持列目录时的不变内容、不做节点高亮，详见 `docs/ui-state.md`。
- [x] **中栏不是设置面板**：`UnzipSetting` 只是历史命名。它的内容属于解压工作流，跟着解压实时变化（状态、进度、计数），不做成可折叠/隐藏的设置；之前"把侧栏设置项做实"的提法不适用于这里。
- [x] **中栏现状**：顶部是"解压概览"标题行 + 三个概览卡片（包数、文件数、已解压数），往下是当前解压详情（包名、状态、耗时、当前文件、错误）、`TargetDir`、`Password`。概览与当前解压之间用一条进度条当分割线：轨道 View 内一条 `width: ${percent()}%` 的填充 View，`percent()` 取 `done()/total()`，不显示文字和百分比，悬浮时用 `onMouseMove` 的 `e.position.x` 把百分比浮层定位到鼠标横向位置；`accessibilityLabel` 带百分比供读屏。原 `shadcn-nsh/progress` 的 `Progress` 代码保留为注释，原因见 `docs/known-limits.md`。卡片固定三个不随宽度 wrap，避免四个卡片在窄中栏换行导致概览区高度跳动。`TargetDir` 与 `Password` 在窄屏（宽度 < 1024）横向并列成两列，避免中栏独占整行时输入框过宽、纵向过长；宽屏（≥ 1024）中栏变窄，两者上下堆叠。详情优先显示正在解压的包，否则显示最近一次有结果的包，让失败/取消/完成的信息仍可见。详情内容区不固定整体高度，改用"隐藏但占位"：顶部包名行始终渲染（空闲显示"空闲"，状态 Badge 和计时用 `opacity: 0` 隐藏），详情行始终渲染并固定 `height: 16`（当前文件/错误二选一、错误优先，无内容时 `opacity: 0`）。二选一要用 `||` 判断——`unzipError` 初始是空串，用 `??` 会在空串时挡住"当前文件"不显示。这样元素不卸载、容器高度自然恒定，状态切换不跳动；计时 `Text` 固定 `minWidth: 36` 且右对齐，秒数跨位数时宽度不变、不推挤前面的状态标记；有布局回归测试守住。
- [x] **状态显示只在中栏**：解压状态、计时、当前文件、错误、失败/取消标记统一由中栏"当前解压"呈现，右栏 `ArchiveContents` 不再重复显示这些（只保留每包自己的 Codepage、密码提示和文件树）。操作按钮（刷新/加载中、移除、Codepage）仍在右栏。
- [x] **两栏顶部对齐**：宽屏两栏时中栏"解压概览"标题行取 `controlHeight.md` 高（与右栏标题按钮行等高），使概览卡片行顶部与右栏 `archive-list` 框顶部齐平；窄屏三行堆叠时标题行用自然高度。有布局回归测试守住这条。
- [x] **右栏标题行放三个控制**：`UnzipControl`（Unzip/Cancel、RemoveAll、Delete/AutoDelete）整体在右栏标题行、居左，紧邻拖放区——拖入压缩包后就近点解压，不用跨栏。`ArchiveContents` 继续负责压缩包列表 + 文件树 + 每文件状态。
- [x] **空状态**：标题行不显示"压缩内容"文字；列表为空时在拖放区居中显示淡色的"压缩内容"和"拖动压缩包到此处"提示，有内容后提示消失。
- [ ] **收窄中栏（下一轮）**：`2fr` 偏宽，后续改固定宽度或窄比例，把宽度让给右栏文件树。
- [x] **新 page 替换整个主区**：历史视图接管 `app-content`（中栏 + 分隔线 + 右栏），侧栏入口在"解压视图"和"历史视图"间切换；历史视图布局不受 `2fr:3fr` 约束。见 `docs/history.md`。

## 最近解压历史（细化）

入口放侧边栏。记录一次解压的**落地结果**，不记录包内每个文件。

- [x] **记录粒度**：以"落地条目"为一条，不是包内所有文件。`TempTargetDir::remove()` 返回全部顶层落地路径；顶层是文件夹就穿透一层、记其直接子项（两层路径），是文件记本身，按记录时的落地结构判断而非解压标记。见 `docs/history.md`。
- [x] **显示名用目的地，不用压缩包名**：主标题显示落地完整路径，副标题显示源包完整路径且仅在源包已删除时标注，另附完成时间。见 `docs/history.md`。
- [x] **点击直达**：点击条目调 `EZip.openPath`，macOS `open -R` / Windows `explorer /select,` / Linux `xdg-open`，路径不存在时显示错误不 panic。见 `docs/history.md`。
- [x] **持久化格式**：`data_dir()/history.json` 落库，独立模块 `history.rs` 读写，不进 `config.toml`；最新在前、按目的地去重、上限 100。见 `docs/history.md`。
- [x] **数据类型缺口**：`remove()` 收集全部顶层条目；解压成功后 Rust 侧落库，`Completed` 事件携带落地路径，TSX 在 completed 分支即时追加 `unzipHistory`，入口再 `loadHistory()` 兜底。见 `docs/history.md`。
