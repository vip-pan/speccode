# sdd-document-lifecycle Delta: feature-worktree

## MODIFIED Requirements

### Requirement: speccode 文档目录布局

目标项目的 speccode 文档 SHALL 组织为:`speccode/features/<slug>/feature.md`(feature 清单文档,随 feature 分支 tracked)、`speccode/changes/<slug>/{propose,brainstorm,plan}/`(活跃变更)、`speccode/spec/`(syncing 合并后的主规格)、`speccode/archive/<YYYY-MM-DD>-<slug>/`(归档)。变更文档的 `<slug>` MUST 等于其所在分支名的 slug 段(编号命名下:feature 分支为 `<编号>-<标题>`,子变更分支为 `<父编号>-<子标题>`);清单文档的 `<slug>` MUST 等于 feature 分支的 slug 段。

#### Scenario: 三类目录各司其职
- **WHEN** 一个需求经历 proposing、syncing、archiving 全流程
- **THEN** 文档 MUST 依次出现在 `speccode/changes/<slug>/propose/`、`speccode/spec/`、`speccode/archive/<YYYY-MM-DD>-<slug>/`

#### Scenario: slug 与 feature 分支一致
- **WHEN** feature 分支为 `feature/payment-api`
- **THEN** 文档目录 MUST 为 `speccode/changes/payment-api/`(slug 段 `payment-api`)

#### Scenario: 同 feature 多轮开发重建 changes 目录
- **WHEN** 同一 feature 的第一轮变更已 archiving(目录已移走),第二轮 proposing 启动
- **THEN** MUST 重新创建 `speccode/changes/<slug>/`,与前一轮归档目录 `speccode/archive/<date>-<slug>/` 不冲突

#### Scenario: 编号 feature 与子变更的文档目录
- **WHEN** feature 分支为 `feature/a1b2c3d4-checkout-flow`,其子变更分支为 `worktree/a1b2c3d4-cart`
- **THEN** 清单文档 MUST 为 `speccode/features/a1b2c3d4-checkout-flow/feature.md`,子变更文档目录 MUST 为 `speccode/changes/a1b2c3d4-cart/`

### Requirement: exploring 纯探索命令

`/speccode:exploring` SHALL 在 trunk 上运行,对需求进行学习/探索/提问澄清;MUST NOT 写任何文档文件或 memory(产出仅存在于会话上下文;结论经整理后由 `/speccode:creating-feature` 写入清单文档的概要段);会话中可用的代码智能工具(如代码图谱/索引类 MCP 或 CLI)MUST 优先用于探索代码,不可用时 MUST 回退到 Grep/Glob/Read 且 MUST NOT 报错;完成后 MUST 引导用户衔接 `/speccode:creating-feature`(手动模式询问,auto 模式自动执行),开发分支随后经 `/speccode:creating-worktree` 创建。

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
