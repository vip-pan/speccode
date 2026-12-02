---
tier: 2
---

# Proposal: remove-state-memory

> **提案确认状态**:proposing 阶段向用户提出的五个取舍(Q1–Q5)先按控制器的推荐项写在 design.md 的「Open Questions」里,并记为清单 `feature/git-native-flow`「变更记录」段的 `- [ ] (remove-state-memory)` 条目;用户确认或驳回后进入 writing-plans。本子变更自身仍用旧式流程(旧式父实体 + 过渡期 state)执行——它落地之后,旧式流程里剩余的 state 依赖就全部消失,最后一个子变更 `lite-engine-docs` 用无 state 的旧式路径创建与落地。

## Why

清单文档 + 落地 trailer 已经是需求与进度的单一事实来源(feature-worktree / landing / checklist-status 三个子变更做完之后),但引擎与命令里还留着两套旧簿记:

- **state**(`.speccode/state/branches/*.json`)与 **reconcile**:如今只剩「过渡期」脚手架——每个编排命令入口对账、创建时登记 state 与父实体 `children`、收尾时置 `completed`、`feature-progress` 对旧式父实体返回无意义的 1/0、`lint-state` 只为 state 服务。`finishing-worktree` 的落点与 `merge_target`、`creating-worktree` 的父实体识别,本来都能从分支名(编号)或清单(旧式)推出来。
- **memory**(`.speccode/memory/*.md`):12 个 skill 的记忆步骤(入口读 / 出口写 / 长会话主动记忆,以及承接 / 清理 / 滞留记忆行)、lite 锚点里的 3 行降级、5 个 verb。本仓的用户早已选择不写 speccode 记忆(所有子变更都跳过),探索结论也已改由清单概要段承载;`session-memory` 整个 capability 描述的是一套没人用的机制。

留着它们的代价:引擎 15 个模块 / 24 个 verb / 23 个 MCP tool 里有一半是死簿记;每个命令正文都背着「过渡期」分支,审查时要在两套规则里来回核对;`AGENTS.md` 的关键不变量有一半在描述即将消失的东西。

## What Changes

- **引擎**:`lib/state.mjs`、`lib/memory.mjs`、`lib/reconcile.mjs` 删除;verb 24 → 14(删除 `reconcile` / `write-state` / `delete-state` / `lint-state` / `feature-progress` / `read-memory` / `write-memory` / `list-memory` / `purge-memory` / `rename-memory`);MCP tool 23 → 13(与 verb 同步);`CONTRACT_VERSION` 2 → 3(verb 集与 tool 集缩小,memory 键模型与 state 形状退出契约范围);`slug.mjs` 的 `branchToStateName` / `stateNameToBranch` / `validateBranch`、`atomic.mjs` 的 `writeTextAtomic`、`mcp.mjs` 的 `applyDefaults`、`git.mjs` 的 `worktreeList`、`verbs.mjs` 的两个无用 import 与 `mcp.mjs` 的 `VERBS` import 作为死代码一并删除;四个 manifest 的 `keywords` 去掉 `"memory"`。
- **23 个 skill 中的 21 个**:
  - lite 锚点段(21 个含引擎调用的 skill,逐字一致):删掉 `read-memory` / `list-memory`、`write-memory` 两行,末行「`reconcile` / state 读写 / PR / 清理 → 编排不可用」改为「`query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch` → 编排不可用」;锚点从 10 行变 9 行(`resolve-worktree-dir` 单列一行 git 降级),`tests/lite.test.mjs` 重新钉住。
  - 记忆步骤整体删除(入口 read-memory、出口 write-memory、长会话主动记忆、`creating-worktree` 的 `rename-memory` 承接、`finishing-worktree` 的 `purge-memory`、`status` 的滞留记忆行)。
  - state 步骤删除并改为派生:`creating-feature` 不再写父实体 state;`creating-worktree` 不再对账、不再写子分支 state 与父实体 `children`——旧式父实体 = 主仓检出所在的、带清单的非编号分支;`finishing-worktree` 不再对账、不再查 state 取 `merge_target`(编号 → 父编号来自分支名;旧式 → 清单分支列等于 `<当前分支>` 的那个在飞 feature;「目标为 trunk」的路径随 `merge_target` 一起消失,子变更只经 feature 的 PR 上 trunk),清理不再 `purge-memory` / 置 `completed`;`finishing-feature` 不再对账,门禁去掉「过渡期 state 门禁」(4 条 → 3 条);`status` 去掉「过渡期块」,lite 下完整可用,位置判定先看清单分支列再看清单路径(单子变更的 worktree 在自己的 slug 路径下带着父清单的副本,按路径会把它误判成 feature),`testing` 同序;`reset` 的「active 分支」检查改为「worktree_dir 下除测试 worktree 之外的 worktree」,并整体删除遗留的 `.speccode/state/` 与 `.speccode/memory/`;`init` 不再提 `state/`;文档流各命令的分支绑定 F 一律 `git rev-parse --abbrev-ref HEAD`(引擎路径与 lite 路径合一)。
