# nsh base 使用中的坑

记录项目从 Tauri + SolidJS 迁到 NSH 后踩过的 nsh 平台行为与工具链边界。构建与命令见根目录 `README.md`；这里只记容易误判的部分。

## 热更新与重启

TSX 改动走 hot reload，但**窗口属性和 Rust 改动不会随热更新生效**：

- 改 `nsh.json` 或 `<Window>` 的 `transparent` / `titleBar` / `frame` 属于启动状态，必须完全退出再 `nsh run`，否则会以为配置没生效。
- 改 `ext/` 里的 Rust 后，`nsh dev` 要重启才重新加载 native 宿主；hot reload 不会重载它。
- 涉及 nsh API 时，先读 `https://nsh.dev/llms.txt` 定位 `.md` 页面，再查具体 API；本地组件源码从 `nsh.lock` 的 `dir` 定位 nshm 安装目录，别从 `~` 递归搜。

TSX 侧没有 `isDebug` / `isDev` API（只有 `debug(...)` 输出到控制台）。要模拟 debug 分支，用 Rust 的 `cfg!(debug_assertions)`，再由 DTO 把状态传给 UI。

## 入口顶层 await

`App.tsx` 可以顶层 `await`：入口先 `await initSavedSettings()` 再 `mount()`，首帧就是 Storage 里保存的界面设置，不闪默认值。`Storage.getItem` 虽是 Promise，但顶层 await 会在任何 UI 绘制前完成，不用靠组件内的异步 effect 回填——那条路首帧必然是默认主题，用户会看到"闪一下"。顶层 await 期间用户无法操作，不需要 `appearanceTouchedByUser` 之类的竞态守卫。

## data_dir 与配置加载

`nsh` 的 Rust 侧有两个 `data_dir()`，调用时机不同、后果不同：

- `use nsh_core::prelude::*` 带进来的 ambient `data_dir()` 依赖 reactive runtime，只能在响应式运行时内调用；在 runtime 外（如 mount 前的同步 native 调用）触发会 panic。
- `nsh_core::data_dir()` 是 app_dirs 版本，返回应用数据目录，不依赖 reactive runtime，可在 native module call 里安全使用，但**只能在引擎线程**：它读 `engine_context`，在 `std::thread::spawn` 开的线程里返回 `None`。要在工作线程里写数据目录，先在 native 命令（引擎线程）取好 `data_dir()` 再传进去，或把落库挪回收到事件后的引擎线程。踩过的坑：解压历史在解压线程里调 `data_dir()` 落库，永远拿到 `None`，`history.json` 从没写过，表现为运行时有历史、重启后全丢。

踩过的坑：曾经为了在 mount 前同步读配置，给 `EZip` 加了同步 getter `saved_theme()` / `saved_color_scheme()`，直接访问 `CONFIG: LazyLock<Mutex<AppConfig>>`。`CONFIG` 初始化时用了 ambient `data_dir()`，在 runtime 外 panic，把 `LazyLock` 永久 poison，之后所有配置访问都报 `LazyLock instance has previously been poisoned`。解法是把 `CONFIG` 初始化里的 `data_dir()` 换成 `nsh_core::data_dir()`。

**本项目保留 `nsh_core::data_dir()`**：前端要通过 `EZip.initConfig()` 读密码列表和 `target_dir`（解压时用），`CONFIG` 的初始化必须对调用时机无依赖。虽然现在外观走 Storage、`CONFIG` 只在异步 `initConfig()` 里访问，仍用 app_dirs 版本，避免将来某条路径在 runtime 外触发初始化再次毒化 `LazyLock`。

- 同步模块函数只能返回 string 等基础值，不能返回 DTO（构造 JS 对象需要响应式运行时）。完整配置只能走异步 `EZip.initConfig()`。
- "保留 app_dirs 版本"不是为了绕过 async，而是为了初始化不依赖 reactive runtime。配置读写仍要经 `EZip` 的 async 方法跨 native 边界，TSX 侧没有同步读文件的能力；app_dirs 版本只是拿到目录路径更稳。

## nsh.json

`nsh.json` 定义应用身份、入口、locales、依赖，以及**第一窗口的启动默认值**。第一窗口的窗口属性从这里取，`<Window>` 上传的属性会覆盖它，本项目两者都写了：

```json
"window": {
  "transparent": true,
  "titleBar": { "style": "hidden", "height": 40 }
}
```

```tsx
<Window id="main" title="e-zip" titleBar={{ style: "hidden" }} transparent ...>
```

