# plugin-packaging Specification

## Purpose

speccode 作为 Claude Code 插件的打包结构契约——marketplace 仓 + plugin 子目录布局、plugin.json/marketplace.json 字段、命令通过 `bin/` PATH 裸调引擎的引用方式、插件源码与运行时数据 `.speccode/` 的边界、安装与命名空间机制。

## Requirements

### Requirement: Marketplace 仓库结构

speccode 的开发库仓库 SHALL 同时作为 Claude Code marketplace 仓与插件本体仓(单仓三合一):仓库根 MUST 含 `.claude-plugin/marketplace.json`,其 `name` 字段为 `speccode`,`plugins` 数组 MUST 包含一个条目指向 `"./"`(仓库根本身)作为 speccode 插件的 source。

#### Scenario: marketplace.json 字段齐全
- **WHEN** 读取仓库根 `.claude-plugin/marketplace.json`
- **THEN** 其 `name` 为 `speccode`,`owner` 含 `name`,`plugins[0].name` 为 `speccode`,`plugins[0].source` 为 `"./"`

#### Scenario: marketplace 可被本地添加
- **WHEN** 执行 `/plugin marketplace add <仓库根绝对路径>`
- **THEN** Claude Code 成功注册名为 `speccode` 的 marketplace,且能枚举出 speccode 插件

### Requirement: 插件根目录布局

speccode 插件根 SHALL 为仓库根本身,并 MUST 含 `.claude-plugin/plugin.json`(manifest)、`skills/`(skill markdown,`<name>/SKILL.md` 目录式布局;skill 目录内允许 `scripts/` 子目录承载伴生脚本——node ESM、首行 `#!/usr/bin/env node`、可执行位、仅 `node:` 内置与同目录相对 import、MUST NOT import `lib/`)、`bin/speccode.mjs`(CLI 引擎前端,自带 `#!/usr/bin/env node` shebang)、`bin/speccode-mcp.mjs`(MCP stdio 引擎前端,自带同一 shebang)、`lib/`(引擎纯逻辑模块,含 verb 表 `lib/verbs.mjs`)、`hooks/`(插件 hooks 层)、`references/`(辅助资源)、`tests/`(单测)。`.claude-plugin/` 目录 MUST 恰含 `plugin.json` 与 `marketplace.json` 两个文件,插件根 MUST NOT 把组件放在 `.claude-plugin/` 目录内部,MUST NOT 存在遗留的 `plugins/` 嵌套层与 `commands/` 目录。

仓库根 SHALL 另含 `package.json` **仅承载 npm 分发元数据**:`name`/`version`/`type: "module"`/`bin`(`speccode` → `bin/speccode.mjs`,`speccode-mcp` → `bin/speccode-mcp.mjs`)/`files` 白名单(`bin`、`lib`、`skills`、`hooks`、`references`);MUST NOT 含 `dependencies`/`devDependencies`(零第三方依赖不变量随 npm 分发延续,MCP 前端与伴生脚本亦不引入任何依赖),MUST NOT 引入构建步骤。`files` 白名单外的本仓自用内容(tests/docs/speccode/support/scripts/.github/各宿主 adapter 目录)MUST NOT 进入 npm 包。

#### Scenario: 插件根目录树
- **WHEN** 列出仓库根内容
- **THEN** 存在 `.claude-plugin/plugin.json`、`.claude-plugin/marketplace.json`、`skills/`、`bin/speccode.mjs`、`bin/speccode-mcp.mjs`、`lib/verbs.mjs`、`tests/`、`docs/DESIGN.md`、`package.json`,且 `.claude-plugin/` 下恰有 `plugin.json` 与 `marketplace.json` 两个文件,且不存在 `plugins/` 与 `commands/` 目录

#### Scenario: npm 分发元数据形状
- **WHEN** 检查根 `package.json`
- **THEN** `bin.speccode` 为 `bin/speccode.mjs`,`bin["speccode-mcp"]` 为 `bin/speccode-mcp.mjs`,`files` 恰含 `bin/lib/skills/hooks/references` 组件目录,且不存在 `dependencies` 字段

#### Scenario: skill 目录式布局
- **WHEN** 列出 `skills/` 内容
- **THEN** 每个 skill 为一个目录,目录内含 `SKILL.md`(如 `skills/exploring/SKILL.md`),不存在扁平 `.md` 文件形态

#### Scenario: 引擎源码搬移后内部 import 不变
- **WHEN** 检查 `bin/*.mjs` 与 `lib/*.mjs` 的 import 语句
- **THEN** 全部为 `node:` 内置模块或 `./`、`../lib/` 相对路径,无对 `plugins/speccode/` 或 `.claude/speccode/` 的引用

#### Scenario: 两个引擎前端可执行
- **WHEN** 检查 `bin/speccode.mjs` 与 `bin/speccode-mcp.mjs`
- **THEN** 二者首行均为 `#!/usr/bin/env node` 且具备可执行位

#### Scenario: 伴生脚本自包含
- **WHEN** 检查 `skills/*/scripts/*.mjs`
- **THEN** 可执行脚本首行为 `#!/usr/bin/env node` 且具备可执行位,全部 import 为 `node:` 内置或同目录相对路径,不存在指向 `lib/` 的 import

### Requirement: plugin.json 元数据

