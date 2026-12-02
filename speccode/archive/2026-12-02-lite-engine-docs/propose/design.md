# Design: lite-engine-docs

## Context

- git-native-flow 的前七个子变更已落地(`feature/git-native-flow` @ `75bd82d`,清单 7/8 done,主仓全量 255):引擎没有 state / reconcile / memory,verb 14 / MCP tool 13 / 契约 3,lite 锚点 9 行(21 个 skill 逐字一致),全部命令只按分支名(编号)+ 清单 + trailer + `git worktree list` 推导。
- 门面文档 `README.md` / `README_CN.md` / `docs/DESIGN.md` / `docs/DESIGN_CN.md` 自 `v0.8.0` 起未动(两两仍逐行对齐:README 15 段 158 行;DESIGN §1–§14,EN 308 行 / CN 307 行),落后于 `[Unreleased]` 的全部 15 条变更;没有任何守卫覆盖它们。2026-12-02 的逐行盘点给出 README 30 余处、DESIGN 60 余处过时内容与逐节的「保留 / 外科手术 / 重写」判定,作为计划阶段的工作清单(盘点报告保存在会话记录里,关键结论已并入本设计)。
- demo 三件套(`docs/assets/demo.gif` 1150×600、`demo.tape` 53 行、README 的 transcript + caption)的 fixture 是旧流程;本机有 vhs / ttyd / ffmpeg,可以重录。
- 规格残留三处:`code-intel-tool-integration`「worktree 基础目录配置」(默认 `.claude/worktrees`、经 verb 解析、缺键重问写回、`ignore` 三分支)、`plugin-packaging`「文档三层分离」(24 命令表、旧拓扑)与「社会贡献文件」(贡献链路)、`hook-event-integration`「事件名固定枚举」(14 个事件);另有 `host-adapters`「宿主映射文档」写三段而实际四段(含 MCP 注册)。
- 引擎里只被 prose 当「便利函数」用的 verb:`resolve-speccode-dir`(init、reset 各一处)、`resolve-worktree-dir`(六个 skill 共七处;`ignore` 输出无人消费)、`detect-remote`(init 一处)。codemap 核对:`lib/detect.mjs` 的 `resolveWorktreeDir` / `worktreeDirIgnoreState` / `isPathInside` / `DEFAULT_WORKTREE_DIR` 与 `lib/prtool.mjs` 的 `detectPrToolFromUrl` / `isInstalled` 的调用方只有这三个 verb 与它们的测试。

## Goals

- 门面四份文档与现行架构逐条一致,中英成对、结构对齐,并由守卫钉住(对齐、命令表、退役词汇、不硬编码)。
- lite 边界按命令写明:README 给速览表与深链,DESIGN 给按命令的详表;skill 侧的锚点段与拒绝语与之逐字对应。
- 引擎 verb 定稿:退役三个纯便利 verb(及死代码),契约升 4。
- demo 三件套反映现行流程。
- 规格、AGENTS.md、CONTRIBUTING、本仓开发流程 skill、host-mapping 与 CHANGELOG 同步。

## Non-Goals

- 发版 / npm 首次发布;五个非 Claude Code 宿主的真机验证。
- `status` 的两个已知角落只记录(风险表 R14 / R15),不加命名空间兜底(Q7)。
- `references/*.md` 方法论提示(盘点无过时内容)。
- `backup-config`、`plugin-root` 的去留(保留,理由见 D1)。

## Decisions

### D1 verb 终集:11 个 verb、10 个 MCP tool、契约 4

退役 `resolve-speccode-dir`、`resolve-worktree-dir`、`detect-remote` 与同名 tool;`CONTRACT_VERSION` 3 → 4(prose 可见的不兼容变更:verb / tool 清单缩小)。保留并说明理由:`plugin-root`——宿主未报告 skill base 目录时,它是 16 处 `references/*.md` 模板引用的唯一兜底;`backup-config`——init 与 reset 都调用,「同前缀只留最新 5 份」的轮转是确定性逻辑,适合留在引擎;`default-branch`——引擎内部与五个 skill 共用,有 git 三连降级;`contract-version`——MCP 前端自报;`new-branch-id` / `parse-branch`——编号命名的单一真源;`query-pr` / `repo-merge-config`——PR 工具;`read-config` / `write-config` / `run-hook`——config 与 hooks。终集(11):`backup-config`、`contract-version`、`default-branch`、`new-branch-id`、`parse-branch`、`plugin-root`、`query-pr`、`read-config`、`repo-merge-config`、`run-hook`、`write-config`;MCP tool = 终集去掉 `plugin-root`(10)。随之删除失去调用方的函数(见 Context);`DEFAULT_WORKTREE_DIR` 删除后,缺省值 `.speccode/worktrees` 由守卫钉住「正文各处一致」。

