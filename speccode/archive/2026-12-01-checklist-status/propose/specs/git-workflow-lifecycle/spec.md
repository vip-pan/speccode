# git-workflow-lifecycle Delta: checklist-status

## MODIFIED Requirements

### Requirement: 大需求父实体与集成分支

编号命名生效后,「集成分支」就是 feature 分支本身:子变更经 `/speccode:creating-worktree` 从所属 feature 分支当前 head 切出,子变更 state 的 `merge_target` MUST 写为该 feature 分支名。**过渡期(移除 state 之前)**:`/speccode:creating-feature` MUST 为每个 feature 分支(不论编号还是旧式)登记父实体 state(`kind: "integration"`、空 `children` 清单、MUST NOT 含 `worktree` 字段;编号 feature 的 worktree 经路径识别与分支名配对纳入管辖);`creating-worktree` 创建子分支时 MUST 继续在父实体 `children` 登记 `{slug}`(纯身份,状态不存于父实体——唯一真源为各子分支 state,过渡期 finishing-feature 的 state 门禁实时派生),并 MUST 把开工状态回写进清单文档的子变更状态表(该子变更已有的 `planned` 行翻成 `in_progress` 并填上分支名,没有则新增一行;见 feature-checklist)。creating-worktree 的父实体判定 MUST 按序消歧:①当前检出的分支经 `parse-branch` 解析为 `kind:"feature"` → 它就是父实体(编号路径,命令 MUST 在该 feature worktree 内运行);②解析为 `kind:"sub"`(子变更 worktree 内)→ 报错退出并说明清单只在 feature worktree 里修改,MUST NOT 走旧式路径、MUST NOT 创建分支;③否则看 state 中 `kind: "integration"` 的父实体——0 个 → 报错并引导先执行 `/speccode:creating-feature`;恰好 1 个 → 打印检测结果并经用户确认(旧式路径);≥2 个 → 向用户提问列出父实体供选(给出选项)。子分支间的并行/串行 MUST NOT 引入依赖机制:并行兄弟从同一 head 切出,串行后序在先序合入 feature 分支后再切(切点即依赖);子变更进度板 MUST 经 `/speccode:status` 从清单文档与 trailer 派生渲染(身份来自清单「子变更状态表」,状态来自清单行与 `Speccode-Sub` trailer;过渡期的 state 行只出现在单独标注的过渡期块里),串并行由用户依进度板决策。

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

#### Scenario: 进度派生渲染
- **WHEN** `/speccode:status` 在 feature 内渲染子变更进度板
- **THEN** 各子变更的状态 MUST 实时读取 feature 分支上的清单行与 trailer;`planned` 行 = 计划未开工,已落地只认 trailer

#### Scenario: 多父实体消歧
- **WHEN** state 中存在 ≥2 个 `kind: "integration"` 父实体,用户执行 creating-worktree 且当前检出不是编号 feature
- **THEN** 命令 MUST 向用户提问列出父实体供选择(给出选项)

#### Scenario: 串行依赖由切点编码
- **WHEN** 子分支 p1 已本地 squash 合并进 feature 分支,用户随后创建 p3(依赖 p1)
- **THEN** p3 MUST 从 feature 分支当前 head 切出(含 p1 内容),系统 MUST NOT 要求任何依赖声明

### Requirement: status 状态总览命令

`/speccode:status` MUST 为只读命令,输出按当前位置自适应的派生报告,数据全部来自 git 与清单文档(清单经 `git show <分支>:speccode/features/<slug>/feature.md` 读取),MUST NOT 调用任何写 verb(过渡期保留的对账 `--advance-pr` 自愈除外),MUST NOT 改清单。位置判定只看清单(不看分支名、不读 state,编号 feature 与旧式集成分支同一规则):当前分支上带清单(`speccode/features/<slug>/feature.md`)→ feature 内;当前分支名出现在某个在飞 feature 的清单「子变更状态表」分支列 → 子变更内;其他(trunk 或无关分支)→ 总览。**子变更内** MUST 报告:自身阶段(清单行状态 + feature 分支上是否有本子变更的 `Speccode-Sub` trailer + 变更文档是否已归档 + 本子变更的待确认条目)、经 `git show` 实时读取的父清单状态表与全部待确认条目、下一步提示(`in_progress` 且变更文档未归档 → 继续文档链;已归档未落地(非 `testing` 行)→ 可选 testing,再 finishing-worktree;`testing` → 测试通过后 finishing-worktree;已落地 → `finishing-worktree --resume` 完成清理)。**feature 内** MUST 报告:清单进度(各状态的行)、清单与 trailer 的一致性(与 finishing-feature 门禁同一套判定,只报告不阻止)、全部待确认条目(标注归属)、属于本 feature 的子变更 worktree、测试分支状态(存在则列出它已包含的清单分支)、下一步提示(按顺序取第一条命中的:有待确认条目 → 先确认或驳回;下一个 `planned` 行 → creating-worktree;有未落地行 → 推进其文档链、testing、finishing-worktree——分支已不存在 = 已被丢弃 → 改行 `cancelled` + 带标签的记录,或经 creating-worktree 重开;全部 `done`/`cancelled` 且无待确认 → finishing-feature)。**总览** MUST 列出在飞的 feature:本地分支中分支上带清单的(`git for-each-ref refs/heads` 逐个 `git cat-file -e`;已归档的 feature 分支上不再有清单,自然不在列);每个 feature 一行(进度 done/总行数、待确认数、是否有 worktree 检出),其子变更 worktree 按 feature 归并缩进;测试分支一行;没有在飞的 feature → 打印「当前没有在飞的 feature」;MUST NOT 列出已归档的 feature。过渡期(state 仍在):对账的 orphans / conflicts、`lint-state` 警告、滞留记忆各一行,MUST 标注「过渡期(state 仍在)」并置于派生报告之后;lite 模式(无引擎)只给派生报告。派生报告末尾一行 config 摘要(`trunk` / `pr_tool`,lite 也打印)。

