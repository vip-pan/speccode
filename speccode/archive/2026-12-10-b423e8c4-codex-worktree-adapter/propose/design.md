# Codex worktree adapter — Design

## Context

当前 Codex manifest 指向共享 skills。项目独立的编号规则与 worktree_dir 仍为其他宿主服务；方案必须显式选择 Codex 发行物，而不是从 cwd、分支名、环境变量或 MCP 客户端猜宿主。

## Goals

- 提供可安装的 Codex 专用快照，从唯一真源生成共享内容和伴生文件。
- 读取 Codex 有效 Home、工作树根和分支前缀，输出后续编排所需的值。

## Non-Goals

不改变任何共享 skills 的行为。生成的预览产物暂时停用创建、收尾、状态、测试与重置，避免退回共享编号规则或误判 Codex 目录归属；不管理归属、同名冲突、目录分配与清理。这些属于第二个子变更。也不在安装阶段自动修改用户 Codex 配置。

## Decisions

1. 生成新的 marketplace 目录，内含独立 plugin 根，供用户显式安装。保留仓库 manifest 的相对 skills 路径；禁止覆盖已有生成目标。不要在共享 lib 或 CLI/MCP 加宿主判断。
2. 通过 Codex 本地 stdio app-server 读取原生配置。用 initialize 返回的 Codex Home 和 config/read 返回的 desktop 设置，复用 Codex 自己的配置解析，不手写 TOML 或引入第三方解析器。只将工作树根和分支前缀用于结果；不输出原始配置或子进程错误原文。该请求不改配置或 Git，但 Codex app-server 本身可能初始化运行时数据库等文件。
3. worktree root 按 Codex 规则解析：不配置时为 Codex Home 下的 worktrees，非空覆盖必须为宿主绝对路径。分支名用宿主前缀拼接 slug 与类型后缀，并用 git check-ref-format --branch 验证；不会读取 speccode 的 worktree_dir。

## Risks

- Desktop 配置随 Codex 版本变化：测试标准 stdio 协议，遇到不支持的值显式报错；隔离安装冒烟不替代 Desktop UI 实测。
- Codex 根下可能已有非 speccode 工作树：此阶段只输出根，绝不将路径范围当作归属或清理凭据。

## Global Constraints

- Node >= 24；纯 ESM；零第三方依赖。
- 不修改共享 skills、引擎 CLI/MCP 契约和非 Codex 安装。
- 读取和命名不得创建、删除或改变 Git 分支与工作树。