`.claude-plugin/plugin.json` SHALL 声明 `name: "speccode"`(提供 `/speccode:` 命名空间)、`version`(MUST 为合法语义化版本,且与根 `CHANGELOG.md` 最新版本小节一致——规格 MUST NOT 把 version 钉死为字面量,否则每次发版必然制造规格漂移)、`description`、`author`(含 `name`)、`license`,并 SHOULD 声明 `homepage`、`repository`、`keywords`(含 `"sdd"`、`"tdd"`、`"hooks"` 等)。

#### Scenario: plugin.json 必填与推荐字段
- **WHEN** 读取 `.claude-plugin/plugin.json`
- **THEN** `name` 为 `speccode`;`version` 匹配 `^\d+\.\d+\.\d+$` 且与 `CHANGELOG.md` 最新版本小节的版本号一致;存在 `description`、`author.name`、`license`;`homepage` 与 `repository` 指向 `speccode` 仓库

#### Scenario: 版本号控制更新
- **WHEN** 用户已安装某版本且仓库将 `version` 提升为新版本
- **THEN** 用户侧 MUST 触发更新检测;未 bump version 的调试 commit MUST NOT 触发更新

### Requirement: 命令通过 bin/ PATH 裸调引擎

命令正文 SHALL 通过裸调 `speccode <verb> --cwd .` 引擎——`bin/speccode` wrapper(可执行,转调同目录 `bin/speccode.mjs`)依赖插件 `bin/` 在启用期间被加入 PATH,或由宿主安装步骤提供的 PATH shim 解析;prose MUST NOT 写死 `node <绝对或相对路径>/speccode.mjs`、`speccode.mjs` 或 `node ${CLAUDE_PLUGIN_ROOT}` 形态。`bin/speccode.mjs` 与 `bin/speccode` MUST 均具备可执行位;`speccode.mjs` 直调保留为手动终端调试形态(AGENTS.md 指引)。stdin 管道写法(`echo '<json>' | speccode <verb> --json-stdin`)MUST 保持兼容。

**伴生脚本例外**:skill 自带的伴生脚本(`skills/<name>/scripts/*.mjs`)不是引擎,prose SHALL 以 `node <scripts>/<name>.mjs …` 形态调用,其中 `<scripts>` 的锚点 MUST 是宿主加载 skill 时报告的 skill base directory(相邻 skill 以 `<本 skill base>/../<skill>/scripts` 引用),宿主未报告时以 `$(speccode plugin-root --cwd .)/skills/<skill>/scripts` 兜底;锚点说明 MUST 集中在该 skill 正文开头一段,prose MUST NOT 写死绝对路径或宿主专属变量。

**lite 降级例外**:每个含引擎调用的 skill 正文开头的「引擎可用性」锚点段(见 lite-degradation 规格)允许且要求包含 lite 直达形态(`cat` / `ls` / `dirname` / `git` 一行命令)与安装引导——这些不是引擎调用,不受本条裸调形态约束;裸调守卫的禁令清单(`speccode.mjs <verb>`、`node plugins/...`、`${CLAUDE_PLUGIN_ROOT}`)对锚点段同样适用。

#### Scenario: 命令正文裸调形态
- **WHEN** 检查 `skills/*/SKILL.md` 与 `references/*.md`
- **THEN** 引擎调用写作 `speccode <verb> --cwd .`,不存在 `speccode.mjs <verb>`、`node plugins/speccode/...`、`node .claude/speccode/...` 或 `node ${CLAUDE_PLUGIN_ROOT}` 形态的引用

#### Scenario: stdin 管道写法兼容
- **WHEN** 命令需写入 config
- **THEN** 写作 `echo '<json>' | speccode <verb> --cwd . --json-stdin`,wrapper 与直调两种入口下管道数据均正常进入 stdin

#### Scenario: 引擎 wrapper 可执行性
- **WHEN** 检查 `bin/speccode` 文件权限并分别执行 `speccode <verb> --cwd .` 与 `node bin/speccode.mjs <verb> --cwd .`
- **THEN** wrapper 具备可执行位,两种入口对同一 verb 的输出一致

#### Scenario: speccode.mjs 手动调试形态保留
- **WHEN** 检查 `bin/speccode.mjs` 文件权限与 AGENTS.md 的调试指引
- **THEN** 首行为 `#!/usr/bin/env node`、文件具备可执行位,AGENTS.md 手动调试指引仍为 `node bin/speccode.mjs <verb> --cwd .`

#### Scenario: 伴生脚本调用形态
- **WHEN** 检查 `skills/subagent-driven-development/SKILL.md` 与 `skills/executing-plans/SKILL.md`
- **THEN** 伴生脚本以 `node <scripts>/<name>.mjs` 形态调用,正文开头存在唯一一段锚点说明(含宿主 base directory 与 `plugin-root` 兜底),不含 `${CLAUDE_PLUGIN_ROOT}`

#### Scenario: lite 锚点段不触发裸调守卫
- **WHEN** 守卫扫描含「引擎可用性」锚点段的 skill
- **THEN** 锚点段内的 `cat` / `git` 直达一行不被判为引擎调用违规;锚点段不含禁令清单形态

### Requirement: 插件源码与运行时数据边界

