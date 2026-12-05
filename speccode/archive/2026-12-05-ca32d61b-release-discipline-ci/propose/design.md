# Design: release-discipline-ci

## Context

- `CHANGELOG.md` 没有一级标题,第 1 行就是最新版本标题;发版提交把 `## [Unreleased]` 改名为 `## [x.y.z] - YYYY-MM-DD`,不保留空的 `[Unreleased]` 段,文末的 `[Unreleased]:` 引用留着。文末链接引用 22 行 = `[Unreleased]` + 21 个版本;仓库 20 个 tag(`v0.2.0` … `v0.9.2`;`v0.2.3` 是 annotated tag,其余 19 个轻量),没有 `v0.1.0`——首发的 `[0.1.0]` 是 `commit/` 链接,`[0.2.0]` 的比较基线是那个提交。
- 现有守卫(`tests/docs-alignment.test.mjs`):`split(/^## /m)` 解析版本段、每个 manifest 版本有对应版本段、`contractUpgradeProblems`。由此带来的解析陷阱:最后一段的字符串里包含文末全部链接引用行。
- tag 快照与工作区的差异(实测):20 个带 tag 的版本段里 17 个逐字节相同;`[0.2.3]`、`[0.2.4]`、`[0.2.5]` 只差正文顶部的一行 `> EN:`(提交 `7b72560` 在发版之后补的,首个包含它的 tag 是 `v0.2.6`)。
- CI 的默认 checkout 是浅克隆且不带 tag(`git … fetch --no-tags --prune … --depth=1`),三种事件(PR、push main、tag 推送)下都没有完整的 tag 集合;`fetch-tags: true` 在浅克隆下取回全部 tag(已按 checkout 源码模拟验证),真实 Actions 运行待 PR 证实。
- action:`actions/checkout@v4` → v4.4.0、`actions/setup-node@v4` → v4.4.0,运行时都是 node20;`@v5` 起是 node24;setup-node v6 起不再写 `always-auth`,v7 起不再导出占位的 `NODE_AUTH_TOKEN`。当前最新:checkout v7.0.1、setup-node v7.2.0。
- 发版时间线(本地时间):0.9.0 定稿 12-03 01:29、合并 01:35;0.9.1 定稿 12-04 10:46、合并 10:51;0.9.2 定稿 12-04 22:44、合并 12-05 01:26、tag 01:35。三版的标题日期都等于定稿提交的本地日期。

## Goals

- CHANGELOG 的链接引用、最新发布段与 manifest 的关系、已发布段的条目,都由守卫钉住,不再靠发版时人工核对。
- CI 运行不再带 Node 20 弃用告警;发布日志不再带 `always-auth` 告警。
- 发布纪律文本与两次发版的实际做法一致;「标题日期取哪一天」有明文约定。

## Non-Goals

- 不发版;`npm-publish.yml` 的升级只能在下次推 tag 时验证。
- 不改 0.9.2 的标题日期(用户决定保持定稿当天 `2026-12-04`)。
- 不改 npm 的认证方式(trusted publishing 是独立的变更)。
- 不把 action 钉到完整提交 SHA。
- 不统一「是否保留空的 `[Unreleased]` 段」。
- 不为「定稿前后条目逐字节相同」(PR 阶段的核对)写守卫——已发布段守卫只管打了 tag 之后。

## Decisions

