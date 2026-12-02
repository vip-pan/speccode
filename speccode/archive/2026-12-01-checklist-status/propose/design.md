# Design: checklist-status

## Context

- 已落地(feature-worktree、landing、testing):清单 `speccode/features/<slug>/feature.md` 是单一事实来源(概要 / 约定 / 子变更状态表 / 留给 proposing 的细节 / 变更记录);子变更经 trailer 判定已落地;`finishing-feature` 门禁 = 清单行 + trailer(过渡期加 children);`testing` 把合入测试分支的行翻成 `testing`。
- **用户已定的清单规则**(2026-11-29 探索定稿):清单只经 feature worktree 写入;已开始的子变更可增/改/删——变更记录与变更在同一个 commit 写全(改了什么、为什么、影响谁),条目带待确认复选框;`finishing-worktree` 落地前本子变更、`finishing-feature` 发 PR 前整个清单须无待确认条目;已落地的子变更只能新增子变更去修正。status 按位置自适应(子变更内 / feature 内 / trunk 只读在飞清单),全部只读派生。
- **现状核对(2026-12-01)**:
  - 模板的「变更记录」只有 `- <创建日期> 建立需求。`;「约定」段没有条目格式,也没有各状态由谁回写的完整说明。本仓清单的「约定」段是探索时自写的(含变更记录与门禁两条),但没有任何命令执行这两道门禁。
  - 本仓清单此刻有 3 条 `- [ ]` 条目,都是无标签的(正文里提到子变更名):2 条来自 remove-knowledge-language 的执行裁决,1 条来自 feature-worktree。`finishing-worktree` / `finishing-feature` 现行正文都不读变更记录。
  - `/speccode:status` 现行正文:对账 → 按 state 渲染分支列表与 children 树 → orphans / conflicts → `lint-state` → `list-memory` 滞留 → config 摘要。看不到清单、trailer、`testing` 行、待确认条目、测试分支;在子变更 worktree 里也只是列 state。
  - 「本子变更的待确认条目」需要机器可读的归属:现有条目只能靠正文里的子变更名,不可靠。
  - 在飞 feature 的发现(总览位置):编号 feature 分支名可经 `parse-branch` 判定(D5 最终只按清单);旧式 `<type>/<slug>` 分支是否在飞看它上面有没有清单(`git cat-file -e <分支>:speccode/features/<slug>/feature.md`)——本仓的 `feature/git-native-flow` 属于后者。creating-feature 创建时不推送,所以在飞 feature 只在本地分支里。
  - `finishing-worktree` 的收尾仍调用 `feature-progress`(对旧式父实体无意义,过渡期保留,remove-state-memory 移除);status 不再依赖它。
  - `/speccode:testing` 首次真实使用(2026-12-01):只合 feature 分支的路径通过后引导 finishing-feature,而清单还有 3 行 `planned`——引导过早。

## Goals

- 变更记录成为可执行的门禁:条目有归属、有确认/驳回的记法,两个收尾命令在正确的时点拦住。
- status 在任何位置都能回答「现在在哪、下一步是什么」,数据全部来自 git 与清单文档;不写任何东西。
- 规则进模板,新清单自带;本仓现有的无标签条目有明确的归属规则。

## Non-Goals

- 移除 state / reconcile / memory 与 `feature-progress`(remove-state-memory)。
- init / reset 的 trunk 限制(remove-state-memory)。
- 清单状态词表的改动;`status` 之外的渲染(例如 IM 通知)。
- README / DESIGN 对 status 的描述(lite-engine-docs)。

## Decisions

### D1 变更记录条目的格式与归属

- 条目固定形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`:复选框之后、括号里的 slug 把条目归属到该子变更;`(<子 slug>)` = 子变更列的值(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<slug>`)。
- 无标签的条目 = feature 级(影响整个需求的裁决、范围调整):只在 finishing-feature 的 PR 门禁里拦。
- 归属判定只看括号标签,不看正文(MUST NOT 用正文里的子变更名猜归属)。本仓现有的 3 条无标签待确认条目因此是 feature 级——它们本来就是对已落地子变更的执行裁决,该拦的是 PR 而不是后续子变更的落地。
- 同一提交规则:子变更状态表的增/改/删(预填行的增删、拆分、取消)与其记录条目 MUST 在 feature 分支上的同一个提交里写全;子变更执行过程中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)——变更本身在子变更分支上,记录在 feature 分支上,这是跨分支的固有情形,不适用同一提交规则。