插件源码(仓库根的 `.claude-plugin/`、`skills/`、`bin/`、`lib/`、`hooks/`、`references/`、`tests/`)SHALL 被 git 跟踪。speccode 在目标项目产生的运行时数据 `.speccode/`(config、备份、SDD 与 brainstorm 工件)SHALL 落在目标项目仓库根(由引擎 `repoRoot` + `speccodeDirOf` 定位),与插件安装位置解耦;引擎 SHALL NOT 把数据写入 `${CLAUDE_PLUGIN_ROOT}` 或 `${CLAUDE_PLUGIN_DATA}`。

#### Scenario: 运行时数据落目标项目根
- **WHEN** 在任意目标项目执行 speccode 命令
- **THEN** `.speccode/config.json` 写入该目标项目的仓库根,与 speccode 插件装在何处无关

#### Scenario: 插件源码不混入运行时数据
- **WHEN** 检查插件根目录树
- **THEN** 不含 `.speccode/`、`config.json` 等运行时数据;这些只出现在目标项目根

### Requirement: 命令正文手写路径与引擎一致

命令正文里手写的 `.speccode/` 相对路径(`reset` 询问清理的 `.speccode/sdd/`、`.speccode/brainstorm/` 与遗留的 `.speccode/state/`、`.speccode/memory/` 等)SHALL 以 `--cwd` 指向的项目根为基准,与引擎 `speccodeDirOf(cwd)` 解析的目录一致。这保证裸调方案下命令正文的手写路径与引擎写入路径落在同一 `.speccode/` 目录。

#### Scenario: 手写路径与引擎写入路径一致
- **WHEN** 命令正文引用 `.speccode/sdd/`、`.speccode/brainstorm/`、遗留的 `.speccode/state/`(reset 清理询问、SDD 工作区),且 `--cwd .` 指向目标项目根
- **THEN** 这些手写路径解析到的目录与引擎 `speccodeDirOf(cwd)` 解析的目录相同(均为 `<主仓根>/.speccode`,`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`),不会因裸调方式改变基准

#### Scenario: 不出现已删除机制的用例
- **WHEN** 检查本 requirement 的正文与 Scenario
- **THEN** MUST NOT 以已删除的历史机制(如 display-reset-to-trunk 命令、`untracked_permanent` 字段或 `.speccode/backup/` 目录)作为用例

### Requirement: 命令命名空间

speccode 的全部 slash 命令 SHALL 通过 `plugin.json` 的 `name: "speccode"` 自动获得 `/speccode:` 前缀命名空间,skill markdown 位于 `skills/<name>/SKILL.md`(一 skill 一目录,调用名 = 目录名),SHALL NOT 通过 `commands/speccode/` 或 `skills/speccode/` 子目录前缀实现命名空间。

#### Scenario: 安装后命令命名空间
- **WHEN** 用户安装 speccode 插件后列出可用命令
- **THEN** 23 个命令以 `/speccode:` 前缀形式出现:`init`、`exploring`、`creating-feature`、`creating-worktree`、`proposing`、`brainstorming`、`writing-plans`、`applying`、`executing-plans`、`subagent-driven-development`、`dispatching-parallel-agents`、`test-driven-development`、`systematic-debugging`、`requesting-code-review`、`receiving-code-review`、`verification-before-completion`、`syncing`、`archiving`、`testing`、`finishing-worktree`、`finishing-feature`、`status`、`reset`

#### Scenario: 旧知识命令名不再出现
- **WHEN** 用户安装含本变更的版本后列出可用命令
- **THEN** `/speccode:memorize`、`/speccode:promote-knowledge`、`/speccode:distilling-knowledge`、`/speccode:recording-knowledge` MUST NOT 出现

#### Scenario: 旧命令名不再出现
- **WHEN** 用户安装 0.2.x 后列出可用命令
- **THEN** `/speccode:start`、`/speccode:develop-start`、`/speccode:develop-complete`、`/speccode:finish`、`/speccode:display-merge-trunk`、`/speccode:display-rebase-trunk`、`/speccode:display-reset-to-trunk` MUST NOT 出现

### Requirement: skill frontmatter 契约

`skills/<name>/SKILL.md` 的 frontmatter SHALL 必含 `name` 与 `description` 两个键。`name` 的值 MUST 与所在目录名逐字一致(slug 字符集,不加引号,置于 `description` 之前),MUST NOT 使用展示型标题(0.5.1 的 VS Code Unknown command 病根:name ≠ 调用名时,误读该字段的客户端拼出的路径必错)。`description` 保持英文门面书写(含触发时机语义,同时作为模型自动调用的匹配面;行尾可附括号中文关键词辅助中文查询匹配),长度 MUST NOT 超过 1024 字符(ZCode 硬限,超限即丢弃 skill),并 SHALL 携带统一交互语言纪律:与用户以其使用的语言交互,无法判断时向用户提问。speccode MUST NOT 提供语言类 config 字段,description MUST NOT 含任何「重置语言配置」的提醒。MUST NOT 含 `category`、`tags` 等 commands 时代遗留或非标字段,且 MUST NOT 含「全程中文交互」或任何钉死交互语言的硬指令。skill SHALL 保持模型可自动调用(MUST NOT 设 `disable-model-invocation`),用户显式 `/speccode:<name>` 调用语义不变。

#### Scenario: name 等于目录名
- **WHEN** 检查全部 `skills/<name>/SKILL.md` 的 frontmatter
- **THEN** 每个含 `name` 键且值与所在目录名逐字一致,无 `category`/`tags` 残留

