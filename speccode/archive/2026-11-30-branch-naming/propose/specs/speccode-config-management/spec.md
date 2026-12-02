# speccode-config-management Delta: branch-naming

## MODIFIED Requirements

### Requirement: state/branches 文件隔离

每条 active 分支 MUST 有独立的 `.speccode/state/branches/<type>__<slug>.json` 文件,文件名格式 MUST 为 `<type>__<slug>`(type 与 slug 之间用双下划线 `__` 分隔;slug 内的连字符保留)。普通分支 state MUST 含 `branch`(全名)、`type`、`worktree`(worktree 绝对路径)、`merge_target`(恒写:普通分支 MUST 写 config.trunk,集成分支的子分支 MUST 写其集成分支名)、`status`、`created_at`、`initial_branch`;父实体 state MUST 含 `branch`、`kind: "integration"`、`children`(数组,条目仅 `{slug}` 纯身份登记——状态不存于父实体,唯一真源为各子分支 state)、`status`、`created_at`、`initial_branch`,MUST NOT 含 `worktree`。

#### Scenario: 并行多个分支
- **WHEN** 用户并行开发 feature/payment 与 feature/auth
- **THEN** `.speccode/state/branches/` 下 MUST 存在 `feature__payment.json` 与 `feature__auth.json` 两个独立文件

#### Scenario: 父实体不含 worktree 字段
- **WHEN** 集成分支 `feature/mkt-req` 的父实体 state 被读取
- **THEN** 该 state MUST 含 `kind: "integration"` 与 `children` 数组,MUST NOT 含 `worktree` 字段

#### Scenario: slug 含连字符不撞名
- **WHEN** 用户开发 feature/pay-ment
- **THEN** state 文件 MUST 为 `feature__pay-ment.json`,双下划线保证 type 与 slug 分隔无歧义

编号命名的分支同样按 `<type>__<slug>.json` 落文件名,slug 为分支名 `/` 之后的部分:feature 分支 `feature/<编号>-<标题>` → `feature__<编号>-<标题>.json`;子变更分支 `worktree/<父编号>-<标题>` → `worktree__<父编号>-<标题>.json`,其 state 的 `type` 字段 MUST 为 `worktree`(类型枚举在 feature 类型集合之外增加 `worktree`,仅供子变更分支使用)。

#### Scenario: 编号命名的分支落独立的 state 文件
- **WHEN** feature 分支 `feature/a1b2c3d4-checkout-flow` 及其子变更分支 `worktree/a1b2c3d4-cart` 各自登记 state
- **THEN** `.speccode/state/branches/` 下 MUST 存在 `feature__a1b2c3d4-checkout-flow.json` 与 `worktree__a1b2c3d4-cart.json`,后者 `type` 为 `worktree` 且通过写入门禁
