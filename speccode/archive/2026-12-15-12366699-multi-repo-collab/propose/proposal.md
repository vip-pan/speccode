---
tier: 2
---

# Proposal: 多仓协同二期（Hooks `feature_id`、跨仓只读 `status` 汇总、跨仓 `proposing` 文档分工）

## Why

第一期（PR #96）已让多个仓库在 `creating-feature` 时共享同一 8 位小写十六进制 `feature-id`（含 Codex 适配器），并在清单模板、子变更依赖提醒与 PR 正文中建立了多仓基础衔接。但在多仓大型改造中仍有三处明显摩擦：

1. 外部 hook / CI / IM 集成脚本只能从 `feature_branch` / `worktree_branch` 手工切分 8 位编号，且标准宿主（`<type>/<id>-<title>`）与 Codex 宿主（`<prefix><id>-<slug>-<type>`）格式不同，容易解析漂移；
2. 多仓并行推进大需求时，缺少按共享 `<id>` 一次聚合多个仓库进度的只读视图，开发者要反复 `cd` 进各仓执行 `/speccode:status`；
3. 多仓并行做 `/speccode:proposing` 时，容易在多个仓库重复抄写或写歪跨仓契约设计，且契约变更缺少回传兄弟仓门禁的指引。

## What Changes

1. **Hooks 载荷自动透出独立 `feature_id`**：
   - 在 `lib/slug.mjs` 新增纯函数 `extractFeatureId(branch)`，统一从标准编号分支（`<type>/<8-hex>-<title>`、`worktree/<8-hex>-<title>`）与 Codex 编号分支（`<prefix><8-hex>-<slug>-(feature|bugfix|refactor|chore|dev)`，覆盖默认 `codex/`、空前缀及含 `/` 多段前缀）提取 8 位小写十六进制编号；
   - 在 `lib/hooks.mjs` 的 `buildHookPayload(event, fields, ctx)` 自动派生可选 `feature_id` 字段：若调用方 fragment 显式传入合法 8 位小写十六进制 `feature_id` 则保留，否则依次从 `feature_branch`、`worktree_branch` 派生；均不可得时（如 `onExplored`、旧式无编号分支）省略该字段（不输出 `null` 或空串），不破坏既有调用与单测；
   - 无需改动 15 处标准 skill 的 `run-hook` 调用；Codex overlay 在已持有 `branchId` 的生命周期节点可顺带透传 `feature_id` 以兜底自定义非 `/` 前缀。
2. **无状态只读跨仓汇总 `status`**：
   - 在 `skills/status/SKILL.md` 新增无状态跨仓汇总模式，支持显式参数 `--repos <path1> <path2> ...` 与可选 `--id <8-hex>`（亦接受自然语言传入路径与编号）；不读不写任何全局注册表或配置登记，不扫描未显式传入的目录，lite 模式照常运行；
   - 逐仓复用既有只读 `git -C <repo>` + `git show` 清单与锚定 `Speccode-Sub` trailer 派生规则，不要求各仓 `<title>` 相同；单个路径不可访问或非 git 仓库仅标异常行、不阻断其余仓库；某仓已无该 `<id>` 在飞分支但 trunk 存在 `speccode/archive/*-<id>-*-feature/feature.md` 时标「已归档 / 已交付」；
   - 输出逐仓进度表（仓库、Feature 分支、done/总数、待确认及跨仓来源提示、跨仓依赖、测试分支、下一步）与底部汇总（总进度、总待确认数、已达 `finishing-feature` 门禁的仓库、清单「关联仓库」里的上线顺序提示）；
   - 在 `.codex-plugin/lifecycle.mjs` 的 `inspect` 输出为每个 `features[]` 条目派生只读 `branchId`（基于 marker 的 `slug` 与 `branch` 精准剥离，兼容任意自定义前缀、不改动 marker v1 schema），并在 `.codex-plugin/skill-overlays.mjs` 的 `status` overlay 增加按显式路径逐仓 `inspect` 并按 8 位标识聚合的只读路径。
3. **跨仓 `proposing` 文档分工约定**：
   - 在 `skills/proposing/SKILL.md` 增加多仓分工指引：仅当父 feature 清单「概要 → 关联仓库」非空且非「无」（或会话上下文明确为多仓需求）时激活，单仓需求零打扰；
   - 需求澄清阶段确认本仓角色为 **主仓（契约源）** 或 **兄弟仓（消费/协同仓）**：主仓 `design.md` 承载完整跨仓接口契约/Schema/兼容性边界与上线顺序，`proposal.md` `Impact` 注明共享 `Feature-ID` 与受影响兄弟仓；兄弟仓 `proposal.md` 标注 `Feature-ID` 与主仓契约锚点，`design.md` 引用主仓契约不重复抄写、只写本仓适配设计与本地决策（`Decisions` 不得为空壳，轻档照旧可省），`tasks.md` 跨仓前置标 `<repo>:<sub-slug>`；
   - 提醒契约中途变更时在受影响兄弟仓 `feature.md`「变更记录」补写 feature 级 `- [ ]` 待确认条目；严禁跨目录读写外部仓库或改动现有目录/归档布局。
4. **规格、文档与测试同步**：
   - 更新 4 份主规格（`hook-event-integration`、`git-workflow-lifecycle`、`codex-worktree-adapter`、`sdd-document-lifecycle`）、中英双语 `README*.md` / `docs/DESIGN*.md`、`AGENTS.md`、`CHANGELOG.md`（`[Unreleased]`）及对应单元/端到端/守卫测试。

## Capabilities

- `hook-event-integration` (MODIFIED)
- `git-workflow-lifecycle` (MODIFIED)
- `codex-worktree-adapter` (MODIFIED)
- `sdd-document-lifecycle` (MODIFIED)

## Impact

- 引擎代码：`lib/slug.mjs`、`lib/hooks.mjs`（契约版本保持 `CONTRACT_VERSION = 4`，无新增 verb / MCP tool，完全向后兼容）
- Codex 适配器：`.codex-plugin/lifecycle.mjs`、`.codex-plugin/skill-overlays.mjs`、`references/host-mapping/codex.md`
- 命令交互层：`skills/status/SKILL.md`、`skills/proposing/SKILL.md`
- 规格与文档：`speccode/spec/{hook-event-integration,git-workflow-lifecycle,codex-worktree-adapter,sdd-document-lifecycle}/spec.md`、`README.md`、`README_CN.md`、`docs/DESIGN.md`、`docs/DESIGN_CN.md`、`AGENTS.md`、`CHANGELOG.md`
- 测试：`tests/slug.test.mjs`、`tests/hooks.test.mjs`、`tests/cli.test.mjs`、`tests/codex-lifecycle.test.mjs`、`tests/codex-staging.test.mjs`、`tests/skills-multi-repo.test.mjs`、`tests/docs-alignment.test.mjs`