#### Scenario: ZCode 加载与调用
- **WHEN** ZCode 加载 frontmatter 含 `name` 与 `description` 的 skill
- **THEN** 该 skill 不因 frontmatter 被丢弃,可经 `speccode:<name>` 限定名调用

#### Scenario: 展示型标题防复发
- **WHEN** 任何客户端以 `name` 字段值拼调用路径(如 0.5.1 的 VS Code 扩展行为)
- **THEN** 因 name 恒等于目录名,拼出的路径与目录名调用一致,不出现 Unknown command

#### Scenario: description 为英文门面并携带交互纪律
- **WHEN** 检查全部 `skills/<name>/SKILL.md` 的 description
- **THEN** 均为英文且含交互语言纪律语义;`skills/` 下 grep「全程中文交互」MUST 零命中

#### Scenario: description 长度上限
- **WHEN** 检查全部 skill 的 `description`
- **THEN** 均不超过 1024 字符

#### Scenario: 调用名不变
- **WHEN** 用户显式输入 `/speccode:<name>`(如 `/speccode:exploring`)
- **THEN** 调用目录名为 `<name>` 的 skill,调用名与 0.6.0 迁移后完全一致

#### Scenario: 模型自动调用可用
- **WHEN** 会话中出现匹配某 skill description 触发时机的任务(如实现功能时匹配 test-driven-development)
- **THEN** 该 skill 可被模型自动调用,且用户显式调用路径不受影响

### Requirement: 测试路径解耦 cwd

`tests/` 下的测试 SHALL 通过 `import.meta.url` + `fileURLToPath` 定位 `bin/speccode.mjs` 与 `lib/*.mjs`,SHALL NOT 依赖 `process.cwd()` 定位插件内部文件。这保证测试从任意 cwd 执行均通过。

#### Scenario: cli 测试定位 BIN 不依赖 cwd
- **WHEN** 从非仓库根目录执行 `node --test tests/cli.test.mjs`
- **THEN** 测试通过,BIN 路径由 `import.meta.url` 解析为 `tests/../bin/speccode.mjs`,不依赖当前工作目录

#### Scenario: 测试 import 路径更新
- **WHEN** 检查 `tests/*.test.mjs` 的 import 语句
- **THEN** 引用 `../lib/*.mjs` 与 `../bin/speccode.mjs`,不存在 `plugins/speccode/` 或 `../.claude/speccode/` 旧路径

### Requirement: 文档三层分离

仓库 SHALL 维护三层文档,职责如下:

- 根 `README.md`(英文,`marketplace 用户门面`)与根 `README_CN.md`(简体中文,结构一致):两版 SHALL 各含——一句话定位(多宿主口径:Claude Code 主宿主 + 五宿主适配,成熟度如实分级)+ badges(含 license、平台、stars;含**动态版本徽章**:经 shields.io `dynamic/json` 从 raw `.claude-plugin/plugin.json` 读取 `$.version`,MUST NOT 硬编码版本字面量;含 **CI 状态徽章**链接 `.github/workflows/test.yml`)+ 痛点(Why)+ 体验 demo(**「GIF + 文字 transcript + caption」三件套**:GIF 经 VHS 脚本录制,`docs/assets/demo.tape` 源与生成 `demo.gif` 一并入库;caption SHALL 诚实标注会话为压缩重放;GIF 与 caption MUST NOT 出现版本号或测试数量字面量;两版 SHALL 引用同一 GIF 资产)+ Quickstart 最小闭环(Claude Code 主链路 + **多宿主安装指引段**:指向 `references/host-mapping/README.md` 的宿主/入口/验证状态表与 `scripts/install-shim.sh`)+ 命令速览(恰 23 个命令,含 `testing`)+ 完整引擎 / lite 速览表(Install 段:「能力 × 完整引擎 / lite」,深链设计文档 §11 的按命令详表)+ 两层分支拓扑图 + 对比定位(含多宿主安装口径行)+ 理念 + 文档地图(含 host-mapping 条目)+ 贡献方式 + License 节;marketplace 描述与插件列表 MUST 保留;两版 SHALL 在文档前部互相提供语言切换链接;中文版为英文版的全量翻译,结构一一对应。
- `docs/DESIGN.md`(英文)与 `docs/DESIGN_CN.md`(简体中文,`插件设计文档`):两版 SHALL 含 23 命令表(与 git-workflow-lifecycle「命令清单」同一集合)/ 两层分支拓扑图(feature worktree 只放清单,`worktree/<id>-<title>` 子变更放实现)/ 风险表(R1 起,已退役条目保留编号并标注)/ **完整引擎与 lite 模式的按命令详表**(§11)/ **多宿主安装入口表**(见 host-adapters);两版节号编号 SHALL 一致(§1-14);两版 SHALL 在 §1 之后含 **Table of Contents**(锚点列表,覆盖 §1-14);两版 SHALL 在文档前部声明「用户门面见根 README」指针且指向**对应语言**的根 README;依赖要求 SHALL 前置到文档前部;两版 SHALL 在文档前部互相提供语言切换链接;§1 定位句 SHALL 采用与根 README 一致的多宿主口径。
- 门面文档(根 README ×2、`docs/DESIGN.md` ×2、`CONTRIBUTING.md`、`support/`)与现行架构的一致性 MUST 由守卫 `tests/docs-alignment.test.mjs` 钉死:两版结构逐段对齐、命令表恰为 23 个命令、不含退役词汇与版本号 / 测试数量字面量。
- `AGENTS.md`(开发文档,真源):SHALL 说明根 README 与 `docs/DESIGN.md` 的分工(含中英文映射);SHALL 含发布纪律指针(plugin.json version bump 必须同步 CHANGELOG.md);SHALL 含「多语言维护」说明——两版文档 SHALL 结构对齐(段/节为锚),任何内容改动 MUST 同步全部语言版本;SHALL NOT 硬编码测试用例数量。
- `CLAUDE.md`(Claude Code 专属薄壳):SHALL 仅含对 `AGENTS.md` 的引入(`@AGENTS.md`)与 Claude Code 专属补充;SHALL NOT 复制 `AGENTS.md` 正文(防双头漂移)。

