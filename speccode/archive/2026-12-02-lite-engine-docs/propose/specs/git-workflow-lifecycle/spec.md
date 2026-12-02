# git-workflow-lifecycle Delta: lite-engine-docs

## MODIFIED Requirements

### Requirement: worktree 清理来源限定

`/speccode:finishing-worktree` 与 `/speccode:reset` 清理 worktree 时 MUST 仅处理「路径位于 `worktree_dir`(config 的 `worktree_dir`,缺省 `.speccode/worktrees`,相对仓库根)之下」的 worktree,分支名前缀 MUST NOT 作为清理判定条件;不满足条件的 worktree MUST 原样保留给宿主环境。`/speccode:reset` 在清理前 MUST 检查 `git worktree list --porcelain`:路径在 worktree_dir 之下且不是 `<worktree_dir>/test/` 的 worktree 存在 → 报错并退出,MUST NOT 清理;并 MUST 询问是否整体清理遗留的 `.speccode/state/`、`.speccode/memory/` 与 `.speccode/sdd/`、`.speccode/brainstorm/`,用户确认才删除。worktree_dir 配置变更前创建的旧目录下的 worktree 不再被识别(配置变更后请手工清理旧目录)。

#### Scenario: 配置目录内的 worktree 被清理
- **WHEN** worktree 路径位于 worktree_dir 之下(无论分支名形态)
- **THEN** 清理流程 MUST 执行 `git worktree remove` + `git worktree prune`

#### Scenario: worktree_dir 变更后旧目录的 worktree 不再被识别
- **WHEN** worktree_dir 已从 A 改为 B,旧目录 A 下仍有此前创建的 worktree
- **THEN** 清理流程 MUST 原样保留它们并提示手工清理旧目录 A,MUST NOT 按分支名或任何登记追认

#### Scenario: 外部 worktree 原样保留
- **WHEN** worktree 路径不在 worktree_dir 之下(由宿主环境创建)
- **THEN** 清理流程 MUST NOT 触碰该 worktree

#### Scenario: reset 在清理前检查在飞 worktree 并询问遗留目录
- **WHEN** 用户执行 `/speccode:reset`,worktree_dir 之下存在不是 `<worktree_dir>/test/` 的 worktree
- **THEN** 命令 MUST 报错并退出,MUST NOT 清理;没有这样的 worktree 时 MUST 询问是否整体清理遗留的 `.speccode/state/`、`.speccode/memory/` 与 `.speccode/sdd/`、`.speccode/brainstorm/`,用户确认才删除
