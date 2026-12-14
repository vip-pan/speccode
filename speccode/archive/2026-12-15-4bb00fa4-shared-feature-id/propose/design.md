# Design: 跨仓库共享 feature-id 与多仓生命周期轻量协同

## Context

speccode 采用「双层分支拓扑 + 无全局注册表 + 纯 git 与清单派生」的架构：每个仓库独立管理 `feature/<id>-<title>` 与其子变更 `worktree/<id>-<sub-title>`，Codex 适配器则独立管理 `<prefix><id>-<slug>-<type>` 与 `<prefix><id>-<slug>-dev`。同一需求跨多个仓库开发（特别是每个仓库都拆出多个子变更的大型改造）时：

1. `new-branch-id`（`lib/verbs.mjs`）目前不接受参数，每次只能随机生成；Codex `create-feature`（`.codex-plugin/lifecycle.mjs`）同样强制随机生成。
2. 已有 `creating-worktree` 与 Codex `create-child` 本就从父分支自动继承 8 位编号，归档目录也自带父 slug；因此只要各仓的 feature 分支在创建时共享同一个 8 位 `feature-id`，整棵跨仓「feature → 多子变更 → 归档」树就能天然按编号贯通。
3. 现有测试套件对 `creating-feature/SKILL.md`、`creating-worktree/SKILL.md`、`finishing-feature/SKILL.md`、`feature-template.md` 以及 `.codex-plugin/skill-overlays.mjs` 存在严格的字面锚点与结构守卫，所有改动必须保持既有锚点、段落标题与契约版本（`CONTRACT_VERSION = 4`）向后兼容。

## Goals / Non-Goals

### Goals

- 让同一需求在多个仓库（无论使用标准宿主还是 Codex，或混合宿主）都能创建带相同 8 位小写十六进制 `feature-id` 的 feature 分支，各仓仍可保留各自语义化的 `<title>` 与独立的子变更拆分。
- 复用编号时保持「单仓内唯一」不变量：若显式传入的编号在本仓（本地或远端跟踪分支）已被占用或格式不合法，必须 fail-closed 拒绝，绝不静默换号。
- 在不引入全局注册表、不跨目录读外部仓库的前提下，通过清单文本约定与轻量交互提示补齐多仓大需求最易踩坑的三处衔接：关联仓库/上线顺序记录、跨仓依赖 `<repo>:<sub-slug>` 确认提醒、PR 正文 `Feature-ID` 与多仓对齐/按序合并提醒。
- 保持 `CONTRACT_VERSION = 4` 不变、11 个 verb / 10 个 MCP tool 数量不变、23 个命令清单不变、双语门面文档逐行对齐。

### Non-Goals

- 不引入任何跨仓全局状态文件或注册表（如 `~/.speccode/registry.json`）。
- 不强制兄弟仓库使用相同的分支 `<title>`，也不要求所有仓库采用同一种工作类型。
- 不做跨仓自动加锁、自动串行合 PR 或跨仓联调编排。
- 以下三项已明确划入下一期独立需求，本次不实现：
  1. 跨仓 `proposing` 文档分工约定（主仓契约 + 从仓增量）；
  2. `/speccode:status` 跨仓按 `<id>` 只读聚合视图；
  3. Hooks 载荷透出独立 `feature_id` 字段。

## Decisions

### Decision 1: 复用现有 `new-branch-id` verb 增加可选 `--id`（而非新增 verb）

- **选择**：给 `speccode new-branch-id --cwd . [--id <8-hex>]` 与 MCP `new-branch-id({ cwd?, id? })` 增加可选 `id` 参数。未传 `id`（`undefined`）时维持原随机生成逻辑；传入 `id` 时先用 `BRANCH_ID_RE`（`/^[0-9a-f]{8}$/`）严格校验（非字符串、`true`、空串、大写、长度不对均拒绝），再查 `usedBranchIds(cwd)`（本地 `refs/heads` 与远端 `refs/remotes` 下全部编号 feature 与子变更分支），未占用返回 `{ ok: true, id }`，已占用返回 `{ ok: false, error }`。
- **被否备选**：
  - 新增 `check-branch-id` verb：会扩张引擎 11 个 verb / 10 个 MCP tool 的终集，且 prose 层需要分叉调用两个 verb；
  - 只在 `creating-feature` prose 里手写正则和 `git for-each-ref` 校验：违反 AGENTS.md「确定性逻辑绝不写进命令 markdown，一律下沉到 lib」的不变量。
