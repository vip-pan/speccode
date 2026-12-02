# feature-checklist Delta: testing

## MODIFIED Requirements

### Requirement: 清单结构

清单文档 SHALL 含五个二级段落,顺序固定:`概要`(目标、动机、范围、不做,由 exploring 结论整理)、`约定`(写入方式、不可变规则与测试约定)、`子变更状态表`、`留给 proposing 的细节`、`变更记录`。清单结构的唯一来源 SHALL 是模板文件 `skills/creating-feature/feature-template.md`;`creating-feature` MUST 复制模板、填入概要段,并按下一条的规定预填子变更状态表;其余段落保留模板给出的初版说明。`约定` 段 SHALL 由模板预置「测试来源」与「测试命令」两条占位,首次 `/speccode:testing` 时填写(见 test-branch-loop)。

#### Scenario: 模板包含五段
- **WHEN** 检查 `skills/creating-feature/feature-template.md`
- **THEN** 它 MUST 依次含二级标题 `概要`、`约定`、`子变更状态表`、`留给 proposing 的细节`、`变更记录`

#### Scenario: 概要段承接探索结论
- **WHEN** exploring 的结论(目标、动机、范围、不做)已在会话内经用户确认,随后执行 creating-feature
- **THEN** 清单概要段的对应条目 MUST 填入这些结论

#### Scenario: 模板预置测试约定占位
- **WHEN** 检查 `skills/creating-feature/feature-template.md` 的 `约定` 段
- **THEN** 它 MUST 含「测试来源」与「测试命令」两条,初值为说明首次 `/speccode:testing` 时填写

### Requirement: 子变更状态表

子变更状态表 SHALL 逐行列出该 feature 的子变更,列固定为「子变更 / 分支 / 依赖 / 状态 / 说明」;状态取值 MUST ∈ `{planned, in_progress, testing, done, cancelled}`。`/speccode:creating-feature` MUST 用探索结论里「范围」段逐条列出的子变更预填状态表:每个子变更一行 `| <编号>-<子标题> | — | — | planned | <说明> |`;只有一个子变更时该行的标题 MUST 是本需求的标题;结论里没有列出子变更时表保持为空。`/speccode:creating-worktree` 每创建一个子变更,MUST 在 feature worktree 里把该标题已有的 `planned` 行改为 `in_progress` 并填上分支名(没有对应 `planned` 行时新增一行),并提交到 feature 分支。`/speccode:testing` 把子变更真实合并进测试分支之后,MUST 把该子变更的行翻成 `testing` 并带路径限定提交到 feature 分支(已是 `testing` 则不动;没有行需要翻转时 MUST NOT 提交——无变化的路径限定提交会以 nothing to commit 退出非零,那不是回写失败);回写失败 MUST NOT 回滚合并。`/speccode:finishing-worktree` 在子变更落地到 feature 分支(带 `Speccode-Sub` trailer 的 squash 提交)之后,MUST 把该子变更的行翻成 `done`(不论它之前是 `in_progress` 还是 `testing`)并带路径限定提交到 feature 分支;该回写提交 MUST NOT 写进清单的变更记录;回写失败 MUST NOT 回滚落地提交,`--resume` MUST 补做。清单行与 trailer 不一致时,命令 MUST 报告并提示补回写,MUST NOT 自动改清单。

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

#### Scenario: 合入测试分支翻 testing
- **WHEN** `/speccode:testing` 把 `worktree/a1b2c3d4-cart` 真实合并进测试分支
- **THEN** 该行 MUST 变为 `testing`,并以带路径限定的提交落到 feature 分支

#### Scenario: 子变更落地回写
- **WHEN** `worktree/a1b2c3d4-cart` 落地到 `feature/a1b2c3d4-checkout-flow`(落地提交带 `Speccode-Sub: worktree/a1b2c3d4-cart`),其清单行此前是 `testing`
- **THEN** 清单状态表里该行 MUST 变为 `done`,并以带路径限定的提交落到 feature 分支,变更记录段 MUST NOT 新增条目

#### Scenario: 状态取值受限
- **WHEN** 检查清单状态表
- **THEN** 每行的状态 MUST 是 `planned`、`in_progress`、`testing`、`done`、`cancelled` 之一