### D2 确认与驳回

- 确认:把 `- [ ]` 改成 `- [x]`(可以在条目末尾补一句确认时的处理)。驳回:同样改成 `- [x]`,并在条目正文开头加「已驳回:」与其后续处理——条目保留为记录,MUST NOT 删除。
- 确认 / 驳回只能在 feature 分支上改(feature worktree 或旧式集成分支的检出,路径限定提交);MUST NOT 在子变更 worktree 里改。

### D3 两道门禁(只读,不改清单)

- **finishing-worktree**:新增一节「确认门禁」,位于「推导进度」之后、「变更文档检查」之前,两条路径(trunk 与本地 squash)共用:读 feature 分支上的清单(`git -C <主仓根> show <目标分支>:speccode/features/<父 slug>/feature.md`)的「变更记录」段,解析出 `- [ ]` 条目;带本子变更 slug 标签的非空 → 阻止,逐条列出,提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以『已驳回:』开头)后重跑」并退出。清单不存在(无清单的旧式 feature)→ 跳过。无标签的待确认条目不拦落地,只在报告里提示一句「feature 级待确认 N 条,发 PR 前须清零」。
- **finishing-feature**:「门禁」第 1 条(清单门禁)之后加第 2 条「待确认门禁」:全表任何 `- [ ]` 条目(有无标签都算)→ 阻止并列出,提示同上。无清单 → 跳过。
- 两道门禁都 MUST NOT 自动改清单;`--resume` 无状态(每次重新读)。finishing-worktree 经 `git show` 读 feature 分支上的清单;finishing-feature 在 feature 的检出里读同一清单——它的护栏保证检出里没有未提交改动,所以检出即分支。
- 条目解析:只认「变更记录」段里以 `- [ ]` 开头(允许一个前导空格)的行;标签用正则 `^- \[ \] \((<slug>)\) ` 提取,slug 匹配 `[a-z0-9-]+`。

### D4 取消子变更

- 已落地(`done`)的行 MUST NOT 取消(只能新增子变更修正);`cancelled` 只用于尚未落地的子变更。
- 顺序:其 worktree / 分支若还在,先经 `/speccode:finishing-worktree` 的丢弃路径清理(显式要求、逐字 `discard`);然后在 feature 分支上把行改成 `cancelled`,并写一条带该 slug 标签的记录条目(同一提交)。
- `cancelled` 行不参与 trailer 检查、不参与在飞判定(finishing-feature 门禁与 testing 已如此)。

### D5 status:按位置自适应的只读报告

- 位置判定只看清单(不看分支名、不读 state,旧式与编号 feature 同一规则,remove-state-memory 之后也不用改)——当前分支上带清单 → **feature 内**;当前分支名出现在某个在飞 feature 的清单「子变更状态表」分支列 → **子变更内**;其他(trunk、无关分支)→ **总览**。
- **子变更内**:自身阶段 = 清单行的状态(`git -C <主仓根> show <feature 分支>:speccode/features/<父 slug>/feature.md` 里本子变更的行)+ 落地判定(feature 分支上有没有 `Speccode-Sub` trailer,锚定正则)+ 变更文档是否已归档(`speccode/archive/*-<子 slug>/` 是否存在)+ 本子变更的待确认条目;然后列出父清单的状态表与全部待确认条目;下一步提示(`in_progress` 且变更文档未归档 → 继续文档链(propose → plan → 执行 → syncing → archiving);已归档未落地(非 `testing` 行)→ 可选 testing,再 finishing-worktree;`testing` → 测试通过后 finishing-worktree;已落地 → `finishing-worktree --resume` 完成清理——分支与 worktree 已清理时无法在该 worktree 内运行)。
- **feature 内**:清单进度(各状态行数与行)、清单与 trailer 的一致性(与 finishing-feature 门禁同一套判定,只读报告,不阻止)、待确认条目(全部,标注归属)、在飞子变更的 worktree(`git -C <主仓根> worktree list` 里分支名等于清单分支列的那些——编号与旧式同一规则)、测试分支(`<测试分支>` 是否存在;存在则列出它已包含的清单分支——`git -C <主仓根> branch --merged <测试分支>` 与清单分支列的交集;`--merged` 按 tip 判定,合入后又有新提交的子变更分支不在列表里)、反向检查的范围 `origin/<default-branch>..<feature 分支>`(没有远端引用时改用本地 `<default-branch>`,两者都没有则标「无法核对范围」——只读命令不 fetch)、下一步(下一个 `planned` 行 → creating-worktree;全部 done/cancelled 且无待确认 → finishing-feature)。
- **总览**:测试 worktree(`<worktree_dir>/test/`)与在飞 feature 自己的 worktree 不算「未登记」;在飞 feature = 本地分支中带清单的(`git for-each-ref refs/heads` 逐个 `git cat-file -e <分支>:speccode/features/<slug>/feature.md`;已归档的 feature 分支上不再有清单,自然不在列);每个 feature 一行(进度 done/总行数、待确认数、是否有 worktree 检出);其下的子变更 worktree 按 feature 归并缩进显示;测试分支一行;没有在飞 feature → 打印「当前没有在飞的 feature」。MUST NOT 列出已归档的 feature(清单目录不在、归档目录在)。
- **过渡期块**(state 仍在时):对账的 orphans / conflicts、`lint-state` 警告、滞留记忆各一行,标注「过渡期(state 仍在)」;lite 模式(无引擎)只给派生报告(纯 git),跳过过渡期块与对账,并声明「lite 模式:未做对账与状态推进」(`lite-degradation` 规格仍在生效)。对账仍带 `--advance-pr`(唯一的既有自愈写,remove-state-memory 移除)。
- 输出 MUST 只读:MUST NOT 调用任何写 verb(`write-state` / `write-memory` 等),MUST NOT 改清单。

