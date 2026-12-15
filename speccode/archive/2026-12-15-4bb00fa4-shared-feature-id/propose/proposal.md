---
tier: 2
---

# Proposal: 跨仓库共享 feature-id 与多仓生命周期轻量协同

## Why

在 speccode 开发流程中，一个需求（尤其是各仓都需要拆分为多个子变更的大型改造）经常需要同时修改多个 Git 仓库。当前引擎 `new-branch-id` 与 Codex 适配器 `create-feature` 仅支持各自随机生成 8 位十六进制编号，无法显式复用同一 `feature-id`，导致同一需求在各仓库的分支、清单、归档目录与 PR 彼此编号各异，后期难以按编号关联、检索或协调上线顺序。

## What Changes

- **引擎编号复用（向后兼容增量，不改 `CONTRACT_VERSION`）**：`new-branch-id`（CLI `--id <8位小写十六进制>` 与 MCP 可选 `id` 参数）支持传入已有编号；对显式编号执行严格格式校验（`[0-9a-f]{8}`）与本仓本地/远端跟踪分支占用检查，非法或已占用时直接返回 `{ok:false, error}`，绝不静默回退到随机生成。
- **Codex 适配器编号复用**：`.codex-plugin/lifecycle.mjs` 的 `create-feature <type> <slug> [id]` 支持可选第 3 参数传入已有 8 位小写十六进制编号；在适配器内部独立完成格式校验、本仓（本地+远端）同前缀编号占用检查与既有同形守卫（不调用 speccode 引擎编号服务），冲突或非法时直接失败不重试；其子变更照旧自动继承父分支编号。`.codex-plugin/skill-overlays.mjs` 同步更新 `creating-feature` 的说明与接力提示。
- **入口命令与清单模板的多仓协同**：
  - `skills/creating-feature/SKILL.md`：支持命令参数传入已有 `--id` 或创建时询问「新建编号 / 复用已有编号（多仓需求）」，经 `new-branch-id --id` 校验后创建分支；创建成功后显式打印 8 位 `<id>` 与可直接复制到兄弟仓的接力提示。
  - `skills/creating-feature/feature-template.md`：保持既有五个二级段落顺序与全部守卫契约不变，在「概要」增加可选的「关联仓库」条目（记录兄弟仓、主仓/契约锚点与建议合并顺序），在「约定」补充跨仓依赖写法 `<repo>:<sub-slug>` 与跨仓影响的变更记录同步约定。
- **子变更创建与终局 PR 联动**：
  - `skills/creating-worktree/SKILL.md`：读取清单行时，若本子变更的「依赖」列含带 `:` 的跨仓依赖（如 `order-service:a1b2c3d4-api`），在切出前提醒用户确认对应仓库的该子变更/契约已就绪（只读提示，不访问外部目录）。
  - `skills/finishing-feature/SKILL.md`：建 PR 时在 PR 正文写入 `Feature-ID: <id>` 及清单里登记的关联仓库信息（若有）；若清单登记了关联仓库，在弹出三项 PR 菜单前提醒用户这是多仓需求（建议先用「PR + 不等待」对齐各仓 PR，再按约定顺序合并）。
- **规格、双语文档与守卫测试**：更新四份能力规格、中英双语 `README` / `DESIGN`、`AGENTS.md`、`references/host-mapping/codex.md`，并补齐单测、CLI/MCP 端到端测试、Codex 生命周期与 staging 守卫测试。
- **明确延后至下一期（Non-Goals）**：跨仓 `proposing` 文档分工约定、跨仓聚合 `status`、hooks 载荷透出独立 `feature_id` 字段。

## Capabilities

### Modified Capabilities

- `branch-naming`：`new-branch-id`（CLI 与 MCP）支持可选显式 8 位小写十六进制 `id` 的格式校验与本仓唯一性校验。
- `codex-worktree-adapter`：Codex 适配器 `create-feature` 及 overlay 支持显式复用 8 位小写十六进制编号与本仓占用检查。
- `feature-checklist`：清单模板增加可选「关联仓库」记录、跨仓依赖 `<repo>:<sub-slug>` 写法及跨仓变更记录同步约定。
- `git-workflow-lifecycle`：`creating-feature` 支持复用编号与多仓接力提示，`creating-worktree` 提示确认跨仓依赖，`finishing-feature` 在 PR 正文携带 `Feature-ID` 并提醒多仓合并顺序。

## Impact

- **引擎层**：`lib/slug.mjs`、`lib/verbs.mjs`、`lib/mcp.mjs`（可选参数增量，不改变 `CONTRACT_VERSION = 4`）。
- **Codex 适配器层**：`.codex-plugin/lifecycle.mjs`、`.codex-plugin/skill-overlays.mjs`、`references/host-mapping/codex.md`。
- **命令交互层**：`skills/creating-feature/SKILL.md`、`skills/creating-feature/feature-template.md`、`skills/creating-worktree/SKILL.md`、`skills/finishing-feature/SKILL.md`。
- **规格与门面文档**：`speccode/spec/{branch-naming,codex-worktree-adapter,feature-checklist,git-workflow-lifecycle}/spec.md`、`README.md`、`README_CN.md`、`docs/DESIGN.md`、`docs/DESIGN_CN.md`、`AGENTS.md`。
- **测试层**：`tests/verbs.test.mjs`、`tests/cli.test.mjs`、`tests/mcp.test.mjs`、`tests/codex-lifecycle.test.mjs`、`tests/codex-staging.test.mjs`、`tests/docs-alignment.test.mjs`。
