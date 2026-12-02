# hook-event-integration Delta: remove-state-memory

## MODIFIED Requirements

### Requirement: 事件载荷

hook 进程 SHALL 经 stdin 收到单行 JSON,至少含 `event`、`timestamp`(ISO 8601 UTC)、`repo_root`、`cwd`、`command` 五个字段,并按事件可得性含 `feature_branch`、`worktree_branch`、`pr_number`、`task`、`worktree_branches`、`test_branch`、`source`、`result`。分工:引擎 MUST 只补 envelope 四字段(`event`/`timestamp`/`repo_root`/`cwd`);`command` 与事件上下文字段 MUST 由调用方(命令层)在 payload 片段中传入。run-hook 的 stdin 读取 MUST 容忍空输入(视为 `{}`),不阻塞等待。

#### Scenario: 载荷为单行 JSON
- **WHEN** 任一 hook 被触发
- **THEN** 其 stdin MUST 为恰好一行的合法 JSON,含 event/timestamp/repo_root/cwd/command 五字段

#### Scenario: 按可得性附带上下文字段
- **WHEN** onFeatureFinished 触发且 PR 已创建,或 onWorktreeFinished 触发
- **THEN** 前者载荷 MUST 含 feature_branch、pr_number;后者载荷 MUST 含 feature_branch、worktree_branch(子变更不建 PR,没有 pr_number)

#### Scenario: 测试事件附带测试上下文
- **WHEN** `onTestMerged` 触发
- **THEN** 载荷 MUST 含 feature_branch、worktree_branches(数组)、test_branch;`onTested` 触发时载荷 MUST 含 feature_branch、test_branch、source(`local` / `ci` / `manual`)、result(`pass` / `fail`)

#### Scenario: 空 stdin 片段容忍
- **WHEN** 命令层未向 run-hook 的 stdin 写入任何内容
- **THEN** run-hook MUST 以空对象 `{}` 为片段继续执行,不阻塞、不报错

### Requirement: run-hook verb 与调用节点

引擎 SHALL 暴露 `run-hook --event <name>` verb(事件载荷片段经 stdin 传入,引擎补齐 envelope 字段);事件枚举 SHALL 为固定的 16 个:原 14 个加 `onTestMerged`、`onTested`。各命令 MUST 在对应生命周期节点调用:exploring→onExplored、creating-feature→onFeatureCreated、creating-worktree→onWorktreeCreated、proposing→onProposed、brainstorming→onBrainstormed、writing-plans→onPlanned、applying 每条 tasks.md 条目完成→onTaskCompleted、SDD/executing-plans 每个 task 完成→onTaskCompleted、requesting-code-review→onCodeReviewRequested、receiving-code-review→onCodeReviewCompleted、finishing-worktree→onWorktreeFinished、finishing-feature→onFeatureFinished(及 onPrOpened)、syncing→onSynced、archiving→onArchived、testing→onTestMerged(合入完成)与 onTested(每个测试来源出结果)。

#### Scenario: 命令在节点触发对应事件
- **WHEN** creating-feature 成功创建功能分支与清单
- **THEN** 命令 MUST 以 event=onFeatureCreated 调用 run-hook

#### Scenario: PR 创建后触发 onPrOpened
- **WHEN** finishing-feature 成功创建 PR
- **THEN** 命令 MUST 以 event=onPrOpened、载荷含 pr_number 调用 run-hook

#### Scenario: SDD 每个 task 完成触发 onTaskCompleted
- **WHEN** subagent-driven-development 或 executing-plans 中一个 task 完成
- **THEN** 命令 MUST 以 event=onTaskCompleted、载荷含 task 编号调用 run-hook

#### Scenario: applying 每条完成触发 onTaskCompleted
- **WHEN** applying 完成并勾选 tasks.md 的一条条目
- **THEN** 命令 MUST 以 event=onTaskCompleted、载荷含条目序号调用 run-hook

#### Scenario: testing 合入后触发 onTestMerged
- **WHEN** testing 把所选子变更全部真实合并进测试分支
- **THEN** 命令 MUST 以 event=onTestMerged、载荷含 feature_branch、worktree_branches、test_branch 调用 run-hook

#### Scenario: 测试出结果触发 onTested
- **WHEN** testing 的某个测试来源(本地 / CI / 人工)得到结果
- **THEN** 命令 MUST 以 event=onTested、载荷含 test_branch、source、result 调用 run-hook
