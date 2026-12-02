# Design: remove-state-memory

## Context

- 引擎现状:`lib/state.mjs`(135 行)、`lib/memory.mjs`(168 行)、`lib/reconcile.mjs`(77 行)只被 `lib/verbs.mjs` 引用(codemap 调用图核对;`bin/` 两个薄壳不直接引用);它们支撑 10 个 verb(`reconcile` / `write-state` / `delete-state` / `lint-state` / `feature-progress` / `read-memory` / `write-memory` / `list-memory` / `purge-memory` / `rename-memory`)与同名 MCP tool。
- prose 现状:21 个 skill 带 lite 锚点(含记忆降级 2 行与「reconcile / state 读写」1 行,`tests/lite.test.mjs` 钉住逐字一致);12 个 skill 有记忆读写步骤;`creating-feature` / `creating-worktree` / `finishing-worktree` / `finishing-feature` / `status` / `reset` / `init` / `testing` 有 state 或对账步骤。
- 规格现状:`session-memory` 整个 capability;`speccode-config-management` 12 条里 5 条是 state;`git-workflow-lifecycle` 21 条里 13 条带过渡期;另 7 个 capability 各 1–3 条。
- hooks:16 个事件没有一个是记忆或 state 专属,payload 不含 state 字段——事件集不变。

## Goals

- 引擎里不再有 state、memory、reconcile 的代码、verb、tool 与测试;`CONTRACT_VERSION` 递增。
- 每个命令只按「分支名(编号)+ 清单 + trailer + git worktree list」推导它需要的一切,正文里不再出现「过渡期」分支。
- lite 锚点变短且仍逐字一致;status 在 lite 下完整可用。
- 规格与 `AGENTS.md` 说的是同一件事:没有 state,没有 memory。

## Non-Goals

- README / DESIGN 的改写与 lite 边界的整体重画(哪些 verb 值得一个 git 降级)——`lite-engine-docs`。
- 清理用户主仓里遗留的 `.speccode/state/`、`.speccode/memory/` 数据(Q1)。
- 改变清单文档、trailer、确认门禁、测试分支循环的任何规则(唯一例外:目标分支没有清单文件时,落地确认门禁报错而非跳过,见 D3)。

## Decisions

### D1 verb 与 tool 的终集(本子变更之后)

保留 14 个 verb:`resolve-speccode-dir`、`plugin-root`(不进 MCP)、`contract-version`、`detect-remote`、`read-config`、`write-config`、`backup-config`、`resolve-worktree-dir`、`default-branch`、`parse-branch`、`new-branch-id`、`query-pr`、`run-hook`、`repo-merge-config`;MCP tool 13 个。`STDIN_MODE` 只剩 `write-config: payload` 与 `run-hook: fragment`。`CONTRACT_VERSION` 2 → 3,注释里的覆盖范围去掉「state v3 形状」与「memory 键模型」。

### D2 旧式父实体不再靠 state 识别(creating-worktree 旧式路径)

`<父实体分支>` = 主仓检出当前所在的分支(`git -C <主仓根> rev-parse --abbrev-ref HEAD`),前提是它带清单(`git -C <主仓根> show <该分支>:speccode/features/<slug>/feature.md` 存在,`<slug>` = 分支名 `/` 之后的部分)且 `parse-branch` 解析为 `kind:"legacy"`。主仓检出不在这样的分支上 → 报错「未找到 feature:请在带清单的旧式集成分支检出上运行,或先 /speccode:creating-feature」;MUST NOT 自行 `checkout`(主仓检出常带用户改动)。旧式路径只剩:分支名 → `worktree add` → 清单行翻转(有预填 `planned` 行则翻转,否则追加)→ 钩子;子分支 state、父实体 `children`、`rename-memory` 承接三步删除。编号路径同理:删除「子分支 state」「父实体登记」两步,其余不变。

### D3 落点与目标分支不再靠 state(finishing-worktree)