### D2 lite 边界(按命令)

| 命令 | 完整引擎 | lite(无引擎) |
|---|---|---|
| init | 经引擎写 config、备份、探测 squash 设置 | 可用:`write-config` 降级为手写最小 config,`backup-config` 降级为 `cp`;pr_tool 由 `git remote get-url origin` 与 `command -v` 判定(D3);`repo-merge-config` 不可用 → 跳过 squash 探测 |
| reset | 经引擎读取、备份与写回 config | 可用:`read-config` 降级为 `cat`,`backup-config` 降级为 `cp`,config 手改 |
| exploring | 触发 onExplored hook;解析主干名 | 可用(hook 静默跳过;主干名按锚点段降级) |
| creating-feature / creating-worktree | 编号、解析分支名 | **中止**(需要 `new-branch-id` / `parse-branch`) |
| proposing / brainstorming / writing-plans / applying / executing-plans / subagent-driven-development / syncing / archiving / requesting-code-review / receiving-code-review | 绑定分支、触发 hook(brainstorming、executing-plans、subagent-driven-development、requesting-code-review 另经 `plugin-root` 取内置模板) | 可用:绑定一律 `git rev-parse --abbrev-ref HEAD`,hook 静默跳过,`plugin-root` 降级为 skill 目录 |
| dispatching-parallel-agents / test-driven-development / systematic-debugging / verification-before-completion | 模板引用 `plugin-root`(test-driven-development、systematic-debugging)或零引擎调用(dispatching-parallel-agents、verification-before-completion) | 可用:`plugin-root` 降级为 `<skill base>/../..`;零调用的两个 skill 本就无锚点 |
| testing | `default-branch`、hooks | 可用(核心是纯 git;按锚点段降级) |
| finishing-worktree | 解析分支名 | **中止** |
| finishing-feature | 解析分支名、PR | **中止** |
| status | `default-branch` 等 | 可用,输出与完整模式相同 |

锚点段仍为 9 行:删「`resolve-worktree-dir` → 取 config 的 `worktree_dir`」一行,补上一直缺失的「`backup-config` → `cp` config.json 为 `config.json.bak.<timestamp>`」降级行(此前 init 与 reset 在 lite 下的备份步骤没有降级说明;时间戳与引擎同格式,文件名即时间序),其余六行(探测命令、read-config、plugin-root、default-branch、run-hook、编排四 verb 不可用 + 安装引导)逐字不变;`write-config` 行的手写例外从「仅 init」扩到 reset(执行期更正——reset 在 lite 下要手改 config,锚点段是代理最先查的表)。四个中止命令的拒绝语按命令给真实原因(creating-feature / creating-worktree / finishing-worktree「分支编号」,finishing-feature「分支编号 / PR」),尾部 `(不做任何 git 操作)` 不变——原因只列引擎能力,清理是纯 git(执行期更正,见提案)。

### D3 prose 替代(确定性脚本)

