# Tasks: release-discipline-ci

> Tier 2:`/speccode:writing-plans` 生成计划后由 Subagent-Driven 执行;本清单是意图索引,进度以计划为准。基线:`main` 全量 286(`be6e365`)。

> 本清单已由 plan/2026-12-05-release-discipline-ci-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## A. CHANGELOG 守卫(`tests/docs-alignment.test.mjs`)

- A1 链接引用守卫:纯函数 `changelogLinkProblems` + 真文件用例 + 状态表自测。
- A2 最新发布段守卫:第一个不是 `[Unreleased]` 的版本段 == 三处 manifest 的版本。
- A3 已发布段守卫:正文与 tag 快照比较、缺 tag 时 fail-closed、三个回填过摘要行的版本只比条目;纯函数 `releasedSectionProblems` + 真文件用例 + 状态表自测。

## B. CI(两个工作流)

- B1 `actions/checkout@v7` + `fetch-tags: true`,`actions/setup-node@v7`;其余输入不变。

## C. 文档与纪律

- C1 README 双语文档地图里 CHANGELOG 一行的描述。
- C2 `support/speccode-workflow`「发版 chore 的任务清单」两处文本 + 五条新钉子。
- C3 AGENTS.md:门面守卫那句补 CHANGELOG 三条;测试约定补「副本里先取回 tag」。
- C4 CHANGELOG 新开 `[Unreleased]` 段(一条 Changed)。

## D. 收尾

- D1 全量 291 / 291;PR 的 CI 通过(证实 `fetch-tags: true` 在 PR 事件下带回了 tag)。