- **规格**:`session-memory` 整份退役;`speccode-config-management` 删除 4 条 state 需求并把「state/config 形状契约与校验」改为只管 config;`git-workflow-lifecycle` 删除「对账 orphan 判定」与「finishing-worktree 测试验证与选项菜单」、改写 13 条、新增「finishing-worktree 落地门禁与路由」;`lite-degradation` / `mcp-frontend` / `plugin-packaging` / `test-branch-loop` / `sdd-document-lifecycle` 各改 1–3 条;`pr-tool-integration` 改 5 条、新增 1 条;`hook-event-integration` 改 2 条。
- **文档**:`AGENTS.md` 的架构段与关键不变量按无 state / memory 重写(引擎 12 个模块、verb 表、`.speccode/` 运行时数据只剩 config + 备份);`CHANGELOG` BREAKING(state / reconcile / memory 移除,10 个 verb 与 10 个 MCP tool 删除,contract 3;skill 的记忆步骤删除;旧式流程不再依赖 state)+ Removed。
- **不做**:README / DESIGN 的对应改动与 lite 边界的重画(`lite-engine-docs`);本仓主仓 `.speccode/state/`(47 个文件)与 `.speccode/memory/`(43 个文件)遗留数据的清理——子变更不碰用户主仓的运行时数据,见 Q1;host adapter 目录与 `references/`(探索确认无引用);hooks 事件枚举(16 个事件无一是记忆或 state 专属,枚举不变;`onWorktreeFinished` 的 payload 去掉 `pr_number`,`onPrOpened` 只由 `finishing-feature` 触发,见 D10)。

## Capabilities

### New Capabilities

- 无。

### Modified Capabilities

- `git-workflow-lifecycle`:删除「对账 orphan 判定」;「阻塞等 PR 合并」「finish 阻塞门禁」「状态报告输出」「功能分支命名规则」「status 状态总览命令」「分支拓扑双层结构」「大需求父实体与集成分支」「finishing-feature 单 PR 流程」「finishing-worktree 测试验证与选项菜单」「worktree 清理来源限定」「本地 squash 的落点」「子变更清理」「trunk 保护 squash 合并」去掉 state / 对账 / 过渡期,父实体身份与落点改由分支名与清单派生;「finishing-worktree 测试验证与选项菜单」改名为「finishing-worktree 落地门禁与路由」(trunk 菜单不可达,删除);「finishing-worktree 未归档变更警告」的「合并选项」改称「落地」;「阻塞等 PR 合并」只剩 `finishing-feature`;「status 状态总览命令」的位置判定先看清单分支列、再看清单路径(单子变更沿用父标题,它的 worktree 带着父清单的副本)。
- `speccode-config-management`:删除「state/branches 文件隔离」「对账算法」「worktree 状态枚举」「pending_operation 挂起状态」;「state/config 形状契约与校验」改名「config 形状契约与校验」(去掉 `lint-state` 与 `writeState` 门禁);「写文件原子性」「init 字段级幂等」「写 verb stdin 契约」「config.json 字段集」去掉 state / memory 措辞。
- `lite-degradation`:锚点段不再含记忆降级行;四个编排命令的 lite 拒绝语去掉「state/对账」;status 在 lite 下就是派生报告(不再声明「未做对账与状态推进」);文档流的分支绑定不再经对账。
- `mcp-frontend`:tools 与 verb 一一对应的示例改用 `write-config` / `read-config`;`CONTRACT_VERSION` 的覆盖范围去掉 state 形状与 memory 键模型。
- `plugin-packaging`:运行时数据边界与正文手写路径两处去掉 state;「plugin.json 元数据」的 keywords 举例去掉 `"memory"`。
- `pr-tool-integration`:「PR 不等待模式」不再置 `pr_open`(改由 `finishing-feature` 承载),轮询超时不再写 `pending_operation`;「PR/MR 创建」「PR base 同步」「pr_tool=none 降级」「本地 merge 模式」只描述 `finishing-feature` 建 PR、`finishing-worktree` 不建 PR。
- `test-branch-loop`:测试 worktree 的「不登记 state」与对账排除规则改为 status / reset 的路径规则。
- `hook-event-integration`:「登记 state」措辞;`onWorktreeFinished` 不再带 `pr_number`,`onPrOpened` 只由 `finishing-feature` 触发。`sdd-document-lifecycle`:一处措辞(「或 memory」)。

### Retired Capabilities

- `session-memory`:全部 7 条需求删除(记忆机制退役;探索结论已由清单概要段承载,见 feature-checklist)。

## Impact

- **Skills**:23 个中 21 个改动(21 个带锚点 + 记忆步骤;8 个另有 state 步骤改写;`dispatching-parallel-agents` 与 `verification-before-completion` 不动)。
- **Engine**:`lib/` 15 → 12 个模块;`lib/verbs.mjs`、`lib/mcp.mjs`、`lib/contract.mjs`、`lib/slug.mjs`、`lib/atomic.mjs` 改动;`bin/` 不变(两个薄壳不直接引用被删模块,已核对)。
- **Tests**:删除 `tests/state.test.mjs`、`tests/memory.test.mjs`、`tests/reconcile.test.mjs`;`verbs` / `mcp` / `cli` / `lite` / `slug` / `atomic` 测试调整;新增守卫(verb 表恰 14、tool 表恰 13、skills / lib / bin 中不再出现被删 verb 名;锚点 9 行)与真实仓库演练(旧式落点由清单派生;旧式父实体由主仓检出的带清单分支识别;reset 的在飞 worktree 检查与遗留目录删除)。基线 330,完成后数量由计划给出。
- **Docs**:`AGENTS.md`(架构三层分工里的引擎模块数、verb 表、关键不变量重写)、`CHANGELOG.md`。
- **落地时的已知事项**:`AGENTS.md` 再次与主仓脏改动重叠 → 临时检出兜底;本子变更落地后主仓 `.speccode/state/` 里的 47 个文件(含本需求的父实体条目)成为无人读取的遗留数据,见 Q1。
