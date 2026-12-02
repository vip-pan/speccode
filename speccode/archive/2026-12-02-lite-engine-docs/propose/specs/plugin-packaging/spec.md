# plugin-packaging Delta: lite-engine-docs

## MODIFIED Requirements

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


### Requirement: 社区贡献文件

仓库根 SHALL 含 `CONTRIBUTING.md`(说明 dogfood 贡献流程:exploring → creating-feature → creating-worktree → proposing → 实现(applying 或 writing-plans → executing-plans / subagent-driven-development)→ requesting-code-review → syncing → archiving → finishing-worktree → finishing-feature,以及 clone 后 `bash support/install-skills.sh` 安装开发 skill);`.github/` SHALL 含 Issue 模板(`.github/ISSUE_TEMPLATE/`)与 `pull_request_template.md`。根 README 的贡献段 SHALL 链接 `CONTRIBUTING.md`。

#### Scenario: 社区文件存在
- **WHEN** 检查仓库根与 `.github/`
- **THEN** 根含 `CONTRIBUTING.md`;`.github/` 含 Issue 模板目录与 `pull_request_template.md`

#### Scenario: 根 README 贡献段指向 CONTRIBUTING
- **WHEN** 检查根 README.md 与 README_CN.md 贡献段
- **THEN** 含指向 `CONTRIBUTING.md` 的链接


### Requirement: 命令正文手写路径与引擎一致

命令正文里手写的 `.speccode/` 相对路径(`reset` 询问清理的 `.speccode/sdd/`、`.speccode/brainstorm/` 与遗留的 `.speccode/state/`、`.speccode/memory/` 等)SHALL 以 `--cwd` 指向的项目根为基准,与引擎 `speccodeDirOf(cwd)` 解析的目录一致。这保证裸调方案下命令正文的手写路径与引擎写入路径落在同一 `.speccode/` 目录。

#### Scenario: 手写路径与引擎写入路径一致
- **WHEN** 命令正文引用 `.speccode/sdd/`、`.speccode/brainstorm/`、遗留的 `.speccode/state/`(reset 清理询问、SDD 工作区),且 `--cwd .` 指向目标项目根
- **THEN** 这些手写路径解析到的目录与引擎 `speccodeDirOf(cwd)` 解析的目录相同(均为 `<主仓根>/.speccode`,`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`),不会因裸调方式改变基准

#### Scenario: 不出现已删除机制的用例
- **WHEN** 检查本 requirement 的正文与 Scenario
- **THEN** MUST NOT 以已删除的历史机制(如 display-reset-to-trunk 命令、`untracked_permanent` 字段或 `.speccode/backup/` 目录)作为用例