- **理由**：在 `new-branch-id` 上做可选参数增量是向后兼容的（`lib/contract.mjs` 明确声明新增可选字段不递增 `CONTRACT_VERSION`），CLI 与 MCP 自动共享同一校验实现。

### Decision 2: Codex 适配器独立支持 `create-feature <type> <slug> [id]`，仍不调用引擎编号服务

- **选择**：在 `.codex-plugin/lifecycle.mjs` 中把 `create-feature` 的参数数量放宽为 2 或 3 个（`<type> <slug> [id]`）。传入第 3 参数 `explicitId` 时：
  1. 适配器内部校验 `typeof explicitId === 'string' && BRANCH_ID.test(explicitId)`；
  2. 新增 `demandIdFree(repo, branchPrefix, explicitId)` 检查本仓 `refs/heads/` 与 `refs/remotes/` 下所有以 `branchPrefix` 开头的分支是否已有相同 8 位标识（经 `branchIdOf` 提取），有则拒绝；
  3. 仍执行既有 `demandShapeFree`（同前缀+slug+type 守卫）、`checkBranch` 与 `branchFree`；
  4. 失败时直接抛错退出，绝不进入随机重试循环。
  同时 `create-feature` 返回值在既有 `{ worktree, manifestPath }` 基础上可附带 `branchId`（或供 overlay 从返回结果读取），供 `.codex-plugin/skill-overlays.mjs` 中的 `creating-feature` overlay 打印多仓接力提示。
- **被否备选**：
  - 让 Codex 适配器调用 `speccode new-branch-id --id`：直接违反 `codex-worktree-adapter` 规格「MUST NOT 调用 speccode 引擎的编号服务」与独立隔离原则；
  - 本次不做 Codex 适配：当团队混用 Claude Code 与 Codex 或全员用 Codex 改多仓时，无法共享编号。
- **理由**：在 `.codex-plugin/lifecycle.mjs` 内部做校验与查重只需 ~15 行纯逻辑，完全保留 Codex 与引擎的解耦边界，且子变更 `create-child` 已经通过 `branchIdOf(parent.branch, branchPrefix)` 自动继承该编号。

### Decision 3: `creating-feature` 的参数与交互方式保持最小打扰

- **选择**：
  - 参数直给 `--id <8位小写十六进制>`（或明确的已有编号参数）时，直接调用 `speccode new-branch-id --cwd . --id <id>` 校验；
  - 未直给时：默认走单仓体验不增加无谓摩擦，但当探索结论或用户提及多仓库、或在询问类型/标题环节时提供可选「复用已有 feature-id（多仓需求，默认自动生成新编号）」选项；
  - 创建成功后打印的指引里显式列出 `Feature-ID: <id>` 及兄弟仓复用提示（如 `/speccode:creating-feature <type> <title> --id <id>`）。
- **被否备选**：每次建单仓 feature 都强制多问一道独立确认题——会拖慢高频单仓开发体验。
- **理由**：兼顾单仓零退化与多仓低心智负担，同时保留 `tests/cli.test.mjs` 对 `creating-feature` 既有所有锚点（包括 `speccode new-branch-id --cwd .` 字串）。

### Decision 4: 清单模板用可选文本约定承载多仓关系，不改变五段结构与状态表列数

