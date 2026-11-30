# speccode-config-management Delta: feature-worktree

## MODIFIED Requirements

### Requirement: state/branches 文件隔离

每条 active 分支 MUST 有独立的 `.speccode/state/branches/<type>__<slug>.json` 文件,文件名格式 MUST 为 `<type>__<slug>`(type 与 slug 之间用双下划线 `__` 分隔;slug 内的连字符保留)。普通分支 state MUST 含 `branch`(全名)、`type`、`worktree`(worktree 绝对路径)、`merge_target`(恒写:普通分支 MUST 写 config.trunk,集成分支的子分支 MUST 写其集成分支名)、`status`、`created_at`、`initial_branch`;父实体 state MUST 含 `branch`、`kind: "integration"`、`children`(数组,条目仅 `{slug}` 纯身份登记——状态不存于父实体,唯一真源为各子分支 state)、`status`、`created_at`、`initial_branch`,MUST NOT 含 `worktree`。

#### Scenario: 并行多个分支
- **WHEN** 用户并行开发 feature/payment 与 feature/auth
- **THEN** `.speccode/state/branches/` 下 MUST 存在 `feature__payment.json` 与 `feature__auth.json` 两个独立文件

#### Scenario: 父实体不含 worktree 字段
- **WHEN** 集成分支 `feature/mkt-req` 的父实体 state 被读取
- **THEN** 该 state MUST 含 `kind: "integration"` 与 `children` 数组,MUST NOT 含 `worktree` 字段

#### Scenario: slug 含连字符不撞名
- **WHEN** 用户开发 feature/pay-ment
- **THEN** state 文件 MUST 为 `feature__pay-ment.json`,双下划线保证 type 与 slug 分隔无歧义

编号命名的分支同样按 `<type>__<slug>.json` 落文件名,slug 为分支名 `/` 之后的部分:feature 分支 `feature/<编号>-<标题>` → `feature__<编号>-<标题>.json`;子变更分支 `worktree/<父编号>-<标题>` → `worktree__<父编号>-<标题>.json`,其 state 的 `type` 字段 MUST 为 `worktree`(类型枚举在 feature 类型集合之外增加 `worktree`,仅供子变更分支使用)。

#### Scenario: 编号命名的分支落独立的 state 文件
- **WHEN** feature 分支 `feature/a1b2c3d4-checkout-flow` 及其子变更分支 `worktree/a1b2c3d4-cart` 各自登记 state
- **THEN** `.speccode/state/branches/` 下 MUST 存在 `feature__a1b2c3d4-checkout-flow.json` 与 `worktree__a1b2c3d4-cart.json`,后者 `type` 为 `worktree` 且通过写入门禁

过渡期(移除 state 之前),编号 feature 分支 MUST 同样登记父实体 state:文件 `feature__<编号>-<标题>.json`,`kind: "integration"`,`children` 登记各子变更 `{slug}`(slug 为 `<父编号>-<子标题>`),MUST NOT 含 `worktree`(其 worktree 经路径识别与分支名配对纳入管辖)。

#### Scenario: 编号 feature 的父实体 state
- **WHEN** 经 creating-feature 创建 `feature/a1b2c3d4-checkout-flow`,随后创建子变更 `worktree/a1b2c3d4-cart`
- **THEN** `feature__a1b2c3d4-checkout-flow.json` MUST 含 `kind: "integration"` 与 `children: [{slug: "a1b2c3d4-cart"}]`,且 MUST NOT 含 `worktree` 字段

### Requirement: 对账算法

每个涉及分支的命令(`/speccode:creating-worktree`、`/speccode:finishing-worktree`、`/speccode:finishing-feature`、`/speccode:status`)开头 MUST 执行「state ↔ git」对账,扫描 `git worktree list --porcelain` 与 `state/branches/*.json`,自动补齐/标记不一致项,并推进 `pr_open` 的分支。管辖识别 MUST 为路径识别:路径位于 `config.worktree_dir` 之下的 worktree 为 speccode 管辖;worktree_dir 缺失时 MUST 回退默认值 `".speccode/worktrees"`(相对路径按仓库根解析;与 `resolve-worktree-dir` 的缺省同源单常量),对账 MUST NOT 因 config 缺失而失败。分支名前缀与 ancestry 判定 MUST NOT 参与识别(v3 中 worktree↔state 为 1:1);父实体 MUST 由 state 侧识别:旧式集成分支无 worktree;编号 feature 检出在 worktree_dir 下的 worktree 里,此时该 worktree 与父实体 state 按分支名配对。

#### Scenario: worktree 在 git 中但不在 state 中
- **WHEN** git worktree list 含路径位于 worktree_dir 之下的 worktree,但 state 中无记录
- **THEN** 对账 MUST 将其计入 orphans 并提示用户处理(半截创建),MUST NOT 静默补齐

#### Scenario: worktree 在 state 中但不在 git 中
- **WHEN** state 中有非 `completed` 分支但 git worktree list 不存在对应 worktree
- **THEN** 对账 MUST 标 `orphaned`,提示用户手动处理

#### Scenario: 对账推进 pr_open 分支
- **WHEN** 对账遇到状态为 `pr_open` 的分支,且查询其 `pr_number` 得到 MERGED
- **THEN** 对账 MUST 把该分支推进为 `completed`(记 `completed_at`),清理动作由命令层执行

#### Scenario: 对账回退被关闭的 pr_open
- **WHEN** 对账遇到 `pr_open` 的分支,但其 PR 状态为 CLOSED(未合并)
- **THEN** 对账 MUST 把该分支回退为 `in_progress` 并提示用户 PR 已关闭

#### Scenario: 无 config 时对账不崩溃
- **WHEN** `.speccode/config.json` 不存在
- **THEN** 对账 MUST 以默认 `worktree_dir: ".speccode/worktrees"` 正常执行,不报错退出

#### Scenario: 编号 feature 的 worktree 不计 orphan
- **WHEN** 编号 feature 分支检出在 worktree_dir 下的 worktree 里,且 state 中有该分支的父实体条目
- **THEN** 对账 MUST NOT 把它计入 orphans

#### Scenario: merge_target 缺失计入 orphan
- **WHEN** 某分支 state 的 `merge_target` 指向的集成分支在 git 中不存在
- **THEN** 对账 MUST 将其计入 orphans 并报告

#### Scenario: 遗留旧格式 state 目录完全隐形
- **WHEN** `.speccode/state/features/`(旧格式遗留目录)存在且含 JSON 文件
- **THEN** 对账 MUST 完全忽略该目录(不扫描、不报告 orphan、不报错),输出等价于该目录不存在
