# sdd-document-lifecycle Delta: remove-state-memory

## MODIFIED Requirements

### Requirement: exploring 纯探索命令

`/speccode:exploring` SHALL 在 trunk 上运行,对需求进行学习/探索/提问澄清;MUST NOT 写任何文档文件(产出仅存在于会话上下文;结论经整理后由 `/speccode:creating-feature` 写入清单文档的概要段);会话中可用的代码智能工具(如代码图谱/索引类 MCP 或 CLI)MUST 优先用于探索代码,不可用时 MUST 回退到 Grep/Glob/Read 且 MUST NOT 报错;完成后 MUST 引导用户衔接 `/speccode:creating-feature`(手动模式询问,auto 模式自动执行),开发分支随后经 `/speccode:creating-worktree` 创建。

#### Scenario: 不生产文档
- **WHEN** 用户执行 `/speccode:exploring` 并完成探索
- **THEN** 工作区 MUST NOT 新增任何 speccode 文档文件,探索结论仅存在于会话上下文

#### Scenario: 代码智能工具优先与回退
- **WHEN** 会话中存在可用的代码智能工具(如代码图谱/索引类 MCP)
- **THEN** 探索代码时 MUST 优先使用该工具;若不可用,MUST 回退到 Grep/Glob/Read 且不报错

#### Scenario: 完成后衔接引导
- **WHEN** exploring 结束且当前非 auto 模式
- **THEN** 命令 MUST 询问用户是否执行 `/speccode:creating-feature`

#### Scenario: auto 模式自动衔接
- **WHEN** exploring 结束且当前处于 auto 模式(按 Claude Code / Codex 等工具的会话执行模式判断)
- **THEN** 命令 MUST 自动衔接执行 creating-feature;判断依据不充分时 MUST 默认询问而非自动衔接
