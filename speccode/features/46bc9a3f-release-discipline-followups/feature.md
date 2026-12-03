# feature/46bc9a3f-release-discipline-followups — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:把 0.9.0 发版评审留下的三条发布纪律后续落实。① `support/speccode-workflow/SKILL.md`「发布纪律」给发版 chore 预置一份可勾选的任务清单(版本号与 CHANGELOG 定稿同提交、`v<version>` tag、GitHub Release、核实 npm 上线);② 门面守卫 `tests/docs-alignment.test.mjs` 里契约升级句的断言补两个分支——最新发布段自己没有 bump(零 bump 发版)时接受「未升」写法、`[Unreleased]` 的首个 bump 必须接上一发布段的终点——并把判定逻辑抽成可自测的函数;③ `hook-event-integration` 规格补正向场景「不读 stdin 且退出 0 的 hook 按成功处理」。
- **动机**:0.9.0 发版评审的 Minor 3、Minor 4 与 Recommendation 2(见 `speccode/archive/2026-12-03-661a685e-release-0-9-0/propose/tasks.md`「留到发版后另开变更」),以及 run-hook 修复评审的建议 1。①这次的发版清单漏了 GitHub Release,0.8.0 的清单连 tag 都没写——「版本发布纪律」那一段的步骤没有落到可勾选的清单上。②守卫在零 bump 发版时只能变红(消息里写着处理办法),下一个不含契约变更的发版会撞上;新 bump 与上一发布段不衔接时(例如 `[Unreleased]` 记 `5 → 6` 而上一段止于 4)无人发现。③run-hook 修复钉住的不变量「退出 0 的 hook 必须报 ok:true」在规格里只由失败语义的封闭列举蕴含,没有正向场景。
- **范围**:`support/speccode-workflow/SKILL.md`(发版 chore 的任务清单模板;不写版本号与测试数量字面量——门面守卫钉着这份文件);`tests/docs-alignment.test.mjs`(判定逻辑抽成函数 + 自测用例);`speccode/spec/hook-event-integration/spec.md` 经 delta 新增一个场景;`CHANGELOG.md` 的 `[Unreleased]`。子变更:`release-discipline-followups`(单子变更沿用父标题)。
- **不做**:不改 npm 发布工作流——改用 trusted publishing / OIDC 要先在 npmjs.com 的包设置里配置 Trusted Publisher(由维护者在网站上操作);官方文档的要求:npm CLI ≥ 11.5.1、Node ≥ 22.14、GitHub 托管 runner,工作流加 `permissions: id-token: write`,不需要登录步骤,新建的信任配置须在两天内完成首次成功发布;另,「带 Bypass 2FA 的令牌直接发布」的移除日期本次未能在官方文档页面上复核。不改 `plugin-packaging` 规格「版本发布纪律」的文字;不改引擎。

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
| 46bc9a3f-release-discipline-followups | worktree/46bc9a3f-release-discipline-followups | — | in_progress | 发版 chore 的任务清单模板;门面守卫的零 bump 分支与 bump 衔接检查(判定逻辑可自测);hook-event-integration 正向场景 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

- 定层建议:Tier 1(`/speccode:applying` 手动实现);含一条规格 delta(`hook-event-integration` 新增场景),按标准档生成 design.md 与 `specs/`。
- 守卫自测的做法:把「选段 → 取 bump → 逐级 +1 → 终点 = `CONTRACT_VERSION` → 两版句子」的判定抽成一个纯函数(输入 CHANGELOG 各段文本与两版 DESIGN 文本),对真实文件调用一次,再用合成的段文本覆盖「刚发版 / 发版后首个无 bump 的 Unreleased / Unreleased 有 bump 且衔接 / 不衔接 / 零 bump 发版」几种状态。
- 零 bump 写法由守卫固定下来(例如 EN「The contract version was not raised since the previous release」/ CN「契约版本相对上一个发布版未升」);现在的两版句子不在本次改动——它们在真的出现零 bump 发版时才改。
- 发版清单模板不写版本号字面量、不写测试数量(`support/speccode-workflow/SKILL.md` 在门面守卫的覆盖范围内);首次发布后的措辞不再列为一步——「待首次发布」类措辞已由门面守卫拦住。

## 变更记录

- 2026-12-03 建立需求。
