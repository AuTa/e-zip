# nsh base 使用中的坑

记录项目从 Tauri + SolidJS 迁到 NSH 后踩过的 nsh 平台行为与工具链边界。构建与命令见根目录 `README.md`；这里只记容易误判的部分。

## 热更新与重启

TSX 改动走 hot reload，但**窗口属性和 Rust 改动不会随热更新生效**：

- 改 `nsh.json` 或 `<Window>` 的 `transparent` / `titleBar` / `frame` 属于启动状态，必须完全退出再 `nsh run`，否则会以为配置没生效。
- 改 `ext/` 里的 Rust 后，`nsh dev` 要重启才重新加载 native 宿主；hot reload 不会重载它。
- 涉及 nsh API 时，先读 `https://nsh.dev/llms.txt` 定位 `.md` 页面，再查具体 API；本地组件源码从 `nsh.lock` 的 `dir` 定位 nshm 安装目录，别从 `~` 递归搜。

TSX 侧没有 `isDebug` / `isDev` API（只有 `debug(...)` 输出到控制台）。要模拟 debug 分支，用 Rust 的 `cfg!(debug_assertions)`，再由 DTO 把状态传给 UI。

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

## Combobox 高亮与宽度（shadcn-nsh 0.22.0）

组合框高亮是反复返工的坑，根源是 base 把高亮写死，外部基本改不动：

- **`filterable={false}` 时高亮锁死在第一项**：base 在 query 变化时把高亮（`focus:`）放到第一项（`collection.ts` 的 `current()`：highlight → selected → first），没有 prop 能关掉或改落点。想让高亮跟随匹配项，别指望调 `value` 或 highlight 相关 prop——高亮和 `value`（✓）走的是两套状态，改 `value` 只动 ✓。
- **改高亮外观的 CSS 前缀**：高亮色是 `option.highlightClass` 加的 `focus:bg-...`，选中态是 `selected:bg-...`（打在行宿主自身）。要用后置 `itemClass` 覆盖，前缀必须是 `focus:` / `selected:`；`bg-*` 会被高亮态盖掉，`group-selected:` 对行宿主不生效（它用于行内子孙，如 ✓ 图标）。
- **鼠标 hover 与 base 伪高亮共用 `focus:`**：两者无法用 class 区分，抹掉伪高亮会连真实 hover 高亮一起抹掉。试过 `popupClass="group"` + `group-hover:focus:*` / `group-hover:selected:*` 按鼠标是否在 popup 上切两套高亮，但重开时鼠标常停在 popup 内、`group-hover` 立即生效而 focus 还没落到行上，会出现瞬间无高亮；让 `selected:` 常驻则 hover 时两行同时高亮。两条路都不干净，**不要在这上面继续投入**。
- **可行做法**：接受 base 高亮第一项，反过来让第一项跟着输入变——`itemsForQuery` 在输入纯数字无匹配时把第一项换成该数字（高亮和 ✓ 都落在它上面），命中预设或输入"自动"时恢复"自动"。代码见 `src/components/CodepageButton/index.tsx`。密码列表同理：手动输入的未保存项放到 items 第一行（`src/components/Password/index.tsx`），高亮与 ✓ 就落在它上面。
- **宽度与字号**：Combobox field 的 look 写死 `width: 260 / minWidth: 160`，会撑破窄卡片，要用 `ComboboxContent style={{ width: "100%", minWidth: 0 }}` 覆盖；下拉浮层另用 `minWidth` prop 控制。输入框字号用 `inputStyle={{ fontSize: 12 }}`，`inputClass` 无效。下拉项字号在默认 `ComboboxOption` 里写死为 body 字号，要改只能自己 `renderItem`，且行宿主的高亮 class 加在渲染项外层，自定义行要留出勾选标记位置（绝对定位，别占 flex 宽度）。

## 测试

nsh 的布局回归用 `open(...)` 加载组件、`app.layout("id:...")` 取坐标、`app.texts()` 检查文本。按钮改成图标后文字会消失，状态断言要改由夹具里的文本或 `testID` 承担。平台属性（如 `macos={{ backdrop }}`）在 macOS 之外的测试目标不生效，但布局断言仍可验证尺寸与归属。
