# feature/4bb00fa4-shared-feature-id — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**: 支持同一需求跨多个仓库开发时显式复用同一个 8 位十六进制 `feature-id`（含引擎 `new-branch-id` 与 Codex 适配器 `create-feature`），并在清单、子变更创建与终局 PR 环节提供轻量无状态的多仓协同支持，方便后期跨仓关联、检索与按序上线。
- **动机**: 当前 `new-branch-id` 与 Codex 适配器只能各自随机生成 8 位编号，同一需求修改多个仓库（尤其是各仓皆拆多个子变更的大型改造）时各仓编号各异，难以按编号定位关联分支、归档与 PR，且缺少关联仓库、跨仓依赖与合并顺序提醒。
- **范围**: (1) 引擎 `new-branch-id`（CLI 与 MCP）支持可选 `--id <8位小写十六进制>`，做格式校验与本仓（本地+远端）占用检查；(2) Codex 适配器 `create-feature` 与 overlay 同步支持传入已有 8 位编号（独立校验与本仓唯一性/同形守卫，不调用引擎编号服务）；(3) `creating-feature` 支持传入或询问已有编号并打印可复制的多仓接力提示；(4) `feature-template.md` 增加可选的「关联仓库 / 上线顺序」及跨仓依赖 `<repo>:<sub-slug>`、跨仓变更记录约定；(5) `creating-worktree` 遇到带 `:` 的跨仓依赖时提醒确认对应仓库已就绪；(6) `finishing-feature` 建 PR 在正文写入 `Feature-ID: <id>`，并在清单登记了关联仓库时于 PR 菜单前提醒对齐各仓 PR 与合并顺序；(7) 对应规格（`branch-naming`、`codex-worktree-adapter`、`feature-checklist`、`git-workflow-lifecycle`）、双语文档与守卫测试同步。
- **不做**: 不引入全局跨仓注册表（保持无状态派生原则）；不强制各仓分支标题相同；不做跨仓自动锁/串行合 PR 或跨仓联调编排；跨仓 `proposing` 文档分工约定、跨仓聚合 `status`、以及 hooks 载荷透出独立 `feature_id` 留待下一期独立需求实现。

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
| 4bb00fa4-shared-feature-id | worktree/4bb00fa4-shared-feature-id | — | in_progress | 跨仓库共享 feature-id（引擎、Codex 适配器与多仓生命周期联动） |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

- `new-branch-id` 增加可选 `--id`（CLI）与 `id`（MCP）属向后兼容增量，不递增 `CONTRACT_VERSION`（维持 4）。
- Codex 适配器保持「不调用 speccode 引擎编号服务」约束，在适配器内部校验显式 8 位小写十六进制编号并检查本仓本地/远端分支占用及同形守卫。
- 下一期待办（不进本需求实现）：跨仓 `proposing` 文档分工约定、跨仓聚合 `status`、hooks 载荷透出独立 `feature_id`。

## 变更记录

- 2026-12-15 建立需求。
