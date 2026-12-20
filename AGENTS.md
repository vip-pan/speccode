# AGENTS.md

This file provides guidance to coding agents (Claude Code, Codex, and other CLI agents) when working with code in this repository. It is the **source of truth** for development documentation; `CLAUDE.md` is a thin Claude Code shell that merely includes this file (`@AGENTS.md`) — content MUST NOT be duplicated across the two.

## 这个仓库是什么

speccode 是一个 **Claude Code 流程编排插件**,用一组 `/speccode:*` slash 命令固化「多需求并行开发 + spec 文档托管 + PR/MR 流程标准化 + SDD 方法论(探索/文档/计划/子代理执行/评审)+ hooks」工作流。它管理**双层分支拓扑**:每个需求一个 feature 分支(git worktree,只放清单文档,不再占用主仓检出的 HEAD),实现全部在从 feature 分支切出的子变更 worktree;spec 文档(`speccode/`)在所有分支 tracked,随 PR 链路上 trunk。SDD 方法论命令自包含移植自 superpowers(v6.2.0),目标项目零外部依赖。

完整设计文档见 `docs/DESIGN.md`(定位、命令快速参考表、双层分支拓扑图、清单即簿记、完整引擎与 lite 模式、风险 R1-R15)。门面文档(README ×2、DESIGN ×2、CONTRIBUTING、`support/`)由 `tests/docs-alignment.test.mjs` 守卫:README / DESIGN 两版逐段对齐、四份命令表恰为 23 个命令、六处均不含退役词汇与版本号 / 测试数量字面量、四份门面文档每条链接可解析、hooks 表与各 skill 的调用点一致;同一份测试还钉着 CHANGELOG 的链接引用、最新发布段与已发布段。规格主档在 `speccode/spec/`(capability 目录以该目录现状为准),归档在 `speccode/archive/`。

文档分工:根 `README.md`(英文)/ `README_CN.md`(中文)是 marketplace 用户门面,`docs/DESIGN.md`(英文)/ `docs/DESIGN_CN.md`(中文)是插件设计文档,本文件(AGENTS.md)是开发文档(不翻译)。本仓库是**单仓三合一**:仓库根即插件根,同时是 marketplace 仓(`.claude-plugin/` 内 `plugin.json` 与 `marketplace.json` 并存,`marketplace.json` 的 `plugins[0].source` 为 `"./"`)。仓库根另有五个多宿主 adapter 目录(`.codex-plugin/`、`.kimi-plugin/`、`.zcode-plugin/`、`.opencode/`、`.pi/`,分发配置而非自用工具,惰性不进打包声明;adapter 职责 = 注册 skills；Codex 例外，经 `node scripts/stage-codex.mjs <new-dir>` 生成专用本地 marketplace 与适配器，不直接安装仓库根，详见 `references/host-mapping/codex.md`;MCP server 为宿主侧用户配置,接线指引在 `references/host-mapping/` 各文档「MCP 注册」节)与 `scripts/install-shim.sh`(非 CC 宿主的 PATH shim 安装器);宿主映射文档在 `references/host-mapping/`(总览见该目录 README)。

**多语言维护**:根 README 与设计文档各有中英两版(README.md=EN,README_CN.md=zh;DESIGN.md=EN,DESIGN_CN.md=zh),两版结构一一对应(根 15 段 / 设计文档 §1-14),任何内容改动 MUST 同步全部语言版本;两版均不得硬编码版本号与测试数量(以 CHANGELOG 链接为单一数据源)。

## 常用命令

Node ≥ 24。根 `package.json` 仅承载 npm 分发元数据(name/version/bin/files 白名单,守卫测试与双 manifest 三方同步版本)——无 dependencies(纯 ESM、零第三方依赖不变,仅 `node:` 内置模块)、无构建步骤;`npm i -g speccode` 是 shim 之外的引擎 PATH 通道(`v*` tag CI 自动 npm publish,以 npm trusted publishing(OIDC)认证,不用令牌)。

