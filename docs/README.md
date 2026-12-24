# 设计文档

这里记录 e-zip 的设计决策和已知边界，不是使用说明。构建与命令见根目录 `README.md`。

- [architecture.md](architecture.md) — 分层、DTO 边界、线程模型，以及从 Tauri + SolidJS 迁移到 NSH 的对应关系。
- [archive-pipeline.md](archive-pipeline.md) — 7z 命令探测与版本检查/下载、列目录的密码/代码页重试、分卷、文件树、解压进度与落盘。
- [ui-state.md](ui-state.md) — 模块级 signal、`ArchiveStore` 不变内容与计数/状态的拆分、不可变更新与 Collapsible/Tree 展开状态的保持。
- [config-and-theme.md](config-and-theme.md) — `config.toml` / Storage 的分工，界面设置单一来源，以及 theme 与 colorScheme 两个正交维度。
- [history.md](history.md) — 最近解压历史的落库、读取、即时刷新与侧栏历史视图。
- [nsh-base.md](nsh-base.md) — nsh 平台行为的坑：热更新与重启、`nsh.json`、标题栏与系统控件、透明毛玻璃、组件尺寸与测试。
- [testing.md](testing.md) — 纯函数单测、布局回归和 fixture 注入的分工。
- [known-limits.md](known-limits.md) — 已实现但未启用的逻辑、代码 TODO 和设计边界。
- [improvement-plan.md](improvement-plan.md) — 功能现状盘点与优化优先级（P0 正确性与可控性 / P1 体验 / P2 扩张定位）。讨论优化或新功能时先读。
