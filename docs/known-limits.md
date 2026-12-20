# 已知边界与未完成项

这里记录代码里已经写明但尚未生效或尚未覆盖的部分。

## 已实现但未启用

`unzip.rs:236` 的 `water_actual_dir` 完整实现了把解压后文件的 mtime / atime / ctime 恢复到包内记录的时间，但调用处被注释掉了（`unzip.rs:215`）。`FILES_MODIFIED` LRU 缓存目前只写入不读取，就是为这个功能准备的。因此解压出来的文件时间是文件系统当前时间。

## 代码中的 TODO

- `TempTargetDir::new` 尚未支持相对于压缩文件的目标路径。
- 解压密码错误没有专门处理：首次失败后只是遍历配置里的密码列表继续试，没有区分错误类型。
- `sevenz_extract` 里 `spawn()` 使用 `expect("7z extract failed")`，启动失败会 panic。
- 列目录的代码页自动重试会按枚举顺序一路试完，没有让用户确认。

## 设计上的边界

`SEVENZ_COMMAND` 在首次访问时确定命令名。运行中安装 7z 后需要走 `check7zVersion` 或下载流程刷新缓存；`ensure_7z_command()` 是为"首次列目录早于版本检查"加的保险，不是持续探测。

进度依赖文件系统事件，debounce 为 1 秒。完成判定同时要求子进程退出和收集数达到 `7z t` 给出的期望值，以此兜住事件不齐的情况。

7z 版本检查与下载依赖 GitHub API；API 不可用时 `check7zVersion` 返回 `latestError`，UI 显示红字且不提供 Download/Update，本地已安装的 7z 仍可正常列目录与解压。

多个压缩包在一个线程里顺序解压，不并行。删除优先进回收站，`fs::remove_file` 只在回收站失败时回退。
