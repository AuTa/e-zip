# UI 状态模型

TSX 侧没有 Context Provider，状态都是 `signal`。原则是**尽量把 signal 下沉到组件**：只有必须跨组件共享的数据源和原生回调的分发点才放模块级 store，其余 UI 状态（拖放高亮、Collapsible 与 Tree 的展开态）和派生统计都留在组件内。组件通过导入 signal 或接收访问器函数共享数据，读取在 JSX 表达式里完成以保持响应式。

## 状态分布

- `src/store.ts`：只放跨组件共享的数据源与事件分发点——`archives`（列目录时确定的不变内容）、`archiveStates`（解压状态）、`unzipTicks`（原生回调的原始落盘事件流）、`unzipedPaths`、`recentlyUnzipedPath`、`unzipHistory`、`currentView`、`clock`。`nextId` 给每个包分配稳定 id。派生计数和纯 UI 状态都不在 store 里：所有计数都由 `ArchiveContents` / `UnzipSetting` 从 `archives()` 和 `unzipTicks()` 派生，拖放高亮是 `ArchiveContents` 的组件内 signal，每个包的 Collapsible 与文件树展开态留在各自的 `ArchiveItem` 内。
- `Config/index.tsx`：`config`，保存完整的 `AppConfigDto`。
- `Password/index.tsx`：`passwordInput`，当前输入的密码，同时供列目录和解压读取。
- `AppSidebar/index.tsx`：`sidebarOpen`。

`UnzipControl` 通过 `archives: () => ArchiveStore[]` 访问器接收文件列表，而不是构造时快照，这样新拖入的包会立即出现在按钮所用的数据里。

## 状态按变与不变拆分

`ArchiveStore`（`src/model.ts`）只放列目录时确定的不变内容：`id`、`path`、`password`、`codepage`、`multiVolume`、`hasRootDir`、包装后的 `contents: ArchiveTree`。DTO 不直接渲染。`archiveTreeFromDto` 会建一个 `type: "none"` 的虚拟根节点。解压期间 `archives` 不再被改写——落盘进度只进 `unzipTicks`，头部计数从它派生，文件树本身保持列目录时的静态结构。

解压过程中频繁变动的包生命周期状态拆成 `archiveStates: Record<number, UnzipState>`（`unzipStatus`、`unzipError`、`unzipStartedAt`、`unzipFinishedAt`），按 id 索引，视图用 `stateOf(id)` 读取，缺省时返回新对象、不写回 signal。文件落盘是另一类状态，只进 `unzipTicks`，不写这里。

## 计数链路：全部从 tick 派生

store 里只有一个原始事件流 `unzipTicks: signal<UnzipTick[]>`——原生回调只有一个入口，必须有这个分发点，但它**只记录事件、不做统计**。各组件订阅它派生自己需要的统计，互不依赖、也不共享计数 signal。**派生 computed 必须写在组件函数体内**：nsh 的响应式绑定在构造时建立，放到模块级工厂里会失效。

- **Contents 区域**（右栏每个包的 `📁done/total`、`📄done/total`）由 `ArchiveItem` 派生：一个 `effect` 订阅 `unzipTicks()` 与 `archive()`，一次遍历同时算出 `done` 计数和 `donePaths` 映射，再用 `batch` 原子写入两个组件内 signal；`countTotal` 给总数，`isUnzipCompleted` 决定标题颜色。文件树把 `archive().contents` 经 `toTreeItems` 转成静态 `TreeItem[]` 交给 shadcn-nsh `Tree`，`renderItem` 用 `donePaths().has(归一化 id)` 给已落盘的文件 `detail` 打 `✓`（目录不打），空树时放一个 `EMPTY_TREE_ITEM` 占位行。
- **解压概览**（中栏的全局文件数/已解压数）由 `UnzipSetting` 自己派生：总数从 `archives()` 各树算，已解压数是对 `unzipTicks()` 的 computed，按 `archivePath|路径` 去重（文件夹不计、重复事件不重复计数）。

`UnzipTick` 是 `{ archivePath, path, isDir }`，由 `handleUnzipedFile` 的 `file` 分支写入。`isDir` 来自 Rust 的 `CreateKind`，让文件/文件夹分开统计。`normalizeTickPath` 兼容反斜杠分隔、按 `/` 归一化并按 NFC 比较，`tickBelongsTo` 让分卷包的任一卷路径都能对上同一包。

`unzipTicks` 的生命周期跟着包走：`removeArchive` 和 `refreshArchive` 会按 `archivePath`（含分卷的全部卷路径）清掉该包对应的 tick，只保留其他包的事件。否则旧事件会残留到换入的新包上，让概览"已解压"沿用上次数字、进度条超过 100%。