#### Scenario: 子变更 worktree 内
- **WHEN** 用户在 `worktree/a1b2c3d4-cart` 的 worktree 内执行 `/speccode:status`
- **THEN** 报告 MUST 含该子变更的阶段、feature 分支上是否已有它的 trailer、父清单的状态表与待确认条目(实时读取 feature 分支上的清单),MUST NOT 写任何文件

#### Scenario: feature 内
- **WHEN** 用户在 `feature/a1b2c3d4-checkout-flow` 的 worktree 内(或旧式集成分支的检出上)执行 `/speccode:status`
- **THEN** 报告 MUST 含清单进度、清单与 trailer 的一致性、全部待确认条目、在飞子变更的 worktree、测试分支状态与下一步提示

#### Scenario: trunk 总览
- **WHEN** 用户在 trunk 上执行 `/speccode:status`,本地有两个在飞 feature(一个编号 feature 分支、一个带清单的旧式集成分支)
- **THEN** 报告 MUST 各一行列出两个 feature 的进度、待确认数与 worktree 情况,并按 feature 归并其子变更 worktree;已归档的 feature MUST NOT 出现

#### Scenario: 没有在飞的 feature
- **WHEN** 用户在 trunk 上执行 `/speccode:status`,本地没有在飞的 feature
- **THEN** 报告 MUST 打印「当前没有在飞的 feature」

#### Scenario: 过渡期块单独标注
- **WHEN** state 仍存在(移除 state 之前的版本)且对账发现 orphan
- **THEN** 报告 MUST 在派生报告之后以「过渡期(state 仍在)」标注的一行报告它,并按 `--advance-pr` 推进 `pr_open` 分支;lite 模式下 MUST 跳过这一块


### Requirement: finish 阻塞门禁

`/speccode:finishing-feature` 开头 MUST 先跑对账,再检查清单:状态表每一行的状态 MUST ∈ {`done`, `cancelled`},且每个 `done` 行 MUST 能在 feature 分支上找到对应的落地 trailer(`Speccode-Sub: <分支名>`);清单与 trailer 不一致(清单说 `done` 而无 trailer,或有 trailer 而清单行不是 `done`)MUST 阻止并列出,提示先经 finishing-worktree `--resume` 补齐。反向检查只核对本 feature 的 trailer——编号 feature 即分支名以 `worktree/<父编号>-` 开头的,旧式集成分支即 `origin/<trunk>..HEAD` 范围内的;trunk 历史里别的 feature 的 trailer 不属于本清单,MUST NOT 据此阻止。清单为空且分支上没有本 feature 的 trailer才放行。变更记录门禁:「变更记录」段里任何 `- [ ]` 条目(有无归属标签都算)MUST 阻止并列出,提示先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头)后重跑,MUST NOT 自动改清单。升级前已落地(有 `done` 行而无 trailer)且分支与 worktree 已不存在的历史子变更:MUST 列出这些行,经用户确认后以带 trailer 的空提交补记(提交带路径限定 `-- speccode/features/<slug>`,不带入用户已暂存的其他改动)后重跑本命令,MUST NOT 自动改清单。清单机制之前创建、没有清单的旧式集成分支:只跑过渡期 state 门禁,跳过归档,进度只看按 head 查到的 PR(已合并 → 只做收尾)。过渡期 MUST 同时检查父实体 state 的 `children` 全 `completed`(两道都过才放行);对账 orphans 中若有本父实体的残留 worktree MUST 提示先清理。

#### Scenario: 存在未落地的子变更
- **WHEN** 清单状态表中某行状态为 `in_progress`
- **THEN** finishing-feature MUST 阻止并提示用户先完成该子变更(经 finishing-worktree)

#### Scenario: 清单与 trailer 不一致
- **WHEN** 清单某行为 `done`,但 feature 分支上找不到它的 `Speccode-Sub` trailer
- **THEN** finishing-feature MUST 阻止并列出该行,提示先经 finishing-worktree `--resume` 核对

#### Scenario: trunk 历史里别的 feature 的 trailer 不拦截
- **WHEN** feature 分支的祖先(来自 trunk)里有别的 feature 的 `Speccode-Sub` trailer(编号不在本 feature 的 `<父编号>` 下)
- **THEN** 门禁 MUST 忽略它们,只核对本 feature 的 trailer 与 `done` 行

