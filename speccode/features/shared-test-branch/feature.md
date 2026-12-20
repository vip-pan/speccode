# worktree/bd82f543-shared-test-branch-feature — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**：未配置时按需联合测试，配置 test_branch 时复用团队共享分支。
- **动机**：多人共用测试服和 CI，避免误覆盖他人提测，并保留 Codex 前缀。
- **范围**：配置、归档引导、共享基准与并发保护、宿主适配、交付回归及双语文档。
- **不做**：不增加 mode、--temporary、独立流水线、自动重建共享分支或强制 QA 门禁。
- **关联仓库**：无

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
| test-branch-config | worktree/bd82f543-test-branch-config-dev | — | done | 可选配置契约、写入校验和测试 |
| shared-test-flow | worktree/bd82f543-shared-test-flow-dev | test-branch-config | done | init、归档路由、通用 testing、并发重验和清理保护 |
| codex-test-target | worktree/bd82f543-codex-test-target-dev | shared-test-flow | done | Codex 受管检出共享基准、精确推送与生成包验证 |
| test-flow-guide | worktree/bd82f543-test-flow-guide-dev | codex-test-target | in_progress | 风险回归指引、双语文档、端到端验收 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。依赖列:仓内写 `<子变更>`,跨仓写 `<repo>:<sub-slug>`,无依赖写 `—`。

## 留给 proposing 的细节

A 默认收尾，B 手动 testing 用临时分支，C 基于最新 origin/<test_branch> 组合 feature 和所选子变更。仅普通推送已验证 SHA，并发更新重验，绝不强推或删除共享远端。非法配置不可回退。保留子变更本地门禁。

## 变更记录

- [x] 2026-12-18 建立需求，按已确认的三场景方案拆为四项。
