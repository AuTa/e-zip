# 测试策略

测试分三层，尽量不让回归测试依赖本机是否装了 7-Zip。

## 纯函数单测

`src/utils.test.ts` 用 `nsh/test` 直接测纯函数：`doneTickPaths` / `countDoneTicks` 的路径归一化、去重、分卷归属与文件夹分列计数，`nodeTickPath` 的 none 根跳过与 NFC 归一化，节点路径命中落盘集合，`isNodeUnzipping` 的 Running / 名字匹配 / 已落盘条件。Rust 侧 `cargo test` 覆盖 `fs_tree.rs` 的路径插入与文本输出。

这类测试适合规则明确、无宿主依赖的逻辑，不用来复述 UI 结构。

## 布局与交互回归

`App.test.tsx` 和各组件的 `*.test.tsx` 用 `open()` 渲染真实组件，通过 `testID` 和文本定位，用 `layout()` 断言位置与尺寸。覆盖的内容包括：

- 主区在 `@5xl` 容器断点（窗口宽 ≥ 1024）从三行变三列（`2fr / auto / 3fr`），侧栏在 768 宽度以下自动折叠（`max-md:` 窗口断点）；窄屏时解压路径与密码列表横向并列、宽屏时上下堆叠，断点处中栏内容不越线且按钮与输入框同行。容器断点读的是标了 `@container` 的根视图宽度，测试用 `open({ width })` 指定。
- 折叠按钮与主题/配色选择器同在标题栏、边栏顶部留出系统控件高度，内容区填满可用空间。
- 启动时从 Storage 恢复界面设置：用 `open(..., { storage: { "e-zip-ui": JSON.stringify(...) } })` 注入，`App.test.tsx` 断言首帧主题就是保存值；`Config.test.tsx` 用 `app.storage()` 断言主题/明暗/Auto 删除写回 Storage。窗口尺寸交给 `restoreBounds`，应用不主动 `setBounds()`。
- 概览三个卡片单行排列；进度条充当概览与当前解压之间的分割线，悬浮时百分比浮层出现在进度条上方、跟着鼠标横向移动，hover 后 `app.texts()` 能读到百分比。
- 标题行的刷新、移除按钮靠右排列。
- 解压状态变化后，已展开的文件树仍保持展开且节点不重复。

这些断言保护的是容易被状态更新破坏的结构，而不是重新描述组件属性。

## fixture 注入

`*.fixture.tsx` 提供可注入数据的组件版本。`applyArchiveContents(path, data)` 直接写入压缩包内容，`handleUnzipedFile(event)` 直接喂解压事件，绕开原生回调和 7z 命令。测试因此能稳定构造 Running / Ok / Completed 序列，验证 Collapsible 与内层 Tree 的展开状态不丢失。

`open()` 的 `modules` 里，函数形式的 mock 总返回 Promise——同步 native getter 若 mock 成函数，TSX 侧读到的是 `[object Promise]`。要模拟同步返回值，用值形式（如 `"EZip.savedTheme": "material"`）；本项目已删掉同步 getter，界面设置改由 `storage` 选项注入、`app.storage()` 断言。

新增涉及状态更新的 UI 改动时，优先补 fixture 回归而不是只补纯函数单测，因为容易丢失的是展开状态这类组件内部状态。

## 命令

根目录 `README.md` 记录了 `nsh check`、`nsh test`、`nsh run` 和 `nsh package`；`--target` 可指定平台。Rust 测试在 `ext/<crate>` 下用 `cargo test`。
