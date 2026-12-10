# Design

## Context

用不带 cwd 的 Codex app-server config/read 读取宿主根和分支前缀；带 cwd 会混入仓库覆盖，而原生 CLI 工作树根查找排除项目配置。CLI 没有独立的无交互工作树增删接口；已验证 CLI 只识别四位十六进制槽位下的两层原生路径，未验证 Desktop UI 的扫描与前缀优先级。

## Goals / Non-Goals

在同一个宿主根中共存，可靠路由和清理本插件明确创建的检出；不接管 Desktop 工作树、不修改共享技能、npm/CLI/MCP 契约、不自动迁移手动移动的工作树。

## Decisions

- 使用 Codex 根下独立非原生形状的仓库作用域；Git worktree 私有管理目录保存归属绑定，不另设注册表，也不提交用户本机路径。分支、路径以及 Git worktree 记录必须同时匹配；移动、改名或无标记的检出不接管。已有检出保留创建时位置；新建读最新 Codex 设置。
- 父清单使用已提交的精确完整分支列匹配；Slug 从绑定取，不猜分隔符。所有落地 trailer 按字面比较，反向检查限定本 feature 创建后的 first-parent 历史。
- 配置失败、同名、脏检出或冲突停止并提供诊断。squash 与测试 merge 不覆盖忽略文件；重建或删除时也拒绝忽略文件和 Git 索引隐藏的本地路径，不用强删回退。
- 交付自动清理要求 gh/glab 明确绑定同一 origin 推拉项目，回查目标默认分支、完整 head 和合并 SHA；不以用户口头状态或任意同名 PR 代替。只向 Codex staging 附加宿主逻辑。

## Risks

工作树部分创建/提交后中断：保留已创建检出、重新读 Git 和清单，禁止猜测归属；squash 与清单回写分步，按精确 trailer 与落地 tip 续跑。未知远端状态不自动重复创建 PR 或清理。
