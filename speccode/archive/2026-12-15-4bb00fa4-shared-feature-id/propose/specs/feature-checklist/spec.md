# feature-checklist Delta Specification

## MODIFIED Requirements

### Requirement: 清单结构

清单文档 SHALL 含五个二级段落,顺序固定:`概要`(目标、动机、范围、不做,以及可选的「关联仓库」,由 exploring 结论整理)、`约定`(写入方式、不可变规则、跨仓依赖与变更记录约定及测试约定)、`子变更状态表`、`留给 proposing 的细节`、`变更记录`。清单结构的唯一来源 SHALL 是模板文件 `skills/creating-feature/feature-template.md`;`creating-feature` MUST 复制模板、填入概要段(单仓需求「关联仓库」可留空或写「无」,多仓需求填写兄弟仓、主仓/契约锚点及建议合并顺序),并按下一条的规定预填子变更状态表;其余段落保留模板给出的初版说明。`约定` 段 SHALL 由模板预置「测试来源」与「测试命令」两条占位,首次 `/speccode:testing` 时填写(见 test-branch-loop)。`约定` 段 SHALL 同时预置「变更记录」规则(条目格式、归属标签、跨仓影响同步记法、确认与驳回的记法、两道门禁,见「变更记录与确认门禁」)与「子变更状态表」各状态的写入者(creating-feature 预填 `planned` → creating-worktree 翻 `in_progress` → testing 翻 `testing` → finishing-worktree 翻 `done`;`cancelled` 只经 feature 分支上的显式编辑加记录条目)及跨仓依赖写法(`<repo>:<sub-slug>`)。

#### Scenario: 模板包含五段与关联仓库条目
- **WHEN** 检查 `skills/creating-feature/feature-template.md`
- **THEN** 它 MUST 依次含二级标题 `概要`、`约定`、`子变更状态表`、`留给 proposing 的细节`、`变更记录`，且 `概要` 段含「关联仓库」条目、`约定` 段含跨仓依赖与跨仓变更记录说明

#### Scenario: 概要段承接探索结论
- **WHEN** exploring 的结论(目标、动机、范围、不做,及多仓场景下的关联仓库与合并顺序)已在会话内经用户确认,随后执行 creating-feature
- **THEN** 清单概要段的对应条目 MUST 填入这些结论

### Requirement: 子变更状态表

子变更状态表 SHALL 逐行列出该 feature 的子变更,列固定为「子变更 / 分支 / 依赖 / 状态 / 说明」;状态取值 MUST ∈ `{planned, in_progress, testing, done, cancelled}`。「依赖」列用于标注仓内前置子变更(`<子 slug>`)或跨仓前置依赖(`<repo>:<sub-slug>`,含 `:` 以与仓内依赖区分);无依赖写 `—`。`/speccode:creating-feature` MUST 用探索结论里「范围」段逐条列出的子变更预填状态表:每个子变更一行 `| <编号>-<子标题> | — | — | planned | <说明> |`(探索结论明确给出依赖时一并填入「依赖」列);只有一个子变更时该行的标题 MUST 是本需求的标题;结论里没有列出子变更时表保持为空。`/speccode:creating-worktree` 每创建一个子变更,MUST 在 feature worktree 里把该标题已有的 `planned` 行改为 `in_progress` 并填上分支名(没有对应 `planned` 行时新增一行),并提交到 feature 分支。`/speccode:testing` 把子变更真实合并进测试分支之后,MUST 把该子变更的行翻成 `testing` 并带路径限定提交到 feature 分支(已是 `testing` 则不动;没有行需要翻转时 MUST NOT 提交——无变化的路径限定提交会以 nothing to commit 退出非零,那不是回写失败);回写失败 MUST NOT 回滚合并。`/speccode:finishing-worktree` 在子变更落地到 feature 分支(带 `Speccode-Sub` trailer 的 squash 提交)之后,MUST 把该子变更的行翻成 `done`(不论它之前是 `in_progress` 还是 `testing`)并带路径限定提交到 feature 分支;该回写提交 MUST NOT 写进清单的变更记录;回写失败 MUST NOT 回滚落地提交,`--resume` MUST 补做。清单行与 trailer 不一致时,命令 MUST 报告并提示补回写,MUST NOT 自动改清单。取消子变更:已落地(`done`)的行 MUST NOT 取消(只能新增子变更修正);未落地的子变更取消时,其 worktree 与分支若还在 MUST 先经 `/speccode:finishing-worktree` 的丢弃路径清理,再在 feature 分支上把行改成 `cancelled` 并写一条带该子变更 slug 标签的变更记录条目(同一提交);`cancelled` 行不参与 trailer 检查、不计为在飞。