```bash
# 全量测试 —— 必须用 glob 形式
node --test ./tests/*.test.mjs
#   ⚠️ 裸 `node --test tests/` 在 Node v24 会报 MODULE_NOT_FOUND,不要用

# 单个测试文件
node --test tests/verbs.test.mjs

# 单个测试用例(按名字过滤)
node --test --test-name-pattern="STDIN_MODE" tests/verbs.test.mjs

# 手动驱动引擎(CLI verb,输出单行 JSON)
node bin/speccode.mjs <verb> --cwd . [--flags]

# 手动驱动 MCP 前端(ndjson JSON-RPC,每行一条消息;stdout 每行一条回应,日志只走 stderr)
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' | node bin/speccode-mcp.mjs

# lite 探测(命令开头的「引擎可用性」锚点段据此降级)
command -v speccode || echo lite

# 手动驱动 SDD 伴生脚本(单行 JSON 输出)
node skills/subagent-driven-development/scripts/sdd-workspace.mjs speccode/changes/<slug>/plan/<plan>.md
```

无 lint / build 步骤。

本仓库自身的开发工作流(原生链路、dogfood 约定、发布纪律)以 skill 形式维护:真源在 `support/speccode-workflow/SKILL.md`(进 git),经 `bash support/install-skills.sh` 安装到 `.claude/skills/`(本机,供 Claude Code 懒加载;支持 `--dest <dir>` 安装到其他宿主的 skills 目录)。首次 clone 或 support/ 有改动后重跑该脚本同步。

## 架构:双层分支拓扑 + 代码三层分工,必须理解的分工

speccode 编排的分支拓扑是**双层**:feature 分支(每个需求一个,`creating-feature` 在 worktree_dir 下建 worktree,分支只维护清单文档 `speccode/features/<编号>-<标题>/feature.md`,不做实现)与子变更分支(`creating-worktree` 在 feature worktree 内从 feature 分支顶端切出,全部实现在这里;单子变更沿用父标题)。creating-feature 不改变任何既有检出的 HEAD(主仓因此可以一直停在 trunk),两个需求可以并行。没有任何注册表:feature 的身份就是带清单的分支(编号 feature 分支,或改造前创建、检出在主仓的旧式集成分支——作为过渡形态继续可用直至收尾);旧式父 feature 由 `creating-worktree` 按「主仓检出的当前分支带清单且非编号」识别,旧式子变更的落点由 `finishing-worktree` 按清单分支列派生。**收尾(trailer 检测)**:`finishing-worktree` 把子变更 squash 到 feature 分支(编号 feature 在其 worktree 内做,旧式集成分支在主仓做),落地提交带 trailer `Speccode-Sub: <子变更分支全名>`;「已落地」只认 trailer(`git log --grep='^Speccode-Sub: <分支>$'`,锚定正则),清单状态行是派生视图;`--resume` 从 git 与清单推导进度,无挂起状态字段。开发流程由 proposing 定层(Tier 1/2/3)路由后续链路(Tier 1 → applying 手动实现 / Tier 2 → writing-plans + SDD / Tier 3 → 先 brainstorming 再 writing-plans),tier 字段落 proposal.md frontmatter。代码分三层(外加 `references/` 辅助层),改动前先定位属于哪一层——**确定性逻辑绝不写进命令 markdown,一律下沉到 lib**:

