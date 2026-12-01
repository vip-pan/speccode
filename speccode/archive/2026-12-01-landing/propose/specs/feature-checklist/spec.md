# feature-checklist Delta: landing

## MODIFIED Requirements

### Requirement: 清单文档位置与创建

speccode SHALL 为每个需求(不分工作类型、不论是否拆子变更)维护一份入库的清单文档,路径为 `speccode/features/<slug>/feature.md`,`<slug>` MUST 等于 feature 分支名 `/` 之后的部分(编号命名下即 `<编号>-<标题>`)。清单 MUST 由 `/speccode:creating-feature` 在创建 feature worktree 时按模板生成并提交到 feature 分支;feature worktree 内 MUST NOT 有清单文档之外的业务实现。

#### Scenario: 单普通需求也建清单
- **WHEN** 用户经 creating-feature 创建一个可独立交付的普通需求 `feature/a1b2c3d4-checkout-flow`
- **THEN** feature worktree 内 MUST 存在 `speccode/features/a1b2c3d4-checkout-flow/feature.md`,且该文件 MUST 已提交到 `feature/a1b2c3d4-checkout-flow`

#### Scenario: 清单随 feature 归档
- **WHEN** feature 经 finishing-feature 收尾
- **THEN** 清单目录 `speccode/features/<slug>/` MUST 被 `git mv` 到 `speccode/archive/<YYYY-MM-DD>-<slug>-feature/`(`-feature` 后缀避免与子变更归档目录撞名),归档提交随终局 PR 上 trunk

#### Scenario: 清单与子变更文档不同目录
- **WHEN** 子变更 `worktree/a1b2c3d4-cart` 完成并经 archiving 归档
- **THEN** 归档动作 MUST 只移动 `speccode/changes/a1b2c3d4-cart/`,清单文档 MUST 原样留在 feature 分支

### Requirement: 子变更状态表

子变更状态表 SHALL 逐行列出该 feature 的子变更,列固定为「子变更 / 分支 / 依赖 / 状态 / 说明」;状态取值 MUST ∈ `{planned, in_progress, testing, done, cancelled}`。`/speccode:creating-feature` MUST 用探索结论里「范围」段逐条列出的子变更预填状态表:每个子变更一行 `| <编号>-<子标题> | — | — | planned | <说明> |`;只有一个子变更时该行的标题 MUST 是本需求的标题;结论里没有列出子变更时表保持为空。`/speccode:creating-worktree` 每创建一个子变更,MUST 在 feature worktree 里把该标题已有的 `planned` 行改为 `in_progress` 并填上分支名(没有对应 `planned` 行时新增一行),并提交到 feature 分支。`/speccode:finishing-worktree` 在子变更落地到 feature 分支(带 `Speccode-Sub` trailer 的 squash 提交)之后,MUST 把该子变更的行翻成 `done` 并带路径限定提交到 feature 分支;该回写提交 MUST NOT 写进清单的变更记录;回写失败 MUST NOT 回滚落地提交,`--resume` MUST 补做。清单行与 trailer 不一致时,命令 MUST 报告并提示补回写,MUST NOT 自动改清单。

#### Scenario: 创建时按探索结论预填
- **WHEN** exploring 的结论在「范围」里列出 `cart` 与 `payment` 两个子变更,经用户确认后执行 creating-feature,编号为 `a1b2c3d4`
- **THEN** 新建的清单状态表 MUST 有两行 `planned`:`a1b2c3d4-cart` 与 `a1b2c3d4-payment`,分支列均为 `—`

#### Scenario: 单子变更预填父标题
- **WHEN** exploring 的结论只列出一个子变更,执行 creating-feature 得到 `bugfix/e5f6a7b8-login-crash`
- **THEN** 状态表 MUST 只有一行 `planned`,子变更为 `e5f6a7b8-login-crash`

#### Scenario: 子变更开工翻转预填行
- **WHEN** 用户在 `feature/a1b2c3d4-checkout-flow` 的 worktree 内经 creating-worktree 创建标题为 `cart` 的子变更,状态表里已有它的 `planned` 行
- **THEN** 该行 MUST 变为:子变更 `a1b2c3d4-cart`、分支 `worktree/a1b2c3d4-cart`、状态 `in_progress`,并随提交落到 feature 分支

#### Scenario: 未预填的子变更开工时追加
- **WHEN** 状态表里没有标题 `gift-wrap` 的 `planned` 行,用户经 creating-worktree 创建标题为 `gift-wrap` 的子变更(标题由用户给出)
- **THEN** 状态表 MUST 新增一行:子变更 `<编号>-gift-wrap`、分支 `worktree/<编号>-gift-wrap`、状态 `in_progress`,并随提交落到 feature 分支

#### Scenario: 子变更落地回写
- **WHEN** `worktree/a1b2c3d4-cart` 落地到 `feature/a1b2c3d4-checkout-flow`(落地提交带 `Speccode-Sub: worktree/a1b2c3d4-cart`)
- **THEN** 清单状态表里该行 MUST 变为 `done`,并以带路径限定的提交落到 feature 分支,变更记录段 MUST NOT 新增条目

#### Scenario: 状态取值受限
- **WHEN** 检查清单状态表
- **THEN** 每行的状态 MUST 是 `planned`、`in_progress`、`testing`、`done`、`cancelled` 之一

### Requirement: 清单只经 feature worktree 写入

清单文档 MUST 只在 feature worktree 内修改(旧式集成分支则在它的检出——主仓——内修改),提交 MUST 落在 feature 分支;子变更 worktree 里持有的清单副本 MUST NOT 被修改。finishing-worktree 的落地回写是这一规则的执行者之一:它 MUST 在 feature worktree(或旧式集成分支的检出)内提交,绝不在子变更 worktree 内改清单。

#### Scenario: 禁止从子变更 worktree 改清单
- **WHEN** 用户在子变更 worktree 内要求更新清单
- **THEN** 命令 MUST 拒绝在当前分支修改,并说明应到 feature worktree 内修改
