# git-workflow-lifecycle Delta: feature-worktree

## MODIFIED Requirements

### Requirement: 命令清单

speccode SHALL 暴露以下 22 个 slash 命令:`init`、`exploring`、`creating-feature`、`creating-worktree`、`proposing`、`brainstorming`、`writing-plans`、`applying`、`executing-plans`、`subagent-driven-development`、`dispatching-parallel-agents`、`test-driven-development`、`systematic-debugging`、`requesting-code-review`、`receiving-code-review`、`verification-before-completion`、`syncing`、`archiving`、`finishing-worktree`、`finishing-feature`、`status`、`reset`。`creating-feature` SHALL 为所有工作类型(需求、修复、重构、chore)的入口命令(创建 feature worktree 与清单文档),普通需求与大需求都经 `creating-feature` → `creating-worktree` 进入流程;`finishing-feature` SHALL 为 feature 的终局命令(收尾命令改造之前仍按既有大需求口径执行,见「大需求父实体与集成分支」);`applying` SHALL 为 Tier 1(极小型)变更的手动执行入口,准入契约见 development-flow-tiering。

#### Scenario: 命令全部可用
- **WHEN** speccode 已正确初始化(`.speccode/config.json` 存在)
- **THEN** 用户 MUST 能通过 `/speccode:<name>` 形式调用上述全部 22 个命令

#### Scenario: 旧命令不复存在
- **WHEN** 检查命令清单
- **THEN** `start`、`develop-start`、`develop-complete`、`finish`、`display-merge-trunk`、`display-rebase-trunk`、`display-reset-to-trunk` MUST NOT 出现在可用命令中

#### Scenario: 普通需求也经入口命令
- **WHEN** 用户开始一个可独立交付的普通需求
- **THEN** 流程 MUST 经 `creating-feature`(建 feature worktree 与清单)再到 `creating-worktree`,MUST NOT 从 trunk 直接切出开发分支

#### Scenario: 知识命令不再存在
- **WHEN** 检查命令清单
- **THEN** `distilling-knowledge`、`recording-knowledge` MUST NOT 出现在可用命令中

### Requirement: 功能分支命名规则

speccode 创建的分支 MUST 采用编号命名(规则以 branch-naming 为准):`/speccode:creating-feature` 创建 feature 分支 `<type>/<编号>-<标题>`(`type` MUST ∈ `{feature, bugfix, refactor, chore}`;`<编号>` 经 `new-branch-id` 生成;`<标题>` 只含 `[a-z0-9-]` 且首尾为字母或数字),`/speccode:creating-worktree` 创建子变更分支 `worktree/<父编号>-<标题>`。两个命令 MUST 在创建前用 `parse-branch` 校验拼出的分支名(`kind` MUST 分别为 `feature` 与 `sub`),非法则拒绝创建并转述引擎给出的 error,MUST NOT 静默改写用户给的标题。type 与标题的确定 MUST 按以下顺序:命令参数直给(合法则直接采用)→ 向用户询问(给出选项与推荐项);推断结果 MUST NOT 静默生效。`slug=topic` 约定与 `_exploring` 记忆查找 MUST NOT 再参与分支名的确定。不带编号的 `<type>/<slug>` 是旧式命名:只有当父实体本身是改造前创建的旧式集成分支(state 中 `kind:"integration"`,且分支名经 `parse-branch` 解析为 `kind:"legacy"`)时,`creating-worktree` 才 MUST 照旧为它切出 `<type>/<slug>` 子分支;除此之外命令 MUST NOT 创建旧式名字的分支。

#### Scenario: 创建编号 feature 分支
- **WHEN** 用户经 creating-feature 创建类型为 feature、标题为 `checkout-flow` 的需求,`new-branch-id` 返回 `a1b2c3d4`
- **THEN** 分支名 MUST 为 `feature/a1b2c3d4-checkout-flow`,经 `parse-branch` 解析的 `kind` MUST 为 `feature`

#### Scenario: 非法标题被拒绝
- **WHEN** 用户提供的标题含大写字母、下划线、空格或非 ASCII 字符
- **THEN** 命令 MUST 拒绝创建,转述引擎给出的 error,并请用户换一个合法标题

