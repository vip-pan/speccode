---
tier: 2
---

# Proposal: branch-naming

## Why

git-native-flow 要让流程状态全部由 git 表达：父子关系、管辖识别、文档目录都要能从分支名直接读出来。现有命名 `<type>/<slug>` 做不到——slug 是人起的语义名，两个需求可能撞名；子变更与父需求之间没有任何可机读的联系。本子变更先把命名的基础设施铺好：规范的分支名形式、解析与校验、编号的生成与唯一性，供后续 `feature-worktree`（创建命令）与 `landing`（收尾命令）接线。

## What Changes

- **编号命名规则**（新增 capability `branch-naming`）：feature 分支 `<type>/<8 位编号>-<标题>`；子变更分支 `worktree/<父编号>-<标题>`；编号为小写十六进制，标题仅 ASCII；变更文档目录的 slug 取分支名 `/` 之后的部分。
- **新增两个只读 verb 与同名 MCP tool**：`parse-branch`（纯函数解析，`kind` 为 `feature` / `sub` / `legacy`，附 `id`、`title`、`parentId`、`slug`）与 `new-branch-id`（密码学安全随机生成 8 位编号，并保证不与仓库现有本地、远端分支已占用的编号重复）。
- **旧式分支名容忍**（非破坏性）：`<type>/<slug>`（不带编号）识别为 `kind:"legacy"`；`validateBranch` 放宽为同时接受编号名字与旧式名字，在飞的旧分支可以继续走完收尾流程。
- **state 类型枚举增加 `worktree`**：子变更分支的 state 文件为 `worktree__<父编号>-<标题>.json`，`type` 字段为 `worktree`，可通过写入门禁。
- **主规格**：`branch-naming` 为新 capability（带 Purpose）；`git-workflow-lifecycle`「功能分支命名规则」标注为过渡期的旧式命名；`speccode-config-management`「state/branches 文件隔离」补编号命名的文件名与类型。
- **本仓自用文档**：AGENTS.md 的命名规则段、CHANGELOG `[Unreleased]`。
- **不在本子变更**：创建与收尾命令的接线（`feature-worktree`、`landing`）、status 与清单的派生（`checklist-status`）、README 与 DESIGN（`lite-engine-docs`）、lite 锚点段（这两个 verb 目前没有 skill 调用）。本需求自身的在飞分支仍是旧式名字，不受影响。

## Capabilities

- branch-naming（新增：编号分支命名规则、分支名解析、编号生成与唯一性、旧式分支名的过渡容忍）
- git-workflow-lifecycle（MODIFIED：功能分支命名规则——标注为过渡期的旧式命名）
- speccode-config-management（MODIFIED：state/branches 文件隔离——编号命名的文件名与 `worktree` 类型）

## Impact

- 引擎：`lib/slug.mjs`（常量、`parseBranchName`、`generateBranchId`、`validateBranch` 放宽）、`lib/state.mjs`（类型枚举）、`lib/verbs.mjs` 与 `lib/mcp.mjs`（两个 verb 与 tool）。
- 测试：`tests/slug.test.mjs`、`tests/state.test.mjs`、`tests/verbs.test.mjs`、`tests/cli.test.mjs`、`tests/mcp.test.mjs`。
- 契约：新增 verb 与 tool 属增量变更，`CONTRACT_VERSION` 不变。
- skill 正文：无改动。