1. **引擎 lib**(`lib/*.mjs`)—— 12 个经单测的纯逻辑模块(atomic / config / contract / detect / git / hooks / mcp / prtool / sanitize / slug / timestamp / verbs)。所有 git 操作、JSON 读写、hooks、verb 表与 MCP 协议都在这里。引擎没有 state、没有对账、没有 memory:簿记全在清单文档与 git(trailer、worktree list)里。改逻辑改这里,并配套改 `tests/`。
2. **引擎前端**(`bin/speccode.mjs` CLI 与 `bin/speccode-mcp.mjs` MCP stdio server)—— 两个薄壳,共享 `lib/verbs.mjs` 的 `VERBS` 表(verb 清单以该表为准;`runVerb` 把未知 verb 与 handler 抛错统一为 `{ok:false,error}`)。CLI:读 verb 直接返回;**写 verb 必须走 `--json-stdin`**(`echo '<json>' | speccode write-config --cwd . --json-stdin`),stdin 由壳按 `STDIN_MODE` 声明读取并注入为 `flags.payload`(`run-hook` 的片段为 `flags.fragment`),handler 自身不读 stdin;`write-config` 的非法 JSON 统一 `invalid JSON on stdin` + exit 1(`run-hook` 的片段解析失败只进警告字段,见下方「run-hook 永远 exit 0」)。MCP:tools 与 verb 1:1 同名(排除 `plugin-root`),写类 tool 以 `payload` 参数承载同一 JSON,verb 失败映射 `isError` 而非协议错误;协议逻辑在 `lib/mcp.mjs`,`lib/contract.mjs` 的 `CONTRACT_VERSION` 经 `contract-version` verb/tool 与 `initialize.instructions` 自报。两前端入口守卫均为 realpath 比对(兼容 npm bin 符号链接)。
3. **命令交互层**(`skills/<name>/SKILL.md`,一 skill 一目录)—— 23 个 slash 命令的 prose 指令,只负责提问/确认/调用 CLI verb/解析 JSON/报告。**不重复实现逻辑**,纯 git 动作(如 `git worktree add`)可直接写,其余走 verb。其中 `applying` 是 Tier 1(极小需求)的手动执行入口:按 tasks.md 逐条实现、勾选回填 + 簿记 commit,完成后必经 code review。SDD 执行机器以伴生脚本形态随 skill 分发(skills/subagent-driven-development/scripts/,node ESM、不 import lib、锚点见各 skill 的「伴生脚本锚点」段),不再经引擎 verb。
4. **references 层**(`references/`)—— 命令可引用的辅助文档(评审提示 / 调试与防御方法 / 测试要点等),与命令 markdown 分离、不承载交互逻辑,随插件源码跟踪。

5. **插件自带 hooks 层**(`hooks/`)—— Claude Code settings hook(`hooks/hooks.json` 声明、经 `${CLAUDE_PLUGIN_ROOT}` 引用,如 PreToolUse 工具输入清洗)——与 `lib/hooks.mjs` 的 config 生命周期事件是两个家族,别混淆。

### 关键不变量(跨文件才能看清)

- **原子写**:所有 `.speccode/config.json` 写入必须走 `atomic.writeJsonAtomic`(临时文件 `${path}.${pid}.tmp` + `renameSync`)。命令层通过 `write-config` verb 间接调用,**绝不手写 JSON 文件**(唯一例外:lite 模式下 init / reset 按锚点段手写或手改 config,见下方「lite 边界」)。

- **仓库根定位**:`lib/verbs.mjs` 的 `repoRoot()`(`bin/speccode.mjs` 与 MCP 前端共用)用 `git rev-parse --path-format=absolute --git-common-dir` + `dirname` 定位仓库根(**不是** `--show-toplevel`)。这是为了让 `finishing-worktree` 等从 linked worktree 内运行的命令也能解析到主仓的 `.speccode/`。改这里要保持主仓与 worktree 两种 cwd 都正确。

- **`.speccode/`(运行时数据)vs 插件源码**:仓库根的插件源码(`.claude-plugin/`、`skills/`、`bin/`、`lib/`、`hooks/`、`references/`、`tests/`——单仓三合一后插件根即仓库根)在本仓库被 git 跟踪。而 speccode **运行时**在目标项目产生的 `.speccode/`(config + `config.json.bak.*` 备份 + `sdd/` + `brainstorm/`(visual companion 产物);改造前遗留的 `state/` 与 `memory/` 目录无人读取,由 `reset` 的整体清理询问处理)是运行时数据,设计上保持 untracked、插件不往项目 `.gitignore` 加条目(靠命令维护,见设计文档 R4);其中 `sdd/` 由插件自写目录内 `.gitignore`(内容 `*`)自忽略。这两者别混淆。仓库根下的 `support/`、`speccode/`(dogfood 规格)、`docs/`、`.github/` 是本仓自用内容,SHALL NOT 被声明进插件组件(打包边界 = plugin.json 声明)。

