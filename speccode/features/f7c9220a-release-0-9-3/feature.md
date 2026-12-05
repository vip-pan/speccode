# feature/f7c9220a-release-0-9-3 — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:把 main 上 0.9.2 之后的一项变更(#87,npm 发布改用 trusted publishing)作为 0.9.3 发布:三处版本号与 CHANGELOG 的 0.9.3 段在同一个提交里定稿;合并后在合并提交上打 `v0.9.3` tag(触发 npm 发布——发布工作流第一次以 OIDC 认证运行)、建 GitHub Release、核实 npm 上线与发布者。
- **动机**:维护者已在 npmjs.com 为该包配置 Trusted Publisher,npm 规定新配置须在保存后 2 天内完成一次成功发布,否则过期(删除后重建);#87 自己的合并提交发不了(0.9.2 已发布并打了 tag),所以要一个新的版本号。`[Unreleased]` 有一条 Changed;没有契约变更,没有 BREAKING。
- **范围**:`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json` 的版本号;`CHANGELOG.md`(`[Unreleased]` 定稿为 `[0.9.3] - 2026-12-05`,文末链接引用)。子变更:`release-0-9-3`(单子变更沿用父标题)。
- **不做**:打 tag、建 GitHub Release、核实 npm、退役 `NPM_TOKEN` 是合并在仓库外执行的动作,不属于子变更的实现(记在归档 tasks 的「合并后动作」);不改契约版本;不改门面文档的其它内容;PR #88(发版纪律与 CI)与守卫加固不在这次发版里——它们各自同步 main 后再合并,进下一个版本。

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正;清单归档后(PR 合并前)的小修正按 `finishing-feature`「PR 阶段的修正」处理。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。清单归档后(PR 合并前)的修正条目直接写 `- [x]`、以「PR 阶段的修正:」开头(`finishing-feature`):它表示修正由用户发起,不是逐条确认。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| f7c9220a-release-0-9-3 | worktree/f7c9220a-release-0-9-3 | — | in_progress | 发版 0.9.3:三处版本号与 CHANGELOG 定稿放进同一个提交 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录

- 2026-12-05 建立需求。
- [x] (f7c9220a-release-0-9-3) 2026-12-05 范围裁决:#88(发版纪律与 CI)先于本发版合并;按定稿顺序把 main 合进子变更(合并提交 4f2ba5a,CHANGELOG 干净自动合并,#87 与 #88 两条条目都进 `[0.9.3]` 段),再把英文摘要行改写为覆盖两条(#87 句原样,#88 句补后;422c417)。全量 292 / 292。0.9.3 最终携带 #87 与 #88;概要「不做」里「#88 不在这次发版里」一句随之失效(归档提案已补「范围变更」一节)。
