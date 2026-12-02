---
tier: 2
---

# Proposal: lite-engine-docs

> **提案确认状态**:proposing 阶段向用户提出的七个取舍(Q1–Q7)先按控制器的推荐项写在 design.md 的「Open Questions」里,并记为清单 `feature/git-native-flow`「变更记录」段的 `- [ ] (lite-engine-docs)` 条目;用户确认或驳回后进入 writing-plans。这是 git-native-flow 的最后一个计划内子变更;它自己仍以旧式命名(`feature/lite-engine-docs`)运行,落地后清单 8/8 done,可以经 `/speccode:finishing-feature` 收尾。

## Why

1. **门面文档落后整个重构。** `README.md` / `README_CN.md` / `docs/DESIGN.md` / `docs/DESIGN_CN.md` 自 tag `v0.8.0` 起没有改动,落后于 `CHANGELOG.md` `[Unreleased]` 的全部 15 条变更。逐行盘点(2026-12-02)的结果:README 有 30 余处、DESIGN 有 60 余处过时——旧分支命名(`<type>/<slug>` 直切 trunk)、`creating-worktree` 作为普通需求入口、`finishing-worktree` 按 `merge_target` 路由并发 PR、state / 对账 / 记忆 / 知识库、`config.language`、24 个命令(缺 `testing`、多两个知识库命令)、14 个 hook 事件、`.speccode/` 目录树里的 `state/` 与 `memory/`、整节「Memory」、风险表里三条随 state 退役的风险;demo GIF 的每一帧都是旧的(init 询问 language、`creating-worktree` 直接切 trunk、status 显示 `pr_open`、`finishing-worktree` 开 PR)。
2. **门面文档没有守卫。** 残留词扫描覆盖 `skills/`、`lib/`、`bin/`、`hooks/`、`references/` 与 adapter 目录,唯独不覆盖 README、DESIGN、CONTRIBUTING、support。于是同一份重构里 skill 与规格都改对了,门面却可以整体落后而测试全绿。「两版结构一一对应」「不硬编码版本号与测试数量」这两条 AGENTS.md 的规则同样只靠人工。
3. **lite 边界从未按命令写明。** README 把 lite 说成「含引擎调用的 skill 都带降级表;编排命令中止」,DESIGN 说「state / 对账 / PR 需要引擎」;真实边界是:只有 `creating-feature` / `creating-worktree` / `finishing-worktree` / `finishing-feature` 四个命令在 lite 下中止,`status` 与 `testing` 在 lite 下完整运行,init / reset / exploring 与八个文档流命令经锚点段降级运行。探索期用户明确要求「README / DESIGN 中英双版本要详细写明完整引擎模式与 lite 降级模式各自的处理」,这件事一直挂到本子变更。
4. **引擎里还剩三个纯便利 verb。** `resolve-speccode-dir`(= `<主仓根>/.speccode`)、`resolve-worktree-dir`(读 config 的 `worktree_dir`,缺省 `.speccode/worktrees`;它算出的 `ignore` 字段没有任何 skill 消费)、`detect-remote`(`git remote get-url origin` + `command -v`)。它们的逻辑是一条 git 命令或一次字段读取,正是「引擎只留 prose 做不可靠的事」原则下该回到 prose 的部分;`pr-tool-integration` 规格对探测的描述本来就是 `git remote get-url origin` 与 `command -v`,从未提过 verb。
5. **规格残留三处与现行行为矛盾。** `code-intel-tool-integration`「worktree 基础目录配置」仍写默认 `.claude/worktrees` 并要求经 verb 解析、缺键时重问写回;`plugin-packaging`「文档三层分离」仍要求 24 命令表与旧拓扑;`hook-event-integration`「事件名固定枚举」仍列 14 个事件。它们在 remove-state-memory 的 syncing 里没被 delta 触及,门面重写会被这几条规格挡住。终审补查另有两处把被删 verb 当作现行事实:`plugin-packaging`「命令正文手写路径与引擎一致」的 scenario 以被删 verb 的返回值为判定依据,`code-intel-tool-integration`「命令咨询行为」写着「`resolve-worktree-dir` 及其 gitignore 三分支不受本变更影响」——合并后主规格 MUST 无被删 verb 名(tasks D1),两条一并进 delta。

