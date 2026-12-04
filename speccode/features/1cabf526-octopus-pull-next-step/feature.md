# feature/1cabf526-octopus-pull-next-step — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:`finishing-feature`「PR 阶段的修正」第 2 步补上「同步用的 `pull` 以非零退出、而 `MERGE_HEAD` 不在」时的下一步:用户配置了 `pull.twohead=octopus` 时,trunk 与 feature 分支改到同一个文件,pull 直接退出、什么都不改;正文此前只交代了「pull 完成」与「`MERGE_HEAD` 还在」两种后续。
- **动机**:dogfood 中记录的流程空白(「`pull.twohead=octopus` 下同步命令没有下一步」);用户指示发版 0.9.1 之后修复。
- **范围**:`skills/finishing-feature/SKILL.md`「PR 阶段的修正」步骤第 2 条(新增判据与点名策略的重跑命令);`tests/cli.test.mjs`(正文钉子 + 真实仓库演练用例);`CHANGELOG.md`(新开 `[Unreleased]` 段)。子变更:`octopus-pull-next-step`(单子变更沿用父标题)。
- **不做**:不改引擎(`lib/`、`bin/`)与契约版本;不改用户的 git 配置(重跑只对那一条命令点名策略);不给「工作区有未提交改动时与 trunk 同步」写新的出路(按新规则报告并停下,另记后续项);`exploring` 里尽力而为的 `git pull` 不动。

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
| 1cabf526-octopus-pull-next-step | worktree/1cabf526-octopus-pull-next-step | — | in_progress | PR 阶段的修正第 2 步:pull 以非零退出而 `MERGE_HEAD` 不在时的判据,与点名策略的重跑 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录

- 2026-12-04 建立需求。