- **选择**：
  - `skills/creating-feature/feature-template.md` 保持原有五个 `##` 段落与 5 列「子变更状态表」不动（避免破坏 `tests/cli.test.mjs` 与 `.codex-plugin/lifecycle.mjs` 的 `sections()` 解析器，该解析器严格断言 5 列表头）；
  - 在「概要」末尾新增可选条目 `- **关联仓库**:`（单仓留空或写「无」，多仓写兄弟仓名、主仓/契约锚点与建议上线顺序）；
  - 在「约定」补充：状态表「依赖」列支持 `<repo>:<sub-slug>` 表示跨仓依赖（与本仓 `<sub-slug>` 区分）；跨仓契约变更在「变更记录」注明受影响仓库，并在受影响兄弟仓的清单补一条 feature 级待确认条目 `- [ ] <YYYY-MM-DD> 来自 <repo>: <内容>`，直接复用现有 `finishing-feature` 待确认门禁。
- **被否备选**：给子变更状态表加第 6 列「跨仓依赖」或新增第 6 个二级标题——会同时破坏 `feature-checklist` 五段不变量与 Codex `lifecycle.mjs` 的 5 列解析器。
- **理由**：复用 5 列里的「依赖」列和现有待确认门禁，零解析破坏、零新状态。

### Decision 5: `creating-worktree` 与 `finishing-feature` 只做无状态只读提醒与 PR 元数据写入

- **选择**：
  - `creating-worktree`：从清单读到目标行的「依赖」列含 `:`（匹配 `<repo>:<sub-slug>` 形式）时，在切出前向用户提示「检测到跨仓依赖 `<值>`，请确认对应仓库的该子变更或契约已就绪」，经确认后照常切出，绝不读取外部仓库目录；
  - `finishing-feature`：建 PR（`gh pr create` / `glab mr create`）时在 PR 正文写入 `Feature-ID: <父编号>`（编号 feature 才有；旧式集成分支跳过），若归档清单「概要」的「关联仓库」非空且非「无」，一并写入 PR 正文，并在首次呈现三项 PR 菜单前打印多仓提醒（建议先选「PR + 不等待」对齐各仓 PR，再按约定顺序合并，合并后逐仓 `--resume` 收尾）。
- **被否备选**：在 `finishing-feature` 自动调用 `gh`/`glab` 查兄弟仓 PR 状态并硬阻断合并——依赖外部仓库权限与远端映射，违背单仓自治与无注册表原则。
- **理由**：单仓无状态、可预测，且 PR 正文带上 `Feature-ID: <id>` 后可在 GitHub/GitLab 全局搜索直接拉出同一需求的全部 PR。

## Risks / Mitigations

| 风险 | 缓解措施 |
|---|---|
| 改动 `creating-feature` / `creating-worktree` / `finishing-feature` / `feature-template.md` 误伤 `tests/cli.test.mjs` 或 `tests/codex-staging.test.mjs` 的字面锚点 | 逐条保留原有标题与守卫字串（例如 `## 决定类型、标题与分支名`、`speccode new-branch-id --cwd .`、五段顺序、5 列表头），改完即跑全量测试验证。 |
| CLI `parseArgs` 在 `--id` 漏传值时产出布尔 `true`，或 `--id=` 产出空串，若误判为「未传」会静默随机生成 | 在 `new-branch-id` handler 与 `newBranchId()` 中以 `id !== undefined` 判定是否显式传参：凡非 `undefined` 均走严格校验，非合法 8 位小写十六进制一律返回 `{ ok: false, error }`。 |
| Codex `demandIdFree` 与单仓随机生成重试逻辑交互异常，或允许不同 slug 复用已占用的同 id | 统一在 `create()` 中：随机生成分支同样避开已占用 id（或沿用 `branchFree`），显式 `explicitId` 必须同时通过 `BRANCH_ID`、`demandIdFree`、`demandShapeFree`、`checkBranch`、`branchFree` 且禁止重试。 |
| 中英双语门面文档（`README` / `DESIGN`）行数或标题行号漂移导致 `tests/docs-alignment.test.mjs` 变红 | 同步编辑 EN/CN 两版并严格保持对应标题在同一行号、总行数一致，最后跑 `node --test tests/docs-alignment.test.mjs` 与全量测试。 |

## Open Questions

- 无阻塞项。定层建议为 **Tier 2**（已暂写入 `proposal.md` frontmatter），待用户确认是否直接进入 `writing-plans` 或调整为 Tier 3。