#### Scenario: 升级前的 done 行没有 trailer
- **WHEN** 某行为 `done` 但没有 trailer,且该子变更的分支与 worktree 已不存在(在 trailer 机制之前落地)
- **THEN** 门禁 MUST 列出这些行,经用户确认后用带 trailer 的空提交补记(`chore: record landed sub-change (<分支名>)` + trailer,带路径限定)后重跑;MUST NOT 自动改清单

#### Scenario: 过渡期 children 未完成
- **WHEN** 父实体 children 中某子分支状态为 `in_progress` 或 `pr_open`
- **THEN** finishing-feature MUST 阻止(pr_open 附 PR 号)

#### Scenario: 对账发现残留 worktree
- **WHEN** 对账发现子 worktree 在 git 中残留
- **THEN** finishing-feature MUST 提示用户检测到残留 worktree,先清理后再执行

#### Scenario: 存在待确认条目
- **WHEN** 清单「变更记录」段里还有 `- [ ]` 条目
- **THEN** finishing-feature MUST 阻止并列出这些条目,MUST NOT 归档清单或建 PR

### Requirement: finishing-worktree 测试验证与选项菜单

`/speccode:finishing-worktree` 在执行任何合并路径前 MUST 先经确认门禁(读 feature 分支上的清单:带本子变更 slug 标签的 `- [ ]` 变更记录条目非空 → 阻止并列出,提示先确认或驳回后重跑,MUST NOT 自动改清单;无标签的待确认条目不拦,只提示数量;没有清单的旧式 feature 跳过),再 MUST 检查当前分支的变更文档(`speccode/changes/<slug>/` 或其归档 `speccode/archive/<YYYY-MM-DD>-<slug>/`):两者都缺失 MUST 警告(该分支疑似未走文档链,成果无法回溯)并经用户确认才继续,警告不硬阻断。随后 MUST 在子变更 worktree 内运行全量测试,测试失败 MUST 停止且不呈现合并选项。合并路径 MUST 按目标路由:目标是 feature 分支(过渡期即 state 的 `merge_target` 为非 trunk 分支)时 MUST 走本地 squash 路径,MUST NOT 呈现 PR 菜单;目标为 trunk 时菜单 MUST 恰好为三项:「PR + 等待合并」「PR + 不等待」「保留 worktree」,且 MUST 在推送与建 PR 之前呈现(「保留 worktree」= 不推送、不建 PR)。丢弃路径 MUST NOT 出现在菜单中,仅当用户显式要求丢弃时进入,且 MUST 先展示分支名、完整 commit 列表与 worktree 路径,再要求用户逐字输入 `discard` 确认。本地 squash 路径在合并完成后 MUST 对合并结果复跑全量测试,失败 MUST 停止(此时未推送,现场可恢复)。`--resume` MUST 不依赖任何挂起状态字段:命令 MUST 每次从 git 与清单推导进度(见「落地检测与无状态续跑」),再从第一个未完成的步骤继续。

#### Scenario: 变更文档缺失警告
- **WHEN** finishing-worktree 检测到当前分支的变更文档与归档都不存在
- **THEN** MUST 警告并询问用户是否继续合并,用户确认才继续;MUST NOT 静默合并

#### Scenario: 测试失败即停
- **WHEN** 全量测试存在失败
- **THEN** 命令 MUST 展示失败并停止,不呈现合并选项

#### Scenario: trunk 目标菜单三项
- **WHEN** 目标为 trunk 且测试通过
- **THEN** 菜单 MUST 恰好含「PR + 等待合并」「PR + 不等待」「保留 worktree」三个选项,MUST NOT 含「本地 squash」

#### Scenario: feature 目标自动路由
- **WHEN** 目标为 feature 分支且测试通过
- **THEN** 命令 MUST 直接执行本地 squash 合并到该 feature 分支并复测,MUST NOT 询问 PR 模式;过渡期合并完成后本分支 state MUST 置 `completed`(父实体 children 仅身份登记,MUST NOT 被写)

#### Scenario: 丢弃需逐字确认
- **WHEN** 用户显式要求丢弃该 worktree 成果
- **THEN** 命令 MUST 展示分支名、commit 列表与 worktree 路径,且仅在用户逐字输入 `discard` 后才执行删除

#### Scenario: 本地合并后复测
- **WHEN** 本地 squash 合并提交完成
- **THEN** 命令 MUST 对合并后的 feature 分支复跑全量测试;失败 MUST 停止并保留 worktree 与分支现场

#### Scenario: 保留后状态不变
- **WHEN** 用户选择「保留 worktree」
- **THEN** 清单行 MUST 保持 `testing`(不翻回、不翻 `done`),`/speccode:status` 的派生报告照常展示该行与下一步;该分支的 state(过渡期)MUST 保持原状态(不新增状态值)

#### Scenario: 本子变更有待确认条目即停
- **WHEN** 清单「变更记录」段里有带本子变更 slug 标签的 `- [ ]` 条目
- **THEN** finishing-worktree MUST 在落地前阻止并列出该条目,MUST NOT 呈现合并选项或创建落地提交