**窗口尺寸相关的 options 必须写在 nsh.json 的 `window` 里**，包括 `defaultSize`、`minSize`、`restoreBounds`——文档明确这些"applied before its first frame"。若只写在 `<Window>` 上，首帧会先用宿主默认尺寸渲染，`restoreBounds` 到运行时才恢复。`<Window>` 自己的 options 会覆盖 nsh.json 的同名项，所以尺寸只在一处配置，不要在两边都写，避免运行时二次恢复。

**响应式布局用 Tailwind 断点 / 容器查询 class，不用 `windowSize()` 做 JS 判断**。两者都由布局引擎计算、首帧就对；`windowSize()` 是 primary window 的 content size 的响应式 accessor，首帧可能还没跟上 `restoreBounds` 恢复的尺寸，导致"小窗口先按大窗口布局画、过一会才切回来"。

- 窗口断点（`sm:`/`md:`/`lg:`/`max-md:` 等，`md`=768、`lg`=1024）比较的是整个窗口/表面宽度，适合边栏自动折叠这类跟窗口走的判断。
- 容器查询（`@container` + `@sm:`/`@5xl:` 等，`@3xl`=768、`@5xl`=1024，见 [Tailwind 文档](https://nsh.dev/zh-CN/docs/tailwind/#container-queries)）比较最近祖先 `@container` 的内容区宽度，适合分栏里宽度取决于容器而非窗口的组件。本项目把 `app-root`（窗口根）标为 `@container`，三列/三行切换、分隔线方向、字段横排/竖排都用 `@5xl:`，读的是窗口宽度，保持"窗口 ≥ 1024 切三列"的语义。注意容器要标在窗口根而非主区：若标在 `app-main`，`@5xl` 读的是主区宽度（窗口 − 边栏），窗口 1024 时主区只有 768，`@5xl` 不匹配，三列布局会消失。容器宽度需来自外部，不要由内容决定。容器宽度变化 NSH 在同一帧重新解析类名并重排，不会有一帧显示旧样式。
- 主题动态值（如 `controlHeight.md`）可在 class 里用任意值插值。`windowSize()` 只留给必须读数值的场景。

依赖声明里本地 Rust crate 用 `path`，外部 nshm 用 `github` + `version`：

```json
"dependencies": {
  "e-zip-native": { "path": "ext/e-zip-native" },
  "shadcn-nsh": { "github": "aningdev/shadcn-nsh", "version": "^0.22.0" }
}
```

升级 `nsh` 时，`ext/` 里 `Cargo.toml` 的 `nsh-*` 依赖版本要跟着 `nsh` 走，否则宿主和扩展可能对不上。声明生成后落在 `.nsh/types/e-zip-native.d.ts`。

## 标题栏与系统控件

`nsh/base` 的 `TitleBar` 的 children 可以是任意视图，里面的按钮保持可点击；它自动在左右两侧为系统控件留出 inset——左侧 macOS 红黄绿按钮、右侧 Windows/Linux 控件，所以标题栏右侧的主题选择器不用额外加 padding。自己的内边距放在内部 View 上，不要替换 `TitleBar` 的 `style` padding。

`titleBar: { style: "hidden" }` 只是隐藏系统标题栏、保留窗口边框；`frame: "none"` 才是完全无边框。隐藏标题栏后，自绘内容仍要自己在系统控件区域留白——边栏顶部留出 `TITLE_BAR_HEIGHT`（来自 `shadcn-nsh/title-bar`，40pt）就是这个原因，否则图标会和红黄绿按钮重叠。

标题栏中间留空、左右放控件时，用一个 `flex: 1` 的 View 撑开中间；标题文字移到边栏头部，标题栏只做控件容器。

## 窗口透明与毛玻璃

只给 `backgroundColor` 加 alpha 只是和窗口背景混色，看不到毛玻璃。要让边栏透出桌面，四件事缺一不可：

1. 窗口透明：`nsh.json` 预设 `transparent`，`<Window>` 也设 `transparent`。`behindWindow` 材质本身不会改变窗口透明度。
2. 边栏挂 `NSVisualEffectView`：`macos={{ backdrop: { material: "sidebar", blending: "behindWindow", state: "followsWindowActiveState" } }}`。Windows 对应 `windows={{ backdrop: { material: "blur" } }}`，需要透明窗口和 Windows 11。
3. 主区单独设不透明背景，否则整窗都透出桌面。
4. 边栏自身背景 alpha 设为 0，让材质主导。任何不透明色都会盖住毛玻璃：alpha 0.85 时几乎看不到透出，0.12 仍偏弱。

颜色格式也有坑：nsh 的 `backgroundColor` 不支持 `alpha()` 产出的 `color-mix()`，也不支持任意 `oklch()`。主题 token 解析后是 `#rrggbbaa`（如 `#ffffffff`），要改写末两位 alpha 才能既跟随主题又半透明，见 `src/components/AppSidebar/index.tsx` 的 `translucent()`。

这些合成效果在**测试代理的合成器截图**里可见，进程内截图回退看不到；判断效果要看真实窗口。

## 组件尺寸与样式

- **ghost 按钮静止时没有边框和背景**，只有悬停才显形。要可见得用 `variant="default"` / `destructive` / `outline`；输入框里的清空、删除用 `destructive`，编辑切换用 `outline`。
- **Input 默认 `size="md"`，Combobox 显式 `size="sm"` 会矮一截**。同一设置区里的字段要统一到默认尺寸，否则看起来不对齐。Combobox 的 input 在 field 边框内，比外层容器矮 2px，所以布局断言要量 `field` 容器而不是内部 input。
- **图标按钮的内联图标**：项目没有 `lucide` 依赖，`shadcn-nsh` 也只导出图标类型不导出具体图标。用 `IconButton` 时把 lucide 的路径写成 `IconNode` 常量内联，不从 `lucide` 导入。
- **绝对定位的按钮要垂直居中**：容器用 `top: 0; bottom: 0` 加 `alignItems: "center"`，别用固定 `top` 值——字段变高后按钮会偏上。
- **布局跳动**：按钮比文字高时，按钮出现会撑高整行让文字上浮。给版本行固定 `height: controlHeight.sm` 并 `alignItems: "center"`。
- **shadcn `Separator` 的几何写在 `style`，断点 class 覆盖不了**：`separatorLook()` 把横/竖的宽高放进 `style`，而 `View` 上 `style` 优先于 `class`，所以 `lg:w-px` 之类的断点类改不动方向。要按断点切换分隔线方向，别用 `Separator` 组件，改用普通 `View` + `bg-border` + `w-full h-px @5xl:w-px @5xl:h-auto` 自绘。

## Combobox 高亮与宽度（shadcn-nsh 0.22.0）

组合框高亮是反复返工的坑，根源是 base 把高亮写死，外部基本改不动：

- **`filterable={false}` 时高亮锁死在第一项**：base 在 query 变化时把高亮（`focus:`）放到第一项（`collection.ts` 的 `current()`：highlight → selected → first），没有 prop 能关掉或改落点。想让高亮跟随匹配项，别指望调 `value` 或 highlight 相关 prop——高亮和 `value`（✓）走的是两套状态，改 `value` 只动 ✓。
- **改高亮外观的 CSS 前缀**：高亮色是 `option.highlightClass` 加的 `focus:bg-...`，选中态是 `selected:bg-...`（打在行宿主自身）。要用后置 `itemClass` 覆盖，前缀必须是 `focus:` / `selected:`；`bg-*` 会被高亮态盖掉，`group-selected:` 对行宿主不生效（它用于行内子孙，如 ✓ 图标）。
- **鼠标 hover 与 base 伪高亮共用 `focus:`**：两者无法用 class 区分，抹掉伪高亮会连真实 hover 高亮一起抹掉。试过 `popupClass="group"` + `group-hover:focus:*` / `group-hover:selected:*` 按鼠标是否在 popup 上切两套高亮，但重开时鼠标常停在 popup 内、`group-hover` 立即生效而 focus 还没落到行上，会出现瞬间无高亮；让 `selected:` 常驻则 hover 时两行同时高亮。两条路都不干净，**不要在这上面继续投入**。
- **可行做法**：接受 base 高亮第一项，反过来让第一项跟着输入变——`itemsForQuery` 在输入纯数字无匹配时把第一项换成该数字（高亮和 ✓ 都落在它上面），命中预设或输入"自动"时恢复"自动"。代码见 `src/components/CodepageButton/index.tsx`。密码列表同理：手动输入的未保存项放到 items 第一行（`src/components/Password/index.tsx`），高亮与 ✓ 就落在它上面。
- **宽度与字号**：Combobox field 的 look 写死 `width: 260 / minWidth: 160`，会撑破窄卡片，要用 `ComboboxContent style={{ width: "100%", minWidth: 0 }}` 覆盖；下拉浮层另用 `minWidth` prop 控制。输入框字号用 `inputStyle={{ fontSize: 12 }}`，`inputClass` 无效。下拉项字号在默认 `ComboboxOption` 里写死为 body 字号，要改只能自己 `renderItem`，且行宿主的高亮 class 加在渲染项外层，自定义行要留出勾选标记位置（绝对定位，别占 flex 宽度）。

## 测试

nsh 的布局回归用 `open(...)` 加载组件、`app.layout("id:...")` 取坐标、`app.texts()` 检查文本。按钮改成图标后文字会消失，状态断言要改由夹具里的文本或 `testID` 承担。平台属性（如 `macos={{ backdrop }}`）在 macOS 之外的测试目标不生效，但布局断言仍可验证尺寸与归属。
