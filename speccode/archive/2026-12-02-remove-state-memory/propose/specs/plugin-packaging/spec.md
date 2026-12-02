# plugin-packaging Delta: remove-state-memory

## MODIFIED Requirements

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
- **THEN** 这些手写路径解析到的目录与 `speccode resolve-speccode-dir --cwd .` 返回的 `speccodeDir` 相同(均为 `<repoRoot>/.speccode`),不会因裸调方式改变基准

#### Scenario: 不出现已删除机制的用例
- **WHEN** 检查本 requirement 的正文与 Scenario
- **THEN** MUST NOT 以已删除的历史机制(如 display-reset-to-trunk 命令、`untracked_permanent` 字段或 `.speccode/backup/` 目录)作为用例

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