#### Scenario: 文档文件各司其职
- **WHEN** 检查仓库根 README.md、README_CN.md、docs/DESIGN.md、docs/DESIGN_CN.md、AGENTS.md、CLAUDE.md
- **THEN** 根两版含 marketplace 描述与插件列表;设计文档两版含 23 命令表与两层拓扑图;AGENTS.md 含引擎三层架构与测试命令;CLAUDE.md 为薄壳且无对 `plugins/speccode/` 旧路径的引用

#### Scenario: 根 README 两版门面要素齐全且结构一致
- **WHEN** 检查仓库根 README.md 与 README_CN.md
- **THEN** 两版段落一一对应(中文版为英文版全量翻译),版本徽章为 shields.io `dynamic/json` 形态(从 raw `.claude-plugin/plugin.json` 读 `$.version`),MUST NOT 出现硬编码版本号字面量

#### Scenario: 体验 demo 三件套
- **WHEN** 检查根 README.md 与 README_CN.md 的体验 demo 段与 `docs/assets/`
- **THEN** 两版引用同一 `docs/assets/demo.gif` 并保留文字 transcript,caption 标注会话为压缩重放(真实会话含模型思考),demo 与 caption 中无版本号/测试数量字面量,`docs/assets/demo.tape` 源文件随 GIF 入库

#### Scenario: 门面多宿主定位诚实分级
- **WHEN** 检查根 README.md 与 README_CN.md 的定位句、Quickstart 多宿主指引段与对比定位行
- **THEN** 定位句呈现「Claude Code 主宿主 + 五宿主适配」口径;多宿主指引指向 `references/host-mapping/README.md` 的宿主/入口/验证状态表与 shim 安装;验证状态表述与该表一致(Claude Code 已验证、五宿主待真机验证),MUST NOT 把待验证宿主表述为已验证

#### Scenario: 设计文档两版指针与 ToC
- **WHEN** 检查 docs/DESIGN.md 与 docs/DESIGN_CN.md
- **THEN** 两版文档前部存在指向对应语言根 README 的门面指针;节号编号一致(§1-14);含 Table of Contents(§1-14 锚点列表);§1 定位句与根 README 口径一致

#### Scenario: AGENTS.md 承载开发文档且 CLAUDE.md 为薄壳
- **WHEN** 检查 AGENTS.md 与 CLAUDE.md
- **THEN** AGENTS.md 含发布纪律指针与多语言维护说明、不硬编码用例数量;CLAUDE.md 含 `@AGENTS.md` 引入且不复制 AGENTS.md 正文

#### Scenario: 设计文档与现行契约一致
- **WHEN** 检查 `docs/DESIGN.md` 与 `docs/DESIGN_CN.md`
- **THEN** 两版命令表 MUST 为 23 个命令(含 `testing`),拓扑图 MUST 为两层分支拓扑(feature 分支 `<type>/<8 位编号>-<标题>` 检出在自己的 worktree、只放清单;子变更分支 `worktree/<父编号>-<标题>` 放实现;squash 回 feature,feature 一次 PR 回 trunk),不存在 display / `-complete` 分支、state / 记忆 / 对账或旧版本迁移指引的现行行为描述

#### Scenario: 门面文档守卫
- **WHEN** 运行 `node --test tests/docs-alignment.test.mjs`
- **THEN** README 两版段数逐段对齐,DESIGN 两版 §1-14 对齐,四份文档的命令表恰为 23 个命令,不含退役词汇与版本号 / 测试数量字面量

### Requirement: 仓库层重命名

仓库 SHALL 从 `speccode-development` 改名为 `speccode`,与 marketplace name、GitHub 仓库名三层统一(插件 name 保持 `speccode`)。此重命名 SHALL NOT 改变 git 跟踪内容,SHALL NOT 影响插件对外行为;GitHub 仓库改名后旧 URL 由重定向保活,任何写死旧名 `speccode-development` 的活路径引用(文档、CI、配置)MUST 更新。

#### Scenario: 三层命名统一
- **WHEN** 确认 marketplace.json name、GitHub 仓库名、plugin.json homepage/repository
- **THEN** 前两者均为 `speccode`(插件 name 仍为 `speccode`),homepage/repository 指向 `speccode` 仓库

#### Scenario: 重命名不破坏 git
- **WHEN** 仓库完成改名与扁平化
- **THEN** `git status` 与 `git log` 历史连续,git 跟踪的是文件内容而非目录名

