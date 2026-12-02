# hook-event-integration Delta: lite-engine-docs

## MODIFIED Requirements

### Requirement: 事件名固定枚举

引擎 SHALL 定义固定事件枚举(16 个):`{onExplored, onFeatureCreated, onWorktreeCreated, onProposed, onBrainstormed, onPlanned, onTaskCompleted, onCodeReviewRequested, onCodeReviewCompleted, onWorktreeFinished, onFeatureFinished, onPrOpened, onSynced, onArchived, onTestMerged, onTested}`。调用未配置的事件 MUST 为成功 no-op;调用枚举外事件名 MUST 返回成功并带 `warning` 字段(防拼写错误静默失效)。

#### Scenario: 未配置事件 no-op
- **WHEN** 触发枚举内事件但 config.hooks 未配置该事件
- **THEN** 结果 MUST 为 `{ran: false, ok: true}`,无任何进程被启动

#### Scenario: 枚举外事件名警告
- **WHEN** 以 `onFeatureCreatedd`(拼写错误)调用 run-hook
- **THEN** 结果 MUST 为成功且含 `warning` 字段提示该事件名不在枚举中


### Requirement: 事件载荷

hook 进程 SHALL 经 stdin 收到单行 JSON,至少含 `event`、`timestamp`(ISO 8601 UTC)、`repo_root`、`cwd`、`command` 五个字段,并按事件可得性含 `feature_branch`、`worktree_branch`、`pr_number`、`task`、`worktree_branches`、`test_branch`、`source`、`result`。分工:引擎 MUST 只补 envelope 四字段(`event`/`timestamp`/`repo_root`/`cwd`);`command` 与事件上下文字段 MUST 由调用方(命令层)在 payload 片段中传入。run-hook 的 stdin 读取 MUST 容忍空输入(视为 `{}`),不阻塞等待。

文档流与代码审查命令(applying / archiving / brainstorming / executing-plans / proposing / subagent-driven-development / syncing / writing-plans / requesting-code-review / receiving-code-review)载荷里的占位符 `<F>` / `<W>` MUST 在各自正文里定义——均为当前分支(`git rev-parse --abbrev-ref HEAD`),MUST NOT 留下未定义的占位符。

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
