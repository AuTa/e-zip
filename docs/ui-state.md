# UI 状态模型

TSX 侧没有 Context Provider，状态都是模块级 `signal`。组件通过导入 signal 或接收访问器函数共享数据，读取在 JSX 表达式里完成以保持响应式。

## 状态分布

- `ArchiveContents/index.tsx`：`files`（已加入的压缩包）、`expanded`（Accordion 展开项）、`unzipedPaths`、`recentlyUnzipedPath`、`dropActive`。`nextId` 给每个包分配稳定 id。
- `Config/index.tsx`：`config`，保存完整的 `AppConfigDto`。
- `Password/index.tsx`：`passwordInput`，当前输入的密码，同时供列目录和解压读取。
- `AppSidebar/index.tsx`：`sidebarOpen`。

`UnzipControl` 通过 `files: () => FileStore[]` 访问器接收文件列表，而不是构造时快照，这样新拖入的包会立即出现在按钮所用的数据里。

## FileStore 是 UI 包装

`FileStore`（`src/model.ts:23`）由 `ArchiveContentsDto` 加上 UI 字段组成：`id`、包装后的 `contents: FileTree`、`count`、`unzippingFile`、`unzipStatus`。DTO 不直接渲染。`fileTreeFromDto` 会建一个 `type: "none"` 的虚拟根节点。

计数由 `countTree` 从树重算：`dir` 和 `file` 各是一对 `[已解压, 总数]`。`hasRootDir` 为 false 时根节点也算一个目录。`isUnzipCompleted` 判断是否至少有一个条目已解压，且两类计数都相等。

## 不可变更新与展开状态

`patchFile` 只替换 `files` 数组中 id 匹配的那一项，让读取 `item()` 的视图重绘。`markUnzipped` 沿路径复制节点，返回新树和刚标记的名字，原树不被修改。

这样做的关键原因是保持 Accordion 的展开状态：

- 外层用 `item-${id}` 作为 `AccordionItem` 的 value，不用可能变化的 path。
- 内层文件树用 `nodePath` 作为 `Each` 的 key。
- 树节点对象因不可变更新被替换时，key 不变，组件被复用，用户展开的目录不会合上。

如果改用换 key 触发重绘，展开状态会丢。`ArchiveContents.test.tsx` 专门覆盖这一点：展开目录后连续触发 Running / Ok / Completed，断言文件节点仍可见且不重复。

## 解压状态如何呈现

`handleUnzipedFile` 把原生事件翻译成三条视觉线索：

- `Running`：`unzipStatus = "Running"`，标题行的刷新按钮换成 Loading 按钮，删除按钮禁用。
- `Ok(path)`：把路径按分隔符拆开后调用 `markUnzipped`，重算计数，`unzippingFile` 记下最后一段名字。节点颜色优先级是解压中（蓝）> 已解压完成（紫）> 普通（ink）。
- `Completed`：`unzipStatus = "Completed"`；若 `isUnzipCompleted` 成立，把整组路径写入 `unzipedPaths` 和 `recentlyUnzipedPath`，供删除按钮使用。事件携带的 `destinations`（本次落地的顶层路径）同时经 `appendUnzipHistory` 即时追加到 `unzipHistory`，让历史视图不必重启就可见。

## 路径与编码约定

`utils.ts` 里的 `norm()` 用 `normalize("NFC")`。`markUnzipped` 匹配节点名和 `isNodeUnzipping` 比较文件名时都先归一化，因为 macOS 文件系统可能返回 NFD 形式的路径。

拖放事件给的是 URI，`fileUrlToPath` 去掉 `file:`、fragment、query、`//` 前缀，以及 Windows 盘符前多出的 `/`。`addPaths` 按 path 去重后再加入列表。
