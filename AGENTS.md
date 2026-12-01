# AGENTS.md

This file provides guidance to coding agents (Claude Code, Codex, and other CLI agents) when working with code in this repository. It is the **source of truth** for development documentation; `CLAUDE.md` is a thin Claude Code shell that merely includes this file (`@AGENTS.md`) — content MUST NOT be duplicated across the two.

## 这个仓库是什么

speccode 是一个 **Claude Code 流程编排插件**,用一组 `/speccode:*` slash 命令固化「多需求并行开发 + spec 文档托管 + PR/MR 流程标准化 + SDD 方法论(探索/文档/计划/子代理执行/评审)+ hooks/memory」工作流。它管理**双层分支拓扑**:每个需求一个 feature 分支(git worktree,只放清单文档,不再占用主仓检出的 HEAD),实现全部在从 feature 分支切出的子变更 worktree;spec 文档(`speccode/`)在所有分支 tracked,随 PR 链路上 trunk。SDD 方法论命令自包含移植自 superpowers(v6.2.0),目标项目零外部依赖。

完整设计文档见 `docs/DESIGN.md`(定位、命令快速参考表、双层分支拓扑图、风险 R1-R13)。规格主档在 `speccode/spec/`(capability 目录以该目录现状为准),归档在 `speccode/archive/`。

文档分工:根 `README.md`(英文)/ `README_CN.md`(中文)是 marketplace 用户门面,`docs/DESIGN.md`(英文)/ `docs/DESIGN_CN.md`(中文)是插件设计文档,本文件(AGENTS.md)是开发文档(不翻译)。本仓库是**单仓三合一**:仓库根即插件根,同时是 marketplace 仓(`.claude-plugin/` 内 `plugin.json` 与 `marketplace.json` 并存,`marketplace.json` 的 `plugins[0].source` 为 `"./"`)。仓库根另有五个多宿主 adapter 目录(`.codex-plugin/`、`.kimi-plugin/`、`.zcode-plugin/`、`.opencode/`、`.pi/`,分发配置而非自用工具,惰性不进打包声明;adapter 职责 = 注册 skills;MCP server 为宿主侧用户配置,接线指引在 `references/host-mapping/` 各文档「MCP 注册」节)与 `scripts/install-shim.sh`(非 CC 宿主的 PATH shim 安装器);宿主映射文档在 `references/host-mapping/`(总览见该目录 README)。

**多语言维护**:根 README 与设计文档各有中英两版(README.md=EN,README_CN.md=zh;DESIGN.md=EN,DESIGN_CN.md=zh),两版结构一一对应(根 11 段 / 设计文档 §1-14),任何内容改动 MUST 同步全部语言版本;两版均不得硬编码版本号与测试数量(以 CHANGELOG 链接为单一数据源)。

## 常用命令

Node ≥ 24。根 `package.json` 仅承载 npm 分发元数据(name/version/bin/files 白名单,守卫测试与双 manifest 三方同步版本)——无 dependencies(纯 ESM、零第三方依赖不变,仅 `node:` 内置模块)、无构建步骤;`npm i -g speccode` 是 shim 之外的引擎 PATH 通道(`v*` tag CI 自动 npm publish,凭据 NPM_TOKEN)。