#### Scenario: 旧式父实体仍切出旧式子分支
- **WHEN** state 中存在旧式父实体 `feature/git-native-flow`(分支名解析为 `kind:"legacy"`),用户在该父实体下经 creating-worktree 创建 slug 为 `landing` 的子变更
- **THEN** 子分支名 MUST 为 `feature/landing`(与改造前一致),MUST NOT 被改成编号命名

#### Scenario: 无信号时直接询问
- **WHEN** 命令参数未直给 type 或标题
- **THEN** 命令 MUST 直接向用户询问(给出选项与推荐项),不扫描 `speccode/changes/`,不查找 `_exploring` 记忆

### Requirement: 分支拓扑双层结构

speccode SHALL 管理以 worktree 为单位的双层分支拓扑:trunk 主干(主干名经 `default-branch` 运行时探测,`speccode/` 文档在其上保持 tracked)、feature 分支(每个需求一个,MUST 经 `git worktree add` 创建于 worktree_dir 之下,分支名 `<type>/<编号>-<标题>`;feature worktree 内只维护清单文档 `speccode/features/<编号>-<标题>/feature.md`,MUST NOT 在其上直接实现)与子变更分支(从所属 feature 分支当前 head 切出,同样创建于 worktree_dir 之下,分支名 `worktree/<父编号>-<标题>`;全部实现发生在子变更分支)。creating-feature MUST NOT 改变任何既有检出的 HEAD,主仓检出的 HEAD SHOULD 停留在 trunk。改造前创建的旧式集成分支(检出在主仓、无 worktree、state 中 `kind:"integration"`)SHALL 作为过渡形态被容忍直至其收尾,其子分支仍按旧规则创建。MUST NOT 存在 display 层分支与 `<branch>-complete` 临时分支。

#### Scenario: 普通需求也是一个 feature worktree
- **WHEN** 用户对一个可独立交付的普通需求执行 creating-feature 与 creating-worktree
- **THEN** MUST 存在一个 feature worktree(只含清单文档)与一个子变更 worktree(标题与父需求相同);主仓检出的 HEAD MUST NOT 被改变

#### Scenario: 大需求一个 feature 多个子变更
- **WHEN** 大需求经 creating-feature 创建 feature 分支 `feature/a1b2c3d4-checkout-flow`
- **THEN** 各子变更 MUST 从该 feature 分支当前 head 切出为 `worktree/a1b2c3d4-<标题>`,MUST NOT 另建集成分支

#### Scenario: 旧式集成分支被容忍
- **WHEN** state 中存在改造前创建的旧式父实体(检出在主仓)
- **THEN** 其既有流程 MUST 继续可用直至 finishing-feature 收尾;命令 MUST NOT 为新需求创建这种形态

#### Scenario: 无 display 与 -complete 分支
- **WHEN** 检查 speccode 全流程创建的分支
- **THEN** MUST NOT 出现 display 分支或任何 `<branch>-complete` 分支

### Requirement: 大需求父实体与集成分支

编号命名生效后,「集成分支」就是 feature 分支本身:子变更经 `/speccode:creating-worktree` 从所属 feature 分支当前 head 切出,子变更 state 的 `merge_target` MUST 写为该 feature 分支名。**过渡期(移除 state 之前)**:`/speccode:creating-feature` MUST 为每个 feature 分支(不论编号还是旧式)登记父实体 state(`kind: "integration"`、空 `children` 清单、MUST NOT 含 `worktree` 字段;编号 feature 的 worktree 经路径识别与分支名配对纳入管辖);`creating-worktree` 创建子分支时 MUST 继续在父实体 `children` 登记 `{slug}`(纯身份,状态不存于父实体——唯一真源为各子分支 state,渲染与门禁实时派生),并 MUST 把开工状态回写进清单文档的子变更状态表(该子变更已有的 `planned` 行翻成 `in_progress` 并填上分支名,没有则新增一行;见 feature-checklist)。creating-worktree 的父实体判定 MUST 按序消歧:①当前检出的分支经 `parse-branch` 解析为 `kind:"feature"` → 它就是父实体(编号路径,命令 MUST 在该 feature worktree 内运行);②解析为 `kind:"sub"`(子变更 worktree 内)→ 报错退出并说明清单只在 feature worktree 里修改,MUST NOT 走旧式路径、MUST NOT 创建分支;③否则看 state 中 `kind: "integration"` 的父实体——0 个 → 报错并引导先执行 `/speccode:creating-feature`;恰好 1 个 → 打印检测结果并经用户确认(旧式路径);≥2 个 → 向用户提问列出父实体供选(给出选项)。子分支间的并行/串行 MUST NOT 引入依赖机制:并行兄弟从同一 head 切出,串行后序在先序合入 feature 分支后再切(切点即依赖);父实体 children 状态板 MUST 经 `/speccode:status` 聚合渲染(身份来自 children、状态派生自子 state),串并行由用户依状态板决策。

