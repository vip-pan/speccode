# git-workflow-lifecycle Delta: remove-knowledge-language

## MODIFIED Requirements

### Requirement: 命令清单

speccode SHALL 暴露以下 22 个 slash 命令:`init`、`exploring`、`creating-feature`、`creating-worktree`、`proposing`、`brainstorming`、`writing-plans`、`applying`、`executing-plans`、`subagent-driven-development`、`dispatching-parallel-agents`、`test-driven-development`、`systematic-debugging`、`requesting-code-review`、`receiving-code-review`、`verification-before-completion`、`syncing`、`archiving`、`finishing-worktree`、`finishing-feature`、`status`、`reset`。其中 `creating-feature` 与 `finishing-feature` SHALL 为大需求 opt-in 命令(创建/收尾集成分支),普通需求路径 SHALL 只经 `creating-worktree` 与 `finishing-worktree`;`applying` SHALL 为 Tier 1(极小型)变更的手动执行入口,准入契约见 development-flow-tiering。

#### Scenario: 命令全部可用
- **WHEN** speccode 已正确初始化(`.speccode/config.json` 存在)
- **THEN** 用户 MUST 能通过 `/speccode:<name>` 形式调用上述全部 22 个命令

#### Scenario: 旧命令不复存在
- **WHEN** 检查命令清单
- **THEN** `start`、`develop-start`、`develop-complete`、`finish`、`display-merge-trunk`、`display-rebase-trunk`、`display-reset-to-trunk` MUST NOT 出现在可用命令中

#### Scenario: 知识命令不再存在
- **WHEN** 检查命令清单
- **THEN** `distilling-knowledge`、`recording-knowledge` MUST NOT 出现在可用命令中