- **裸调与手动调试**:命令正文裸调 `speccode <verb>`(Claude Code 启用本插件时插件 `bin/` 自动进 PATH;其他宿主经 npm 全局安装或 install-shim.sh 提供 PATH);手动终端调试用 `node bin/speccode.mjs <verb> --cwd .`。

- **无注册表,全部派生**:引擎不对账、不登记;每个命令只按「分支名(编号)+ 清单 + trailer + `git worktree list`」推导它需要的一切。管辖识别 = **路径识别**:路径位于 `config.worktree_dir`(缺省 `.speccode/worktrees`)之下的 worktree 才归 speccode 管,分支名 / ancestry 一概不参与(用户手工分支零误伤);`<worktree_dir>/test/` 下的测试 worktree 除外(见下方「测试分支循环」)。worktree_dir 下不属于任何在飞清单的 worktree 由 `/speccode:status` 总览列为「未登记的 worktree」,`reset` 的在飞检查按同一路径规则拦住。

- **worktree 管辖 = 路径识别**:清理只处理「路径位于 `config.worktree_dir` 之下」的 worktree,与分支名无关;宿主自建的 worktree 原样保留并说明。开发分支按下方「命名规则」编号命名(改造前旧式 `<type>/<slug>` 仍被接受),身份锚点是清单行而非分支名前缀。

- **feature 的身份 = 带清单的分支**:父 feature 没有注册表,子变更的身份是清单「子变更状态表」里的一行;`/speccode:status` 从清单与 trailer 派生进度(见下方「变更记录与 status 只读派生」)。

- **命名规则**:speccode 管理的分支用编号命名——feature 分支 `<type>/<8 位编号>-<标题>`(`type ∈ {feature,bugfix,refactor,chore}`),子变更分支 `worktree/<父编号>-<标题>`;编号是 8 位小写十六进制,标题匹配 `[a-z0-9]+(-[a-z0-9]+)*`(首尾为字母或数字);父子关系只由分支名里的编号表达。不带编号的 `<type>/<slug>` 是改造前的旧式命名,解析为 `kind:"legacy"` 并继续被接受,直到在飞的旧分支收尾。解析与生成在 `slug.mjs`(`parseBranchName` / `generateBranchId` / `validateBranchId`),经只读 verb `parse-branch` 与 `new-branch-id`(支持可选 `--id <8 位小写十六进制>` 供多仓复用同一编号,做格式与本仓本地/远端引用唯一性校验,失败直接报错不回退随机;MCP tool 同名同步,契约版本仍为 4)暴露。Codex 适配器的 `create-feature <type> <slug> [id]` 同理支持可选显式标识。`creating-feature` 用 `new-branch-id` 取/校验编号、用 `parse-branch` 校验拼出的分支名(`kind` 必须为 `feature`),并输出可复制的多仓接力提示;清单模板支持可选「关联仓库」及 `<repo>:<sub-slug>` 跨仓依赖约定(`creating-worktree` 仅作提示确认不读外部目录),`finishing-feature` 建 PR 带 `Feature-ID: <id>` 并在多仓时提醒对齐 PR 与合并顺序;`creating-worktree` 的编号路径要求当前检出的分支 `kind` 为 `feature`,拼出 `worktree/<父编号>-<标题>`(`kind` 为 `sub`),只在带清单的旧式集成分支(分支名 `kind:"legacy"`,检出在主仓)下才继续创建 `<type>/<slug>` 子分支。

- **测试分支循环(`testing`,可选)**:通用宿主本地测试 worktree 固定 `<worktree_dir>/test/`、分支固定 `test/<default-branch>`——不带编号、`parse-branch` 拒绝它,共享检出还要校验来源与基准:`status` 总览的「未登记的 worktree」行与 `reset` 的在飞检查都按路径把它排除,共享清理还须确认归属、干净状态与上游已包含本地提交。合入只用 `merge --no-ff --no-edit`(先 feature 分支、再所选在飞子变更;MUST NOT squash,反复 squash 会 add/add 冲突),冲突 `merge --abort` 即停、修复回子变更 worktree;清单行合入即翻 `testing`、落地才翻 `done`(`finishing-feature` 门禁只认 `done`/`cancelled`);测试来源与命令问一次记进清单「约定」段(模板预置占位);hooks 事件 `onTestMerged` / `onTested`(枚举共 16 个)。

