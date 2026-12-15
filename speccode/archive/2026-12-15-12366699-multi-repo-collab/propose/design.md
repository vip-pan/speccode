# Design: 多仓协同二期（Hooks `feature_id`、跨仓只读 `status`、跨仓 `proposing` 分工）

## Context

speccode 遵循「无全局注册表、全部从 git 与清单文档派生」的不变量。第一期（PR #96）已通过 `new-branch-id --id`、Codex `create-feature <type> <slug> [id]`、清单「关联仓库」与 `<repo>:<sub-slug>` 跨仓依赖约定、`finishing-feature` `Feature-ID` PR 标识完成命名与交付链路。

二期解决剩余三处多仓高频体验缺口：hooks 载荷事件聚合、跨仓只读进度总览、多仓提案设计文档分工。

## Goals / Non-Goals

### Goals

- 任意带编号分支上下文的 hook 事件自动获得一致的 8 位小写十六进制 `feature_id`，兼容标准宿主与 Codex 宿主，零侵入现有 15 处标准 skill。
- `/speccode:status`（含 lite 模式与 Codex overlay）支持按显式传入的仓库路径与可选 `--id` 无状态只读聚合多仓进度，并识别已归档交付的兄弟仓。
- `/speccode:proposing` 在多仓场景确立清晰的主仓（契约源）/ 兄弟仓（消费仓）文档分工，单仓场景完全无感知。

### Non-Goals

- 不引入任何全局跨仓注册表（如 `~/.speccode/registry.json`），也不在 `.speccode/config.json` 持久化兄弟仓库路径。
- 不实现跨仓自动锁、跨仓自动串行合 PR 或跨仓自动化联调编排。
- 不强制各仓库使用相同分支 `<title>`。
- 不修改 `speccode/archive/<YYYY-MM-DD>-<id>-<title>-feature/` 归档目录布局，不升级引擎契约版本（保持 v4）。

## Decisions

### D1: `feature_id` 在 `lib/hooks.mjs` `buildHookPayload` 中自动派生，而非改动 15 个 skill 逐个手传

- **选择**：在 `lib/slug.mjs` 提供纯函数 `extractFeatureId(branch)`，在 `buildHookPayload(event, fields, ctx)` 中自动填充可选 `feature_id`。
  - 规则：
    1. 若 `fields.feature_id` 是合法 8 位小写十六进制（`validateBranchId` 通过），保留它（供 Codex 非 `/` 自定义前缀等场景显式传入）；若传入非法值，丢弃非法值并尝试从分支名派生（若仍无法派生则不输出 `feature_id`）；
    2. 否则按 `fields.feature_branch` → `fields.worktree_branch` 顺序调用 `extractFeatureId(branch)`；
    3. `extractFeatureId(branch)` 先用 `parseBranchName(branch)`（`kind==='feature'` 取 `id`，`kind==='sub'` 取 `parentId`）；若未命中，再用 Codex 尾段模式 `(?:^|/)([0-9a-f]{8})-[a-z0-9]+(?:-[a-z0-9]+)*-(?:feature|bugfix|refactor|chore|dev)$` 匹配（覆盖默认 `codex/`、空前缀 `''` 与多段 `team/codex/` 前缀）；
    4. 无法提取时（`onExplored`、旧式无编号分支 `feature/x`、`test/main`）省略 `feature_id` 键。
- **被否备选**：在全部 15 个 skill 的 `run-hook` 命令正文里各自增加 shell 切片和 `'feature_id'`。被否原因：违反「确定性逻辑下沉到 lib」不变量，维护 15 处易漂移且无法统一兼容不同宿主分支格式。

### D2: 跨仓 `status` 采用显式参数（`--repos` / `--id`）无状态聚合，不落盘、不扫磁盘

