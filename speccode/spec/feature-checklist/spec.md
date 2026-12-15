# feature-checklist Specification

## Purpose

feature 清单文档:每个需求一份、随 feature 分支入库的单一事实来源,承载探索结论、子变更状态表与变更记录。父子关系与进度由分支名和这份文档表达,不依赖任何登记表。

## Requirements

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

### Requirement: 清单结构

清单文档 SHALL 含五个二级段落,顺序固定:`概要`(目标、动机、范围、不做,以及可选的「关联仓库」,由 exploring 结论整理)、`约定`(写入方式、不可变规则、跨仓依赖与变更记录约定及测试约定)、`子变更状态表`、`留给 proposing 的细节`、`变更记录`。清单结构的唯一来源 SHALL 是模板文件 `skills/creating-feature/feature-template.md`;`creating-feature` MUST 复制模板、填入概要段(单仓需求「关联仓库」可留空或写「无」,多仓需求填写兄弟仓、主仓/契约锚点及建议合并顺序),并按下一条的规定预填子变更状态表;其余段落保留模板给出的初版说明。`约定` 段 SHALL 由模板预置「测试来源」与「测试命令」两条占位,首次 `/speccode:testing` 时填写(见 test-branch-loop)。`约定` 段 SHALL 同时预置「变更记录」规则(条目格式、归属标签、跨仓影响同步记法、确认与驳回的记法、两道门禁,见「变更记录与确认门禁」)与「子变更状态表」各状态的写入者(creating-feature 预填 `planned` → creating-worktree 翻 `in_progress` → testing 翻 `testing` → finishing-worktree 翻 `done`;`cancelled` 只经 feature 分支上的显式编辑加记录条目)及跨仓依赖写法(`<repo>:<sub-slug>`)。

#### Scenario: 模板包含五段
- **WHEN** 检查 `skills/creating-feature/feature-template.md`
- **THEN** 它 MUST 依次含二级标题 `概要`、`约定`、`子变更状态表`、`留给 proposing 的细节`、`变更记录`,且 `概要` 段含「关联仓库」条目、`约定` 段含跨仓依赖与跨仓变更记录说明

#### Scenario: 概要段承接探索结论
- **WHEN** exploring 的结论(目标、动机、范围、不做,及多仓场景下的关联仓库与合并顺序)已在会话内经用户确认,随后执行 creating-feature
- **THEN** 清单概要段的对应条目 MUST 填入这些结论

#### Scenario: 模板预置测试约定占位
- **WHEN** 检查 `skills/creating-feature/feature-template.md` 的 `约定` 段
- **THEN** 它 MUST 含「测试来源」与「测试命令」两条,初值为说明首次 `/speccode:testing` 时填写

#### Scenario: 模板预置变更记录规则
- **WHEN** 检查 `skills/creating-feature/feature-template.md` 的 `约定` 段
- **THEN** 它 MUST 含「变更记录」规则(条目带归属标签、`- [ ]` 待确认、确认与驳回的记法、子变更落地前与发 PR 前两道门禁)与各状态的写入者说明

### Requirement: 子变更状态表

子变更状态表 SHALL 逐行列出该 feature 的子变更,列固定为「子变更 / 分支 / 依赖 / 状态 / 说明」;状态取值 MUST ∈ `{planned, in_progress, testing, done, cancelled}`。「依赖」列用于标注仓内前置子变更(`<子 slug>`)或跨仓前置依赖(`<repo>:<sub-slug>`,含 `:` 以与仓内依赖区分);无依赖写 `—`。`/speccode:creating-feature` MUST 用探索结论里「范围」段逐条列出的子变更预填状态表:每个子变更一行 `| <编号>-<子标题> | — | — | planned | <说明> |`(探索结论明确给出依赖时一并填入「依赖」列);只有一个子变更时该行的标题 MUST 是本需求的标题;结论里没有列出子变更时表保持为空。`/speccode:creating-worktree` 每创建一个子变更,MUST 在 feature worktree 里把该标题已有的 `planned` 行改为 `in_progress` 并填上分支名(没有对应 `planned` 行时新增一行),并提交到 feature 分支。`/speccode:testing` 把子变更真实合并进测试分支之后,MUST 把该子变更的行翻成 `testing` 并带路径限定提交到 feature 分支(已是 `testing` 则不动;没有行需要翻转时 MUST NOT 提交——无变化的路径限定提交会以 nothing to commit 退出非零,那不是回写失败);回写失败 MUST NOT 回滚合并。`/speccode:finishing-worktree` 在子变更落地到 feature 分支(带 `Speccode-Sub` trailer 的 squash 提交)之后,MUST 把该子变更的行翻成 `done`(不论它之前是 `in_progress` 还是 `testing`)并带路径限定提交到 feature 分支;该回写提交 MUST NOT 写进清单的变更记录;回写失败 MUST NOT 回滚落地提交,`--resume` MUST 补做。清单行与 trailer 不一致时,命令 MUST 报告并提示补回写,MUST NOT 自动改清单。取消子变更:已落地(`done`)的行 MUST NOT 取消(只能新增子变更修正);未落地的子变更取消时,其 worktree 与分支若还在 MUST 先经 `/speccode:finishing-worktree` 的丢弃路径清理,再在 feature 分支上把行改成 `cancelled` 并写一条带该子变更 slug 标签的变更记录条目(同一提交);`cancelled` 行不参与 trailer 检查、不计为在飞。