1. **三条守卫都落在 `tests/docs-alignment.test.mjs`**,与现有的 CHANGELOG 守卫同一文件;解析逻辑(`MANIFESTS` / `manifestVersions()` / `changelogSections()`)上提为模块级,同一文件只留一份。被否的备选:另起一个测试文件——会让同一份解析在两处各写一遍。
2. **「条目没被删」从发布 tag 派生,不用指纹表。** 被否的备选:测试里维护「每个版本段的指纹」表(每次发版加一行,忘加即红)——那是一张手工登记表,与本仓「无注册表,全部派生」相悖;同一提交里既改条目又改表就能绕过。代价:守卫依赖检出里有 tag。
3. **缺 tag 时 fail-closed**(先例:`tests/conflict-markers.test.mjs` 的 `requireCheckout`)。合法无 tag 的只有两种:最新发布版本(已合并、tag 未推)、首个版本(CHANGELOG 自己用提交链接声明)。消息里给出补救(`fetch-tags: true` 或 `fetch-depth: 0`;副本里 `git fetch <源> '+refs/tags/*:refs/tags/*'`)。
4. **比较口径:只比正文。** 标题日期不参与——用户决定 0.9.2 的日期保持定稿当天;尾随的链接引用不参与——每次发版都改 `[Unreleased]:` 的基线,它尾随在最后一段里。`SUMMARY_BACKFILLED`(0.2.3 / 0.2.4 / 0.2.5)是一张不再增长的历史例外表:自 v0.2.6 起每个 tag 快照里本版本段都已带 `> EN:` 行。
5. **checkout 用 `fetch-tags: true`,不用 `fetch-depth: 0`**:浅克隆即可,tag 仍全量取回,不拉全量历史。
6. **action 升到 `@v7`**(移动的主版本 tag,与现状的引用方式一致);`node-version`、`registry-url` 等输入不变。
7. **日期约定:取定稿当天(本地日期),跨到次日不回改。** 依据见 Context 的发版时间线;三版都已符合,不需要回改任何一版。守卫不读标题日期的值(链接引用守卫只钉格式),所以这条只能靠纪律文本与评审。
8. **守卫 1 的状态表自测、守卫 3 的纯函数自测**与 `contractUpgradeProblems` 的自测同一形态:纯函数对合成文本逐状态断言,真文件用例只有一条。
9. **比检出最新发布版本更新的 tag 不算「段被删」(终审后的修复)。** tag 全仓共享,在飞 worktree 从更早的 trunk 切出:每发一版,它们的 CHANGELOG 里都没有新版本段,原判据会把每个在飞分支的全量都变红在 speccode 自己的落地门禁上,消息还指向「段被删」。判定按 `x.y.z` 三段数值比较,不用祖先关系——浅克隆检出里 `git merge-base --is-ancestor` 对除被检出提交以外的所有 tag 都返回假(实测:浅克隆取回 tag 后,20 个 tag 里只有指向被检出提交的那一个算 HEAD 的祖先;把 HEAD 换成一个无父提交模拟 PR 的合并提交,一个也不是),按祖先关系会把 CI 里的守卫废掉。代价:检出里删掉自己最新的发布段(它的 tag 已存在)守卫 3 不报。只删段、或连它的链接引用一起删时,由同文件的另外两条守卫兜住——manifest 仍载该版本而第一个发布段已不是它、该版本的链接引用成为孤儿;连三处 manifest 一起回退(等于撤销整次发版,如 revert 发版提交)则没有守卫报,那是有意违反规格的动作,不设防。判据假设线性发版:维护线发版(版本号比最新发布版小的 tag)仍会让在飞分支变红,规格要求只在主干打 tag,同样不设防。

## Risks

- **发布被拦**:已发布段守卫进 `npm-publish.yml` 的测试步之后,如果 tag 推送时 checkout 没带回全部 tag,测试会红并挡住 `npm publish`。缓解:守卫与 `fetch-tags` 同一变更落地;`test.yml` 在 PR 上先证实 checkout 带回了 tag。恢复:瞬时故障重跑即可(`gh run rerun <id> --failed`),tag 与 Release 不必重做;工作流定义本身的缺陷则重跑不成立——重跑沿用原事件的提交,也就是 tag 指向的那个提交上的工作流文件——那时可用的是在 tag 的检出上手工 `npm publish`,或把 tag 挪到修正提交并重建 Release。
- **「段被删」的豁免按版本号数值比较**:比检出最新发布版本新的 tag 一律不报,所以检出里删掉最新的发布段时守卫 3 沉默——只删段、或连它的链接引用一起删时,由守卫 1(`[版本]:` 引用成为孤儿)与守卫 2(最新发布段 ≠ manifest 版本)变红;连三处 manifest 一起回退(撤销整次发版)则没有守卫报,不设防;真正早于某次发版的检出合入 trunk 之后这个状态自然消失。
- **与 PR #87(trusted publishing)的顺序依赖**:两个分支都在 `CHANGELOG.md` 顶部开新的 `[Unreleased]` 条目,合并时必冲突;本变更若在 #87 之后合并,规格 delta 必须对着当时的主规格重新生成。由控制器在收尾路由处理。
- **一次性副本里的探针流程会变红**:`git archive` 导出的副本没有 `.git`,以一条带补救的错误变红;带 `.git` 而没有 tag 的副本(如不带 tag 的浅克隆)对 19 个已发布版本各报一条。缓解:AGENTS.md 的测试约定写明先取回 tag(导出的副本没有 `.git`:先 `git init` 并暂存文件);本变更之后各归档任务清单里的探针步骤照此。
- **`npm-publish.yml` 只能下次 tag 验证**:在此之前它没有被真实运行过。缓解:改动只有两行(`@v7`、`fetch-tags`),与 `test.yml` 在 PR 上验证的是同一组输入。
- **重建相等式的脆弱性(守卫 1 对历史数据的假设)**:首发链接与 `[0.2.0]` 基线耦合、`[0.1.0]` 无 tag。这些是历史事实,不会再变;真文件用例在现状下全绿,变异 L6 / L7 证明两处互相钉住。

## Open Questions

无。两点范围外的观察记进清单,不在本变更处理:`documentation-facade` 的 scenario「门面守卫与 lite 速览」的 WHEN 是否补「在带发布 tag 的检出里」(前提已在「版本发布纪律」里说了一次);空的 `[Unreleased]` 段保留与否(0.8.0 保留,0.9.0–0.9.2 不保留)。
