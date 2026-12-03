## MODIFIED Requirements

### Requirement: 变更记录与确认门禁

清单的「变更记录」段 SHALL 逐条记录需求范围内的变更与裁决:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`,括号里的 slug 把条目归属到该子变更(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<slug>`);无标签的条目为 feature 级(影响整个需求的裁决、范围调整)。归属判定 MUST 只看括号标签,MUST NOT 用正文里的子变更名推断。子变更状态表的增/改/删与其记录条目 MUST 在 feature 分支上的同一个提交里写全;子变更执行过程中产生的裁决由做出裁决的会话以带标签的条目写到 feature 分支(路径限定提交)。确认 MUST 把 `- [ ]` 改为 `- [x]`;驳回 MUST 同样改为 `- [x]` 并在正文开头写「已驳回:」与后续处理——条目 MUST 保留,MUST NOT 删除;确认与驳回只能在 feature 分支上改(路径限定提交),MUST NOT 在子变更 worktree 里改。`/speccode:finishing-worktree` 落地前 MUST 读 feature 分支上的清单:带本子变更 slug 标签的 `- [ ]` 条目非空 → MUST 阻止并列出,提示先确认或驳回后重跑,MUST NOT 自动改清单;无标签的待确认条目不拦落地,只在报告里提示其数量。`/speccode:finishing-feature` 的门禁 MUST 检查全表:任何 `- [ ]` 条目(有无标签都算)→ MUST 阻止并列出。两道门禁每次运行重新读取(无状态);没有清单的旧式 feature 跳过。清单归档之后(feature 的 PR 合并之前),对已交付内容的小修正 MUST 以一条已确认条目记入归档清单的「变更记录」:`- [x] (<子 slug>) <YYYY-MM-DD> PR 阶段的修正:<改了什么、为什么、影响谁>(PR #<号>)`——修的是某个子变更交付的内容就带该子变更的标签,否则不带标签(feature 级);PR 号未知时省略括号;条目直接写 `- [x]`,表示修正由用户发起、不是逐条确认;条目与修正 MUST 在同一个提交里写全——先写条目,再与修正涉及的路径一起提交(修正是合并提交时:合并提交不带条目,条目写在合并之后修正的最后一个提交里,没有别的修正则单独成一个只改清单的提交),状态表 MUST 不变(见 git-workflow-lifecycle「finishing-feature 单 PR 流程」)。只与 trunk 同步、没有改本 feature 交付的内容(包括只解决冲突)时,不写条目。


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