#### Scenario: 创建编号 feature 的父实体
- **WHEN** 用户经 creating-feature 创建 `feature/a1b2c3d4-checkout-flow`
- **THEN** feature worktree MUST 位于 worktree_dir 之下,父实体 state MUST 含 `kind: "integration"` 与空 `children` 清单,且 MUST NOT 含 `worktree` 字段

#### Scenario: 子分支登记与路由
- **WHEN** 用户在 feature worktree(`feature/a1b2c3d4-checkout-flow`)内经 creating-worktree 创建标题为 `cart` 的子变更
- **THEN** 子分支 MUST 为 `worktree/a1b2c3d4-cart`、从 feature 分支当前 head 切出;其 state 的 `merge_target` MUST 为 `feature/a1b2c3d4-checkout-flow`、`type` MUST 为 `worktree`;父实体 `children` MUST 新增 `{slug: "a1b2c3d4-cart"}`(不存状态);清单状态表里该子变更的 `planned` 行 MUST 翻成 `in_progress` 并填上分支名(没有对应 `planned` 行时新增一行)

#### Scenario: 旧式父实体走旧路径
- **WHEN** state 中恰有一个旧式父实体 `feature/git-native-flow`,用户在主仓检出内执行 creating-worktree
- **THEN** 命令 MUST 打印检测结果并经用户确认后,从该集成分支当前 head 切出 `<type>/<slug>` 子分支并登记 `children`(与改造前一致)

#### Scenario: 无父实体时引导入口命令
- **WHEN** state 中没有任何 `kind: "integration"` 父实体,当前检出也不是编号 feature,用户执行 creating-worktree
- **THEN** 命令 MUST 报错并引导先执行 `/speccode:creating-feature`,MUST NOT 从 trunk 直接切出

#### Scenario: 在子变更 worktree 内运行即报错
- **WHEN** 当前检出的分支是 `worktree/a1b2c3d4-cart`(解析为 `kind:"sub"`),state 中恰有一个旧式父实体
- **THEN** 命令 MUST 报错并说明应到 feature worktree 内运行,MUST NOT 提议从旧式父实体切出分支

#### Scenario: 状态派生渲染
- **WHEN** `/speccode:status` 渲染父实体 children 状态板
- **THEN** 各子分支的 status MUST 实时读取对应子分支 state 聚合;children 登记了 slug 但无对应子 state 时 MUST 渲染为 `pending`(计划未开工)

#### Scenario: 多父实体消歧
- **WHEN** state 中存在 ≥2 个 `kind: "integration"` 父实体,用户执行 creating-worktree 且当前检出不是编号 feature
- **THEN** 命令 MUST 向用户提问列出父实体供选择(给出选项)

#### Scenario: 串行依赖由切点编码
- **WHEN** 子分支 p1 已本地 squash 合并进 feature 分支,用户随后创建 p3(依赖 p1)
- **THEN** p3 MUST 从 feature 分支当前 head 切出(含 p1 内容),系统 MUST NOT 要求任何依赖声明

### Requirement: 对账 orphan 判定