- **测试路径**：无 `test_branch` 时归档后直接引导 `finishing-worktree` 走本地门禁，无需 CI，主动 `testing` 才临时联测。通过 `init` 配置已有共享目标（如 `staging`）后优先提示 `testing`，非法即停。Codex 本地分支按宿主前缀与编号生成，与远端目标独立。共享模式从最新远端基准先合 feature 再合所选子变更，选择推送后 CI 并逐次确认才普通推送已验 SHA，禁止强推、删除或重建共享目标。首次交付归档清单前仅提示回归，不新增门禁、不自动提测。详见[测试流程](docs/DESIGN_CN.md#测试流程)。

- **变更记录与 status 只读派生**:清单「变更记录」条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> …`——括号标签归属到子变更,无标签 = feature 级(只拦 `finishing-feature` 的 PR);确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头且保留(写明后续处理);确认与驳回都只在 feature 分支上改(路径限定提交)。`finishing-worktree` 落地前拦本子变更的待确认条目,`finishing-feature` 拦全表;`finishing-worktree` 经 `git show` 读 feature 分支上的清单,`finishing-feature` 在 feature 的检出里读(其护栏保证检出里的清单无未提交改动);两者 MUST NOT 自动改清单。状态表的增/改/删与其记录条目在同一个提交里写全。`/speccode:status` 按位置自适应(子变更内 / feature 内 / 总览),数据全部来自 git 与清单文档,位置判定也按清单(先看当前分支是否被在飞 feature 的清单分支列收录 → 子变更内,再看当前分支是否带清单 → feature 内——单子变更沿用父标题,其 worktree 带着父清单的副本,顺序不能反;否则总览),只读,lite 模式下照常运行(派生报告是纯 git 与清单)。清单行状态词表 `planned | in_progress | testing | done | cancelled`。 `/speccode:status --repos ../api ../ui --id abcdef12` 只读汇总指定仓库，不保存路径。proposing 由主仓维护契约，兄弟仓按 Feature-ID 引用并记录本地决策。

- **单 PR 直通 trunk(按派生的目标路由)**:v0.1 的「先 PR→display 合并、再基于 merge commit 建 `<feature>-complete`、剥离文档 `git rm --cached` + `commit --amend`、再 PR→trunk」双 PR 流程与临时收尾分支已移除。子变更由 finishing-worktree 按派生的目标路由:编号子变更的目标 = 分支名里父编号对应的 feature 分支,旧式子变更的目标 = 清单分支列等于它的那个在飞 feature(清单里没有行 → 拒绝落地并提示补行);目标恒为 feature 分支 → 本地 squash 到 feature 分支(带 `Speccode-Sub` trailer,翻清单行);子变更不再有「目标为 trunk」的路径——只经 feature 的 PR 上 trunk。feature 由 finishing-feature 收尾:门禁 = 清单所有行 `done`/`cancelled` 且每个 `done` 行在 feature 分支上有 trailer,且「变更记录」无待确认条目,先归档清单到 `speccode/archive/<日期>-<slug>-feature/`,再 feature 分支 → trunk 一次 PR;合并后清理 feature worktree,主仓 HEAD 本来就在 trunk。阻塞等合并,超时只提示重跑 `--resume`(无状态续跑,按 head 分支查 PR)。清单归档之后、PR 合并之前的小修正(CI 变红、评审意见、与 trunk 冲突)按 finishing-feature「PR 阶段的修正」处理:追加提交到 feature 分支(不带 `Speccode-Sub` trailer、不改写已推送的历史),改动了已交付内容才把记录写进归档清单的「变更记录」(只同步 trunk 不记),不另开子变更;超出界限(新增行为、扩大范围)停下问用户,由用户选择先合并再另开 feature,或手工撤销归档后走新的子变更。

- **run-hook 永远 exit 0**:hook 失败是 warn-only,绝不能破坏调用它的命令。`run-hook` verb 把所有错误(未传 `--event`、stdin 片段解析失败、hook 本身超时/非零退出)折叠进 hook 字段,恒返 `{ok:true}`。 hook 优先保留合法 feature_id，否则按 feature_branch、worktree_branch 派生，无法确定则省略。Codex inspect 只在受管视图派生 branchId，不改 marker。

- **SDD 工作区 show-toplevel(有意差异)**:主仓根统一用 `--git-common-dir` 定位,**唯独** SDD 工作区(`.speccode/sdd/<plan>/`)归属**当前 worktree 根**,用 `git rev-parse --show-toplevel`(见 `skills/subagent-driven-development/scripts/sdd-plan.mjs`)——这样 sdd/ 工件随 `git worktree remove` 一并清理。两处定位方式不同是刻意的,别"统一"。

- **写 verb 必须 `--json-stdin`**:带 payload 的写 verb `write-config` 强制要求 `--json-stdin`,从 stdin 读 JSON;缺省直接 `{ok:false,error}`。带片段的 `run-hook` 不受此约束:stdin 是管道时读取可选的 JSON 片段,没有管道则按空片段运行,结果恒为 `ok:true`。命令层不许用 argv 传长 JSON。MCP 前端的等效形式是 tool 参数 `payload`;两前端对同一 payload 的落盘结果一致。
- **lite 边界**:只有 creating-feature / creating-worktree / finishing-worktree / finishing-feature 四个命令在无引擎时中止,拒绝语按命令如实,只列引擎能力(分支编号;finishing-feature 另需 PR——清理按 `worktree_dir` 的路径规则进行,是纯 git);其余命令可用:带锚点段的经降级表降级,零引擎调用的 skill 本就无锚点(status、testing、init、reset 在 lite 下完整运行:init 跳过 squash 探测,reset 手改 config)。锚点段 9 行(`write-config` 行的手写例外为「仅 init / reset」,`backup-config` → `cp` 降级行带与引擎同格式的时间戳)在 21 个 skill 逐字一致;`<worktree_dir>` 不在降级表里。引擎终集 11 个 verb(`backup-config` / `contract-version` / `default-branch` / `new-branch-id` / `parse-branch` / `plugin-root` / `query-pr` / `read-config` / `repo-merge-config` / `run-hook` / `write-config`)、10 个 MCP tool、契约版本 4;`<worktree_dir>` 由命令直接读 config(缺省 `.speccode/worktrees`),没有 verb——引擎模式与 lite 同一规则。

## 测试约定

- 全量测试(用例数量以 `tests/` 目录为准,对应关系可由 `ls tests/` 直接看到)。涉及 git 的测试用 `tests/helpers/tmprepo.mjs` 的 `makeRepo()` / `commitFile()` 建**真实临时 git 仓库**,用完清理。
- `tests/docs-alignment.test.mjs` 的「已发布段」守卫从发布 tag 读 CHANGELOG 的快照:在 `git archive` 导出的副本、或不带 tag 的浅克隆里跑全量之前,先取回 tag(`git fetch <源> '+refs/tags/*:refs/tags/*'`;两个 CI 工作流的 checkout 已配 `fetch-tags: true`),否则它对每个缺 tag 的已发布版本各报一条问题,不跳过——豁免只有两类:最新发布版本(tag 推送之前)与首个版本。`git archive` 导出的副本没有 `.git`,照字面在其中 `git fetch` 只会得到 `fatal: not a git repository`:先 `git init` 并暂存文件(或直接用 `git clone` / `git worktree` 建副本)再取回 tag。检出早于某次发版时(该版本的 tag 已存在而检出里还没有那个版本段)不算丢失,合入 trunk 之后自然消失。
- PR/等待类逻辑(`prtool`)与 hook 执行(`hooks`)通过**依赖注入**(`prtool` 注入 `run`,`hooks` 注入 `spawn`)做单测,不依赖真实 `gh`/`glab`、真实 hook 进程或真实等待。
- CLI verb 在 `tests/cli.test.mjs` 用 `spawnSync('node', [BIN, ...])` 端到端测(写 verb 用 `input` 传 stdin),`BIN` 已用 `import.meta.url` 定位,与 cwd 无关。
- 测试中比对 git 解析出的路径时,先用 `realpathSync` 归一:macOS 上 `git rev-parse --show-toplevel` 会把 `/var` 解析为 `/private/var`,而 `os.tmpdir()` 不解析符号链接,两边直接相等断言必挂。
- 测试里自己起 git 进程时必须关掉系统级与全局配置:把 `tests/helpers/tmprepo.mjs` 导出的 `GIT_ENV`(`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=/dev/null`,模块加载时的快照;两个开关需 git ≥ 2.32)作为 `env` 传入;`makeRepo()` / `commitFile()` 与 `sh()` 这类封装已带上。用例断言什么不能取决于开发机自己的 `pull.twohead`、`merge.autostash`、`commit.gpgsign` 等配置——实测全局 `pull.twohead=octopus` 时有三条真实仓库用例变红。`tests/git-env.test.mjs` 用逐行源码扫描钉住这条规则,目前只覆盖 `tests/helpers/` 顶层的 `.mjs` 文件、`tests/cli.test.mjs`、`tests/conflict-markers.test.mjs` 与它自己。扫描按行判断:认得 `spawnSync` / `execFileSync` / `execFile` / `spawn` 起的带引号(可带路径)的 `git`,`execSync` / `exec` 的命令行里出现 `git`,以及 `sh` / `bash` 等带 `-c` 类参数的形态(单引号、双引号、模板字符串都算);一个调用写在一行、一行只起一个进程;`GIT_ENV` 得是那次调用的 `env` 选项(注释或字符串里出现不算);确需读开发机配置的对照进程写进该文件的例外清单并注明原因。其余测试文件里仍有十余处遗留调用未隔离,是已知遗留。

<!-- codemap:start -->
## Codemap MCP

**[Important!!!] Whether in the parent agent or in a subagent, always use codemap MCP tools instead of Grep/Read tools. Only fall back to Grep/Read when codemap is unavailable.**

### Tools

| Tool | Use case |
|------|----------|
| `search_code` | Fuzzy keyword or concept search (FTS + vector). For exact name lookup, use find_symbol. |
| `find_symbol` | Exact/prefix/suffix name lookup. Use when you know the symbol name. |
| `get_symbol_detail` | Get a symbol's location, signature, docs, and body. |
| `get_call_chain` | Trace upstream callers and/or downstream callees. |
| `get_type_hierarchy` | Class/interface parent and child hierarchy. |
| `get_dependencies` | Find all symbols that reference a given symbol. |
| `get_graph_stats` | Graph statistics: file/symbol/edge counts. |
| `search_knowledge` | Business rules and architecture docs from codeindex. |
| `run_native_query` | Discover engine/schema, then run native SQL (SQLite) or Cypher (LadybugDB). Count/aggregate structural queries: "how many functions in X?", "which class has most methods?", duplicate names, cross-cutting analysis. |


**Name resolution:** Pass `symbol_name` — simple name (`parse_config`) or qualified (`ClassName.method`). No module prefix needed. `ClassName:method` (Lua) and `ClassName::method` (C++/Rust) forms resolve automatically. **Symbol ID:** `filepath:kind:scopedName` (e.g. `player.py:method:Player.attack`, `models.py:class:Outer.Inner`)

**Slash commands:** `/codemap-exploring`, `/codemap-debugging`, `/codemap-impact-analysis`

### Rules

- **After `get_symbol_detail`: edit immediately.** Do NOT re-Read the same file.
- **Use `search_code` first**, not broad `find_symbol` prefix queries.
- **Use batch queries:** `search_code({matches: ["A", "B"]})`, `find_symbol({symbol_name: ["X", "Y"]})`.
- **For obvious single-file bugs: skip codemap.** Error → Read → Edit.
- **Counting or aggregation questions** (how many, which has most, rank by): use `run_native_query`, NOT read/grep. First discover engine and schema with run_native_query action=schema.
- **Framework call gaps:** use `codemap-rule-authoring` for evidenced event/dispatch/routing conventions; validate the rule and inferred calls.
- **If a subagent is needed, use `general`, not `explore`** (`explore` does not support MCP and cannot call codemap tools).

<!-- codemap:end -->