`<目标分支>`:编号路径 = `<父编号>` 来自当前分支名(`parse-branch` 的 `parentId`);旧式路径 = 在飞 feature(本地分支上带清单的那些,status 的发现规则)里清单「子变更状态表」分支列等于 `<当前分支>` 的那一个——恰一个 → 它就是 `<目标分支>`;零个 → 报错「清单里没有本子变更的行:请在 feature 分支上补行(或改为编号流程)后重跑」;多于一个 → 列出并请用户选。旧式子变更不再有「目标为 trunk」的默认——清单行就是契约;子变更一律先落 feature 分支,再经 feature 的 PR 上 trunk。

随之,`finishing-worktree` 不再有「目标为 trunk」的路径:编号子变更的目标恒为父 feature 分支、旧式子变更的目标恒为清单行所在的 feature,两种都没有「零个 → trunk」的分支,子变更只经 `finishing-feature` 的 PR 上 trunk。旧 `merge_target` 路由留下的 trunk 菜单(三项)、PR 等待、`onPrOpened`、第 8 项 fetch & pull、hook payload 的 `pr_number` 与 `<default-branch>` 的取用一并删除;`onPrOpened` 自此只由 `finishing-feature` 触发;`finishing-feature` 的拒绝语补「`ok:false`」与「`kind:"legacy"` 却检出在 worktree 里」(旧式子变更分支与旧式集成分支同为 `legacy`,删掉过渡期那一步后只能靠检出位置区分);目标分支上没有清单文件 → 报错而不是跳过确认门禁(执行期审查 I1 / I2 / S2,依 D3 与 Q2 推出,不另设裁决)。落点判定(去掉 trunk 一项)、推导进度、squash、复测、回写不变;确认门禁只改「清单文件不存在 → 报错」一处。

### D4 残留 worktree 的可见性(status 与 reset 承接,编排命令不再报告)

对账退役后,「半截创建」的发现路径 = status 总览的「未登记的 worktree」行(worktree_dir 下不属于任何在飞清单、且不是测试 worktree 的那些)+ reset 的在飞检查(D12);`finishing-worktree` / `finishing-feature` / `creating-worktree` 入口不再对账,也不再有「残留 worktree」提示。这是有意去掉的一道冗余检查:它们此前只在有多余 worktree 时多一句话,而清理动作一直在 reset / finishing-worktree 的清理里。

### D5 memory 退役后的目录

`.speccode/memory/` 与 `.speccode/state/` 成为「遗留目录」:init 忽略(不再有「`state/` 目录 MUST 不动」)、status 忽略、reset 把二者与 `.speccode/sdd/`、`.speccode/brainstorm/` 一起放进「是否整体清理」的询问(用户确认才 `rm -rf`)。本仓主仓里的遗留数据不在本子变更的改动面内(Q1)。

### D6 lite

- 锚点段删掉记忆两行(`read-memory` / `list-memory` 与 `write-memory`);新增一行 git 降级「`resolve-worktree-dir` → 取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根)」(紧跟 `read-config` 行之后,与 status 前置 0 的说法一致);末行改为「`query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch` → **编排不可用**:lite 模式不支持并行编排;依赖之的命令中止并提示安装引擎后重跑」(只列仍然没有 git 等价物的 verb)。锚点 10 → 9 行,仍逐字一致。
- 四个编排命令(creating-worktree / creating-feature / finishing-worktree / finishing-feature)仍整条拒绝 lite,拒绝语改为「本命令依赖编排引擎(分支编号 / PR / 清理),lite 模式不可用;已中止,未做任何改动」。哪些命令其实可以在 lite 下跑本地路径,留给 `lite-engine-docs` 重画。
- status:lite 下完整可用(派生报告是纯 git + 清单;`read-config` → cat,`resolve-worktree-dir` → 直接取 config 的 `worktree_dir`,`default-branch` 按锚点段降级);删除「lite 模式:未做对账与状态推进」的声明。
- 文档流命令(proposing / brainstorming / writing-plans / applying / executing-plans / subagent-driven-development / syncing / archiving——八个,archiving 的 slug 默认值也取自当前分支,不再按「所属 feature」)绑定分支 F 一律 `git rev-parse --abbrev-ref HEAD`,引擎路径与 lite 路径合一(此前引擎路径经 reconcile 的 features 绑定)。