## What Changes

### 引擎(verb 定稿)

- 退役 3 个 verb 与同名 MCP tool:`resolve-speccode-dir`、`resolve-worktree-dir`、`detect-remote`。verb 14 → 11(`backup-config`、`contract-version`、`default-branch`、`new-branch-id`、`parse-branch`、`plugin-root`、`query-pr`、`read-config`、`repo-merge-config`、`run-hook`、`write-config`),MCP tool 13 → 10(同集去掉 `plugin-root`),`CONTRACT_VERSION` 3 → 4。
- 随之失去调用方的代码一并删除(codemap 已核对):`lib/detect.mjs` 的 `resolveWorktreeDir` / `worktreeDirIgnoreState` / `isPathInside` / `DEFAULT_WORKTREE_DIR`(唯一调用方是被删的 verb 及其测试;缺省值 `.speccode/worktrees` 改由守卫钉住「正文各处一致」),`lib/prtool.mjs` 的 `detectPrToolFromUrl` / `isInstalled`(唯一调用方是被删的 verb)。`plugin-root` 保留(宿主未报告 skill base 目录时它是 16 处模板引用的兜底);`backup-config` 保留(init 与 reset 都调用它,「保留最新 5 份」的轮转是确定性逻辑,适合留在引擎)。
- verb 表、MCP tool 表、契约版本、`initialize.instructions` 同步;CLI 与 MCP 对被删 verb / tool 的回应沿用现有路径(`unknown verb` / `-32602 unknown tool`)。

### Skills(确定性脚本,不手抄)

