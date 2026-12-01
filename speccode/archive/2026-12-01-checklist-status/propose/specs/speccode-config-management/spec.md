# speccode-config-management Delta: checklist-status

## MODIFIED Requirements

### Requirement: 对账算法

每个涉及分支的命令(`/speccode:creating-worktree`、`/speccode:finishing-worktree`、`/speccode:finishing-feature`)开头 MUST 执行「state ↔ git」对账;`/speccode:status` MUST 先输出派生报告、再在过渡期块里对账,lite 模式(无引擎)下 MUST NOT 对账。对账扫描 `git worktree list --porcelain` 与 `state/branches/*.json`,自动补齐/标记不一致项,并推进 `pr_open` 的分支。管辖识别 MUST 为路径识别:路径位于 `config.worktree_dir` 之下的 worktree 为 speccode 管辖;worktree_dir 缺失时 MUST 回退默认值 `".speccode/worktrees"`(相对路径按仓库根解析;与 `resolve-worktree-dir` 的缺省同源单常量),对账 MUST NOT 因 config 缺失而失败。分支名前缀与 ancestry 判定 MUST NOT 参与识别(v3 中 worktree↔state 为 1:1);父实体 MUST 由 state 侧识别:旧式集成分支无 worktree;编号 feature 检出在 worktree_dir 下的 worktree 里,此时该 worktree 与父实体 state 按分支名配对。

#### Scenario: worktree 在 git 中但不在 state 中
- **WHEN** git worktree list 含路径位于 worktree_dir 之下的 worktree,但 state 中无记录
- **THEN** 对账 MUST 将其计入 orphans 并提示用户处理(半截创建),MUST NOT 静默补齐

#### Scenario: worktree 在 state 中但不在 git 中
- **WHEN** state 中有非 `completed` 分支但 git worktree list 不存在对应 worktree
- **THEN** 对账 MUST 标 `orphaned`,提示用户手动处理

#### Scenario: 对账推进 pr_open 分支
- **WHEN** 对账遇到状态为 `pr_open` 的分支,且查询其 `pr_number` 得到 MERGED
- **THEN** 对账 MUST 把该分支推进为 `completed`(记 `completed_at`),清理动作由命令层执行

#### Scenario: 对账回退被关闭的 pr_open
- **WHEN** 对账遇到 `pr_open` 的分支,但其 PR 状态为 CLOSED(未合并)
- **THEN** 对账 MUST 把该分支回退为 `in_progress` 并提示用户 PR 已关闭

#### Scenario: 无 config 时对账不崩溃
- **WHEN** `.speccode/config.json` 不存在
- **THEN** 对账 MUST 以默认 `worktree_dir: ".speccode/worktrees"` 正常执行,不报错退出

#### Scenario: 编号 feature 的 worktree 不计 orphan
- **WHEN** 编号 feature 分支检出在 worktree_dir 下的 worktree 里,且 state 中有该分支的父实体条目
- **THEN** 对账 MUST NOT 把它计入 orphans

#### Scenario: merge_target 缺失计入 orphan
- **WHEN** 某分支 state 的 `merge_target` 指向的集成分支在 git 中不存在
- **THEN** 对账 MUST 将其计入 orphans 并报告

#### Scenario: 遗留旧格式 state 目录完全隐形
- **WHEN** `.speccode/state/features/`(旧格式遗留目录)存在且含 JSON 文件
- **THEN** 对账 MUST 完全忽略该目录(不扫描、不报告 orphan、不报错),输出等价于该目录不存在

#### Scenario: status 在派生报告之后对账
- **WHEN** 执行 `/speccode:status`
- **THEN** 命令 MUST 先输出按位置自适应的派生报告,再在标注「过渡期(state 仍在)」的过渡期块里执行对账(`--advance-pr`);lite 模式下 MUST 跳过对账并声明「lite 模式:未做对账与状态推进」
