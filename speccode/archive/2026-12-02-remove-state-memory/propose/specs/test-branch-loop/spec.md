# test-branch-loop Delta: remove-state-memory

## MODIFIED Requirements

### Requirement: 测试 worktree 与测试分支

speccode SHALL 为每个仓库维护至多一个测试 worktree,路径固定为 `<worktree_dir>/test/`(绝对路径:`worktree_dir` 相对时为 `<主仓根>/<worktree_dir>/test/`),分支固定为 `test/<default-branch>`(如 `test/main`),基点为 trunk 的最新提交(先 `fetch`,失败时用本地 trunk 并说明)。测试分支 MUST NOT 带编号;`parse-branch` 对它的结果 MUST NOT 被任何命令依赖。首次使用时 `/speccode:testing` MUST 以 `git -C <主仓根> worktree add <测试 worktree> -b test/<default-branch> <trunk tip>` 创建,之后复用。测试 worktree 由路径识别归属,`status` 的「未登记的 worktree」行与 `reset` 的在飞检查 MUST NOT 把它计入。其他 speccode 命令 MUST NOT 在测试 worktree 内运行;testing 自身在测试 worktree 内只执行测试命令,并 MUST 在后续步骤前离开该目录。

#### Scenario: 首次运行创建测试 worktree
- **WHEN** `<worktree_dir>/test/` 不存在,用户执行 `/speccode:testing`
- **THEN** 命令 MUST 以 `git -C <主仓根> worktree add … -b test/<default-branch> <trunk tip>` 创建它,基点为 trunk 最新提交

#### Scenario: 再次运行复用
- **WHEN** 测试 worktree 已存在,用户再次执行 `/speccode:testing`
- **THEN** 命令 MUST 复用它,MUST NOT 另建第二个测试 worktree 或分支

#### Scenario: 测试 worktree 不是事实来源
- **WHEN** 测试分支上有未提交改动,用户选择「重建后合入并测试」
- **THEN** 命令 MUST 先提示这些改动将被丢弃,再执行重建