曾试过用 `seen` 游标做增量派生，但实测会让进度条在真实运行中失效，已回退为直接对 `unzipTicks()` 派生。别再引入游标或把 computed 挪出组件函数体。

曾让递归文件树的每个节点从共享的 `donePaths()` computed Set 查高亮：每次 tick 生成新 Set 会使整棵树失效，nsh 的细粒度失效被破坏，真实大包下单次 tick 触发数千次节点重算。现在文件树改为虚拟化 shadcn-nsh `Tree`，每个包的完成集合由该包自己的 `effect` + `batch` 派生，每行只做一次 `Map.has()`，不再有整树重算的依赖链。

`CountPair` 是 `{ dir: number; file: number }`，定义在 `utils.ts`，只有两个数字。`hasRootDir` 为 false 时根节点算一个目录。`isUnzipCompleted(total, done)` 判断是否至少有一个条目已解压，且两类计数都相等。

这条边界源于一次排查：`ArchiveStore` 的深层嵌套曾让原生回调触发的计数更新在裸 `Text` 上不刷新（日志确认绑定已重跑、值正确）。把计数改成"由各自区域从事件流派生"后，两边都不再穿透对方的深层对象，也不再依赖回写文件树。

## 不可变更新与展开状态

`patchArchive` 只替换 `archives` 数组中 id 匹配的那一项，让读取 `item()` 的视图重绘；现在只在更换密码、刷新列目录这类真正改变不变内容时调用，落盘事件不再走它。文件树本身始终保持列目录时的结构，不随 tick 改写。

展开状态靠稳定的 id 保持：

- 每个包用独立的 `<Collapsible defaultOpen>`（配 `chevron="down"` 保持原来的箭头外观），自己管展开态，新包天然展开；`ArchiveContents` 不再需要 `expanded` signal 和新包自动展开的 `effect`。
- 内层文件树用 shadcn-nsh `Tree`：`toTreeItems` 用 `normalizeTickPath(nodePath(...))` 生成每个 `TreeItem` 的 id（与 `donePaths` 的归一化 key 对齐，macOS NFD 文件名也能打勾），展开态存在 `ArchiveItem` 的 `treeExpanded` signal 里，解压状态变化不会重建它。
- 外层 `<Each of={archives()} key={(item) => item.id}>` 的 key 只跟 id 走，状态更新时复用行，保住 Collapsible 与 Tree 的展开态。

`ArchiveContents.test.tsx` 覆盖这一点：展开目录后连续触发 Running / Ok / Completed，断言文件节点仍可见且不重复。

## 解压状态如何呈现

`handleUnzipedFile` 先按 `event.type` 把原生事件分成两条路径，包状态写进 `archiveStates`，落盘事实写进 `unzipTicks`，互不回写：

- `archive` / `Running`：`unzipStatus = "Running"`，标题行的刷新按钮换成 Loading 按钮，删除按钮禁用。
- `archive` / `Testing`：`unzipStatus = "Testing"`，界面显示"校验中"，不重置计时。
- `file`：只把 `{ archivePath, path, isDir }` 追加到 `unzipTicks`。文件树结构不动，已落盘文件由 `ArchiveItem` 的 `donePaths` 派生出 `✓`；计数、当前文件都由 `ArchiveContents` / `UnzipSetting` 各自从 ticks 派生。首个文件落盘后 `unzipStatus` 仍是 `Testing`，`runningLabel` 靠 ticks 派生的当前文件把标签切成"解压中"——阶段变化不写回包状态。
- `archive` / `Failed` / `Cancelled`：`unzipStatus` 记为终态并冻结计时，中栏展示错误文本。
- `archive` / `Completed`：`unzipStatus = "Completed"`；若 `isUnzipCompleted(countTotal, countDoneTicks)` 成立，把整组路径写入 `unzipedPaths` 和 `recentlyUnzipedPath`，供删除按钮使用。事件携带的 `destinations`（本次落地的顶层路径）同时经 `appendUnzipHistory` 即时追加到 `unzipHistory`，让历史视图不必重启就可见。

`removeArchive` 删除包时清掉 `archiveStates` 里同 id 的条目并重算概览，避免 id 复用时读到旧状态。

## 路径与编码约定

`utils.ts` 里的 `norm()` 用 `normalize("NFC")`。`normalizeTickPath` 把落盘路径按 `/` 或 `\` 拆开、去空段、归一化后拼回，`nodeTickPath` 算节点路径时同样归一化；`isNodeUnzipping` 比较文件名时也先归一化。macOS 文件系统可能返回 NFD 形式的路径，归一化保证两边对得上。

拖放事件给的是 URI，`fileUrlToPath` 去掉 `file:`、fragment、query、`//` 前缀，以及 Windows 盘符前多出的 `/`。`addPaths` 按 path 去重后再加入列表。