#### Scenario: 取消未落地的子变更
- **WHEN** 用户决定放弃尚未落地的子变更 `a1b2c3d4-gift-wrap`,其 worktree 仍在
- **THEN** 取消 MUST 先经 finishing-worktree 的丢弃路径清理 worktree 与分支,再以同一个提交把清单行改为 `cancelled` 并追加带 `(a1b2c3d4-gift-wrap)` 标签的变更记录条目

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

#### Scenario: 跨仓依赖记入依赖列
- **WHEN** 多仓大型改造中 `web-frontend` 的子变更 `a1b2c3d4-store` 依赖 `order-service` 的子变更 `a1b2c3d4-api`
- **THEN** 清单状态表保持 5 列不变,该行的「依赖」列记为 `order-service:a1b2c3d4-api`

### Requirement: 清单只经 feature worktree 写入

清单文档 MUST 只在 feature worktree 内修改(旧式集成分支则在它的检出——主仓——内修改),提交 MUST 落在 feature 分支;子变更 worktree 里持有的清单副本 MUST NOT 被修改。finishing-worktree 的落地回写是这一规则的执行者之一:它 MUST 在 feature worktree(或旧式集成分支的检出)内提交,绝不在子变更 worktree 内改清单。

#### Scenario: 禁止从子变更 worktree 改清单
- **WHEN** 用户在子变更 worktree 内要求更新清单
- **THEN** 命令 MUST 拒绝在当前分支修改,并说明应到 feature worktree 内修改

### Requirement: 单子变更复制父标题

一个 feature 只有一个子变更时,该子变更的标题 MUST 与父需求的标题相同(见 branch-naming)。`creating-worktree` 在未给标题时 MUST 按清单状态表决定:恰有一个 `planned` 行(不论是否还有已开工的行)→ 直接取该行的子标题(单子变更的 feature 由 creating-feature 预填了这一行,标题即父标题);表为空 → 直接采用父标题;表非空但已没有 `planned` 行(计划内的子变更都已开工)→ 向用户询问新子变更的标题,MUST NOT 静默采用父标题;有多个 `planned` 行 → 向用户列出这些行供选择,MUST NOT 自行挑一个。前两种情况 MUST NOT 询问。

#### Scenario: 单子变更不询问标题
- **WHEN** feature `feature/e5f6a7b8-login-crash` 的清单状态表只有一行 `planned`(标题 `e5f6a7b8-login-crash`),或状态表为空,用户经 creating-worktree 创建子变更且未给标题
- **THEN** 子变更分支 MUST 为 `worktree/e5f6a7b8-login-crash`,命令 MUST NOT 向用户询问标题

#### Scenario: 多个计划行时询问
- **WHEN** 清单状态表里有两行 `planned`,用户经 creating-worktree 创建子变更且未给标题
- **THEN** 命令 MUST 向用户列出这两行供选择,MUST NOT 自行挑一个

#### Scenario: 计划内的子变更都已开工后追加
- **WHEN** 清单状态表里有两行,状态都是 `in_progress`,用户经 creating-worktree 创建子变更且未给标题
- **THEN** 命令 MUST 向用户询问新子变更的标题,MUST NOT 静默采用父标题

#### Scenario: 已开工行旁只剩一个计划行
- **WHEN** 清单状态表里一行 `in_progress`、一行 `planned`,用户经 creating-worktree 创建子变更且未给标题
- **THEN** 命令 MUST 直接取那个 `planned` 行的子标题,MUST NOT 询问、MUST NOT 当作「表非空且无计划行」去询问新标题

### Requirement: 变更记录与确认门禁

