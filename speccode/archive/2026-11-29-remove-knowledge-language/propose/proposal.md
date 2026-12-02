---
tier: 2
---

# Proposal: remove-knowledge-language

## Why

知识集与 `config.language` 是 speccode 里两块与 SDD 主线无关的能力。知识库要求项目额外维护一套 tracked 知识层(蒸馏、手写、索引、消费追踪、专用维护分支),10 个认知型命令每次入口都要读它;`config.language` 把工件语言绑在一台机器的未入库配置上,团队级约定反而无法随仓库共享。git-native-flow 重构的方向是 speccode 只做 SDD,知识与记忆交给专门组件(本机为 hindsight),语言约定放 AGENTS.md / CLAUDE.md 或在会话中声明。本子变更先把这两块整体移除,让后续子变更改到的 skill 更小、合并冲突更少。

## What Changes

- **BREAKING** 删除知识集能力:删 `lib/knowledge.mjs`、`tests/knowledge.test.mjs` 与 `distilling-knowledge` / `recording-knowledge` 两个 skill;删 verb 与同名 MCP tool `read-knowledge` / `read-consumed-archives` / `write-consumed-archives` / `write-knowledge`;`CONTRACT_VERSION` 由 1 递增为 2。
- **BREAKING** 删除 10 个 skill 的「知识库入口」段(exploring / proposing / brainstorming / writing-plans / applying / executing-plans / subagent-driven-development / systematic-debugging / requesting-code-review / receiving-code-review);携带 lite 锚点段的 22 个 skill 里,2 个知识 skill 随目录消失;其余 20 个的锚点段去掉 `read-knowledge` 降级行与「蒸馏」措辞,并保持逐字一致。lite 守卫的调用判定(`tests/lite.test.mjs` 的 `ENGINE_CALL`)扩展到围栏代码块里的命令行形态——`receiving-code-review` 的内联调用在被删的段里,删后只剩 bash 围栏里的 `speccode run-hook --cwd .`,旧判定认不出来,会把它误判成零调用 skill。
- **BREAKING** 删除 `config.language`:删 `validateLanguage`、`write-config` 的语言校验与 `validateConfigShape` 的 `language` 检查;删 8 个产工件 skill 的「语言守护」段(applying / archiving / brainstorming / finishing-feature / finishing-worktree / proposing / syncing / writing-plans);init 不再询问工作语言,reset 不再逐字段询问它。残留的 `language` 键按未知键容忍与忽略。
- **工件语言的新归属**:项目指令文件(AGENTS.md / CLAUDE.md)的约定 > 会话中的声明 > 交互语言;命令不再就语言提问。
- **退役 knowledge-set 主规格**:7 条 requirement 全部 REMOVED;syncing 清空主规格后删除空壳目录。
- **本仓知识迁移**(用户已选):6 个 knowledge 文件原样写入 hindsight 留档;`pitfalls.md` 里的 macOS realpath 踩坑补进 AGENTS.md 测试约定;删除 `speccode/knowledge/`。
- **本仓自用文档对齐**:AGENTS.md(lib 模块 16 → 15、命令 24 → 22)、`support/speccode-workflow/SKILL.md`(删「知识集维护」节)、CHANGELOG `[Unreleased]` 补 BREAKING 条目。
- **补 `documentation-facade` delta**(终审发现):主规格把 `language` 列为 config 的可选字段,补 MODIFIED 把它移入历史已删除字段。
- **不在本子变更**:README / DESIGN(中英)与 demo 的对应改动归 `lite-engine-docs`;`_knowledge` 保留记忆键随 memory 整体退役,归 `remove-state-memory`。

## Capabilities

- knowledge-set(REMOVED:整份主规格退役)
- speccode-config-management(MODIFIED:config.json 字段集、写 verb stdin 契约、state/config 形状契约与校验;REMOVED:language 字段校验与登记)
- sdd-document-lifecycle(REMOVED:工件语言与语言守护;ADDED:工件语言)
- lite-degradation(MODIFIED:引擎可用性锚点段、编排命令的 lite 拒绝)
- session-memory(MODIFIED:memory 文件位置与命名)
- git-workflow-lifecycle(MODIFIED:命令清单)
- plugin-packaging(MODIFIED:命令命名空间;skill frontmatter 契约——description 纪律条款去掉「提醒经 init 重置 config.language」)
- documentation-facade(MODIFIED:四文件文档架构分工——`language` 移入历史已删除字段)

## Impact

- 引擎:`lib/knowledge.mjs`(删)、`lib/verbs.mjs`、`lib/mcp.mjs`、`lib/contract.mjs`、`lib/config.mjs`。
- 测试:`tests/knowledge.test.mjs`(删)、`tests/cli.test.mjs`、`tests/config.test.mjs`、`tests/verbs.test.mjs`、`tests/lite.test.mjs`(token 清单、新增 skill 正文守卫、调用判定扩展到围栏形态);`tests/cli.test.mjs` 的 SKILL.md 数量阈值改为 22。
- skill:删 2 个;改锚点段 20 个、删知识库入口 10 个、删语言守护 8 个;init、reset 各一处。
- 规格与文档:8 份 delta;AGENTS.md、`support/speccode-workflow/SKILL.md`、CHANGELOG。测试侧在终审修复里把尾部缺值 flag 的守卫用例改挂到活 verb,并给 `ENGINE_CALL` 补了表驱动单测。
- 升级路径:依赖知识 verb / tool 的调用方改读 `speccode/archive/` 与 spec 主规格,或接入外部记忆组件;依赖 `config.language` 的项目把工件语言约定写进 AGENTS.md / CLAUDE.md。