对账算法(reconcile)SHALL 以路径识别管辖对象:`git worktree list` 中路径位于 `config.worktree_dir` 之下的 worktree 为 speccode 管辖,分支名形态 MUST NOT 参与识别;父实体 MUST 由 state 侧识别:旧式集成分支无 worktree;编号 feature 检出在 worktree_dir 下的 worktree 里,此时该 worktree 与父实体 state 按分支名配对。orphan 判定 MUST 覆盖:①state 登记的非 `completed` 分支在 git 中缺失(worktree 或分支消失);②worktree_dir 下存在任何 state 未登记的 worktree;③state 的 `merge_target` 指向的分支不存在。status 为 `completed` 的条目 MUST NOT 计为 orphan——合并完成后 git 侧被清理是设计的正常终态,state 保留 completed 记录供进度核算,直至 finishing-feature 删除父实体 state。

#### Scenario: 未完成且 git 缺失计 orphan
- **WHEN** state 登记某分支为 `in_progress`,而其 worktree 与分支在 git 中均已不存在
- **THEN** 对账 MUST 把该分支计入 orphans

#### Scenario: completed 且 git 已清理不计 orphan
- **WHEN** state 登记某分支为 `completed`,且其 git 侧 worktree 与分支已被 finishing-worktree 清理
- **THEN** 对账 MUST NOT 把该分支计入 orphans

#### Scenario: 未登记的目录内 worktree 计 orphan
- **WHEN** `git worktree list` 中某 worktree 路径位于 worktree_dir 之下,但任何 state 均未登记
- **THEN** 对账 MUST 把该 worktree 计入 orphans(半截创建的发现能力)

#### Scenario: 编号 feature 的 worktree 不计 orphan
- **WHEN** 编号 feature 分支检出在 worktree_dir 下的 worktree 里,且 state 中有该分支的父实体条目
- **THEN** 对账 MUST NOT 把它计入 orphans

#### Scenario: merge_target 分支缺失计 orphan
- **WHEN** 某分支 state 的 `merge_target` 指向的集成分支在 git 中不存在
- **THEN** 对账 MUST 把该分支计入 orphans 并报告

### Requirement: exploring 前置校验与形态确认

`/speccode:exploring` MUST 声明在 trunk 分支执行:HEAD 非 trunk 时 MUST 打印警告并提示切回,警告 MUST NOT 硬阻断(用户可能有意在分支上查看)。执行开始前 MUST 先 `fetch & pull` 保证 trunk 不落后远端;fetch 失败(如离线)MUST 仅警告不阻断。探索出口 MUST 做需求形态确认:agent 从探索内容找信号——决定性信号为「要么整体上线要么全不上线」的交付约束,反例信号为各部分可独立上线——形成建议:单普通需求(一个 feature、一个子变更)/ 多个独立普通需求(每个一个 feature)/ 大需求(一个 feature、多个子变更);建议 MUST 经用户确认,MUST NOT 静默生效。三种形态 MUST 一律引导 `/speccode:creating-feature`(所有需求都建 feature worktree 与清单文档)。确认后的探索结论(目标、动机、范围、不做、建议的子变更拆分)MUST 在会话内整理成清单概要段的素材交给 creating-feature,MUST NOT 再写入 `_exploring/<topic>` 记忆。

#### Scenario: 非 trunk 警告不阻断
- **WHEN** 用户在非 trunk 分支上执行 exploring
- **THEN** 命令 MUST 打印警告提示切回 trunk,并继续探索流程

#### Scenario: fetch 失败不阻断
- **WHEN** 执行 `fetch & pull` 时网络不可达
- **THEN** 命令 MUST 打印警告并继续,MUST NOT 报错退出

#### Scenario: 三种形态都建 feature
- **WHEN** 探索结束,agent 依交付约束信号判定为单普通需求 / 多个独立普通需求 / 大需求并经用户确认
- **THEN** 命令 MUST 引导 `/speccode:creating-feature`(多个独立需求逐个创建);MUST NOT 引导用户跳过 creating-feature 直接创建开发分支,也 MUST NOT 另建集成分支

#### Scenario: 结论交给清单而不是记忆
- **WHEN** 形态确认完成
- **THEN** exploring MUST NOT 写 `_exploring/<topic>` 记忆;整理好的结论 MUST 随后由 creating-feature 写入清单文档的概要段
