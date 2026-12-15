# Tasks: 12366699-multi-repo-collab

> 本清单已由 plan/2026-12-15-multi-repo-collab-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## 1. 引擎：Hooks 载荷自动透出独立 `feature_id`
- 在 `lib/slug.mjs` 实现并导出 `extractFeatureId(branch)`（覆盖标准编号 feature/sub 分支与 Codex 编号分支默认/空/多段 `/` 前缀）。
- 在 `lib/hooks.mjs` 的 `buildHookPayload` 中自动派生可选 `feature_id`（合法显式 `feature_id` 优先，非法值忽略并回退分支派生，不可提取时省略该字段）。
- 在 `tests/slug.test.mjs`、`tests/hooks.test.mjs`、`tests/cli.test.mjs` 补充单元与端到端 `run-hook` 测试。

## 2. Codex 适配器：`inspect` 派生只读 `branchId` 与跨仓 `status` overlay
- 在 `.codex-plugin/lifecycle.mjs` 中为 `inspect` 返回的 `features[]` 派生只读 `branchId`（精确剥离 `-${slug}-(${FEATURE_TYPES}|dev)`，不改 marker v1 schema）。
- 在 `.codex-plugin/skill-overlays.mjs` 更新 `status` overlay（支持显式多仓路径与 8 位标识逐仓只读 `inspect` 聚合）并在已持有 `branchId` 的生命周期节点顺带透传 `feature_id` 兜底自定义非 `/` 前缀。
- 同步 `references/host-mapping/codex.md`，并在 `tests/codex-lifecycle.test.mjs` 与 `tests/codex-staging.test.mjs` 补全测试。

## 3. 命令交互层：跨仓只读 `status` 与跨仓 `proposing` 分工
- 在 `skills/status/SKILL.md` 增加无状态只读跨仓汇总模式（`--repos` / `--id`、已归档交付识别、单仓异常容错、底部总览与上线顺序提示，lite 同效，严守无注册表护栏）。
- 在 `skills/proposing/SKILL.md` 增加多仓文档分工（按清单「关联仓库」激活，主仓契约源 vs 兄弟仓增量引用、跨仓前置 `<repo>:<sub-slug>`、契约变更回传兄弟仓 `- [ ]` 待确认提醒，严守不跨目录读写护栏）。
- 在 `tests/skills-multi-repo.test.mjs` 补充两份 skill 正文守卫与真实临时多仓 git 派生验证测试。

## 4. 规格、双语文档与全量验证
- 同步更新 `README.md`、`README_CN.md`、`docs/DESIGN.md`、`docs/DESIGN_CN.md`、`AGENTS.md`、`CHANGELOG.md`（`[Unreleased]`）。
- 运行 `node --test ./tests/*.test.mjs` 全量测试通过。
