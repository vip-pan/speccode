# Delta: git-workflow-lifecycle

## MODIFIED Requirements

### Requirement: status 状态总览命令

`/speccode:status` MUST 为只读命令,输出按当前位置自适应的派生报告,数据全部来自 git 与清单文档(清单经 `git show <分支>:speccode/features/<slug>/feature.md` 读取),MUST NOT 调用任何写 verb,MUST NOT 改清单;lite 模式(无引擎)下本命令照常运行——派生报告是纯 git 与清单。位置判定与 feature 发现只看清单(不看分支名、不读 state,编号 feature 与旧式集成分支同一规则):本地分支上带清单(`speccode/features/<slug>/feature.md`)的是候选,候选里出现在任一候选清单「子变更状态表」分支列的是子变更而不是 feature(单子变更沿用父标题,其分支在同一路径下带着父清单的副本),其余是在飞 feature;当前分支出现在某个在飞 feature 的清单分支列 → 子变更内;否则当前分支上带清单 → feature 内;其他(trunk 或无关分支)→ 总览。**子变更内** MUST 报告:自身阶段(清单行状态 + feature 分支上是否有本子变更的 `Speccode-Sub` trailer + 变更文档是否已归档 + 本子变更的待确认条目)、经 `git show` 实时读取的父清单状态表与全部待确认条目、下一步提示(`in_progress` 且变更文档未归档 → 继续文档链;已归档未落地(非 `testing` 行)→ 可选 testing,再 finishing-worktree;`testing` → 测试通过后 finishing-worktree;已落地 → `finishing-worktree --resume` 完成清理)。**feature 内** MUST 报告:清单进度(各状态的行)、清单与 trailer 的一致性(与 finishing-feature 门禁同一套判定,只报告不阻止)、全部待确认条目(标注归属)、属于本 feature 的子变更 worktree、测试分支状态(存在则列出它已包含的清单分支)、下一步提示(按顺序取第一条命中的:有待确认条目 → 先确认或驳回;下一个 `planned` 行 → creating-worktree;有未落地行 → 推进其文档链、testing、finishing-worktree——分支已不存在 = 已被丢弃 → 改行 `cancelled` + 带标签的记录,或经 creating-worktree 重开;全部 `done`/`cancelled` 且无待确认 → finishing-feature)。**总览** MUST 列出在飞的 feature(按上述发现规则:本地分支上带清单、且不出现在任何清单分支列的;已归档的 feature 分支上不再有清单,自然不在列);每个 feature 一行(进度 done/总行数、待确认数、是否有 worktree 检出),其子变更 worktree 按 feature 归并缩进;测试分支一行;worktree_dir 下不属于任何在飞 feature(分支名不在任何在飞 feature 的清单分支列里、也不是在飞 feature 自己的检出)且不是 `<worktree_dir>/test/` 的 worktree MUST 单独一行提示「未登记的 worktree」——这是半截创建的发现路径,编排命令的入口不再对账;没有在飞的 feature → 打印「当前没有在飞的 feature」;MUST NOT 列出已归档的 feature。**跨仓只读汇总(可选参数)**:当用户显式传入 `--repos <path1> <path2> ...` 与/或 `--id <8-hex>`(或以自然语言给出多仓路径与 8 位编号)时,命令 SHALL 进入无状态只读跨仓汇总模式(同样支持 lite 模式):MUST NOT 读写任何全局注册表或持久化路径列表,MUST NOT 扫描未显式传入的目录,MUST NOT 要求各仓库分支 `<title>` 一致;对每个显式仓库路径复用同一套只读 git 与清单派生规则按 8 位 `<id>` 过滤汇总(仅传 `--repos` 未传 `--id` 时,若当前位于编号检出则默认取当前 8 位 `<id>`,否则按 `feature-id` 分组列出在飞 feature;仅传 `--id` 未传 `--repos` 时过滤当前仓库并提示可附加 `--repos`);单个路径不可访问或非 git 仓库 MUST 仅在该行标异常且不阻断其余仓库;某仓已无该 `<id>` 在飞分支但默认分支上存在 `speccode/archive/*-<id>-*-feature/feature.md` 时 SHALL 标为「已归档 / 已交付」(不改变归档目录结构);汇总表 MUST 呈现各仓进度、待确认(标出来自兄弟仓条目)、跨仓依赖、测试分支与下一步,并在底部汇总总进度、已满足 `finishing-feature` 门禁的仓库及清单「关联仓库」里记录的上线顺序提示。派生报告末尾一行 config 摘要(`trunk` / `pr_tool`,lite 也打印)。

#### Scenario: 子变更 worktree 内
- **WHEN** 用户在 `worktree/a1b2c3d4-cart` 的 worktree 内执行 `/speccode:status`
- **THEN** 报告 MUST 含该子变更的阶段、feature 分支上是否已有它的 trailer、父清单的状态表与待确认条目(实时读取 feature 分支上的清单),MUST NOT 写任何文件

#### Scenario: 单子变更的 worktree 内
- **WHEN** 用户在 `worktree/a1b2c3d4-checkout-flow` 的 worktree 内执行 `/speccode:status`(单子变更沿用父标题 `checkout-flow`,该分支在 `speccode/features/a1b2c3d4-checkout-flow/feature.md` 带着父清单的副本)
- **THEN** MUST 判为**子变更内**(清单分支列收录先于清单路径判定);trunk 总览 MUST 只列 `feature/a1b2c3d4-checkout-flow` 一个在飞 feature,MUST NOT 把该子变更分支列为第二个 feature

#### Scenario: feature 内
- **WHEN** 用户在 `feature/a1b2c3d4-checkout-flow` 的 worktree 内(或旧式集成分支的检出上)执行 `/speccode:status`
- **THEN** 报告 MUST 含清单进度、清单与 trailer 的一致性、全部待确认条目、在飞子变更的 worktree、测试分支状态与下一步提示

#### Scenario: 半截创建的 worktree 被列出
- **WHEN** `creating-feature` 或 `creating-worktree` 建好 worktree 后失败,该 worktree 的分支不在任何清单分支列里、也不是带清单的 feature 分支
- **THEN** `status` 总览 MUST 单独一行提示「未登记的 worktree」;测试 worktree 与在飞 feature 自己的 worktree MUST NOT 被列出

#### Scenario: trunk 总览
- **WHEN** 用户在 trunk 上执行 `/speccode:status`,本地有两个在飞 feature(一个编号 feature 分支、一个带清单的旧式集成分支)
- **THEN** 报告 MUST 各一行列出两个 feature 的进度、待确认数与 worktree 情况,并按 feature 归并其子变更 worktree;已归档的 feature MUST NOT 出现

#### Scenario: 没有在飞的 feature
- **WHEN** 用户在 trunk 上执行 `/speccode:status`,本地没有在飞的 feature
- **THEN** 报告 MUST 打印「当前没有在飞的 feature」

#### Scenario: 跨仓按 feature-id 只读汇总
- **WHEN** 用户执行 `/speccode:status --id a1b2c3d4 --repos /path/repo-a /path/repo-b /path/repo-c`,其中 repo-a 含不同标题的在飞 feature `feature/a1b2c3d4-order-api`,repo-b 已合并归档 `speccode/archive/2026-12-15-a1b2c3d4-sdk-v2-feature/feature.md`,repo-c 路径不存在
- **THEN** 报告 MUST 只读输出跨仓汇总表:repo-a 显示在飞进度/待确认/跨仓依赖,repo-b 显示「已归档 / 已交付」,repo-c 显示路径异常且不中断前两仓;MUST NOT 读写任何全局注册表
