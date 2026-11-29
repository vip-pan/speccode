# session-memory Delta: remove-knowledge-language

## MODIFIED Requirements

### Requirement: memory 文件位置与命名

记忆归属 SHALL 由**分支键驱动**:保留键(`_knowledge`、`_exploring/<topic>`)的记忆文件恒为**主仓** `.speccode/memory/<key>.md`;`<type>/<slug>` 分支的记忆文件 SHALL 落在**该分支 state 登记的 worktree 根**下 `.speccode/memory/<type>__<slug>.md`(state 无 worktree 登记时——父实体 `kind:"integration"`、已完成分支、异常缺登记——落主仓同规则路径)。两个位置的 memory 目录均 MUST 保持 untracked 且由引擎写入内容为 `*` 的自忽略 `.gitignore`(幂等,不碰用户 `.gitignore`);文件名 MUST 复用 `<type>__<slug>` 双下划线规则与 `branchToStateName` 编码。分期需求的各期探索 SHALL 使用共同 topic 前缀约定(如 `<主题>-p1`、`<主题>-p2`);跨期进度与设计结论 MUST 以 state、git history 与 spec 主规格为真源,MUST NOT 记入 memory。

**定位声明**:memory 是「本轮工作笔记」——生命周期与开发 worktree 同步,随创建事务承接、随收尾清理;**同一 feature 的多个 worktree 不再共享记忆**(跨轮/跨 worktree 的持久知识归 `speccode/archive/` 与 spec 主规格)。

#### Scenario: 分支记忆落其 worktree
- **WHEN** state 登记 `feature/payment-api` 的 worktree 为 `<wt>`,在任意 cwd 对 `feature/payment-api` 执行 write-memory
- **THEN** 记忆文件 MUST 落在 `<wt>/.speccode/memory/feature__payment-api.md`(非主仓),目录自带自忽略 `.gitignore`

#### Scenario: 保留键恒主仓
- **WHEN** 对 `_knowledge` 或 `_exploring/<topic>` 执行 read/write-memory
- **THEN** 路径 MUST 为主仓 `.speccode/memory/` 下对应文件,与任何 worktree 登记无关

#### Scenario: 无 worktree 登记回退主仓
- **WHEN** 对父实体(集成分支)或 state 缺登记的分支执行 write-memory
- **THEN** 记忆文件 MUST 落主仓 `.speccode/memory/`,行为可用不报错

#### Scenario: memory 不被 git 跟踪
- **WHEN** 在有分支记忆的 worktree 内执行 `git status`
- **THEN** memory 目录不出现在输出中(自忽略生效)
