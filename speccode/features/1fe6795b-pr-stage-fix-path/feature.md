# feature/1fe6795b-pr-stage-fix-path — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:给 `finishing-feature` 补一条「清单归档之后、PR 合并之前」的修正路径:CI 变红、评审要求修改或与 trunk 冲突时,小修正直接追加提交到 feature 分支,并在归档清单的「变更记录」里留痕;超出界限的修正不在本 PR 里做,停下交给用户决定。
- **动机**:2026-12-03 交付 #77 时,清单已归档、PR 已开,CI 因一条有竞态的测试变红。清单约定「已落地的子变更不能改删,只能新增一个子变更去修正」,但开子变更需要清单还在 `speccode/features/` 下,而 finishing-feature 在建 PR 之前就归档了它;归档之后 finishing-feature 的进度表只剩「PR 开着 → 轮询 / 关闭或冲突 → 报错 / 查不到 → 三选一」,没有「PR 需要改代码」这一行。当时是直接在 feature 分支补提交并在归档的 tasks.md 里留痕——解决了问题,但流程里没有这条路径,等于绕过了子变更的评审与「落地后不可改」的约定。
- **范围**:`skills/finishing-feature/SKILL.md`(新节「PR 阶段的修正」+ 进度表一行 + 护栏);`skills/creating-feature/feature-template.md`(「已落地的子变更…」那条约定追加指向新节的半句,原文保留);规格 delta 两份——`git-workflow-lifecycle` MODIFIED「finishing-feature 单 PR 流程」、`feature-checklist` MODIFIED「变更记录与确认门禁」;`docs/DESIGN.md` / `docs/DESIGN_CN.md` §8 各加一条;`support/speccode-workflow/SKILL.md` 的原生链路加一条说明;`AGENTS.md`「单 PR 直通 trunk」那条加一句;`tests/cli.test.mjs` 加措辞守卫;`CHANGELOG.md` 的 `[Unreleased]` 加一条 Changed。子变更:`pr-stage-fix-path`(单子变更沿用父标题)。
- **不做**:不改引擎(无 verb / tool 变化,契约版本不变);不新增 hook 事件;不改「PR 被关闭或冲突 → 报错退出」的既有行为(修正路径由用户发起,命令不自动进入);不做 CI 状态查询(`query-pr` 的状态集不变);不提供「重开子变更」的轻量路径(超出界限的修正是另一个 feature 的事);README 与 CONTRIBUTING 不动(细节留在设计文档)。

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| 1fe6795b-pr-stage-fix-path | worktree/1fe6795b-pr-stage-fix-path | — | in_progress | finishing-feature 的「PR 阶段的修正」:skill 新节 + 模板指针 + 规格 delta + DESIGN 双语 + 守卫 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

- 定层建议:Tier 1 标准档(有规格 delta → proposal + 精简 design.md + `specs/` + tasks,`/speccode:applying` 手动实现)。design 的 Decisions 至少要定:界限怎么表述(修的是已交付内容自身的缺陷,或只是与 trunk 同步;不新增行为 / 能力、不扩大归档提案的范围)、记录写在哪里(归档清单的「变更记录」,一条已确认条目,与修正同一次提交)、修正提交不带 `Speccode-Sub` trailer、同步 trunk 用 merge 不用 rebase、动引擎代码或行为才强制 code review。
- 已知的测试钉子(改动时保留原文):`tests/cli.test.mjs` 逐字钉着模板里的「**已落地的子变更**不能改删,只能新增一个子变更去修正」与 finishing-feature 的多处措辞;`AGENTS.md` 也被 `tests/cli.test.mjs` 钉着若干句子。
## 变更记录

- 2026-12-03 建立需求。