- **锚点段仍为 9 行,改两行**:删去「`resolve-worktree-dir` → 取 config 的 `worktree_dir`」一行(逻辑并进各命令对 `<worktree_dir>` 的取法),补上一直缺失的「`backup-config` → `cp`」降级行(init 与 reset 在 lite 下由此可用);`write-config` 行的手写例外从「仅 init」扩到 reset(执行期更正),21 个带引擎调用的 skill 逐字一致,`tests/lite.test.mjs` 与 remove-state-memory 守卫里的锚点钉子重钉。
- **`<worktree_dir>` 的取法**(creating-feature、creating-worktree、finishing-worktree、reset、status、testing):「`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;约定相对**仓库根**(git 把相对路径解析到当前工作目录,所以向 git 传路径一律 `git -C <主仓根>` 与绝对路径)」——与原 lite 降级行同一规则,引擎模式与 lite 模式从此不再有差别。
- **init**:`speccodeDir` = `<主仓根>/.speccode`(`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`);pr_tool 探测改为 `git remote get-url origin`(含 `github.com` → gh,含 `gitlab` → glab,其他 → none)+ `command -v <猜测的 CLI>`(`none` 时 `installed` 直接为 `false`;未安装 → 询问是否降级为 `none`);init 在 lite 下跳过 squash 探测;下一步提示改为 `/speccode:exploring` 或 `/speccode:creating-feature`(原来指向 `creating-worktree`,而它需要先有 feature)。
- **reset**:`speccodeDir` 同上;在飞检查的拒绝语补「或经 `/speccode:finishing-feature` 收尾 feature」(编号流程下每个在飞 feature 都有 worktree);lite 下 config 手改(锚点段的手写例外扩到 reset)。
- **init 与 reset 的备份**不变(`backup-config` 保留;init 二次执行与 reset 覆盖前都调用它)。
- **lite 拒绝语按命令给真实原因**:`creating-feature` / `creating-worktree` / `finishing-worktree`「分支编号」,`finishing-feature`「分支编号 / PR」;尾部 `(不做任何 git 操作)` 不变。原因只列引擎能力(`new-branch-id` / `parse-branch`,以及 finishing-feature 的 `query-pr` / `repo-merge-config`)——finishing-worktree 解析分支名三次(kind 判定、落点、父标题),而清理按 `worktree_dir` 的路径规则进行、是纯 git,不再列为依赖(执行期更正:原提案给 finishing-worktree 只写「清理」、给另三个命令带「清理」,与「按命令给真实原因」的标准不符)。
- **八个文档流命令**(applying / archiving / brainstorming / executing-plans / proposing / subagent-driven-development / syncing / writing-plans)在绑定 F 的同一步定义 `<W>` = 当前分支(hook 载荷里的 `worktree_branch`),消除未定义占位符;requesting-code-review / receiving-code-review 的载荷同样带 `<W>` 与 `<F>` 而无定义,在触发钩子处补同一定义(执行期扫描发现,共十个命令)。

### 门面文档(四份,结构逐段对齐)

- **README EN/CN**(15 段,顺序不变):Install 段保留三段递进(装插件 → lite 即用 → 编排时加引擎),新增一张「能力 × 完整引擎 / lite」速览表并深链 DESIGN §11(门面速览 + 深链,不新开段落);Quickstart 改为 init → creating-feature → creating-worktree → status;What Lands in Your Repo 改为 tracked `speccode/`(含 `features/<slug>/feature.md`)与 untracked `.speccode/`(config + 备份 + `sdd/` + `brainstorm/`);Why 去掉对账与跨会话记忆,改为「清单即簿记」;Basic Workflow 补 creating-feature、可选 testing、finishing-feature;See It in Action 换新 transcript 与重录的 GIF;Commands at a Glance 改为 23 个命令(生命周期 9 含 testing / 文档流 6 / 方法论 8);Two-Layer Branch Topology 换成编号命名下的两层拓扑图;对比表去掉「对账」「记忆」两处措辞并修正「已验证」口径;git clean 警告改为「会丢 config、备份与 SDD / brainstorm 工件;进度在 tracked 的清单与 trailer 里,不丢」;Contributing 链路补 creating-feature 与 finishing-feature。
- **DESIGN EN/CN**(§1–§14 节号不变,ToC 同步):§2 命令快速参考表改为 23 行、前置条件按现行命令写;§3 拓扑图改为两层(feature worktree 只放清单,`worktree/<id>-<title>` 放实现);§4 开发流程补 creating-feature、可选 testing、finishing-feature(所有需求都经过);§5 `speccode/` 目录树加 `features/`、去掉 `knowledge/`;§6 `.speccode/` 目录树去掉 `state/` `memory/`、加 `brainstorm/` 与 `config.json.bak.*`;§7 hooks 改为 16 个事件与完整载荷字段;**§8「Memory」整节替换为「清单即簿记」**(清单文档、行状态、变更记录与确认门禁、`Speccode-Sub` trailer、status 的三处派生视图);§9 代码智能工具只做措辞修正;§10 风险表:R2 / R9 / R12 标注「已随 state 退役」(编号不变),新增 R14「单子变更沿用父标题,分支上带着父清单副本」与 R15「feature 归档后残留的单子变更 worktree」;§11 安装与更新新增「完整引擎与 lite 模式」小节(按命令列表)与 `[Unreleased]` 的升级要点;§14 警告改为「丢的只是 config 与工件」。
- **两版一致性与不硬编码**:中英文在同一提交内成对修改、段落一一对应;不出现版本号与测试数量字面量(守卫钉住)。
- **demo**:`docs/assets/demo.tape` 按新流程重写 fixture(init → creating-feature → creating-worktree → status → finishing-worktree → finishing-feature 的 PR),用本机已有的 vhs / ttyd / ffmpeg 重新生成 `docs/assets/demo.gif`;README 两版的 transcript 与 GIF 帧一致(三件套:GIF + transcript + caption,caption 仍标注「压缩重放」),GIF 与 caption 不含版本号 / 测试数量。

### 开发文档与辅助文档

- `AGENTS.md`:引擎模块表与 verb / tool 计数(11 / 10,契约 4)、常用命令示例去掉被删 verb、README 段数与 DESIGN 风险编号的引用、lite 一句话边界;「文档三层分离」段补「门面文档由 `tests/docs-alignment.test.mjs` 守卫」。
- `CONTRIBUTING.md`:贡献链路改为 exploring → creating-feature → creating-worktree → proposing → …→ archiving → finishing-worktree,并补 finishing-feature;「结论落在会话记忆」改为「会话上下文」。
- `support/speccode-workflow/SKILL.md`(本仓开发流程 skill):原生链路段按新流程重写(creating-feature 是所有变更的入口;finishing-worktree 只本地 squash;finishing-feature 发 PR;可选 testing);发布纪律的 bump 改为三处同步(`package.json` + `.claude-plugin/plugin.json` + `.zcode-plugin/plugin.json`)。
- `references/host-mapping/*.md`:各「MCP 注册」节加一行升级提示(契约 4;被删 tool 以 `-32602 unknown tool` 回应);其余不动(盘点确认无过时的 verb / tool 名)。
- `CHANGELOG.md` `[Unreleased]`:Removed(BREAKING:三个 verb / tool,契约 4,升级路径)、Changed(BREAKING:门面文档四份按无 state 引擎重写;lite 边界按命令写明;init / reset 的三处 prose 替代)、Added(docs 对齐守卫;README 的 lite 速览表;重录的 demo)。

### 规格(delta,经 syncing 合并)

- `lite-degradation`:锚点段(9 行,含 `backup-config` 降级行)与四个编排命令的逐命令拒绝语;init / reset 在 lite 下的行为(手写 / 手改 config;init 跳过 squash 探测;pr_tool 由 git remote URL 与 `command -v` 判定;备份由 `cp` 完成)。
- `speccode-config-management`:`config.json 字段集`(`worktree_dir` 缺省由命令正文直接取,不再有 verb;scenario「worktree_dir 缺省中性」随之改写);`init 字段级幂等`(scenario 里的 `trunk` 字段换成 `worktree_dir`);`备份机制`(补 lite 模式下由命令以 `cp` 完成同一备份与轮转);`写文件原子性`(补 lite 模式下 init / reset 手写或手改 config 是唯一例外)。
- `git-workflow-lifecycle`:「worktree 清理来源限定」里的「`resolve-worktree-dir` 解析结果」改为「`worktree_dir`」。
- `code-intel-tool-integration`:「worktree 基础目录配置」整条改写为现行行为(默认 `.speccode/worktrees`;命令正文直接读字段;无写回;`worktree_dir` 位于仓库内且未被忽略时建议加入 `.gitignore`;空串或纯空白视为 config 损坏,报错退出);「命令咨询行为」(删去对被删 verb 的旁注)。
- `plugin-packaging`:「文档三层分离」(23 命令表、新拓扑、风险表口径、README 的 lite 速览表与深链、门面守卫);「社区贡献文件」(贡献链路);「命令正文手写路径与引擎一致」(scenario 不再以被删 verb 的返回值为判定依据)。
- `hook-event-integration`:「事件名固定枚举」改为 16 个事件;「事件载荷」补一条:占位符 `<F>` / `<W>` 须在命令正文里定义。
- `host-adapters`:「宿主映射文档」三段 → 四段(含 MCP 注册)。
- `documentation-facade`:「四文件文档架构分工」补 lite 速览表 + 深链、门面守卫、四份文档与现行架构一致的强制项。
- `mcp-frontend` 不需要 delta(tools 与 verb 一一对应的规则自动跟随 verb 表)。

### Tests

- 新增 `tests/docs-alignment.test.mjs`:README EN/CN 的 `##` 段数相等且逐段对齐、DESIGN EN/CN 的 §1–§14 标题对齐;README ×2 与 DESIGN ×2 的命令表恰好列出 23 个命令;门面文档(README、DESIGN、CONTRIBUTING、support)不含退役词汇;不含版本号与测试数量字面量;README 的 Install 段含 lite 速览表与指向 DESIGN §11 的深链,DESIGN §11 含四个 lite 中止命令;GIF 与 tape 存在且两版 README 引用同一 GIF。
- 既有守卫随改:verb 表恰 11、tool 表恰 10、契约 4;锚点 9 行逐字一致;prose 替代处的新钉子(六个 skill 的 `<worktree_dir>` 取法一致、init 的探测与下一步提示、四个命令各自的拒绝语、`<W>` 的定义、reset 拒绝语);`DEFAULT_WORKTREE_DIR` 与所有正文里的缺省值一致。

## Capabilities

### New Capabilities

- 无。

### Modified Capabilities

- `lite-degradation`:锚点段 9 行;编排命令逐命令拒绝语;init / reset 的 lite 行为。
- `speccode-config-management`:`worktree_dir` 的缺省解析改为命令正文直接读字段;init 字段 diff 的用例换成现行字段;备份机制补 lite 行为;写文件原子性补 lite 手写例外。
- `git-workflow-lifecycle`:worktree 清理来源限定的措辞(不再引用被删 verb)。
- `code-intel-tool-integration`:「worktree 基础目录配置」改写为现行行为(默认目录、无写回、无 verb;空串或纯空白视为 config 损坏);「命令咨询行为」删去对被删 verb 的旁注。
- `plugin-packaging`:文档三层分离(23 命令、新拓扑、lite 速览表、门面守卫);社区贡献文件的链路;「命令正文手写路径与引擎一致」的 scenario 不再以被删 verb 的返回值为判定依据。
- `hook-event-integration`:事件名固定枚举改为 16 个。
- `host-adapters`:宿主映射文档四段(含 MCP 注册)。
- `documentation-facade`:门面一致性强制项、lite 速览表 + 深链、门面守卫。

### Retired Capabilities

- 无。

## Impact

- 引擎:`lib/verbs.mjs`、`lib/mcp.mjs`、`lib/contract.mjs`、`lib/detect.mjs`、`lib/prtool.mjs`(函数级删除以 codemap 核对为准);`bin/` 不动。
- Skills:21 个带锚点的 skill(锚点段)+ init、reset、creating-feature、creating-worktree、finishing-worktree、finishing-feature、status、testing、八个文档流命令与两个代码审查命令的正文。
- 文档:`README.md`、`README_CN.md`、`docs/DESIGN.md`、`docs/DESIGN_CN.md`、`docs/assets/demo.tape` + `demo.gif`、`AGENTS.md`、`CONTRIBUTING.md`、`support/speccode-workflow/SKILL.md`、`references/host-mapping/*.md`、`CHANGELOG.md`。
- 规格:上述 8 个 capability 的主规格(syncing 时合并 delta);`speccode/spec` 里的 Purpose 段落若有「verb 14」类计数一并手改。
- 测试:新增 2 个文件(`tests/docs-alignment.test.mjs`、`tests/lite-engine-docs.test.mjs`);`tests/verbs.test.mjs`、`tests/mcp.test.mjs`、`tests/cli.test.mjs`、`tests/lite.test.mjs`、`tests/detect.test.mjs`、`tests/prtool.test.mjs`、`tests/remove-state-memory.test.mjs` 的钉子随改;基线 255,终态数量由计划给出。
- 兼容性:三个被删 verb / tool 的调用方只有本插件的 skill 正文(盘点确认 `references/`、`support/`、host-mapping、`.opencode/INSTALL.md` 均无引用);契约版本升到 4;MCP 宿主若硬编码了这三个 tool 名会收到 `unknown tool`——升级路径写进 CHANGELOG 与 host-mapping。

## Non-Goals

- 发版与 npm 首次发布(tag `v0.8.0` 已存在,registry 仍 404;发布是独立的 chore)。
- 五个非 Claude Code 宿主的真机验证(host-mapping 的「待验证」保持如实)。
- `status` 的两个已知角落(feature 归档后残留的单子变更 worktree 被当成 feature;清单行未翻转的半截单子变更显示成第二个在飞 feature)——它们源于「位置判定不看分支名」这条已确认的规则;本子变更只在 DESIGN 风险表里如实记录(R14 / R15),不加命名空间兜底。
- `references/*.md` 方法论提示(盘点确认无过时内容)。
