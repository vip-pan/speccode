# Tasks: branch-naming

> 本清单已由 plan/2026-11-30-branch-naming-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## A. 解析与校验（lib/slug.mjs）

- A1 新增常量：`FEATURE_TYPES`、`SUB_TYPE`、`BRANCH_TYPES`、`BRANCH_ID_RE`、`TITLE_RE`
- A2 `parseBranchName`：feature / sub / legacy 三种形态，以及错误分支（类型、斜杠个数、编号、标题），先写失败用例
- A3 `validateBranch` 放宽：三种合法形态都接受，非法形态仍拒绝
- A4 `randomBranchId(randomBytes)` 与 `generateBranchId({ randomBytes, isTaken, maxAttempts })`：注入随机源，输出 8 位小写十六进制；连续 20 次撞号返回失败

## B. 引擎接线

- B1 `lib/state.mjs`：类型枚举改用 `BRANCH_TYPES`，`type: "worktree"` 通过形状校验与写入门禁
- B2 verb `parse-branch`（缺参报错、纯函数解析）
- B3 verb `new-branch-id`（`for-each-ref` 列本地与远端分支并提取已占用编号；重试上限 20）
- B4 `lib/mcp.mjs`：两个同名 tool；`BRANCH` 参数说明覆盖三种形态；`TOOL_META` 与 `VERBS` 一一对应的守卫继续通过

## C. 测试与端到端

- C1 `tests/slug.test.mjs`：常量、解析（含边界：`feature/deadbeef-pay`、`feature/a1b2c3d4-`、`worktree/payment`、空标题、连续连字符、首尾连字符）、`validateBranch`、编号生成与重试
- C2 `tests/state.test.mjs`：`type: "worktree"` 的 state 可读、可写、lint 无警告；枚举外的类型仍被写入门禁拒绝
- C3 `tests/verbs.test.mjs` / `tests/cli.test.mjs` / `tests/mcp.test.mjs`：两个 verb 的返回形状、缺参报错、临时仓库里的本地与远端查重
- C4 全量测试通过

## D. 文档

- D1 AGENTS.md「命名规则」段：编号命名、旧式名字的过渡说明、两个新 verb
- D2 CHANGELOG `[Unreleased]`：Added 条目
- D3 复核：`lib/`、`bin/` 下不再有裸的 `TYPES` 引用；`skills/` 无改动；`CONTRACT_VERSION` 未变