- `<worktree_dir>` 的取法(creating-feature、creating-worktree、finishing-worktree、reset、status、testing):「`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;约定相对**仓库根**——git 把相对路径解析到当前工作目录,所以凡向 git 传路径一律 `git -C <主仓根>` 与绝对路径」。引擎模式与 lite 模式同一规则;空串或纯空白视为 config 损坏,报错退出并提示修正(不再像退役的 verb 那样折叠成缺省——终审补)。`worktree_dir` 位于仓库内且未被 `.gitignore` 忽略时,init 与 creating-feature 提示建议加入 `.gitignore`(原 verb 的 `ignore` 输出本无 skill 消费,这里以提示承接其意图:「仓库内」只比较路径(路径边界按分隔符判,`<主仓根>` 与 `<主仓根>-evil` 不算内——终审补)——相对时先按 `<主仓根>` 解析;「已忽略」用 `git -C <主仓根> check-ignore -q '<worktree_dir>/'` 判断,带尾斜杠按目录语义,纯 git;init 拒绝空串 / 纯空白的自定义值)。
- init:`speccodeDir` = `<主仓根>/.speccode`;探测 pr_tool 改为 `git remote get-url origin`(URL 含 `github.com` → gh、含 `gitlab` → glab、其他 → none)+ `command -v <猜测的 CLI>`(`none` 时 `installed` 直接为 `false`;未安装 → 询问是否降级为 `none`,与 init 约束段「探测结果一律经用户确认后才落盘」一致),与 `pr-tool-integration`「pr_tool 探测」「pr_tool 安装校验」的原文一致;下一步提示改为 `/speccode:exploring` 或 `/speccode:creating-feature`。
- reset:`speccodeDir` 同上;拒绝语补「或经 `/speccode:finishing-feature` 收尾 feature」。
- 八个文档流命令:绑定 F 的同一步定义「`<W>` = F(hook 载荷的 `worktree_branch` 即当前分支)」;requesting-code-review / receiving-code-review 的载荷同样带 `<W>` 与 `<F>` 却从未定义,在触发钩子处补同一定义(执行期扫描发现,共十个命令)。
- 钉子:每个替代处一条正向钉子;`<worktree_dir>` 缺省值在全部 skill 与门面文档里一致;四个拒绝语各自钉住。

### D4 README(两版,15 段,顺序不变)

- 遵守 documentation-facade 的「门面速览 + 深链」:README 不新开段落。Install 段保留三段递进(装插件 → lite 即用 → 编排时加引擎),在其中加一张「能力 × 完整引擎 / lite」速览表(按 D2 归并为四行:文档流与 exploring 可用;status / testing 可用;init / reset 手写;四个编排命令中止),并深链 DESIGN §11 的按命令详表。
- Quickstart:init → creating-feature → creating-worktree → status(五分钟最小闭环不变)。What Lands in Your Repo:tracked `speccode/`(`features/<slug>/feature.md`、`changes/`、`spec/`、`archive/`)与 untracked `.speccode/`(config、`config.json.bak.*`、`sdd/`、`brainstorm/`;改造前遗留的 `state/` `memory/` 无人读取,由 reset 询问清理)。Why:去掉对账与跨会话记忆,改为「清单即簿记——进度在 tracked 的清单与 trailer 里」;保留 lite 与 MCP 两条卖点。
- Basic Workflow:exploring → creating-feature → creating-worktree → proposing → … → archiving →(可选 testing)→ finishing-worktree → finishing-feature。Commands at a Glance:23 个命令,分组为生命周期 9(含 testing)/ 文档流 6 / 方法论 8。Two-Layer Branch Topology:编号命名的两层拓扑图(feature worktree 只放清单;`worktree/<id>-<title>` 放实现;子变更 squash 回 feature,feature 一次 PR 回 trunk)。How We Compare:去掉「对账」「记忆」;「已验证」口径与 host-mapping 总览表一致(Claude Code 已验证,五宿主待真机验证)。git clean 警告:会丢 config、备份与 SDD / brainstorm 工件;进度不丢。Contributing:链路补 creating-feature 与 finishing-feature。
- 两版同一提交成对修改;不出现版本号与测试数量字面量。

### D5 DESIGN(两版,§1–§14 节号不变)

- §2 命令快速参考表改为 23 行(目的与前置条件按现行 skill);§3 两层拓扑图;§4 开发流程(creating-feature 是所有变更的入口;可选 testing;finishing-feature 对所有 feature);§5 `speccode/` 树加 `features/`、去 `knowledge/`;§6 `.speccode/` 树去 `state/` `memory/`、加 `brainstorm/` 与备份;§7 hooks 16 个事件、完整载荷字段、触发节点(onPrOpened 只由 finishing-feature);§9 措辞修正。
- §8「Memory」原位替换为「清单即簿记」(Checklist as the Bookkeeping):清单文档的位置与五段、行状态 `planned | in_progress | testing | done | cancelled`、变更记录与两道确认门禁、`Speccode-Sub` trailer 是「已落地」唯一判据、status 三处派生视图与「未登记的 worktree」行。节号不变,ToC 同步改标题。
- §10 风险表:R2 / R9 / R12 保留编号并标注「已随 state 退役」(AGENTS.md、README 与规格里的 R1-R13 引用不必改);新增 R14(单子变更沿用父标题,分支上带着父清单副本——缓解:位置判定先看分支列,D13 of remove-state-memory)与 R15(feature 归档后残留的单子变更 worktree 在 status 里显示为 feature——已知角落,不加命名空间兜底)。
- §11 安装与更新:新增「完整引擎与 lite 模式」小节(D2 的按命令详表)+ `[Unreleased]` 升级要点(遗留目录、creating-feature 成为入口、`language` 退役、`speccode/knowledge/` 失效、契约 3 → 4)。§14 警告改为「丢的只是 config 与工件」。

### D6 demo 重录

`docs/assets/demo.tape` 重写 fixture:init(不再询问 language)→ creating-feature(编号 feature worktree + 清单)→ creating-worktree(`worktree/<id>-<title>`)→ status(位置自适应报告)→ finishing-worktree(本地 squash,trailer)→ finishing-feature(PR → trunk);用本机 vhs 生成 `demo.gif`;README 两版的 transcript 与 GIF 帧一致,caption 保留「压缩重放」标注;GIF、caption、transcript 不含版本号与测试数量。

### D7 门面守卫 `tests/docs-alignment.test.mjs`

钉住:README EN/CN 的 `##` 段数相等且逐段对齐;DESIGN EN/CN 的 §1–§14 标题对齐且含 ToC;README ×2 与 DESIGN ×2 的命令表恰好列出 23 个命令(与 `speccode/spec/git-workflow-lifecycle/spec.md`「命令清单」同一集合);门面文档(README、DESIGN、CONTRIBUTING、support)不含退役词汇与被删 verb 名;不含版本号(`\d+\.\d+\.\d+`)与测试数量字面量;README 的 Install 段含 lite 速览表与指向 DESIGN §11 的深链,DESIGN §11 含四个 lite 中止命令;GIF 与 tape 存在且两版 README 引用同一 GIF。既有守卫随改:verb 11 / tool 10 / 契约 4;锚点 9 行(换行后逐字一致);D3 的钉子。

