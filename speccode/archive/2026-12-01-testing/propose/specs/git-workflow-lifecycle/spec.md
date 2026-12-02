# git-workflow-lifecycle Delta: testing

## MODIFIED Requirements

### Requirement: 命令清单

speccode SHALL 暴露以下 23 个 slash 命令:`init`、`exploring`、`creating-feature`、`creating-worktree`、`proposing`、`brainstorming`、`writing-plans`、`applying`、`executing-plans`、`subagent-driven-development`、`dispatching-parallel-agents`、`test-driven-development`、`systematic-debugging`、`requesting-code-review`、`receiving-code-review`、`verification-before-completion`、`syncing`、`archiving`、`testing`、`finishing-worktree`、`finishing-feature`、`status`、`reset`。`creating-feature` SHALL 为所有工作类型(需求、修复、重构、chore)的入口命令(创建 feature worktree 与清单文档),普通需求与大需求都经 `creating-feature` → `creating-worktree` 进入流程;`testing` SHALL 为 archiving 与 finishing-worktree 之间的可选命令(测试分支循环,见 test-branch-loop);`finishing-feature` SHALL 为 feature 的终局命令;`applying` SHALL 为 Tier 1(极小型)变更的手动执行入口,准入契约见 development-flow-tiering。

#### Scenario: 命令全部可用
- **WHEN** speccode 已正确初始化(`.speccode/config.json` 存在)
- **THEN** 用户 MUST 能通过 `/speccode:<name>` 形式调用上述全部 23 个命令

#### Scenario: 旧命令不复存在
- **WHEN** 检查命令清单
- **THEN** `start`、`develop-start`、`develop-complete`、`finish`、`display-merge-trunk`、`display-rebase-trunk`、`display-reset-to-trunk` MUST NOT 出现在可用命令中

#### Scenario: 普通需求也经入口命令
- **WHEN** 用户开始一个可独立交付的普通需求
- **THEN** 流程 MUST 经 `creating-feature`(建 feature worktree 与清单)再到 `creating-worktree`,MUST NOT 从 trunk 直接切出开发分支

#### Scenario: 知识命令不再存在
- **WHEN** 检查命令清单
- **THEN** `distilling-knowledge`、`recording-knowledge` MUST NOT 出现在可用命令中

### Requirement: 对账 orphan 判定

对账算法(reconcile)SHALL 以路径识别管辖对象:`git worktree list` 中路径位于 `config.worktree_dir` 之下的 worktree 为 speccode 管辖,分支名形态 MUST NOT 参与识别;父实体 MUST 由 state 侧识别:旧式集成分支无 worktree;编号 feature 检出在 worktree_dir 下的 worktree 里,此时该 worktree 与父实体 state 按分支名配对。orphan 判定 MUST 覆盖:①state 登记的非 `completed` 分支在 git 中缺失(worktree 或分支消失);②worktree_dir 下存在任何 state 未登记的 worktree——但 `<worktree_dir>/test/` 之下的测试 worktree MUST 除外(它由 `/speccode:testing` 按需创建与复用,按设计不登记 state,见 test-branch-loop);③state 的 `merge_target` 指向的分支不存在。status 为 `completed` 的条目 MUST NOT 计为 orphan——合并完成后 git 侧被清理是设计的正常终态,state 保留 completed 记录供进度核算,直至 finishing-feature 删除父实体 state。

#### Scenario: 未完成且 git 缺失计 orphan
- **WHEN** state 登记某分支为 `in_progress`,而其 worktree 与分支在 git 中均已不存在
- **THEN** 对账 MUST 把该分支计入 orphans

#### Scenario: completed 且 git 已清理不计 orphan
- **WHEN** state 登记某分支为 `completed`,且其 git 侧 worktree 与分支已被 finishing-worktree 清理
- **THEN** 对账 MUST NOT 把该分支计入 orphans

#### Scenario: 未登记的目录内 worktree 计 orphan
- **WHEN** `git worktree list` 中某 worktree 路径位于 worktree_dir 之下(但不在 `<worktree_dir>/test/` 之下),且任何 state 均未登记
- **THEN** 对账 MUST 把该 worktree 计入 orphans(半截创建的发现能力)

#### Scenario: 测试 worktree 不计 orphan
- **WHEN** `git worktree list` 中有路径为 `<worktree_dir>/test/` 的 worktree(分支 `test/<default-branch>`),没有任何 state 登记它
- **THEN** 对账 MUST NOT 把它计入 orphans

#### Scenario: 编号 feature 的 worktree 不计 orphan
- **WHEN** 编号 feature 分支检出在 worktree_dir 下的 worktree 里,且 state 中有该分支的父实体条目
- **THEN** 对账 MUST NOT 把它计入 orphans

#### Scenario: merge_target 分支缺失计 orphan
- **WHEN** 某分支 state 的 `merge_target` 指向的集成分支在 git 中不存在
- **THEN** 对账 MUST 把该分支计入 orphans 并报告

### Requirement: 开发完成收尾路由

`/speccode:subagent-driven-development` 与 `/speccode:executing-plans` 完成开发后 MUST 依据是否存在落地文档(`speccode/changes/<slug>/` 是否存在)路由收尾:
- 存在落地文档 → MUST 引导用户先执行 `/speccode:syncing` 合并规格,再 `/speccode:archiving` 归档,最后 `/speccode:finishing-worktree`;该顺序为硬约束——syncing/archiving 的 trunk 防护要求开发分支,而 finishing-worktree 会移除子变更 worktree,故 sync/archive 只能在 finishing-worktree 之前执行;归档之后、finishing-worktree 之前 MAY 执行可选的 `/speccode:testing`(把在飞子变更真实合并进测试分支做集成测试),路由 MUST 提示这一可选步骤;
- 不存在落地文档 → MUST 直接引导 `/speccode:finishing-worktree`,不引导 syncing/archiving。

路由引导 MUST 遵循手动/auto 模式约定:手动模式 MUST 用 AskUserQuestion 询问;auto 模式 MUST 自动衔接执行 `/speccode:syncing`;判断依据不充分时 MUST 默认询问。`/speccode:testing` MUST NOT 被自动衔接执行(它需要用户在场选择来源、处理结果)。

#### Scenario: 有落地文档的完整收尾
- **WHEN** 开发完成且 `speccode/changes/<slug>/` 存在
- **THEN** 命令 MUST 引导用户依次执行 `/speccode:syncing` → `/speccode:archiving` →(`/speccode:testing`,可选)→ `/speccode:finishing-worktree`

#### Scenario: 无落地文档直接收尾
- **WHEN** 开发完成且 `speccode/changes/<slug>/` 不存在
- **THEN** 命令 MUST 直接引导 `/speccode:finishing-worktree`,不引导 syncing/archiving

#### Scenario: auto 模式自动衔接
- **WHEN** 开发完成、落地文档存在且当前处于 auto 模式
- **THEN** 命令 MUST 自动衔接执行 `/speccode:syncing`,但 MUST NOT 自动执行 `/speccode:testing`
