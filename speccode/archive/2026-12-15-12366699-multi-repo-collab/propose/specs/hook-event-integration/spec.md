# Delta: hook-event-integration

## MODIFIED Requirements

### Requirement: 事件载荷

hook 进程 SHALL 经 stdin 收到单行 JSON,至少含 `event`、`timestamp`(ISO 8601 UTC)、`repo_root`、`cwd`、`command` 五个字段,并按事件可得性含 `feature_branch`、`worktree_branch`、`feature_id`、`pr_number`、`task`、`worktree_branches`、`test_branch`、`source`、`result`。分工:引擎 MUST 补齐 envelope 四字段(`event`/`timestamp`/`repo_root`/`cwd`),并自动派生可选 `feature_id`(8 位小写十六进制):当调用方在 payload 片段中显式传入合法的 8 位小写十六进制 `feature_id` 时保留该值,否则依次从 `feature_branch`、`worktree_branch` 解析(同时支持标准编号分支 `<type>/<8-hex>-<title>` / `worktree/<8-hex>-<title>` 与 Codex 编号分支 `<prefix><8-hex>-<slug>-(feature|bugfix|refactor|chore|dev)` 的默认、空前缀及含 `/` 多段前缀形态);两者均不可提取合法 8 位小写十六进制编号时(如 `onExplored` 或旧式无编号分支),MUST 省略 `feature_id` 字段(不输出 `null` 或空串)。`command` 与其余事件上下文字段 MUST 由调用方(命令层)在 payload 片段中传入。run-hook 的 stdin 读取 MUST 容忍空输入(视为 `{}`),不阻塞等待。

文档流与代码审查命令(applying / archiving / brainstorming / executing-plans / proposing / subagent-driven-development / syncing / writing-plans / requesting-code-review / receiving-code-review)载荷里的占位符 `<F>` / `<W>` MUST 在各自正文里定义——均为当前分支(`git rev-parse --abbrev-ref HEAD`),MUST NOT 留下未定义的占位符。

#### Scenario: 载荷为单行 JSON
- **WHEN** 任一 hook 被触发
- **THEN** 其 stdin MUST 为恰好一行的合法 JSON,含 event/timestamp/repo_root/cwd/command 五字段

#### Scenario: 按可得性附带上下文字段
- **WHEN** onFeatureFinished 触发且 PR 已创建,或 onWorktreeFinished 触发
- **THEN** 前者载荷 MUST 含 feature_branch、pr_number;后者载荷 MUST 含 feature_branch、worktree_branch(子变更不建 PR,没有 pr_number)

#### Scenario: 编号分支自动透出 feature_id
- **WHEN** 载荷片段含标准编号分支(如 `feature_branch: "feature/a1b2c3d4-checkout"` 或 `worktree_branch: "worktree/a1b2c3d4-cart"`)或 Codex 编号分支(如 `codex/a1b2c3d4-checkout-feature`、`team/a1b2c3d4-cart-dev`、`a1b2c3d4-checkout-feature`)
- **THEN** `buildHookPayload` 生成的载荷 MUST 包含 `"feature_id": "a1b2c3d4"`;当仅存在旧式无编号分支(如 `feature/x`)或无分支字段(如 `onExplored`)时,载荷 MUST 省略 `feature_id` 字段

#### Scenario: 显式传入合法 feature_id 优先保留、非法值忽略
- **WHEN** 调用方片段显式传入合法 8 位小写十六进制 `feature_id`(如 Codex 非 `/` 自定义前缀分支),或传入非法 `feature_id`(如 `"BAD"`)
- **THEN** 合法值 MUST 原样保留;非法值 MUST 不被直接透出,改为尝试从分支名派生(仍不可派生时省略 `feature_id`)

#### Scenario: 测试事件附带测试上下文
- **WHEN** `onTestMerged` 触发
- **THEN** 载荷 MUST 含 feature_branch、worktree_branches(数组)、test_branch;`onTested` 触发时载荷 MUST 含 feature_branch、test_branch、source(`local` / `ci` / `manual`)、result(`pass` / `fail`)

#### Scenario: 空 stdin 片段容忍
- **WHEN** 命令层未向 run-hook 的 stdin 写入任何内容
- **THEN** run-hook MUST 以空对象 `{}` 为片段继续执行,不阻塞、不报错