```bash
# 全量测试 —— 必须用 glob 形式
node --test ./tests/*.test.mjs
#   ⚠️ 裸 `node --test tests/` 在 Node v24 会报 MODULE_NOT_FOUND,不要用

# 单个测试文件
node --test tests/reconcile.test.mjs

# 单个测试用例(按名字过滤)
node --test --test-name-pattern="advances pr_open" tests/reconcile.test.mjs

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

speccode 编排的分支拓扑是**双层**:feature 分支(每个需求一个,`creating-feature` 在 worktree_dir 下建 worktree,分支只维护清单文档 `speccode/features/<编号>-<标题>/feature.md`,不做实现)与子变更分支(`creating-worktree` 在 feature worktree 内从 feature 分支顶端切出,全部实现在这里;单子变更沿用父标题)。creating-feature 不改变任何既有检出的 HEAD(主仓因此可以一直停在 trunk),两个需求可以并行。改造前创建的旧式集成分支(检出在主仓、父实体 state)作为过渡形态继续可用直至收尾。过渡期(state 移除之前)编号 feature 分支仍登记父实体 state(不带 `worktree` 字段),其 worktree 靠「路径在 worktree_dir 下 + 分支名与父实体配对」被对账认领;**收尾(trailer 检测)**:`finishing-worktree` 把子变更 squash 到 feature 分支(编号 feature 在其 worktree 内做,旧式集成分支在主仓做),落地提交带 trailer `Speccode-Sub: <子变更分支全名>`;「已落地」只认 trailer(`git log --grep='^Speccode-Sub: <分支>$'`,锚定正则),清单状态行是派生视图;`--resume` 从 git 与清单推导进度,不读写 `pending_operation`。开发流程由 proposing 定层(Tier 1/2/3)路由后续链路(Tier 1 → applying 手动实现 / Tier 2 → writing-plans + SDD / Tier 3 → 先 brainstorming 再 writing-plans),tier 字段落 proposal.md frontmatter。代码分三层(外加 `references/` 辅助层),改动前先定位属于哪一层——**确定性逻辑绝不写进命令 markdown,一律下沉到 lib**:

1. **引擎 lib**(`lib/*.mjs`)—— 15 个经单测的纯逻辑模块(atomic / config / contract / detect / git / hooks / mcp / memory / prtool / reconcile / sanitize / slug / state / timestamp / verbs)。所有 git 操作、JSON 读写、对账、hooks/memory、verb 表与 MCP 协议都在这里。改逻辑改这里,并配套改 `tests/`。
2. **引擎前端**(`bin/speccode.mjs` CLI 与 `bin/speccode-mcp.mjs` MCP stdio server)—— 两个薄壳,共享 `lib/verbs.mjs` 的 `VERBS` 表(verb 清单以该表为准;`runVerb` 把未知 verb 与 handler 抛错统一为 `{ok:false,error}`)。CLI:读 verb 直接返回;**写 verb 必须走 `--json-stdin`**(`echo '<json>' | speccode write-state --json-stdin`),stdin 由壳按 `STDIN_MODE` 声明读取并注入为 `flags.payload`(`run-hook` 的片段为 `flags.fragment`),handler 自身不读 stdin;非法 JSON 统一 `invalid JSON on stdin` + exit 1。MCP:tools 与 verb 1:1 同名(排除 `plugin-root`),写类 tool 以 `payload` 参数承载同一 JSON,verb 失败映射 `isError` 而非协议错误;协议逻辑在 `lib/mcp.mjs`,`lib/contract.mjs` 的 `CONTRACT_VERSION` 经 `contract-version` verb/tool 与 `initialize.instructions` 自报。两前端入口守卫均为 realpath 比对(兼容 npm bin 符号链接)。
3. **命令交互层**(`skills/<name>/SKILL.md`,一 skill 一目录)—— 23 个 slash 命令的 prose 指令,只负责提问/确认/调用 CLI verb/解析 JSON/报告。**不重复实现逻辑**,纯 git 动作(如 `git worktree add`)可直接写,其余走 verb。其中 `applying` 是 Tier 1(极小需求)的手动执行入口:按 tasks.md 逐条实现、勾选回填 + 簿记 commit,完成后必经 code review。SDD 执行机器以伴生脚本形态随 skill 分发(skills/subagent-driven-development/scripts/,node ESM、不 import lib、锚点见各 skill 的「伴生脚本锚点」段),不再经引擎 verb。
4. **references 层**(`references/`)—— 命令可引用的辅助文档(评审提示 / 调试与防御方法 / 测试要点等),与命令 markdown 分离、不承载交互逻辑,随插件源码跟踪。

5. **插件自带 hooks 层**(`hooks/`)—— Claude Code settings hook(`hooks/hooks.json` 声明、经 `${CLAUDE_PLUGIN_ROOT}` 引用,如 PreToolUse 工具输入清洗)——与 `lib/hooks.mjs` 的 config 生命周期事件是两个家族,别混淆。

### 关键不变量(跨文件才能看清)

- **原子写**:所有 `.speccode/config.json` 和 `state/branches/*.json` 写入必须走 `atomic.writeJsonAtomic`(临时文件 `${path}.${pid}.tmp` + `renameSync`)。命令层通过 `write-config` / `write-state` verb 间接调用,**绝不手写 JSON 文件**。

- **仓库根定位**:`bin/speccode.mjs` 用 `git rev-parse --path-format=absolute --git-common-dir` + `dirname` 定位仓库根(**不是** `--show-toplevel`)。这是为了让 `finishing-worktree` 等从 linked worktree 内运行的命令也能解析到主仓的 `.speccode/`。改这里要保持主仓与 worktree 两种 cwd 都正确。

- **`.speccode/`(运行时数据)vs 插件源码**:仓库根的插件源码(`.claude-plugin/`、`skills/`、`bin/`、`lib/`、`hooks/`、`references/`、`tests/`——单仓三合一后插件根即仓库根)在本仓库被 git 跟踪。而 speccode **运行时**在目标项目产生的 `.speccode/`(config + `state/branches/` + `memory/` + `sdd/` + `backup/`)是运行时数据,设计上保持 untracked、插件不往项目 `.gitignore` 加条目(靠命令维护,见设计文档 R4);其中 `memory/` 与 `sdd/` 由插件自写目录内 `.gitignore`(内容 `*`)自忽略。这两者别混淆。仓库根下的 `support/`、`speccode/`(dogfood 规格)、`docs/`、`.github/` 是本仓自用内容,SHALL NOT 被声明进插件组件(打包边界 = plugin.json 声明)。

- **裸调与手动调试**:命令正文裸调 `speccode <verb>`(Claude Code 启用本插件时插件 `bin/` 自动进 PATH;其他宿主经 npm 全局安装或 install-shim.sh 提供 PATH);手动终端调试用 `node bin/speccode.mjs <verb> --cwd .`。

- **对账算法**(`reconcile.mjs`)是核心:每个涉及 worktree 的命令(creating-worktree / finishing-worktree / finishing-feature / testing 等;`status` 例外:派生报告之后才在「过渡期块」里对账,lite 模式不对账)入口都跑它(creating-feature 除外:它只新建 worktree,入口不对账),扫 `git worktree list` ↔ `state/branches/`。管辖识别 = **路径识别**:路径位于 `config.worktree_dir`(缺省 `.speccode/worktrees`)之下的 worktree 才归 speccode 管,分支名 / ancestry / `worktree_overrides` 一概不参与(用户手工分支零误伤);orphan = 登记非 completed 的分支在 git 缺失 / worktree_dir 下存在未登记 worktree(`<worktree_dir>/test/` 下的测试 worktree 除外,见下方「测试分支循环」) / `merge_target` 指向分支不存在;`conflicts` 恒 `[]`(输出形状保持兼容,出现即异常);带 `--advance-pr` 时查 PR 状态把 `pr_open` → `completed`。

- **分支状态枚举**:`pending | in_progress | pr_open | completed`(定义在 `state.mjs` 的 `WORKTREE_STATUS`,reconcile/CLI/命令三处用法必须一致;一分支一 state)。

- **worktree 管辖 = 路径识别 ∪ state 登记**:清理与对账只处理「路径位于 `config.worktree_dir` 之下」或「state 有登记」的 worktree,与分支名无关;宿主自建的 worktree 原样保留并说明。开发分支按下方「命名规则」编号命名(过渡期旧式 `<type>/<slug>` 仍被接受),身份锚点是 state 登记而非分支名前缀。

- **children 仅身份,状态派生**:父实体(`kind:"integration"`)的 `children` 只登记 `{slug}`;**任何命令 MUST NOT 写父实体的 children 状态**——唯一真源是各子分支 state,过渡期的 finishing-feature state 门禁实时派生(children 有 slug 无子 state = 计划未开工,视为 pending);`/speccode:status` 不再从 children / state 渲染,改按清单与 trailer 派生(见下方「变更记录与 status 只读派生」);子收尾只写自己的 state、永不写父实体。

- **命名规则**:speccode 管理的分支用编号命名——feature 分支 `<type>/<8 位编号>-<标题>`(`type ∈ {feature,bugfix,refactor,chore}`),子变更分支 `worktree/<父编号>-<标题>`;编号是 8 位小写十六进制,标题匹配 `[a-z0-9]+(-[a-z0-9]+)*`(首尾为字母或数字);父子关系只由分支名里的编号表达。不带编号的 `<type>/<slug>` 是过渡期的旧式命名,解析为 `kind:"legacy"` 并继续被接受,直到在飞的旧分支收尾。state 文件名用 `<type>__<slug>.json`(双下划线分隔;slug = 分支名 `/` 之后的部分),子变更分支 state 的 `type` 为 `worktree`。解析与生成在 `slug.mjs`(`parseBranchName` / `generateBranchId`),经只读 verb `parse-branch` 与 `new-branch-id`(及同名 MCP tool)暴露。`creating-feature` 用 `new-branch-id` 取编号、用 `parse-branch` 校验拼出的分支名(`kind` 必须为 `feature`);`creating-worktree` 的编号路径要求当前检出的分支 `kind` 为 `feature`,拼出 `worktree/<父编号>-<标题>`(`kind` 为 `sub`),只在旧式父实体(分支名 `kind:"legacy"`)下才继续创建 `<type>/<slug>` 子分支。

- **测试分支循环(`testing`,可选)**:测试 worktree 固定 `<worktree_dir>/test/`、分支固定 `test/<default-branch>`——不带编号、不登记 state、`parse-branch` 拒绝它,归属只靠路径:对账按路径把它排除在 orphan 之外(`lib/reconcile.mjs` 规则 ②),`reset` 按现行路径规则一并清理。合入只用 `merge --no-ff --no-edit`(先 feature 分支、再所选在飞子变更;MUST NOT squash,反复 squash 会 add/add 冲突),冲突 `merge --abort` 即停、修复回子变更 worktree;清单行合入即翻 `testing`、落地才翻 `done`(`finishing-feature` 门禁只认 `done`/`cancelled`);测试来源与命令问一次记进清单「约定」段(模板预置占位);hooks 事件 `onTestMerged` / `onTested`(枚举共 16 个)。

- **变更记录与 status 只读派生**:清单「变更记录」条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> …`——括号标签归属到子变更,无标签 = feature 级(只拦 `finishing-feature` 的 PR);确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头且保留(写明后续处理);确认与驳回都只在 feature 分支上改(路径限定提交)。`finishing-worktree` 落地前拦本子变更的待确认条目,`finishing-feature` 拦全表;`finishing-worktree` 经 `git show` 读 feature 分支上的清单,`finishing-feature` 在 feature 的检出里读(其护栏保证检出里的清单无未提交改动);两者 MUST NOT 自动改清单。状态表的增/改/删与其记录条目在同一个提交里写全。`/speccode:status` 按位置自适应(子变更内 / feature 内 / 总览),数据全部来自 git 与清单文档,位置判定也按清单(当前分支上有清单 → feature 内;被在飞 feature 的清单分支列收录 → 子变更内;否则总览),只读;过渡期的 state 行(对账 / lint / 滞留记忆)单独标注,lite 模式跳过。清单行状态词表 `planned | in_progress | testing | done | cancelled`(与 state 枚举不同)。

- **单 PR 直通 trunk(按 merge_target 路由)**:v0.1 的「先 PR→display 合并、再基于 merge commit 建 `<feature>-complete`、剥离文档 `git rm --cached` + `commit --amend`、再 PR→trunk」双 PR 流程与临时收尾分支已移除。子变更由 finishing-worktree 按 state 的 `merge_target` 路由:目标为 trunk(`merge_target` 缺省)→ 直接 PR → trunk;目标为 feature 分支(编号 feature 的子变更,`creating-worktree` 登记 `merge_target`)→ 本地 squash 到 feature 分支(带 `Speccode-Sub` trailer,翻清单行)。feature 由 finishing-feature 收尾:门禁 = 清单所有行 `done`/`cancelled` 且每个 `done` 行在 feature 分支上有 trailer,且「变更记录」无待确认条目(过渡期同时看父实体 children 全 completed),先归档清单到 `speccode/archive/<日期>-<slug>-feature/`,再 feature 分支 → trunk 一次 PR;合并后清理 feature worktree,主仓 HEAD 本来就在 trunk。阻塞等合并,超时只提示重跑 `--resume`(无状态续跑,按 head 分支查 PR)。

- **run-hook 永远 exit 0**:hook 失败是 warn-only,绝不能破坏调用它的命令。`run-hook` verb 把所有错误(未传 `--event`、stdin 片段解析失败、hook 本身超时/非零退出)折叠进 hook 字段,恒返 `{ok:true}`。

- **memory 走 writeTextAtomic**:`memory/*.md` 文本写入与 config/state 同策(临时文件 + rename 覆盖,`atomic.writeTextAtomic`);写前必读(read-before-write),在现有内容上增量,不做整文件无脑覆盖。记忆归属分支键驱动:分支记忆在其 state 登记的 worktree 内,保留键与父主记忆在主仓(`memoryHomeDir`)。

- **SDD 工作区 show-toplevel(有意差异)**:主仓根统一用 `--git-common-dir` 定位,**唯独** SDD 工作区(`.speccode/sdd/<plan>/`)归属**当前 worktree 根**,用 `git rev-parse --show-toplevel`(见 `skills/subagent-driven-development/scripts/sdd-plan.mjs`)——这样 sdd/ 工件随 `git worktree remove` 一并清理。两处定位方式不同是刻意的,别"统一"。

- **写 verb 必须 `--json-stdin`**:write-config / write-state / write-memory 等写 verb 强制要求 `--json-stdin`,从 stdin 读 JSON;缺省直接 `{ok:false,error}`。命令层不许用 argv 传长 JSON。MCP 前端的等效形式是 tool 参数 `payload`;两前端对同一 payload 的落盘结果一致。

## 测试约定

- 全量测试(用例数量以 `tests/` 目录为准,对应关系可由 `ls tests/` 直接看到)。涉及 git 的测试用 `tests/helpers/tmprepo.mjs` 的 `makeRepo()` / `commitFile()` 建**真实临时 git 仓库**,用完清理。
- PR/等待类逻辑(`prtool` / reconcile 的 pr_open 推进)通过**依赖注入**(注入 `run` / `queryPr` / `spawn`)做单测,不依赖真实 `gh`/`glab` 或真实等待。
- CLI verb 在 `tests/cli.test.mjs` 用 `spawnSync('node', [BIN, ...])` 端到端测(写 verb 用 `input` 传 stdin),`BIN` 已用 `import.meta.url` 定位,与 cwd 无关。
- 测试中比对 git 解析出的路径时,先用 `realpathSync` 归一:macOS 上 `git rev-parse --show-toplevel` 会把 `/var` 解析为 `/private/var`,而 `os.tmpdir()` 不解析符号链接,两边直接相等断言必挂。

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
| `query_cypher` | Count/aggregate structural queries: "how many functions in X?", "which class has most methods?", duplicate names, cross-cutting analysis. |


**Name resolution:** Pass `symbol_name` — simple name (`parse_config`) or qualified (`ClassName.method`). No module prefix needed. `ClassName:method` (Lua) and `ClassName::method` (C++/Rust) forms resolve automatically. **Symbol ID:** `filepath:kind:scopedName` (e.g. `player.py:method:Player.attack`, `models.py:class:Outer.Inner`)

**Slash commands:** `/codemap-exploring`, `/codemap-debugging`, `/codemap-impact-analysis`

### Rules

- **After `get_symbol_detail`: edit immediately.** Do NOT re-Read the same file.
- **Use `search_code` first**, not broad `find_symbol` prefix queries.
- **Use batch queries:** `search_code({matches: ["A", "B"]})`, `find_symbol({symbol_name: ["X", "Y"]})`.
- **For obvious single-file bugs: skip codemap.** Error → Read → Edit.
- **Counting or aggregation questions** (how many, which has most, rank by): use `query_cypher`, NOT read/grep.
- **If a subagent is needed, use `general`, not `explore`** (`explore` does not support MCP and cannot call codemap tools).

<!-- codemap:end -->