### D7 AGENTS.md 在本子变更内更新

`AGENTS.md` 是开发文档,必须在引擎改动落地的同时说真话:架构段的「15 个经单测的纯逻辑模块」→ 12、verb 清单、关键不变量(删「原子写」里的 state、「仓库根定位」不变、「`.speccode/` 运行时数据」只剩 config + 备份 + sdd/brainstorm、「分支状态枚举」「worktree 管辖 = 路径识别 ∪ state 登记」→ 只剩路径识别、「children 仅身份」「对账算法」「memory 走 writeTextAtomic」「写 verb 必须 --json-stdin」保留)、「测试分支循环」里的对账排除、「变更记录与 status 只读派生」条里的过渡期句、常用命令里的 MCP 示例。README / DESIGN 留给 `lite-engine-docs`。

### D8 死代码一并删除

`slug.mjs` 的 `branchToStateName` / `stateNameToBranch`(只被 state.mjs 与其测试使用)、`slug.mjs` 的 `validateBranch`(唯一调用方是 memory.mjs 的 `validateMemoryBranch`)、`atomic.mjs` 的 `writeTextAtomic`(只被 memory.mjs 使用)、`mcp.mjs` 的 `applyDefaults`(唯一带 `default` 的 schema 是被删的 `rename-memory`)、`verbs.mjs` 里随之失去使用方的 `isAbsolute` / `validateConfigShape` import、`mcp.mjs` 的 `VERBS` import、`git.mjs` 的 `worktreeList`(唯一调用方是 reconcile.mjs)及其测试用例删除;`config.mjs` 的 `validateConfigShape` 保留(规格「config 形状契约与校验」要求引擎提供);四个 manifest(`package.json` 与三个 `plugin.json`)的 `keywords` 去掉 `"memory"`;`slug.test.mjs` 保留编号命名与校验的用例。

### D9 规格

`session-memory` 以 `## REMOVED Requirements` 全部 7 条退役(syncing 删除整个 capability 目录,与 knowledge-set 退役同一做法);`speccode-config-management` 删除 4 条 state 需求、「state/config 形状契约与校验」改名为「config 形状契约与校验」(RENAMED + MODIFIED);`git-workflow-lifecycle` 删除「对账 orphan 判定」与「finishing-worktree 测试验证与选项菜单」、改写 13 条(含「trunk 保护 squash 合并」「finishing-worktree 未归档变更警告」)、新增「finishing-worktree 落地门禁与路由」;其余 capability 的措辞改动如 proposal 所列。所有「过渡期(state 仍在)」「过渡期(移除 state 之前)」子句删除,「父实体」「children」概念退役——父 feature 的身份 = 带清单的分支。

### D10 hooks

事件集(16)与载荷字段表不变(`onWorktreeFinished` 不再带 `pr_number`);`hook-event-integration` 改两条(「事件载荷」:`onWorktreeFinished` 不带 `pr_number`;「run-hook verb 与调用节点」:「并登记 state」的措辞,`onPrOpened` 只由 `finishing-feature` 触发)。

### D11 计划结构:一个子变更、两个阶段

阶段 A(memory):引擎删 memory 与 5 个 verb/tool + 12 个 skill 的记忆步骤 + 锚点记忆行;阶段 B(state):引擎删 state / reconcile 与 5 个 verb/tool + 8 个 skill 的 state 步骤 + 其余锚点行 + 规格 / AGENTS / CHANGELOG。引擎先于 prose(prose 删掉引用后,「不再出现被删 verb 名」的总守卫才能绿)。不拆成两个子变更——清单已按 8 个子变更规划,拆分要改清单且多一轮 propose / plan / archive;两阶段的审查可以分开派发(Q5)。

### D12 reset 的在飞检查