### Requirement: 不打包本仓自用工具

插件根与仓库根合一后,打包边界 SHALL 以 `.claude-plugin/plugin.json` 声明及插件机制约定的组件目录(`skills/`、`bin/`、`hooks/`、`references/`)为准:本仓自用内容(`support/`、`speccode/` dogfood 规格文档、`docs/`、`.github/`、根 README/CHANGELOG/CONTRIBUTING/AGENTS.md/CLAUDE.md 等)SHALL NOT 被声明进插件组件,自用工具 SHALL NOT 出现在上述打包组件目录内。仓库 `.claude/` 下的任何本仓自用工具(命令、skills)SHALL NOT 进入 `skills/` 等打包目录。`.claude/settings.local.json` SHALL 只含通配 permission(`Bash(node *)` 已覆盖 `speccode.mjs` 裸调)。

#### Scenario: 自用工具不进打包组件
- **WHEN** 检查 `skills/`、`bin/`、`hooks/`、`references/` 目录
- **THEN** 不含本仓自用工具命令、skills 或 dogfood 工作流内容(`support/`、`speccode/` 均在插件组件目录之外)

#### Scenario: settings 清理绝对路径 permission
- **WHEN** 读取 `.claude/settings.local.json`
- **THEN** 不存在指向旧绝对路径的 permission 条目;保留 `Bash(node *)` 等通配条目

### Requirement: 版本发布纪律

仓库 SHALL 维护根目录 `CHANGELOG.md`(中文条目为主体,Keep a Changelog 骨架:`Added`/`Changed`/`Fixed`/`Removed` 分组、语义化版本小节、版本间比较链接);每个版本小节顶部 SHOULD 含**英文 highlights 块**(一句话摘要该版本核心变更,面向英文 README 读者),中文条目仍为主体。任何 bump 版本的提交 MUST 同步 bump 三处版本(`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`、`package.json`),并在同一提交(或同一 PR)中同步更新 `CHANGELOG.md` 对应版本小节;版本小节标题 MUST 形如 `## [<版本>] - <YYYY-MM-DD>`,日期取定稿当天(本地日期),合并或打 tag 若跨到次日 MUST NOT 为此回改;三处版本不一致或未完成 CHANGELOG 更新的 version bump MUST NOT 合入 trunk(守卫测试钉死)。CHANGELOG 的结构同样由守卫钉死:每个版本小节恰有一条指向上一个版本的比较链接引用(首个版本小节链接其发布提交,`[Unreleased]` 的引用以最新发布版本为基线);第一个不是 `[Unreleased]` 的小节 MUST 是三处 manifest 所载的版本;已发布版本小节的条目在对应 `v<版本>` tag 存在之后 MUST NOT 被改删——守卫以 tag 快照(`git show v<版本>:CHANGELOG.md`)为参照比较小节正文(标题日期与文末的链接引用不参与;0.2.3 / 0.2.4 / 0.2.5 三段在 tag 之后补过英文摘要行,只比条目;检出早于某次发版时——tag 里有比检出最新发布版本更新的版本、而检出里还没有那个版本段——不算丢失),运行环境缺少发布 tag 时守卫 MUST 变红而非跳过(最新发布版本在 tag 推送之前、以及首个版本除外),为此两个工作流(`tests` 与 `npm publish`)的 `actions/checkout` MUST 取回 tag(`fetch-tags: true` 或 `fetch-depth: 0`),一次性副本 MUST 先取回 tag。每次发版 MUST 在主干打 `v<version>` 形式的 git tag 并创建对应 GitHub Release,release notes SHOULD 摘自 `CHANGELOG.md` 该版本小节;推送 `v*` tag SHALL 触发 npm 发布 workflow(`npm publish --provenance --access public`),该作业 MUST 以 npm trusted publishing(OIDC)认证——工作流声明 `permissions` 的 `id-token: write` 与 `contents: read`,MUST NOT 使用长期访问令牌;npmjs.com 上该包的 Trusted Publisher 未配置、与本工作流文件不匹配或未允许直接发布时发布步失败,不影响 tag/Release 既有产物(修正配置后重跑失败的任务,tag 与 Release 不必重做)。GitHub Release 是给人看的发布标记,插件更新检测实际由 marketplace git 拉取 + `plugin.json` version 比对触发,Release 本身 MUST NOT 被当作更新机制的一部分。发版 chore 的任务清单里,只有「版本与 CHANGELOG 定稿」是变更内的可勾选任务;打 tag、建 GitHub Release、核实 npm 是合并后动作,MUST NOT 写成变更内的勾选项(`applying` 会把每个 `- [ ]` 当作待办)。

#### Scenario: version bump 三方同步
- **WHEN** 一个提交将 `plugin.json` 的 `version` 从 `x.y.z` 提升到新版本
- **THEN** 同一提交(或同一 PR)中 `.zcode-plugin/plugin.json` 与 `package.json` 同版本,且根 `CHANGELOG.md` 存在以 `## [<新版本>] - <YYYY-MM-DD>` 开头的小节(日期为定稿当天),条目为中文、按 Keep a Changelog 分组,顶部含英文 highlights 块

