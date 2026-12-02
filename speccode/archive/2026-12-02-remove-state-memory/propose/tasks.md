# Tasks: remove-state-memory

> 本清单供 writing-plans 取用;计划接管后以 plan 的 checkbox 为准,本文件仅作意图索引。阶段 A(memory)先行,阶段 B(state)随后;引擎先于 prose。

## A. 阶段 A——memory 退役

- A1 引擎:删除 `lib/memory.mjs` 与 verb `read-memory` / `write-memory` / `list-memory` / `purge-memory` / `rename-memory`(含 `STDIN_MODE` 三项、`memoryStateFor`);`lib/mcp.mjs` 删同名 5 个 tool;`lib/atomic.mjs` 删 `writeTextAtomic`;测试先行——删除 `tests/memory.test.mjs`,`tests/verbs.test.mjs` / `tests/mcp.test.mjs` 的相关用例改写,新增守卫「verb 表恰为终集、tool 表恰为终集」(基线 330)
- A2 锚点:21 个 skill 的「引擎可用性」锚点段删 `read-memory` / `list-memory` 与 `write-memory` 两行(以 `proposing` 为基准同步);`tests/lite.test.mjs` 重新钉住
- A3 记忆步骤:12 个 skill 删除入口 read-memory、出口 write-memory、长会话主动记忆、`creating-worktree` 的 `rename-memory` 承接、`finishing-worktree` 的 `purge-memory`、`status` 的滞留记忆行;守卫「skills / lib / bin 中不再出现被删 verb 名」(阶段 A 范围)

## B. 阶段 B——state 与 reconcile 退役

- B1 引擎:删除 `lib/state.mjs`、`lib/reconcile.mjs` 与 verb `reconcile` / `write-state` / `delete-state` / `lint-state` / `feature-progress`(含 `STDIN_MODE` 一项、`memoryStateFor`);`lib/mcp.mjs` 删同名 5 个 tool;`lib/contract.mjs` `CONTRACT_VERSION` 2 → 3 并改注释;`lib/slug.mjs` 删 `branchToStateName` / `stateNameToBranch`;测试先行——删除 `tests/state.test.mjs`、`tests/reconcile.test.mjs`,`tests/cli.test.mjs` 里依赖 state / reconcile 的守卫与演练改写,`tests/slug.test.mjs` 删两个用例;守卫「verb 表恰 14、tool 表恰 13、`contractVersion` 为 3」
- B2 锚点末行与 lite 拒绝语:21 个 skill 的锚点删去两条记忆降级行、新增一行「`resolve-worktree-dir` → 取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根)」,末行改为「`query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch` → 编排不可用…」;四个编排命令的拒绝语改为「本命令依赖编排引擎(分支编号 / PR / 清理)…」;文档流命令绑定 F 一律 `git rev-parse --abbrev-ref HEAD`;`tests/lite.test.mjs` 重新钉住(9 行)
- B3 `creating-feature` / `creating-worktree`:删父实体 state、子分支 state、父实体 `children` 登记、入口对账;旧式父实体 = 主仓检出的带清单非编号分支(D2);清单行翻转保留;真实仓库演练「主仓检出的带清单分支被识别为父实体」
- B4 `finishing-worktree` / `finishing-feature`:目标分支由分支名或清单派生(D3);入口不再对账、不再提示残留 worktree;清理删 `purge-memory` 与置 `completed`;门禁 4 条 → 3 条(交叉引用随之);收尾删 `feature-progress`;真实仓库演练「清单分支列 → 落点」
- B5 `status` / `reset` / `init` / `testing`:status 删过渡期块与 lite 声明(verbs 只剩 `read-config` / `resolve-worktree-dir` / `default-branch`);reset 的在飞检查改为 worktree 识别、遗留目录并入整体询问(D5 / D12);init 删 `state/` 句;testing 删对账句

## C. 规格、文档与总守卫

- C1 `propose/specs/`:session-memory(REMOVED 7 条,整份退役)、speccode-config-management(REMOVED 4 条 + RENAMED/MODIFIED 形状契约 + MODIFIED 4 条)、git-workflow-lifecycle(REMOVED 2 条 + MODIFIED 13 条 + ADDED 1 条)、lite-degradation(2)、mcp-frontend(2)、plugin-packaging(4)、pr-tool-integration(MODIFIED 5 + REMOVED 1 + ADDED 1)、test-branch-loop(1)、hook-event-integration(2)、sdd-document-lifecycle(1)
- C2 `AGENTS.md`:架构段(12 个模块、verb 表)、关键不变量重写(D7)、常用命令里的 MCP 示例;`CHANGELOG.md`:BREAKING 三条 + Removed
- C3 总守卫:skills / lib / bin / references 中不再出现任何被删 verb 名与「过渡期」字样;锚点 9 行逐字一致;全量通过

## D. 验证

- D1 全量测试通过;lite 锚点守卫、frontmatter 守卫不变红;基线 330(删 3 个测试文件后数量由计划给出)
- D2 新增演练:D2 父实体识别、D3 落点派生(恰一个 / 零个 / 多于一个)、D12 reset 在飞检查,在真实临时仓库里建模
- D3 变异检查:锚点末行的 verb 清单、lite 拒绝语、D2 / D3 的推导句、门禁 3 条与交叉引用、reset 的两条路径——守卫必须全部杀死
