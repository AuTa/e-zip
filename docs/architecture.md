# 架构总览

e-zip 的业务逻辑在 Rust，TSX 只负责界面状态。跨界入口只有一个：`e-zip-native` 导出的 `EZip` module。Rust 侧完成 7z 调用、文件树构建、配置读写和解压落地，TSX 侧把返回的 DTO 包装成可渲染的 `ArchiveStore`，并用纯函数维护交互状态。

## 从 Tauri + SolidJS 迁移到 NSH

项目原先是 Tauri 命令加 SolidJS store 的结构。当前代码里的注释保留了原实现的位置，迁移替换的是宿主和响应式实现，没有重写业务规则。主要对应关系：

| 原实现 | 现在 |
| --- | --- |
| `invoke("...")` | `EZip` 上的 async 方法 |
| `emit` / `listen` | module 方法的 `Callback<T>` 参数 |
| Specta `Type` DTO | `JsObject` DTO，属性 camelCase |
| `dialog.open({ directory: true })` | `pick_paths(OpenDialog::folders())` |
| Solid Context Provider | 模块级 `signal` |
| `createStore` + `produce` 就地更新 | signal + 不可变 `patchArchive` |
| `createMediaQuery` | Tailwind 断点 / 容器查询 class（早期用 `windowSize()`，现已弃用，见 `nsh-base.md`） |

`lib.rs:178` 的注释集中记录了这个映射。`emit`/`listen` 换成回调后，订阅的生命周期由原生侧管理，UI 不再需要手动取消监听。

## 分层

- `ext/e-zip-native/src/lib.rs`：DTO 定义、`EZip` module，以及 nshm 的样例导出（`Badge`、`Format`、`Counter`）。业务入口是 `EZip`。
- `ext/e-zip-native/src/sevenz/`：7z 命令行封装、文件树、分卷规则、错误类型和回收站删除。
- `ext/e-zip-native/src/config.rs`：`config.toml` 的数据模型与 `AppConfigDto` 转换。
- `src/model.ts`、`src/utils.ts`：UI 侧类型与纯函数。DTO 在这里包装成 `ArchiveTree` / `ArchiveStore`。
- `src/store.ts`：只放跨组件共享的数据源（archives、archiveStates、unzipedPaths、recentlyUnzipedPath、unzipHistory、currentView、clock）和原生回调的唯一分发点 unzipTicks（原始落盘事件，不做统计）。原则是把 signal 尽量下沉到组件：概览计数由 UnzipSetting 派生，单包计数和完成判定由 ArchiveContents 从 archives 与事件流派生，文件树保持列目录时的不变内容、不做节点高亮，拖放高亮和各包的 Collapsible/Tree 展开态是组件内 signal。
- `src/components/`：组件和用户交互。配置类 signal（`appConfig`、`passwordInput`）仍在组件模块；解压状态从 `store.ts` 导入。

`Badge`、`Format`、`Counter` 是模板留下的示例导出，与解压业务无关；真正被应用调用的是 `EZip`。

## DTO 边界

所有跨语言数据都定义在 `ext/e-zip-native/src/lib.rs` 的 DTO 区，用 `#[derive(JsObject)]` 生成到 `.nsh/types/e-zip-native.d.ts`。带 `#[prop(tag = "...")]` 的枚举在 TS 侧成为可辨识联合：UI 用 `event.result.status`（`"ok"` / `"error"`）和 `event.type`（`"archive"` / `"file"`）分支，包状态再按 `event.status.type`（`"running"` / `"testing"` / `"failed"` / `"cancelled"` / `"completed"`）细分，而不是解析字符串或异常。解压事件在 DTO 边界就分成包生命周期与文件落盘两类，但共用一条通道以保住顺序。`Completed { destinations }` 把本次落地的路径交给 TSX 即时刷新历史，见 `docs/history.md`。

`EZip` 的方法都是 `async fn`。除了长任务本身需要异步，配置读写与历史读写也这么做：`init_config` / `update_config` / `load_history` / `open_path` 的注释说明，同步 module 调用构造 JS 对象时没有响应式运行时。

## 线程与事件

列目录、配置读写、删除在 async 方法里直接完成，结果通过 `Callback` 回传。解压耗时较长，放在独立 Rust 线程顺序处理；线程通过 `mpsc` 发送 `(archive_path, UnzipEvent)`，`UnzipEvent` 分为 `Archive(UnzipedArchiveStatus)` 与 `File(UnzipedFile)`，async 循环每 16ms 轮询一次通道并调用 `Callback`（`lib.rs` 的 `unzip_archives`）。因此 TSX 看到的解压进度是逐条事件，而不是一个阻塞调用。两类状态共用一条通道，顺序保证由通道提供：首个 `File` 事件才让界面离开校验阶段，`Archive(Completed)` 到达时据此核对是否全部落盘。

Rust 侧不持有 UI 状态。`archives_have_root_dir` 和 `FILES_MODIFIED` 是进程级缓存，供列目录和解压两个阶段共享，不参与界面渲染。