#### Scenario: 跨仓依赖记入依赖列
- **WHEN** 多仓大型改造中 `web-frontend` 的子变更 `a1b2c3d4-store` 依赖 `order-service` 的子变更 `a1b2c3d4-api`
- **THEN** 清单状态表保持 5 列不变，该行的「依赖」列记为 `order-service:a1b2c3d4-api`

### Requirement: 变更记录与确认门禁

清单的「变更记录」段 SHALL 逐条记录需求范围内的变更与裁决:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`,括号里的 slug 把条目归属到该子变更(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<slug>`);无标签的条目为 feature 级(影响整个需求的裁决、范围调整)。多仓场景下,若某条变更影响兄弟仓库的契约或实现,条目 SHOULD 注明受影响仓库(如 `影响: <repo>`),并在受影响兄弟仓库的清单里补写一条无括号子变更标签的 feature 级待确认条目(如 `- [ ] <YYYY-MM-DD> 来自 <repo>: <内容>`),以复用各仓既有 `finishing-feature` 待确认门禁。归属判定 MUST 只看括号标签,MUST NOT 用正文里的子变更名推断。子变更状态表的增/改/删与其记录条目 MUST 在 feature 分支上的同一个提交里写全;子变更执行过程中产生的裁决由做出裁决的会话以带标签的条目写到 feature 分支(路径限定提交)。确认 MUST 把 `- [ ]` 改为 `- [x]`;驳回 MUST 同样改为 `- [x]` 并在正文开头写「已驳回:」与后续处理——条目 MUST 保留,MUST NOT 删除;确认与驳回只能在 feature 分支上改(路径限定提交),MUST NOT 在子变更 worktree 里改。`/speccode:finishing-worktree` 落地前 MUST 读 feature 分支上的清单:带本子变更 slug 标签的 `- [ ]` 条目非空 → MUST 阻止并列出,提示先确认或驳回后重跑,MUST NOT 自动改清单;无标签的待确认条目不拦落地,只在报告里提示其数量。`/speccode:finishing-feature` 的门禁 MUST 检查全表:任何 `- [ ]` 条目(有无标签都算)→ MUST 阻止并列出。两道门禁每次运行重新读取(无状态);没有清单的旧式 feature 跳过。清单归档之后(feature 的 PR 合并之前),对已交付内容的小修正 MUST 以一条已确认条目记入归档清单的「变更记录」:`- [x] (<子 slug>) <YYYY-MM-DD> PR 阶段的修正:<改了什么、为什么、影响谁>(PR #<号>)`——修的是某个子变更交付的内容就带该子变更的标签,否则不带标签(feature 级);PR 号未知时省略括号;条目直接写 `- [x]`,表示修正由用户发起、不是逐条确认;条目与修正 MUST 在同一个提交里写全——先写条目,再与修正涉及的路径一起提交(修正是合并提交时:合并提交不带条目,条目写在合并之后修正的最后一个提交里,没有别的修正则单独成一个只改清单的提交),状态表 MUST 不变(见 git-workflow-lifecycle「finishing-feature 单 PR 流程」)。只与 trunk 同步、没有改本 feature 交付的内容(包括只解决冲突)时,不写条目。

#### Scenario: 跨仓契约变更经兄弟仓待确认门禁拦住
- **WHEN** 仓 A 的接口字段变更在兄弟仓 B 的清单里补了一条 feature 级条目 `- [ ] 2026-12-15 来自 repo-a: 响应字段改为 total_cents`
- **THEN** 仓 B 执行 `/speccode:finishing-feature` 时 MUST 被待确认门禁阻止，直到确认同步完成并改为 `- [x]`