#### Scenario: 版本段标题日期取定稿当天
- **WHEN** 发版 chore 在某日(本地时间)定稿 CHANGELOG 版本段,PR 合并与 `v<version>` tag 在次日(本地时间)完成
- **THEN** 标题日期保持定稿当天,MUST NOT 为对齐 tag 或 Release 的日期而回改;守卫 MUST NOT 因标题日期与 tag 日期不同而变红

#### Scenario: 发版 chore 的任务清单形态
- **WHEN** 起草发版 chore 的 `tasks.md`
- **THEN** 「版本与 CHANGELOG 定稿」是变更内的可勾选任务;打 tag、建 GitHub Release、核实 npm 记为合并后动作,不带勾选框

#### Scenario: CHANGELOG 结构守卫
- **WHEN** 在带有全部发布 tag 的检出里运行 `tests/docs-alignment.test.mjs`,并逐个施加:某个版本的比较链接基线写错、`[Unreleased]` 的基线停留在上一版、三处 manifest 同时落后于最新的版本段、已发布版本段被删掉一条条目
- **THEN** 每一种都变红并指明版本段;只改标题日期或文末链接引用的对照不红

#### Scenario: 已发布段守卫缺 tag 时变红
- **WHEN** 在没有发布 tag 的环境(默认 `fetch-depth: 1` 且不带 `fetch-tags` 的 CI 检出、`git archive` 导出的副本)运行 `tests/docs-alignment.test.mjs`
- **THEN** 守卫对每个缺 tag 的已发布版本(最新发布版本在 tag 推送之前、以及首个版本除外)各报一条问题并提示取回 tag,而不是跳过;取回 tag 后恢复为绿;连 tag 都列不出的副本(如 `git archive` 导出、尚未 `git init`)以一条带同样补救的错误失败,不跳过

#### Scenario: 发版形态
- **WHEN** 维护者发布版本 `x.y.z`
- **THEN** 主干上存在 `vx.y.z` 标签,GitHub 上存在同名 Release(notes 与 `CHANGELOG.md` 该版本小节一致或为其摘录),且 `v*` tag 推送触发的 npm 发布 workflow 将该版本发布至 npm registry

#### Scenario: 发布以 trusted publishing 认证
- **WHEN** 检查 `.github/workflows/npm-publish.yml`
- **THEN** 它在顶层声明 `id-token: write` 与 `contents: read`,没有作业级的 `permissions` 覆盖;整个工作流不读取任何 secret,发布步不带 `NODE_AUTH_TOKEN`(守卫钉住)

#### Scenario: Release 不替代更新检测
- **WHEN** 审计插件更新机制的文档与 spec
- **THEN** 更新触发条件仅表述为「marketplace 仓库 git 拉取后 `plugin.json` version 变化」,任何文档 MUST NOT 声称 GitHub Release/tag 会触发用户侧自动更新

### Requirement: references 自包含与品牌中立

`references/` 下的辅助资源(脚本、模板、文档)SHALL 自包含:渲染产物 MUST NOT 引用第三方品牌标识(名称、logo、链接),MUST NOT 在运行时请求第三方远程资源(图片、脚本、样式);所需版本号、仓库链接等元数据 MUST 读自 `.claude-plugin/plugin.json`,MUST NOT 硬编码(读取失败时的兜底常量除外)或从不存在的路径探测;仓库链接在渲染前 MUST 通过 http/https scheme 校验,非法值 MUST 回退到兜底常量。

#### Scenario: references 无第三方品牌残留
- **WHEN** 对 `references/` 全量文本检索 `superpowers|primeradiant|github.com/obra`(大小写不敏感)
- **THEN** 无任何匹配

#### Scenario: 版本与链接读自 plugin.json
- **WHEN** 检查 `references/visual-companion-scripts/server.cjs` 的元数据读取逻辑
- **THEN** 其 manifest 路径解析为仓库根 `.claude-plugin/plugin.json`(相对脚本文件上溯两级,扁平化后深度不变),且页脚品牌条不含 `<img>` 远程图片引用

#### Scenario: visual companion 页脚渲染真实版本
- **WHEN** 启动 visual-companion server 并请求其等待页(需先带 ?key= 取 cookie、再携 cookie 请求;直接 curl ?key= 只会得到 bootstrap 跳转页)
- **THEN** 页脚含 `speccode v` + 当前 plugin.json 的 version 值(非 `unknown`),链接指向 plugin.json 的 homepage,页面 HTML 不含任何第三方远程资源 URL

#### Scenario: homepage 非 http(s) 回退
- **WHEN** plugin.json 的 `homepage` 为非 http/https scheme、非字符串或缺失
- **THEN** visual companion 页脚链接 MUST 回退到兜底默认仓库 URL,MUST NOT 渲染该非法值

### Requirement: 文档版本信息不漂移

仓库文档(根 README.md、根 README_CN.md、AGENTS.md、docs/DESIGN.md、docs/DESIGN_CN.md 等,含全部语言版本)SHALL NOT 硬编码随时间漂移的信息——插件版本号(plugin.json `version`)、测试用例数量、命令总数等;需要引用版本时 MUST 以链接指向 CHANGELOG.md 或读自 plugin.json(单一数据源),涉及数量类信息 MUST NOT 写死字面量。

#### Scenario: 根 README 两版均无硬编码版本
- **WHEN** 检索仓库根 README.md 与 README_CN.md 中的版本号字面量
- **THEN** 不存在;版本信息以链接(如指向 CHANGELOG.md)形式呈现

