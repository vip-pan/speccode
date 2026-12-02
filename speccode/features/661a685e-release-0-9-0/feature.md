# feature/661a685e-release-0-9-0 — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:发布 0.9.0——三处版本号同步升级为 0.9.0,CHANGELOG 把 `[Unreleased]` 定稿为 `[0.9.0]`,设计文档 §11 的契约升级句与门面守卫随发版改写;打 `v0.9.0` tag 触发 npm 发布。
- **动机**:git-native-flow 重构已交付(PR #75),`[Unreleased]` 积累了破坏性变更(引擎终集 11 verb / 10 MCP tool、契约 4、双层分支拓扑);引擎与四份门面文档都已定稿,对外发布一个可用版本。
- **范围**:版本号三处同步(`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`);CHANGELOG 定稿与链接引用;DESIGN EN/CN §11 的契约升级句与 `tests/docs-alignment.test.mjs` 里对应的派生断言;`v0.9.0` tag 与 npm 发布。
- **不做**:范围外的后续修正(`runVerb` / `callTool` 不排除原型名、`pr-tool-integration` 措辞、对比表守卫)另开变更;npm 令牌本身的问题不在仓库内处理。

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
| 661a685e-release-0-9-0 | worktree/661a685e-release-0-9-0 | — | in_progress | 发布 0.9.0:版本号三处同步、CHANGELOG 定稿、设计文档与守卫随发版改写 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录

- 2026-12-03 建立需求。