### D6 testing 的引导修正

- 「执行测试」末尾只合入 feature 分支的路径:通过 → 清单里还有 `planned` 行 → 引导下一个子变更经 `/speccode:creating-worktree` 开始;没有 → 引导 `/speccode:finishing-feature`。未通过 → 不变(经 creating-worktree 开修复子变更)。

### D7 模板

- 模板「约定」段加一条「变更记录」规则(条目格式、归属标签、确认 / 驳回的记法、两道门禁),并把「子变更状态表」那条扩成各状态的写入者:creating-feature 预填 `planned` → creating-worktree 翻 `in_progress` → testing 翻 `testing` → finishing-worktree 翻 `done`;`cancelled` 只经 feature 分支上的显式编辑(+ 记录条目)。仍是五段。

### D8 引擎零改动

- status 所需 verb 均已存在;门禁与总览是纯 git + 清单解析。`feature-progress` 不再被 status 使用;finishing-worktree 收尾里的调用过渡期保留。

## Risks

- **R1 历史条目无标签**:按 feature 级处理,拦 PR 不拦落地——与它们的实际性质一致;若用户想归到某个子变更,加标签即可。→ 缓解:门禁的报告里列出无标签条目。
- **R2 总览要读多个分支的清单**:在飞 feature 通常个位数,`git show` 代价小。→ 缓解:只读在飞 feature(带清单),不扫全部引用。
- **R3 过渡期两套并存**:派生报告与 state 行可能不一致(例如 state 说 in_progress、清单说 done)。→ 缓解:过渡期块单独标注;以派生报告为准。
- **R4 门禁被绕过**:用户在子变更 worktree 里改清单副本。→ 缓解:finishing-worktree 的门禁经 `git show` 读 feature 分支上的清单,副本的改动不生效;finishing-feature 的门禁在 feature 的检出里读,其护栏保证检出里没有未提交改动;「清单只经 feature worktree 写入」的既有规则与守卫仍在。

## Open Questions

以下四项向用户提出后先按推荐项写成,2026-12-01 经用户确认(清单变更记录已勾选):

- **Q1 待确认条目的归属标记**——推荐:条目 `- [ ] (<子 slug>) …` 的括号标签;无标签 = feature 级(D1)。备选:变更记录下按子变更分小节(`### <子 slug>`)。
- **Q2 驳回的记法**——推荐:`- [x]` + 「已驳回:」开头,条目保留(D2)。备选:删除条目。
- **Q3 过渡期的 state 行**——推荐:作为单独标注的「过渡期」块附在派生报告之后,lite 模式跳过(D5)。备选:现在就从 status 里删掉对账 / lint / 记忆行。
- **Q4 取消子变更的顺序**——推荐:先经 finishing-worktree 丢弃路径清理,再在 feature 分支改行 + 记录(同一提交)(D4)。备选:先改行再清理。
