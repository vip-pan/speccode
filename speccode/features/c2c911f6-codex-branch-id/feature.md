# feature/c2c911f6-codex-branch-id — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:Codex 适配的 worktree 分支命名加入 8 位十六进制编号,置于需求名称(slug)之前、类型后缀(feature/bugfix/refactor/chore/dev)仍收尾——对齐 speccode 主链路的编号分支哲学,让分支名自身携带身份。
- **动机**:0.9.4 起 Codex 专用工作树流程(`create-feature`/`create-child`)改为跟随 Codex 宿主前缀、不再走 speccode 编号规则(`<prefix><slug>-<type>`),分支名里没有任何身份位,与主链路「父子关系由分支名里的编号表达」的拓扑约定不一致。
- **范围**:.codex-plugin/worktree.mjs 的命名生成加 8 位小写十六进制 id;适配器内 crypto 随机生成(自包含,不调引擎 new-branch-id),branchFree 碰撞时有界重试;子变更(`dev`)与测试分支复用同一 id 生成路径;保留「同 slug+type 已存在仍拒绝」的模式守卫,防止随机 id 让失败重跑静默造出平行 feature;同步 skill-overlays、host-mapping/codex.md 文档与 tests/codex-worktree.test.mjs 等守卫测试。
- **不做**:不改引擎(verb/MCP/parse-branch/new-branch-id 均不动,Codex 命名不进引擎解析);不改 Claude Code 等其他宿主的编号分支规则;不改 Codex 归属校验机制(marker + 清单行);不改 Codex 宿主级前缀/工作树根配置的读取方式。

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
| c2c911f6-codex-branch-id | worktree/c2c911f6-codex-branch-id | — | in_progress | 单子变更沿用父标题:命名生成、守卫、测试与文档同步一体完成 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

- 新命名形态:`<prefix><id>-<slug>-<type>`(feature:`codex/c2c911f6-payment-api-feature` 式);子变更 `<prefix><id>-<slug>-dev`(复用父 feature 的 id,父子关系由编号表达);测试分支用户裁决也要带 id(`<prefix><id>-speccode-test` 式,替代现行固定 `<prefix>speccode-test`)。
- id 生成:适配器内随机(crypto),8 位小写十六进制;`branchFree` 撞号有界重试;模式守卫保留:同 slug+type 已存在(前缀内模式匹配)仍拒绝。
- 涉及文件:`.codex-plugin/worktree.mjs`(命名 + 纯函数测试注入)、`.codex-plugin/lifecycle.mjs`(create 路径、守卫、test 分支)、`.codex-plugin/skill-overlays.mjs`(文字)、`references/host-mapping/codex.md`、`tests/codex-worktree.test.mjs`、`tests/codex-lifecycle.test.mjs`、可能波及 `tests/docs-alignment.test.mjs` 钉句;CHANGELOG 记 [Unreleased]。

## 变更记录

- 2026-12-12 建立需求。