- **选择**：`/speccode:status` 在参数含多仓路径（如 `--repos <p1> <p2> ...`）或同时给出 `--id <8-hex>` 时进入跨仓汇总模式；不写任何配置或缓存，对每个显式路径只读执行 `git -C <repo>` + `git show`。
  - 若仅传 `--repos` 未传 `--id`：当前在编号 feature/子变更内时默认用当前 8 位 `<id>`（标明默认来源）；否则按 `feature-id` 分组汇总所有在飞 feature。
  - 若仅传 `--id <8-hex>` 未传 `--repos`：先过滤当前仓库，并提示可传入 `--repos <路径...>` 做多仓汇总。
  - 已归档态识别：当某仓本地无该 `<id>` 的在飞 feature 分支，但在 `<default-branch>` 树上存在 `speccode/archive/*-<id>-*-feature/feature.md` 时，展示「已归档 / 已交付」（仍纯只读 `git ls-tree`，零修改归档布局）。
- **被否备选**：在 `~/.speccode/registry.json` 或 `.speccode/config.json` 登记关联仓库路径。被否原因：明确违反无注册表不变量，目录移动/删仓/换机必然漂移。

### D3: Codex `inspect` 派生只读 `branchId` 而不改 marker v1 schema

- **选择**：在 `.codex-plugin/lifecycle.mjs` 中新增纯辅助函数 `featureBranchId(entry)`，利用已验证的 `entry.branch` 与 `entry.slug` 精确剥离尾部的 `-${entry.slug}-(${FEATURE_TYPES}|dev)` 并检查紧邻的前 8 位是否为 `[0-9a-f]{8}`，将其作为只读 `branchId`（无则为 `null`）挂在 `inspect` 返回的 `features[]` 视图上。
- **理由**：即使宿主配置了不带 `/` 的自定义 `git-branch-prefix`（如 `my-`），剥离精确尾部 `-${slug}-${type}` 仍能零歧义提取 8 位 `branchId`，且不改写磁盘上的 `speccode-codex-worktree.json` v1 结构，向后兼容既有工作树。
- **被否备选**：升级 marker 为 v2 并落盘 `branchId` 字段。被否原因：旧检出没有该字段，迁移复杂且无必要。

### D4: 跨仓 `proposing` 按父清单「关联仓库」按需激活，零侵入单仓流程

- **选择**：`skills/proposing/SKILL.md` 在「需求澄清」与「生成四类文档」中增加「多仓文档分工（仅多仓需求）」约定：读父清单「关联仓库」（或会话上下文明确为多仓）非空且非「无」时，询问并确认本仓是主仓（契约源）还是兄弟仓（消费/协同仓），按角色填写 `proposal.md` / `design.md` / `tasks.md`；单仓需求直接跳过。
- **被否备选**：新增跨仓共享目录或自动读取兄弟仓的 `design.md`。被否原因：各仓独立检出位置不定且违反单仓自包含边界；人工引用 `<主仓名> (<id>)` 契约结论足够清晰且永不越界。

## Risks

- **R1：`buildHookPayload` 在旧测试中可能影响对象键集合** → 缓解：检查 `tests/hooks.test.mjs`，既有测试使用 `feature/x`（旧式无编号），无编号时省略 `feature_id`，既有断言零回归；新增编号与 Codex 分支测试明确覆盖。
- **R2：`tests/codex-staging.test.mjs` 对 Codex overlay 锚点与禁止词汇有严格守卫** → 缓解：Codex `status` overlay 保持 `replace`/`section` 锚点精确匹配，不使用禁止词汇（如 `numbered`/`<编号>`/`8 位编号`），并补跑 `tests/codex-staging.test.mjs`。
- **R3：`skills/status/SKILL.md` 与 `skills/proposing/SKILL.md` 锚点段与现有守卫测试联动** → 缓解：保持 9 行 lite 锚点段逐字不变，保持 `proposing` 的 `<F>`/`<W>` 定义与轻档/tier 护栏不变，保持 `status` 只读护栏不变。
- **R4：双语门面文档段落与行结构守卫** → 缓解：同步修改 `README.md`/`README_CN.md`、`docs/DESIGN.md`/`docs/DESIGN_CN.md`，跑通 `tests/docs-alignment.test.mjs`。

## Open Questions

无。
