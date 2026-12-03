## Purpose

gh / glab CLI 的探测与封装:remote URL 探测 pr_tool、安装校验、PR/MR 创建、状态查询、PR 不等待模式、wait_for_pr_merge 轮询、PR base 同步、pr_tool=none 降级、本地 squash merge 模式。

## Requirements

### Requirement: pr_tool 探测
`/speccode:init` MUST 通过 `git remote get-url origin` 探测远端类型,匹配规则:
- URL 含 `github.com` → 默认 `pr_tool = "gh"`
- URL 含 `gitlab` → 默认 `pr_tool = "glab"`
- 其他 → 默认 `pr_tool = "none"`

#### Scenario: GitHub 远端探测
- **WHEN** `git remote get-url origin` 输出 `git@github.com:foo/bar.git`
- **THEN** 默认 `pr_tool` MUST 为 `"gh"`

#### Scenario: GitLab 远端探测
- **WHEN** `git remote get-url origin` 输出 `https://gitlab.com/foo/bar.git`
- **THEN** 默认 `pr_tool` MUST 为 `"glab"`

#### Scenario: 未知远端
- **WHEN** `git remote get-url origin` 输出 `git@bitbucket.org/foo/bar.git`
- **THEN** 默认 `pr_tool` MUST 为 `"none"`,并在 init 询问时建议用户确认

### Requirement: pr_tool 安装校验

`/speccode:init` 在确定 pr_tool 的猜测值后 MUST 探测该 CLI 是否已安装(`command -v gh` / `command -v glab`);未安装时 MUST 告知用户并询问是否降级为 `"none"`——最终值一律经用户确认后才落盘,MUST NOT 擅自改写。

#### Scenario: gh 未安装
- **WHEN** 探测结果应为 `gh` 且 `command -v gh` 退出码非 0
- **THEN** init 输出 MUST 包含「未检测到该 CLI」的提示并询问是否降级;用户选择降级时 `config.pr_tool` MUST 写为 `"none"`

#### Scenario: 用户保留未安装的 CLI
- **WHEN** 探测结果应为 `gh`、`command -v gh` 退出码非 0,且用户选择保留 `gh`
- **THEN** `config.pr_tool` MUST 写为 `"gh"`(与 init 的「探测结果一律经用户确认后才落盘」一致)

#### Scenario: glab 已安装
- **WHEN** 探测结果应为 `glab`、`command -v glab` 退出码为 0,且用户确认 `glab`
- **THEN** `config.pr_tool` MUST 写为 `"glab"`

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

### Requirement: PR 状态查询

`query-pr` verb 与命令层轮询 MUST 按 pr_tool 调用对应查询命令获取 PR 状态,并解析为 MERGED / OPEN / CLOSED / CONFLICTING / UNKNOWN。`--number` 与按 head ref 查询 MUST 都被支持(gh/glab 均支持按编号查询)。

#### Scenario: gh 查询 PR 状态
- **WHEN** `pr_tool = "gh"`
- **THEN** MUST 调用 `gh pr view <number-or-head> --json state,mergedAt,mergeCommit,mergeable` 并解析返回 JSON(含 mergeable → CONFLICTING 映射)

#### Scenario: glab 查询 MR 状态
- **WHEN** `pr_tool = "glab"`
- **THEN** MUST 调用 `glab mr view <number-or-head> --output json` 并解析返回 JSON(含冲突标记 → CONFLICTING 映射)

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

### Requirement: query-pr 单次查询 verb

引擎 SHALL 暴露 `query-pr --number <N> --cwd .` verb,返回 `{ok: true, state}`,其中 `state` MUST ∈ `{MERGED, OPEN, CLOSED, CONFLICTING, UNKNOWN}`;`config.pr_tool = "none"` 或 config 缺失时 MUST 返回 `{ok: false}` 并提示原因(缺 config 时提示先执行 `/speccode:init`)。引擎 MUST NOT 提供阻塞式等待 verb——PR 等待轮询 MUST 留在命令层,以 `query-pr` 单次查询为基础实现。

#### Scenario: 单次查询返回状态
- **WHEN** `pr_tool = "gh"` 且 PR #42 已合并
- **THEN** `query-pr --number 42` MUST 返回 `{ok: true, state: "MERGED"}`

#### Scenario: 冲突状态映射
- **WHEN** `pr_tool = "gh"` 且 PR 存在合并冲突(`mergeable` 为 `CONFLICTING`)
- **THEN** `query-pr` MUST 返回 `state: "CONFLICTING"`(glab 以其对应冲突标记映射)

#### Scenario: pr_tool=none 报错
- **WHEN** `config.pr_tool = "none"`
- **THEN** `query-pr` MUST 返回 `{ok: false}` 及原因说明

#### Scenario: config 缺失报错
- **WHEN** `.speccode/config.json` 不存在
- **THEN** `query-pr` MUST 返回 `{ok: false}` 并提示先执行 `/speccode:init`

#### Scenario: 引擎无阻塞等待 verb
- **WHEN** 检查引擎 verb 清单
- **THEN** MUST NOT 存在任何阻塞等待 PR 合并的 verb(轮询循环只出现在命令 prose 中)

### Requirement: PR 不等待模式

`/speccode:finishing-feature` 选择「PR + 不等待」时 MUST 创建 PR 后立即返回,不清理 feature worktree、不阻塞(进度由按 head 查到的 PR 状态与归档目录推导)。

#### Scenario: PR 不等待返回
- **WHEN** 用户选择「PR + 不等待」且 PR 成功创建
- **THEN** feature worktree、本地分支与清单归档 MUST 保留,命令 MUST 只报告 PR 链接
