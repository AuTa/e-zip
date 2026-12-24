# 配置持久化与主题

## 两类数据分开存

配置按"谁消费"分两类，存储位置不同，互不交叉：

- **界面设置**（`theme`、`colorScheme`、`autoDelete`）只存 `Storage` 的 `e-zip-ui` 键，一个 JSON 对象存全部界面开关。Rust 侧从不消费这些值，native 同步 getter 和 config.toml 都不保存它们。这样避免了"本地 config 和 Storage 两头匹配"造成的初始化值不一致，也不需要默认值兜底那套同步读取逻辑。`autoDelete` 曾存 config.toml，但 `auto_delete()` 在 Rust 侧零调用，属纯 UI 状态，已并入 Storage。
- **Rust 消费的配置**（`target.dir`、`target.canInput`、`passwords`）存 `config.toml`。Rust 侧用 `CONFIG: LazyLock<Mutex<AppConfig>>` 持有唯一实例（`lib.rs:17`），首次访问时从 `data_dir()/config.toml` 读取（`nsh_core::data_dir()` 的 app_dirs 版本，不依赖 reactive runtime，见 `nsh-base.md`），文件不存在则写出默认值，解析失败静默回退到 `AppConfig::default()`。DTO 与持久化结构用 `From` 互转，camelCase 与 snake_case 差异由 `serde(rename_all)` 和转换实现处理。`passwords` 必须留在这里：列目录失败重试（`sevenz/mod.rs`）和解压失败重试（`sevenz/unzip.rs`）都直接读 `config.passwords()`，TSX 侧无法参与这个重试循环。`target.dir` 的 Rust getter 虽无调用点，但和 `passwords` 同属一次 `EZip.initConfig()` 返回，暂不拆分。

窗口尺寸完全交给 nsh 的 `restoreBounds`，`config.toml` 里没有 `window` 字段，应用也不读写它。

## 启动流程

根 `App.tsx` 在 `mount()` 前顶层 `await initSavedSettings()`：`Storage.getItem` 虽是 Promise，但顶层 await 会在任何 UI 绘制前完成，首帧就是保存的界面设置，不闪 shadcn-nsh 默认值。`initSavedSettings` 把读到的值归一化后写入内存 `uiSettings` signal，并调用全局 `applyTheme` / `setColorScheme`；没有值或坏数据落回默认值。三个选择器读的就是这个 signal。切换时 `appConfig.setTheme` / `setColorScheme` / `setAutoDelete` 立即应用并写回 Storage。

`App()` 内调一次 `bootstrapConfig()`（模块级 `booted` 守卫，因为组件随 signal 重绘），内部异步调用 `EZip.initConfig()` 载入 Rust 消费的配置更新 `config` signal。它不碰 theme/colorScheme/autoDelete，也不碰窗口尺寸。`saveConfig` 先更新 signal 再调用 `EZip.updateConfig`；Rust 侧比较新旧配置，只有不同才写盘。

**窗口尺寸不在应用里恢复**：`nsh.json` 的 `window.restoreBounds` 让 nsh 按 window id 自动记住位置尺寸并在首帧前恢复，不要再读缓存/config 后 `setBounds()`——那样会和用户的手动调整打架，把窗口拉回旧尺寸（"由大变小"）。`defaultSize` / `minSize` / `restoreBounds` 都只写在 nsh.json 的 `window` 里（首帧前生效），不写在 `<Window>` 上，否则首帧先用宿主默认尺寸渲染、运行时才恢复。响应式布局本身用 Tailwind 断点 class 表达，不读 `windowSize()`，避免首帧按错误尺寸画再跳变：边栏折叠跟窗口走用 `max-md:`，主区三列/三行用根视图的 `@container` + `@5xl:`（读窗口宽度，见 `nsh-base.md`）。config.toml 里已无 `window` 字段，应用也不通过 `boundsChange` 写回尺寸。

## 主题是两个正交维度

`theme` 选设计主题，`colorScheme` 选明暗模式，互不覆盖。

- `theme`（`src/themes.ts`）：`system`、`nsh-gallery`、`shadcn`、`apple`、`material`、`winui`。五个内置主题来自 `shadcn-nsh/themes`；`system` 用 `nativeTheme()` 跟随平台，UI 显示时由 `effectiveTheme()` 解析成实际主题 id。
- `colorScheme`（`src/components/Config/index.tsx`）：`light`、`dark`、`system`，通过 `setColorScheme` 应用。

两者都做输入归一化，`normalizeTheme` 和 `normalizeColorScheme` 把非法值落回 `system`。`applyTheme` 在 `system` 下选 `nativeTheme()`，其余按 id 查表。这样 Storage 里即使出现旧值或手写错误，界面也不会进入未定义状态。

## 窗口外观

窗口隐藏系统标题栏并自绘 `TitleBar`，它只覆盖主区顶部：左侧是折叠按钮，右侧是主题与配色选择器，中间留空；`TitleBar` 自动避开左侧 macOS 与右侧 Windows/Linux 的系统控件。边栏顶天且半透明，顶部留出 `TITLE_BAR_HEIGHT` 避开 macOS 红黄绿按钮，标题 `e-zip` 放在其下方的头部；折叠宽度 72（容得下 macOS 三个交通灯，避免右边界线切过系统控件），图标保持 24px 不缩小。窗口透明、毛玻璃材质与 `nsh.json` 的启动预设见 [nsh-base.md](nsh-base.md)。默认尺寸 1000×700、最小 640×480 写在 `nsh.json` 的 `window` 里。