### D8 规格

delta 八份(见 proposal 的 Modified Capabilities),syncing 时机械合并;Purpose 段落若有计数或 verb 清单则手改(沿用此前做法并在执行记录里注明)。`documentation-facade` 的「四文件文档架构分工」增加「门面文档由守卫钉住与现行架构一致」的强制项;`lite-degradation` 的锚点条款按换行后的 9 行改写,并把 init / reset 的 lite 行为写成 scenario。

### D9 AGENTS.md 与辅助文档

AGENTS.md:引擎 12 个模块的描述不变(detect.mjs 仍在,只是少了三个导出),verb / tool 计数 11 / 10、契约 4;常用命令示例去掉被删 verb;README 15 段 / DESIGN §1-14 的引用不变,风险编号改 R1-R15;补一句「门面文档由 `tests/docs-alignment.test.mjs` 守卫」。CONTRIBUTING、support/speccode-workflow、host-mapping 升级提示、CHANGELOG 见 proposal。

### D10 计划结构与执行方式

Tier 2。任务按「测试先行 → 引擎与 skills 脚本 → 四份文档(每份一个任务,中文版在英文版定稿后翻译,同一任务内成对提交)→ demo → 开发文档与 CHANGELOG → 复核」组织;prose 与文档改动仍以确定性脚本或整文件替换为主,锚点先核对再写;SDD 每任务审查,文档任务的审查者同时读两版核对对齐;终审两个审查者(引擎 / skills 与文档 / 规格)。

## Risks

- 四份文档成对重写量大,对齐漂移的风险由 D7 守卫 + 双语审查兜住。
- GIF 重录依赖本机 vhs / ttyd / ffmpeg(已确认在 PATH);若渲染失败,退路是保留 transcript、暂用旧 GIF 并在 CHANGELOG 注明(Q3 的备选)。
- 退役 verb 影响外部 MCP 调用方:当前 npm 未发布、无已知外部用户;升级路径写进 CHANGELOG 与 host-mapping。
- `code-intel-tool-integration`「worktree 基础目录配置」改写后与 creating-feature 的提示语必须一致(同一计划内落地)。

## Open Questions(按推荐项写入;待用户确认或驳回)

- **Q1 引擎 verb 定稿**:推荐退役 `resolve-speccode-dir` / `resolve-worktree-dir` / `detect-remote`(11 verb / 10 tool / 契约 4,prose 替代见 D3)。备选 A:14 个全留,只写文档(契约不动);备选 B:连 `plugin-root` 也退役(16 处模板引用只靠宿主报告的 skill base 目录,宿主未报告时无兜底)。
- **Q2 lite 说明的落点**:推荐 README Install 段加速览表 + 深链 DESIGN §11 的按命令详表(README 仍 15 段)。备选:README 新开一段「完整引擎与 lite 模式」(16 段;AGENTS.md 与 plugin-packaging 的段数引用随之改)。
- **Q3 demo**:推荐用本机 vhs 按新流程重录 GIF(D6)。备选:去掉 GIF、只留 transcript(需改 plugin-packaging 的三件套要求)。
- **Q4 DESIGN §8**:推荐原位替换为「清单即簿记」(节号不变)。备选:删除 §8 并重排 §9–§14(所有 § 引用要改)。
- **Q5 风险表**:推荐 R2 / R9 / R12 保留编号并标注「已随 state 退役」,新增 R14 / R15。备选:重排编号。
- **Q6 小修并入**:推荐把 init 下一步提示、逐命令拒绝语、`<W>` 定义、reset 拒绝语、host-mapping 升级提示并入本子变更(都是一句话,且与本子变更的脚本同批落地)。备选:拆成独立 chore。
- **Q7 status 的两个已知角落**:推荐只在风险表记录(R14 / R15)。备选:加「分支名以 `worktree/` 开头即判子变更」的命名空间兜底——与「位置判定不看分支名」冲突,需要改 remove-state-memory 的 D13。
- **定层**:Tier 2(writing-plans + SDD)。
