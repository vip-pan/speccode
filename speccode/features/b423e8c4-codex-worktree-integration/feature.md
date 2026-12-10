# feature/b423e8c4-codex-worktree-integration — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**: Codex 安装 speccode 时使用 Codex 专用工作树流程；其他宿主维持现有行为。
- **动机**: Codex 原生 worktree 与 speccode 的目录和分支前缀存在冲突，当前共用的技能仍按 speccode 的目录配置和编号命名。
- **范围**:
  - `codex-worktree-adapter`：为 Codex 安装产物生成专用技能。Codex 路径不读取 speccode 的 `worktree_dir`，使用 Codex 的 worktree 位置；父分支按「Codex 配置的前缀 + 变更内容 + 类型（feature / bugfix / refactor / chore）」命名，子分支按「Codex 配置的前缀 + 变更内容 + dev」命名，不嵌入 speccode 的 8 位编号。Codex 配置读取方式、分隔规则和多子变更防撞规则在提案阶段用实际环境核实。
  - `codex-worktree-lifecycle`：适配 `creating-feature`、`creating-worktree`、`finishing-worktree`、`finishing-feature`；子分支不带父编号时，通过清单中的完整分支名确认父子归属，保留原有门禁和落地记录。核查关联的查询、清理入口，确保不把同一目录下由 Codex 独立创建的 worktree 视为 speccode 管辖对象。
- **不做**: 不改变非 Codex 宿主的安装、目录或编号规则；不批量迁移既有分支或工作树；不接管 Codex 自建的工作树。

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
| b423e8c4-codex-worktree-adapter | worktree/b423e8c4-codex-worktree-adapter | — | done | 生成 Codex 专用技能，解析 Codex worktree 位置和分支前缀，验证命名规则。 |
| b423e8c4-codex-worktree-lifecycle | worktree/b423e8c4-codex-worktree-lifecycle | b423e8c4-codex-worktree-adapter | in_progress | 适配父子创建与收尾、清单关联和安全清理，验证完整流程。 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录

- 2026-12-10 建立需求。