清单的「变更记录」段 SHALL 逐条记录需求范围内的变更与裁决:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`,括号里的 slug 把条目归属到该子变更(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<slug>`);无标签的条目为 feature 级(影响整个需求的裁决、范围调整)。多仓场景下,若某条变更影响兄弟仓库的契约或实现,条目 SHOULD 注明受影响仓库(如 `影响: <repo>`),并在受影响兄弟仓库的清单里补写一条无括号子变更标签的 feature 级待确认条目(如 `- [ ] <YYYY-MM-DD> 来自 <repo>: <内容>`),以复用各仓既有 `finishing-feature` 待确认门禁。归属判定 MUST 只看括号标签,MUST NOT 用正文里的子变更名推断。子变更状态表的增/改/删与其记录条目 MUST 在 feature 分支上的同一个提交里写全;子变更执行过程中产生的裁决由做出裁决的会话以带标签的条目写到 feature 分支(路径限定提交)。确认 MUST 把 `- [ ]` 改为 `- [x]`;驳回 MUST 同样改为 `- [x]` 并在正文开头写「已驳回:」与后续处理——条目 MUST 保留,MUST NOT 删除;确认与驳回只能在 feature 分支上改(路径限定提交),MUST NOT 在子变更 worktree 里改。`/speccode:finishing-worktree` 落地前 MUST 读 feature 分支上的清单:带本子变更 slug 标签的 `- [ ]` 条目非空 → MUST 阻止并列出,提示先确认或驳回后重跑,MUST NOT 自动改清单;无标签的待确认条目不拦落地,只在报告里提示其数量。`/speccode:finishing-feature` 的门禁 MUST 检查全表:任何 `- [ ]` 条目(有无标签都算)→ MUST 阻止并列出。两道门禁每次运行重新读取(无状态);没有清单的旧式 feature 跳过。清单归档之后(feature 的 PR 合并之前),对已交付内容的小修正 MUST 以一条已确认条目记入归档清单的「变更记录」:`- [x] (<子 slug>) <YYYY-MM-DD> PR 阶段的修正:<改了什么、为什么、影响谁>(PR #<号>)`——修的是某个子变更交付的内容就带该子变更的标签,否则不带标签(feature 级);PR 号未知时省略括号;条目直接写 `- [x]`,表示修正由用户发起、不是逐条确认;条目与修正 MUST 在同一个提交里写全——先写条目,再与修正涉及的路径一起提交(修正是合并提交时:合并提交不带条目,条目写在合并之后修正的最后一个提交里,没有别的修正则单独成一个只改清单的提交),状态表 MUST 不变(见 git-workflow-lifecycle「finishing-feature 单 PR 流程」)。只与 trunk 同步、没有改本 feature 交付的内容(包括只解决冲突)时,不写条目。

#### Scenario: 待确认条目拦住子变更落地
- **WHEN** 清单变更记录里有 `- [ ] (a1b2c3d4-cart) 2026-12-01 改为按数量折扣……`,用户对 `worktree/a1b2c3d4-cart` 执行 finishing-worktree
- **THEN** 命令 MUST 在落地前阻止并列出该条目,MUST NOT 创建落地提交;用户把它改为 `- [x]` 后重跑 MUST 放行

#### Scenario: 无标签条目只拦 PR
- **WHEN** 清单里只有无标签的 `- [ ]` 条目,用户执行某个子变更的 finishing-worktree
- **THEN** 落地 MUST 放行(报告里提示 feature 级待确认的数量);finishing-feature MUST 阻止并列出这些条目

#### Scenario: 驳回保留条目
- **WHEN** 用户驳回一条待确认条目
- **THEN** 条目 MUST 变为 `- [x]` 并以「已驳回:」开头写明后续处理,MUST NOT 被删除;此后两道门禁都不再因它阻止

#### Scenario: 归属只看标签
- **WHEN** 一条待确认条目正文里提到 `a1b2c3d4-cart` 但没有括号标签
- **THEN** finishing-worktree 对 `worktree/a1b2c3d4-cart` MUST NOT 把它算作本子变更的待确认条目

#### Scenario: 归档后的修正记入变更记录
- **WHEN** 清单已归档到 `speccode/archive/<日期>-<slug>-feature/`,PR 合并之前修正了子变更 `a1b2c3d4-cart` 交付的一条有竞态的测试(PR #7)
- **THEN** 归档清单的「变更记录」MUST 多出一条 `- [x] (a1b2c3d4-cart) <日期> PR 阶段的修正:…(PR #7)`,与修正同在一个提交里;子变更状态表 MUST 不变

#### Scenario: 修正是合并提交时条目紧随其后
- **WHEN** 同步 trunk 出现冲突,解决冲突改动了子变更 `a1b2c3d4-cart` 交付的内容,此后没有别的修正
- **THEN** 合并提交 MUST NOT 带条目;紧随其后的提交(路径限定,只改清单)MUST 多出那条 `- [x] (a1b2c3d4-cart) <日期> PR 阶段的修正:…`;子变更状态表 MUST 不变

#### Scenario: 跨仓契约变更经兄弟仓待确认门禁拦住
- **WHEN** 仓 A 的接口字段变更在兄弟仓 B 的清单里补了一条 feature 级条目 `- [ ] 2026-12-15 来自 repo-a: 响应字段改为 total_cents`
- **THEN** 仓 B 执行 `/speccode:finishing-feature` 时 MUST 被待确认门禁阻止,直到确认同步完成并改为 `- [x]`
