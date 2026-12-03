# feature/448a6928-docs-metadata-followups — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:发版后的文档与元数据收尾。npm 包 `speccode` 已发布(0.9.0 在 npm 的 `latest`),门面文档与宿主映射文档里「npm 包待首次发布」的说法改为现状;`package.json` 的 `repository` 改成对象形式(`npm publish` 的告警);CHANGELOG 的 `[0.1.0]` 链接引用改指现仓;补三处守卫(「待首次发布」类措辞不得回到门面文档、README 双语对比表的 lite 与 MCP 能力行、`tests/cli.test.mjs` 对 git 报错文案的依赖放宽);`pr-tool-integration` 规格「pr_tool 安装校验」的文字与 init 正文对齐(未安装时询问是否降级,而不是自动降级)。
- **动机**:0.9.0 发版 chore 的范围外修正(见 `speccode/archive/2026-12-03-661a685e-release-0-9-0-feature/feature.md`「不做」与发版评审的 Minor)。① README 与 host-mapping 的「待首次发布」说法在发布成功后即为假(告诉用户 `npm i -g speccode` 不可用),没有测试会变红;DESIGN 两份同样有。② `npm publish` 的告警:`repository` 是字符串,npm 自动转成对象(`npm pkg fix` 可修)。③ `[0.1.0]` 引用指向旧仓名 `speccode-development`,其余引用都是 `speccode`。④ `tests/cli.test.mjs`「the old landing form is refused by git…」按新版 git 的报错文案 `already used by worktree` 断言;git 2.39.5 的文案是 `is already checked out at`,在基线上同样红(2026-12-03 在 Linux 容器里复现)。⑤ `documentation-facade` 有场景「对比表能力行:含 lite 与 MCP 两行」,README 双语表里两行都在,但没有守卫。⑥ `pr-tool-integration` 的「pr_tool 安装校验」写的是「未安装则降级为 none 并提示」,init 正文是「告知用户并询问是否降级,最终值经用户确认后才落盘」。
- **范围**:`README.md` / `README_CN.md` / `docs/DESIGN.md` / `docs/DESIGN_CN.md` / `references/host-mapping/`(README 与五个宿主文档)的「待首次发布」类措辞(10 个文件 18 行);`package.json` 的 `repository`;`CHANGELOG.md` 的 `[0.1.0]` 链接引用与一条 Changed;`tests/docs-alignment.test.mjs`(措辞守卫、对比表守卫)与 `tests/cli.test.mjs`(正则);`speccode/spec/pr-tool-integration/spec.md` 经 delta 修正「pr_tool 安装校验」的场景文字。子变更:`docs-metadata-followups`(单子变更沿用父标题)。
- **不做**:不改历史 CHANGELOG 条目(它们记录当时的事实);不改 init 的行为;不处理发布纪律(`support/speccode-workflow` 的发版清单、门面守卫的零 bump 分支与衔接检查、npm 发布工作流为 2027 年的改动做准备)——那是另一个 chore;`hook-event-integration` 的正向场景另行处理。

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
| 448a6928-docs-metadata-followups | worktree/448a6928-docs-metadata-followups | — | in_progress | 发版后的文档与元数据收尾:「待首次发布」措辞、repository 对象、[0.1.0] 链接、三处守卫、pr_tool 安装校验的规格文字 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

- 定层建议:Tier 1(`/speccode:applying` 手动实现)——体量小;但含一条规格 delta(`pr-tool-integration`「pr_tool 安装校验」的文字对齐),按标准档生成 proposal / design(精简)/ specs / tasks,收尾时 syncing 会真正合并 delta。
- 改措辞前先 `git grep` 全部测试里逐字钉着旧措辞的钉子(`tests/host-mapping.test.mjs` 钉着 host-mapping 文档的若干句子);host-mapping 文档里新出现的「待验证」标记要与各文档的开放项清单一致。
- 对比表守卫的判据:以表头行(`| Capability | speccode |` / `| 能力 | speccode |`)定位 README 的对比表,要求其中有一行含 `lite`、一行含 `MCP server`;两版同步。
- git 文案正则放宽为 `/already (checked out|used by worktree) at/`,断言信息写明两种文案对应的 git 版本。

## 变更记录

- 2026-12-03 建立需求。
