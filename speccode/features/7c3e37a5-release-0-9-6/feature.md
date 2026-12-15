# chore/7c3e37a5-release-0-9-6 — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:发布 speccode 0.9.6,并验证 npm latest。
- **动机**:分发自 0.9.5 起已合并的多仓协作改动(#96、#97)。
- **范围**:三处版本号、CHANGELOG、打 tag、GitHub Release 和 npm 核实。
- **不做**:不改运行时行为、不改契约、不改变 npm 打包边界或发布认证。
- **关联仓库**:无

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正;清单归档后(PR 合并前)的小修正按 `finishing-feature`「PR 阶段的修正」处理。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **跨仓协同**:多仓同一需求在「子变更状态表」的「依赖」列区分仓内依赖(`<子变更>`)与跨仓依赖(`<repo>:<sub-slug>`,开 worktree 前提醒确认对方就绪);影响兄弟仓库契约或实现的变更记录在正文注明受影响仓库(如 `影响: <repo>`),并在对应兄弟仓清单同步补一条无标签的 feature 级待确认条目(如 `- [ ] <YYYY-MM-DD> 来自 <repo>: <内容>`),以复用各仓既有 `finishing-feature` 门禁。
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。清单归档后(PR 合并前)的修正条目直接写 `- [x]`、以「PR 阶段的修正:」开头(`finishing-feature`):它表示修正由用户发起,不是逐条确认。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| 7c3e37a5-release-0-9-6 | `worktree/7c3e37a5-release-0-9-6` | — | in_progress | 定稿版本与 CHANGELOG;合并后打 tag、建 Release 并核实 npm |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。依赖列:仓内写 `<子变更>`,跨仓写 `<repo>:<sub-slug>`,无依赖写 `—`。

## 留给 proposing 的细节

- 发布 chore 走轻档（Tier 1），无规格 delta；合并后动作不设勾选项。

## 变更记录

- 2026-12-15 建立需求。