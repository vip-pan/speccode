# speccode-config-management Delta: landing

## MODIFIED Requirements

### Requirement: pending_operation 挂起状态

**已退役(landing)**:`finishing-worktree` 与 `finishing-feature` MUST NOT 再读写 `pending_operation` 字段——`--resume` 改为无状态续跑,从 git(trailer、分支与 worktree 的存在)与清单推导进度;超时后命令 MUST 只打印提示。字段在过渡期仍留在形状契约的已知键里(容忍与忽略既有值),随 remove-state-memory 一并清理。

#### Scenario: finishing-feature 超时写入挂起状态
- **WHEN** `/speccode:finishing-feature` 等待 PR→trunk 合并超时
- **THEN** feature state 文件 MUST NOT 新增或改写 `pending_operation`;命令 MUST 打印 PR 链接并提示合并后重跑 `--resume`

#### Scenario: resume 从挂起状态续跑
- **WHEN** 用户执行 `/speccode:finishing-feature --resume` 且该 feature 存在 `pending_operation`
- **THEN** 命令 MUST 按 head 分支查询 PR 状态并从 git 推导进度,不重复已完成的阶段;残留的 `pending_operation` 值 MUST 被忽略

#### Scenario: 成功完成不受残留挂起状态影响
- **WHEN** finishing-feature 或 finishing-worktree 全部成功完成
- **THEN** 残留的 `pending_operation` 值 MUST 不再影响任何后续步骤(父实体 state 随 finishing-feature 删除;子分支 state 里过渡期保留的残留值被忽略,随 remove-state-memory 清理),MUST NOT 为了清除它而写该字段
