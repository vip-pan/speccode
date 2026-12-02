# pr-tool-integration Delta: remove-state-memory

## MODIFIED Requirements

### Requirement: PR/MR 创建

`/speccode:finishing-feature` 在 `config.pr_tool != "none"` 时 MUST 用对应 CLI 创建 PR/MR(head = feature 分支,base = trunk)。`/speccode:finishing-worktree` MUST NOT 创建 PR/MR——子变更只本地 squash 进 feature 分支。

#### Scenario: 使用 gh 创建 PR
- **WHEN** `config.pr_tool = "gh"` 且需创建 PR (head=feature-y, base=trunk)
- **THEN** 命令 MUST 触发 `gh pr create --base <trunk> --head feature-y --title <title> --body <body>`

#### Scenario: 使用 glab 创建 MR
- **WHEN** `config.pr_tool = "glab"` 且需创建 MR
- **THEN** 命令 MUST 触发 `glab mr create --target-branch <trunk> --source-branch feature-y --title <title> --description <body>`

#### Scenario: 子变更不建 PR
- **WHEN** `/speccode:finishing-worktree` 落地一个子变更
- **THEN** 命令 MUST NOT 调用 `gh pr create` / `glab mr create`

### Requirement: PR base 同步

`/speccode:finishing-feature` 在创建 PR/MR 前 MUST 先 `git push origin <trunk>`,保证 PR/MR 的 base 分支(trunk)在远端为最新。

#### Scenario: 开 PR 前同步 trunk
- **WHEN** finishing-feature 进入建 PR 流程
- **THEN** 命令 MUST 先 `git push origin <trunk>` 再创建 PR

#### Scenario: trunk 远端分叉
- **WHEN** `git push origin <trunk>` 遇到 non-fast-forward
- **THEN** 命令 MUST 中止并提示用户处理分叉,不强推

### Requirement: wait_for_pr_merge 轮询

PR 等待轮询 MUST 在命令层以引擎 `query-pr` verb 单次查询为基础实现:每 30 秒轮询一次 PR/MR 状态,默认 30 分钟超时(约 60 次查询);`--resume` 续跑时 MUST 使用相同轮询间隔。引擎 MUST NOT 提供阻塞式等待形态,等待循环只存在于命令层。

#### Scenario: 轮询间隔
- **WHEN** 命令处于 PR 等待中
- **THEN** 相邻两次 `query-pr` 查询的间隔 MUST 约为 30 秒,以避免触发平台 API rate limit

#### Scenario: 超时中止
- **WHEN** 达到 30 分钟仍未 MERGED
- **THEN** MUST 中止并只打印提示(合并后重跑 `--resume`,无状态续跑)

### Requirement: pr_tool=none 降级

当 `config.pr_tool = "none"` 时,`/speccode:finishing-feature` MUST 不实际创建 PR,而是打印等效的 `gh` / `glab` 命令让用户手动执行。

#### Scenario: 降级输出
- **WHEN** `config.pr_tool = "none"` 且 finishing-feature 进入 PR 创建步骤
- **THEN** 命令 MUST 在终端输出形如 `请手动执行: gh pr create --base master --head feature/payment --title "..."` 的提示,并中止流程

### Requirement: 本地 merge 模式

`/speccode:finishing-worktree` MUST NOT 调用任何 pr_tool 命令:落地一律 `git merge --squash` + `git commit`(带 `Speccode-Sub` trailer)进 feature 分支,没有 PR 模式。

#### Scenario: 本地 squash
- **WHEN** `/speccode:finishing-worktree` 落地一个子变更,`<落点>` 为目标 feature 的检出
- **THEN** 命令 MUST 在落点 `git merge --squash <子变更分支>` 后提交,清理经 `git -C <主仓根> worktree remove` 与 `branch -D`,全程不调用 pr_tool

## REMOVED Requirements

### Requirement: PR 不等待模式置 pr_open

## ADDED Requirements

### Requirement: PR 不等待模式

`/speccode:finishing-feature` 选择「PR + 不等待」时 MUST 创建 PR 后立即返回,不清理 feature worktree、不阻塞(进度由按 head 查到的 PR 状态与归档目录推导)。

#### Scenario: PR 不等待返回
- **WHEN** 用户选择「PR + 不等待」且 PR 成功创建
- **THEN** feature worktree、本地分支与清单归档 MUST 保留,命令 MUST 只报告 PR 链接