#### Scenario: AGENTS.md 无用例数量字面量
- **WHEN** 检索 AGENTS.md 中的测试数量字面量
- **THEN** 不存在;测试约定以命令与文件路径表达

### Requirement: 许可证文件

仓库根 SHALL 存在 `LICENSE` 文件,许可证文本 MUST 与 `.claude-plugin/plugin.json` 的 `license` 字段声明一致(当前为 MIT);根 README 的 License 节 MUST 链接该文件。

#### Scenario: LICENSE 存在且与声明一致
- **WHEN** 检查仓库根 LICENSE 文件与 plugin.json 的 `license` 字段
- **THEN** LICENSE 存在、内容为 MIT 许可证全文,plugin.json `license` 为 `MIT`

#### Scenario: 根 README 引用 LICENSE
- **WHEN** 检查根 README 的 License 节
- **THEN** 存在指向 `LICENSE` 文件的链接

### Requirement: 文档双语互链

仓库的双语文档 SHALL 通过语言切换链接与跨层引用构成无死链的互链矩阵:

- 根 `README.md`(EN)与根 `README_CN.md`(zh)SHALL 在文档前部(前 5 行内)互相提供语言切换链接;
- `docs/DESIGN.md`(EN)与 `docs/DESIGN_CN.md`(zh)SHALL 在文档前部(前 5 行内)互相提供语言切换链接;
- 根 README 对设计文档的引用 SHALL 指向对应语言版本(EN 版 → `docs/DESIGN.md`,zh 版 → `docs/DESIGN_CN.md`);
- 设计文档的门面指针 SHALL 指向对应语言的根 README(EN 版 → 根 `README.md`,zh 版 → 根 `README_CN.md`)。

#### Scenario: 根两版 toggle 互链
- **WHEN** 检查仓库根 README.md 与 README_CN.md 前 5 行
- **THEN** 两版各含指向另一语言版本的切换链接,且链接目标文件存在

#### Scenario: 设计文档两版 toggle 互链
- **WHEN** 检查 docs/DESIGN.md 与 docs/DESIGN_CN.md 前 5 行
- **THEN** 两版各含指向另一语言版本的切换链接,且链接目标文件存在

#### Scenario: 跨层引用语言对应
- **WHEN** 检查根 README 对设计文档的引用,以及设计文档对根 README 的门面指针
- **THEN** 英文版引用指向英文版、中文版引用指向中文版,无跨语言错链

### Requirement: 持续集成测试

仓库 SHALL 含 `.github/workflows/test.yml`,在 `push` 与 `pull_request` 事件触发时运行 `node --test ./tests/*.test.mjs`(glob 形式,避免 Node v24 `MODULE_NOT_FOUND`),MUST NOT 引入 lint 或 build 步骤(测试 ≠ build)。工作流里的 `actions/checkout` MUST 取回发布 tag(`fetch-tags: true` 或 `fetch-depth: 0`):`tests/docs-alignment.test.mjs` 的已发布段守卫以 tag 快照为参照,缺 tag 时变红(见「版本发布纪律」);`npm publish` 工作流在发布前运行同一套测试,其 checkout 同样取回 tag。所用 GitHub 官方 action(`actions/checkout`、`actions/setup-node`)MUST 取运行在 Node 24 运行时上的版本——Node 20 运行时的旧主版本已被 GitHub 弃用,运行时会给出弃用告警。根 README(EN/zh)badges 段 SHALL 含指向该 workflow 的 CI 状态徽章。

#### Scenario: CI workflow 存在且仅跑测试
- **WHEN** 检查 `.github/workflows/test.yml`
- **THEN** 触发为 `push` 与 `pull_request`;步骤为 `node --test ./tests/*.test.mjs`;不含 lint/build 步骤;`actions/checkout` 带 `fetch-tags: true`(或 `fetch-depth: 0`),`actions/checkout` 与 `actions/setup-node` 取主版本 5 或更新的版本(运行在 Node 24 上)

#### Scenario: 根 README 含 CI 徽章
- **WHEN** 检查根 README.md 与 README_CN.md badges 段
- **THEN** 含指向 `workflows/test.yml` 的 GitHub Actions 状态徽章

### Requirement: 社区贡献文件

仓库根 SHALL 含 `CONTRIBUTING.md`(说明 dogfood 贡献流程:exploring → creating-feature → creating-worktree → proposing → 实现(applying 或 writing-plans → executing-plans / subagent-driven-development)→ requesting-code-review → syncing → archiving → finishing-worktree → finishing-feature,以及 clone 后 `bash support/install-skills.sh` 安装开发 skill);`.github/` SHALL 含 Issue 模板(`.github/ISSUE_TEMPLATE/`)与 `pull_request_template.md`。根 README 的贡献段 SHALL 链接 `CONTRIBUTING.md`。

#### Scenario: 社区文件存在
- **WHEN** 检查仓库根与 `.github/`
- **THEN** 根含 `CONTRIBUTING.md`;`.github/` 含 Issue 模板目录与 `pull_request_template.md`

#### Scenario: 根 README 贡献段指向 CONTRIBUTING
- **WHEN** 检查根 README.md 与 README_CN.md 贡献段
- **THEN** 含指向 `CONTRIBUTING.md` 的链接