「active 分支」 formerly = state 里状态 ∉ completed 的条目;改为 worktree 识别:`git worktree list --porcelain` 里路径在 `<worktree_dir>` 下、且不是 `<worktree_dir>/test/` 的 worktree 存在 → 报错「检测到在飞 worktree(<分支名>),请先 /speccode:finishing-worktree 完成并清理」退出;没有 → 允许。清理步骤里「曾在 state 中登记」这一析取项删除(只按路径识别);`.speccode/state/` 不再单列 `rm -rf`,并入 D5 的整体询问。

### D13 位置判定先看清单分支列,再看清单路径

单子变更沿用父标题(「分支拓扑双层结构」),它的分支从 feature 分支切出,在**自己的** slug 路径下带着父清单的副本(`worktree/<id>-checkout-flow` 上有 `speccode/features/<id>-checkout-flow/feature.md`)。所以「当前分支上带清单 → feature 内」单独用会把子变更 worktree 判成 feature,把它的分支列成第二个在飞 feature。规则:`status` 的在飞 feature = 带清单的候选里不出现在任何候选清单「子变更状态表」分支列的分支;`status` 与 `testing` 的位置判定都先看「被在飞 feature 的清单分支列收录 → 子变更内」,再看清单路径;`finishing-worktree` 里「当前分支上带清单即报错」只对 `kind:"legacy"` 生效(执行期审查 B1 / O1)。

## Risks

- **R1 最后一个子变更首次走无 state 的旧式路径**:D2 / D3 的推导没有真实使用过。→ 缓解:计划里用真实临时仓库演练两条推导(清单行 → 落点;主仓检出的带清单分支 → 父实体),`lite-engine-docs` 创建时就是第一次真实使用。
- **R2 AGENTS.md 大改 + 主仓脏改动重叠**:落地仍走临时检出兜底。
- **R3 21 个 skill 的锚点同时变**:`tests/lite.test.mjs` 以 `proposing` 为基准哈希钉住,改一处就得改全部;计划用脚本从 `proposing` 同步到其余 20 个 skill,再用守卫比对。
- **R4 改动面 21 个 skill**:审查负载大。→ 缓解:两阶段各自派发审查;每阶段的守卫先写(RED)。
- **R5 MCP 客户端**:10 个 tool 消失,contract 3;CHANGELOG BREAKING 写明替代(读清单 / `git log --grep` / `git worktree list`)。
- **R6 遗留数据**:主仓 `.speccode/state/` 47 个文件、`.speccode/memory/` 43 个文件在落地后无人读取,但会让人误以为还在用。→ Q1。

## Open Questions(按推荐项写入;待用户确认或驳回)

- **Q1 本仓遗留的 `.speccode/state/` 与 `.speccode/memory/` 数据怎么处理?** 推荐:子变更不碰(主仓运行时数据、未跟踪、含用户资产);落地后由用户运行 `/speccode:reset` 的「整体清理」或手工 `rm -rf` 二者。备选:落地后由控制器征得同意后直接删除两个目录。
- **Q2 旧式子变更的落点只认清单行(D3),不再默认 trunk。** 推荐:是——清单行就是契约,清单里没有行的分支拒绝落地并提示补行。备选:保留「清单里没有行 → 目标为 trunk」的旧默认(会让写错清单的子变更静默走 PR 路径)。
- **Q3 编排命令入口不再对账、不再提示残留 worktree(D4)。** 推荐:是——可见性由 status 的「未登记的 worktree」行与 reset 承接。备选:在 `finishing-worktree` / `finishing-feature` 入口保留一段纯 git 的残留检查(多一套与 status 重复的规则)。
- **Q4 `AGENTS.md` 在本子变更内重写(D7),README / DESIGN 留给 `lite-engine-docs`。** 推荐:是——开发文档必须先说真话,下一个子变更的 SDD 才有正确的约束。备选:AGENTS.md 也推后(期间开发文档与代码不一致)。
- **Q5 一个子变更、两个阶段(D11),两阶段各自审查。** 推荐:是。备选:拆成 remove-memory 与 remove-state 两个子变更(多一轮 propose / plan / archive,并要改清单)。
