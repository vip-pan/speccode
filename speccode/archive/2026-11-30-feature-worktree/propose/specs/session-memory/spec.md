# session-memory Delta: feature-worktree

## MODIFIED Requirements

### Requirement: 命令读写时机

以下命令 MUST 在入口读取本分支 memory 恢复上下文、在出口写入经用户确认的决策/进度摘要:proposing、brainstorming、writing-plans、applying、executing-plans、subagent-driven-development、finishing-worktree、finishing-feature、archiving。探索结论不再写入 `_exploring/<topic>` 记忆,改由清单文档的概要段承载(见 feature-checklist);`creating-feature` MUST NOT 承接记忆。`rename-memory` 原子迁移 MUST 只保留在 `creating-worktree` 的旧式父实体路径(改造前创建的旧式集成分支):slug=topic 命中即迁,未命中走「无命中」分支;分支名未直给时 MUST 向用户询问(给出选项与推荐项),MUST NOT 经 `list-memory` 列 topic 供选——exploring 已不再写 topic 记忆;编号父实体路径下 MUST NOT 执行承接;`_exploring.md` 的 merge+clear 承接方式 MUST 废除。syncing MUST 入口读。status SHOULD 只读不写;reset 不写 memory 内容,但 MUST 在无 active 分支前提下询问用户是否整体清理 `.speccode/memory/` 目录(按目录粒度,不按分支粒度)。exploring 出口:MUST NOT 写 memory(结论随 creating-feature 写入清单概要段)。

#### Scenario: 入口读恢复上下文
- **WHEN** 用户在新会话中对既有分支执行 proposing
- **THEN** 命令 MUST 先 read-memory 并将 memory 内容作为既有上下文参考

#### Scenario: applying 入口读出口写
- **WHEN** applying 开始或结束
- **THEN** MUST 入口 read-memory 恢复上下文、出口 append 决策/进度摘要(实现进度、勾选完成情况、回写记录)

#### Scenario: creating-worktree 经 rename 承接
- **WHEN** creating-worktree 在旧式父实体路径下以直给分支名 `feature/payment-rework` 执行,且 `_exploring/payment-rework` 存在记忆文件
- **THEN** 命令 MUST 经 rename-memory 将其承接为该分支的记忆文件,MUST NOT 将其他 topic 的内容迁入骨架;编号父实体路径下 MUST NOT 执行承接

#### Scenario: creating-feature 不承接记忆
- **WHEN** 经 creating-feature 创建 feature 分支,且主仓存在 `_exploring/<topic>` 记忆文件
- **THEN** 命令 MUST NOT 调用 rename-memory,也 MUST NOT 写分支记忆;探索结论 MUST 写入清单文档的概要段

#### Scenario: 旧式路径无命中时骨架填无
- **WHEN** creating-worktree 在旧式父实体路径下执行时不存在与 slug 同名的 topic 键
- **THEN** memory 骨架的 exploring 结论段 MUST 填「无」,MUST NOT 扫描或迁移任何其他 topic 文件

#### Scenario: exploring 出口不写记忆
- **WHEN** exploring 结束并完成形态确认
- **THEN** 命令 MUST NOT 调用 write-memory 或 list-memory;结论只留在会话上下文

#### Scenario: reset 按目录粒度清理
- **WHEN** 用户执行 reset 且无 active 分支
- **THEN** 命令 MUST 询问是否整体清理 `.speccode/memory/`(以及 `.speccode/sdd/`),按目录整体处理,不提供按分支挑选

### Requirement: 记忆事务化承接

记忆进入分支 SHALL 是创建事务的一部分,**先建后移**:命令层 MUST NOT 在 worktree/feature 尚未创建时预先移动记忆。

- `creating-worktree`(仅旧式父实体路径;编号父实体路径不移动记忆):worktree add → write state → **move 记忆**(`rename-memory --branch _exploring/<topic> --to <branch>`)。move 失败的最坏结果是 topic 记忆原地保留于主仓(续探无损),MUST NOT 回滚已创建的 worktree;move 的两种先在状态(源不存在 / 目标已存在)MUST 分别走「骨架 replace『无』」「报告跳过、骨架增量维护」既有语义,事务化不改变它们的分支契约(用户拒绝承接一态已随 topic 列表选择的取消而不再出现)。
- `creating-feature`:不移动任何记忆(编号命名下 slug ≠ topic,承接永远命不中);创建事务为 worktree add → 提交清单文档 → write 父实体 state。
- 用户在形态确认时拒绝建 worktree/feature:主干 git 零痕迹,结论留在会话上下文;旧式父实体路径下既有的 topic 记忆 MUST 原地保留于主仓(续探无损)。

#### Scenario: 旧式路径 worktree 承接事务序
- **WHEN** 旧式父实体路径下 `_exploring/<topic>` 存在记忆,用户确认建 worktree
- **THEN** 命令先完成 worktree add 与 state 登记,再执行 rename-memory;成功后主仓无该 topic 文件、新 worktree 的 memory 目录有 `<type>__<slug>.md`

#### Scenario: 拒建不留痕迹
- **WHEN** 用户在形态确认选择不建 feature
- **THEN** 主干 git 与 `.speccode/memory/` MUST 零新增;结论留在会话上下文供续探

#### Scenario: feature 创建不产生主记忆
- **WHEN** 经 creating-feature 创建 feature
- **THEN** MUST NOT 产生父主记忆;改造前既有的旧式父实体主记忆仍由 finishing-feature purge
