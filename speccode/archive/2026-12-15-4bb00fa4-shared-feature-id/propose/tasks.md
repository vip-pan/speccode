# Tasks: shared-feature-id

> 本清单已由 plan/2026-12-15-shared-feature-id-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## 1. 引擎层（`lib/`）

- 1.1 在 `lib/slug.mjs` 中提供/复用 `BRANCH_ID_RE` 与 `validateBranchId(id)`（或清晰校验逻辑），严格限定 8 位小写十六进制 `[0-9a-f]{8}`
- 1.2 更新 `lib/verbs.mjs` 的 `newBranchId(cwd, { id, randomBytes, listTaken })` 与 `VERBS['new-branch-id']`：未传 `id` 保持随机生成；显式传入 `id`（含空串、布尔 `true`、非字符串）时严格校验格式并检查 `listTaken(cwd)` 占用，非法或已占用返回 `{ ok: false, error }`，绝不回退随机生成
- 1.3 更新 `lib/mcp.mjs` 的 `TOOL_META['new-branch-id']`：在 `inputSchema.properties` 中添加可选 `id` 字段与说明（保持 `required: []`、`CONTRACT_VERSION = 4` 不变）
- 1.4 补充 `tests/verbs.test.mjs`、`tests/cli.test.mjs`、`tests/mcp.test.mjs` 测试用例（显式未占用 id、本地/远端分支冲突、非法格式、空串/缺失值、MCP schema 与调用一致）

## 2. Codex 适配器层（`.codex-plugin/`）

- 2.1 更新 `.codex-plugin/lifecycle.mjs`：放宽 `create-feature` 支持可选第 3 参数 `[id]`；新增 `demandIdFree(repo, branchPrefix, id)` 检查本地与远端同前缀分支占用；在 `create()` 中校验显式 `explicitId` 且冲突时不重试；返回 `branchId`（或供 overlay 读取）
- 2.2 更新 `.codex-plugin/skill-overlays.mjs` 的 `createFeature` overlay：说明 `create-feature "<type>" "<slug>" ["<id>"]` 可选复用已有 8 位标识，并在创建完成后打印 `Feature-ID` 与兄弟仓接力命令
- 2.3 补充 `tests/codex-lifecycle.test.mjs` 与 `tests/codex-staging.test.mjs` 测试用例（显式 id 创建与子变更继承、本地/远端同前缀 id 占用拒绝、非法 id 拒绝、同形守卫不因显式 id 绕过、overlay 文本守卫）
- 2.4 同步更新 `references/host-mapping/codex.md` 说明多仓编号复用方式

## 3. 命令交互层与清单模板（`skills/`）

- 3.1 更新 `skills/creating-feature/feature-template.md`：在「概要」加入可选「关联仓库」条目，在「约定」补充跨仓依赖 `<repo>:<sub-slug>` 写法与跨仓影响的变更记录同步约定（保持五段顺序、5 列表头及现有守卫字串不变）
- 3.2 更新 `skills/creating-feature/SKILL.md`：支持 `--id <8位小写十六进制>` 参数直给或在多仓/询问环节可选复用已有编号，经 `speccode new-branch-id --cwd . --id <id>` 校验；创建完成后输出 `Feature-ID: <id>` 与兄弟仓接力提示（保持现有锚点与守卫字串不变）
- 3.3 更新 `skills/creating-worktree/SKILL.md`：在编号路径读清单后，若目标行「依赖」列含带 `:` 的跨仓依赖（`<repo>:<sub-slug>`），切出前提醒用户确认对应仓库该子变更/契约已就绪（只读提醒，不读外部目录）
- 3.4 更新 `skills/finishing-feature/SKILL.md`：在「单 PR 流程」中，编号 feature 建 PR 正文携带 `Feature-ID: <父编号>` 及清单「关联仓库」（若有）；清单登记了关联仓库时，在呈现三项菜单前提醒用户先对齐各仓 PR 再按序合并（保持三项菜单与全部现有守卫字串不变）
- 3.5 在 `tests/cli.test.mjs` 补充上述 skill 与模板的契约守卫用例

## 4. 规格与双语文档

- 4.1 经 `/speccode:syncing` 将本提案的 4 份 delta 同步到 `speccode/spec/{branch-naming,codex-worktree-adapter,feature-checklist,git-workflow-lifecycle}/spec.md`
- 4.2 同步更新 `docs/DESIGN.md` 与 `docs/DESIGN_CN.md`（保持逐行对齐与锚点合法）、`README.md` 与 `README_CN.md`（如有提及并保持逐行对齐）、`AGENTS.md`

## 5. 全量验证与收尾

- 5.1 运行全量测试 `node --test ./tests/*.test.mjs`，确认全部用例通过（含 `docs-alignment.test.mjs`、`codex-staging.test.mjs`、`git-env.test.mjs`）
- 5.2 完成 code review、`/speccode:syncing`、`/speccode:archiving` 与 `/speccode:finishing-worktree`
