# Tasks: guard-hardening

> Tier 2:`/speccode:writing-plans` 生成计划后由 Subagent-Driven 执行;本清单是意图索引,进度以计划为准。基线:`main` 全量 286(`be6e365`)。

> 本清单已由 plan/2026-12-05-guard-hardening-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## A. 「PR 阶段的修正」整节逐块重建

- A1 `tests/cli.test.mjs`:加 `rebuilt()` helper,把现有钉子按块搬进命名数组,12 条重建相等;四处片段缺口与第 6 步的围栏进钉子;描述机制的注释同步改写。

## B. 隔离开发机的 git 配置

- B1 `tests/helpers/tmprepo.mjs` 导出 `GIT_ENV` 并让 `run` 带上它;`tests/cli.test.mjs` 的 `sh()` 与局部封装、`tests/conflict-markers.test.mjs` 的调用点接入;#85 演练自带的隔离改为复用导出。
- B2 新文件 `tests/git-env.test.mjs` 与 `tests/cli.test.mjs` 各一条回归守卫;测试分支循环与落地系列的用例改用 `t.after` 清理;`makeRepo()` 失败时删掉建到一半的目录。

## C. 四个小项

- C1 `lib/verbs.mjs` 的 `runVerb` 加类型守卫与 `verbShown()`;`tests/verbs.test.mjs` 新增一条用例。
- C2 `lib/mcp.mjs` 一处注释改成现状时态。
- C3 `tests/host-mapping.test.mjs` 先切出「MCP 注册」一节再断言。
- C4 #85 的演练加第 13 组场景(`--no-rebase` 压过已配置的 `pull.rebase=true`)。

## D. 收尾

- D1 `AGENTS.md`「测试约定」补一条;`CHANGELOG.md` 新开 `[Unreleased]` 段(一条 Changed)。
- D2 全量 `node --test ./tests/*.test.mjs`:289 / 289;全局 `pull.twohead=octopus` 下同样全绿。
