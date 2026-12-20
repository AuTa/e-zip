# 配置持久化与主题

## 配置读写

Rust 侧用 `CONFIG: LazyLock<Mutex<AppConfig>>` 持有唯一配置实例（`lib.rs:17`）。首次访问时从 `data_dir()/config.toml` 读取；文件不存在则写出默认值。解析失败会静默回退到 `AppConfig::default()`，不向 UI 报错。

字段包括 `target.dir`、`target.canInput`、`autoDelete`、`passwords`、`colorScheme`、`theme` 和 `window.{width,height}`。DTO 与持久化结构之间用 `From` 互转，属性名 camelCase 与 snake_case 的差异由 `serde(rename_all)` 和转换实现处理。

TSX 启动时 `initConfig(win)` 做三件事：

1. 注册窗口 `boundsChange`，尺寸变化时写回 `config.window`。
2. 异步调用 `EZip.initConfig()` 载入配置，归一化后更新 `config` signal。
3. 应用 `colorScheme`、`theme`，并在有保存尺寸时调用 `win.setBounds()`。

`saveConfig` 先更新 signal 再调用 `EZip.updateConfig`；Rust 侧比较新旧配置，只有不同才写盘（`lib.rs:213`）。`target` 的目录和只读状态都以 `AppConfig.target` 为唯一来源，目录选择走 `EZip.pickTargetDir`。

## 主题是两个正交维度

`theme` 选设计主题，`colorScheme` 选明暗模式，互不覆盖。

- `theme`（`src/themes.ts`）：`system`、`nsh-gallery`、`shadcn`、`apple`、`material`、`winui`。五个内置主题来自 `shadcn-nsh/themes`；`system` 用 `nativeTheme()` 跟随平台，UI 显示时由 `effectiveTheme()` 解析成实际主题 id。
- `colorScheme`（`src/components/Config/index.tsx`）：`light`、`dark`、`system`，通过 `setColorScheme` 应用。

两者都做输入归一化，`normalizeTheme` 和 `normalizeColorScheme` 把非法值落回 `system`。`applyTheme` 在 `system` 下选 `nativeTheme()`，其余按 id 查表。这样配置文件里即使出现旧值或手写错误，界面也不会进入未定义状态。

根 `App.tsx` 在挂载前先 `selectTheme(nativeTheme())`，让首个画面就用平台主题；随后 `initConfig` 再用保存的值覆盖。窗口隐藏系统标题栏并自绘 `TitleBar`，它只覆盖主区顶部：左侧是折叠按钮，右侧是主题与配色选择器，中间留空；`TitleBar` 自动避开左侧 macOS 与右侧 Windows/Linux 的系统控件。边栏顶天且半透明，顶部留出 `TITLE_BAR_HEIGHT` 避开 macOS 红黄绿按钮，标题 `e-zip` 放在其下方的头部；折叠宽度 72（容得下 macOS 三个交通灯，避免右边界线切过系统控件），图标保持 24px 不缩小。窗口透明、毛玻璃材质与 `nsh.json` 的启动预设见 [nsh-base.md](nsh-base.md)。默认尺寸 1000×700、最小 640×480 写在 `Window` 上，配置里保存的尺寸在启动时通过 `setBounds()` 覆盖默认值。
