## Purpose

speccode 的端到端 git 工作流:双层分支拓扑(每个需求一个 feature worktree,实现全部在从它切出的 `worktree/<父编号>-<标题>` 子变更分支,改造前的旧式集成分支过渡容忍),全部 `/speccode:*` slash 命令的行为契约,阻塞等 PR 合并、子变更的本地 squash 落点路由、状态报告、功能分支命名规则与 worktree 路径识别。

## Requirements

### Requirement: 命令清单

speccode SHALL 暴露以下 23 个 slash 命令:`init`、`exploring`、`creating-feature`、`creating-worktree`、`proposing`、`brainstorming`、`writing-plans`、`applying`、`executing-plans`、`subagent-driven-development`、`dispatching-parallel-agents`、`test-driven-development`、`systematic-debugging`、`requesting-code-review`、`receiving-code-review`、`verification-before-completion`、`syncing`、`archiving`、`testing`、`finishing-worktree`、`finishing-feature`、`status`、`reset`。`creating-feature` SHALL 为所有工作类型(需求、修复、重构、chore)的入口命令(创建 feature worktree 与清单文档),普通需求与大需求都经 `creating-feature` → `creating-worktree` 进入流程;`testing` SHALL 为 archiving 与 finishing-worktree 之间的可选命令(测试分支循环,见 test-branch-loop);`finishing-feature` SHALL 为 feature 的终局命令;`applying` SHALL 为 Tier 1(极小型)变更的手动执行入口,准入契约见 development-flow-tiering。

#### Scenario: 命令全部可用
- **WHEN** speccode 已正确初始化(`.speccode/config.json` 存在)
- **THEN** 用户 MUST 能通过 `/speccode:<name>` 形式调用上述全部 23 个命令

#### Scenario: 旧命令不复存在
- **WHEN** 检查命令清单
- **THEN** `start`、`develop-start`、`develop-complete`、`finish`、`display-merge-trunk`、`display-rebase-trunk`、`display-reset-to-trunk` MUST NOT 出现在可用命令中

#### Scenario: 普通需求也经入口命令
- **WHEN** 用户开始一个可独立交付的普通需求
- **THEN** 流程 MUST 经 `creating-feature`(建 feature worktree 与清单)再到 `creating-worktree`,MUST NOT 从 trunk 直接切出开发分支

#### Scenario: 知识命令不再存在
- **WHEN** 检查命令清单
- **THEN** `distilling-knowledge`、`recording-knowledge` MUST NOT 出现在可用命令中

### Requirement: 阻塞等 PR 合并

`/speccode:finishing-feature` 在创建 PR/MR 后 MUST 支持阻塞等待合并,默认超时 30 分钟。轮询 MUST 以引擎 `query-pr` 单次查询 verb 为基础在命令层实现(每 30 秒一次),引擎 MUST NOT 提供阻塞式等待 verb。`query-pr` 状态含 CONFLICTING,冲突 MUST 立即报错而非等到超时。PR 合并动作完成(MERGED)后,命令 MUST 以「主仓检出在 trunk 并 `fetch & pull` 最新代码」标志本轮合并收尾;编号 feature 的 worktree 不占主仓 HEAD,所以 MUST NOT 执行 `git checkout`(旧式集成分支检出在主仓时仍需切回 trunk)。超时后 MUST NOT 写任何挂起字段,改为提示 `--resume` 无状态续跑(见「finishing-feature 单 PR 流程」)。`--resume` MUST 在同步 base 与建 PR 之前先按 head 查 PR(`query-pr --number <feature 分支>`):MERGED → 收尾;仍开 → 跳过同步 base / 建 PR / 钩子,直接从轮询继续(轮询同样按 head 查);CLOSED/CONFLICTING → 同首次运行报错退出;查不到(UNKNOWN 或查询失败)→ 提示用户给出 PR 号或确认已合并,MUST NOT 重复建 PR。`/speccode:finishing-worktree` MUST NOT 建 PR:子变更只本地 squash 进 feature 分支,经 feature 的 PR 上 trunk(见「finishing-worktree 落地门禁与路由」)。

#### Scenario: PR 正常合并
- **WHEN** 用户选择「PR + 等待合并」模式且 PR 状态变为 MERGED
- **THEN** 命令 MUST 继续执行后续清理、收尾钩子与收尾报告

#### Scenario: PR 超时未合并
- **WHEN** 用户选择「PR + 等待合并」模式且 30 分钟内未合并
- **THEN** 命令 MUST 中止,保留 PR 链接,并提示用户稍后执行 `/speccode:<cmd> --resume`

#### Scenario: 续跑不重复建 PR
- **WHEN** 上一次等待超时后用户执行 `finishing-feature --resume`,PR 仍开
- **THEN** 命令 MUST 先按 head 查到该 PR 并直接从轮询继续,MUST NOT 重复同步 base 或再建一个 PR

#### Scenario: PR 被关闭或冲突
- **WHEN** PR 状态为 CLOSED 或 CONFLICTING
- **THEN** 命令 MUST 立即报错退出,不执行后续清理

#### Scenario: 合并后切换目标分支
- **WHEN** PR 合并(MERGED)完成且清理结束
- **THEN** 命令 MUST 让主仓检出停在 trunk 并 `fetch & pull`(旧式集成分支检出在主仓时切回 trunk),失败时 MUST 仅警告不阻断

#### Scenario: 子变更不建 PR
- **WHEN** `/speccode:finishing-worktree` 完成一个子变更(编号或旧式)
- **THEN** 命令 MUST 只做本地 squash、复测与清单回写,MUST NOT 推送、MUST NOT 建 PR、MUST NOT 轮询

### Requirement: finish 阻塞门禁

`/speccode:finishing-feature` 开头 MUST 检查清单:状态表每一行的状态 MUST ∈ {`done`, `cancelled`},且每个 `done` 行 MUST 能在 feature 分支上找到对应的落地 trailer(`Speccode-Sub: <分支名>`);清单与 trailer 不一致(清单说 `done` 而无 trailer,或有 trailer 而清单行不是 `done`)MUST 阻止并列出,提示先经 finishing-worktree `--resume` 补齐。反向检查只核对本 feature 的 trailer——编号 feature 即分支名以 `worktree/<父编号>-` 开头的,旧式集成分支即 `origin/<trunk>..HEAD` 范围内的;trunk 历史里别的 feature 的 trailer 不属于本清单,MUST NOT 据此阻止。清单为空且分支上没有本 feature 的 trailer才放行。变更记录门禁:「变更记录」段里任何 `- [ ]` 条目(有无归属标签都算)MUST 阻止并列出,提示先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头)后重跑,MUST NOT 自动改清单。升级前已落地(有 `done` 行而无 trailer)且分支与 worktree 已不存在的历史子变更:MUST 列出这些行,经用户确认后以带 trailer 的空提交补记(提交带路径限定 `-- speccode/features/<slug>`,不带入用户已暂存的其他改动)后重跑本命令,MUST NOT 自动改清单。清单机制之前创建、没有清单的旧式集成分支:跳过本门禁,跳过归档,进度只看按 head 查到的 PR(已合并 → 只做收尾)。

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

#### Scenario: 存在待确认条目
- **WHEN** 清单「变更记录」段里还有 `- [ ]` 条目
- **THEN** finishing-feature MUST 阻止并列出这些条目,MUST NOT 归档清单或建 PR

### Requirement: 状态报告输出

`/speccode:finishing-worktree` 每次执行后 MUST 打印所属 feature 的进度报告,无论是否全部完成:feature 进度 = 清单里 `done` 行数 / 总行数,并列出每个子变更的状态(身份与状态都来自清单「子变更状态表」与 trailer)。

#### Scenario: 部分完成
- **WHEN** feature 清单下 3 个子变更落地了 1 个
- **THEN** 报告 MUST 形如 `feature/mkt-req 1/3 done`,并列出每个子变更的状态

#### Scenario: 全部完成时仍打印
- **WHEN** 清单里所有子变更都已 `done` / `cancelled`
- **THEN** 命令 MUST 打印报告,并建议用户执行 `/speccode:finishing-feature`

### Requirement: 功能分支命名规则

speccode 创建的分支 MUST 采用编号命名(规则以 branch-naming 为准):`/speccode:creating-feature` 创建 feature 分支 `<type>/<编号>-<标题>`(`type` MUST ∈ `{feature, bugfix, refactor, chore}`;`<编号>` 经 `new-branch-id` 生成,多仓同一需求场景下 SHALL 支持经 `--id <8位小写十六进制>` 传入已有编号并交由 `new-branch-id --cwd . --id <id>` 做格式与本仓唯一性校验;`<标题>` 只含 `[a-z0-9-]` 且首尾为字母或数字),`/speccode:creating-worktree` 创建子变更分支 `worktree/<父编号>-<标题>`。两个命令 MUST 在创建前用 `parse-branch` 校验拼出的分支名(`kind` MUST 分别为 `feature` 与 `sub`),非法则拒绝创建并转述引擎给出的 error,MUST NOT 静默改写用户给的标题或静默替换非法/冲突的显式编号。type 与标题的确定 MUST 按以下顺序:命令参数直给(合法则直接采用)→ 向用户询问(给出选项与推荐项);推断结果 MUST NOT 静默生效。`creating-feature` 参数直给已有编号时直接传给 `new-branch-id --id`;未给时可在询问环节提供可选复用项,默认自动生成新编号。创建完成后 `creating-feature` SHALL 在输出中显式打印 `Feature-ID: <编号>` 与可直接复制到兄弟仓库的接力命令提示。`slug=topic` 约定与 `_exploring` 记忆查找 MUST NOT 再参与分支名的确定。不带编号的 `<type>/<slug>` 是旧式命名:只有当父 feature 本身是改造前创建的旧式集成分支(检出在主仓、带清单,且分支名经 `parse-branch` 解析为 `kind:"legacy"`)时,`creating-worktree` 才 MUST 照旧为它切出 `<type>/<slug>` 子分支;除此之外命令 MUST NOT 创建旧式名字的分支。

#### Scenario: 创建编号 feature 分支
- **WHEN** 用户经 creating-feature 创建类型为 feature、标题为 `checkout-flow` 的需求,`new-branch-id` 返回 `a1b2c3d4`
- **THEN** 分支名 MUST 为 `feature/a1b2c3d4-checkout-flow`,经 `parse-branch` 解析的 `kind` MUST 为 `feature`

#### Scenario: 非法标题被拒绝
- **WHEN** 用户提供的标题含大写字母、下划线、空格或非 ASCII 字符
- **THEN** 命令 MUST 拒绝创建,转述引擎给出的 error,并请用户换一个合法标题

#### Scenario: 旧式父实体仍切出旧式子分支
- **WHEN** 主仓检出在带清单的旧式集成分支 `feature/git-native-flow` 上(分支名解析为 `kind:"legacy"`),用户在该分支下经 creating-worktree 创建 slug 为 `landing` 的子变更
- **THEN** 子分支名 MUST 为 `feature/landing`(与改造前一致),MUST NOT 被改成编号命名

#### Scenario: 无信号时直接询问
- **WHEN** 命令参数未直给 type 或标题
- **THEN** 命令 MUST 直接向用户询问(给出选项与推荐项),不扫描 `speccode/changes/`

#### Scenario: 多仓复用已有编号创建 feature
- **WHEN** 用户在兄弟仓执行 `/speccode:creating-feature feature checkout-ui --id a1b2c3d4`,且 `a1b2c3d4` 未在当前仓库被占用
- **THEN** 命令 MUST 调用 `speccode new-branch-id --cwd . --id a1b2c3d4`,创建 `feature/a1b2c3d4-checkout-ui`,并在输出中打印 `Feature-ID: a1b2c3d4` 与接力提示

#### Scenario: 多仓复用编号冲突时拒绝创建
- **WHEN** 用户在兄弟仓传入 `--id a1b2c3d4`,但 `new-branch-id --cwd . --id a1b2c3d4` 返回 `{ok:false, error}`
- **THEN** 命令 MUST 原样转述引擎 error 并退出,MUST NOT 静默改用随机编号创建分支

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

### Requirement: 分支拓扑双层结构

speccode SHALL 管理以 worktree 为单位的双层分支拓扑:trunk 主干(主干名经 `default-branch` 运行时探测,`speccode/` 文档在其上保持 tracked)、feature 分支(每个需求一个,MUST 经 `git worktree add` 创建于 worktree_dir 之下,分支名 `<type>/<编号>-<标题>`;feature worktree 内只维护清单文档 `speccode/features/<编号>-<标题>/feature.md`,MUST NOT 在其上直接实现)与子变更分支(从所属 feature 分支当前 head 切出,同样创建于 worktree_dir 之下,分支名 `worktree/<父编号>-<标题>`;全部实现发生在子变更分支)。creating-feature MUST NOT 改变任何既有检出的 HEAD,主仓检出的 HEAD SHOULD 停留在 trunk。改造前创建的旧式集成分支(检出在主仓、无 worktree、带清单)SHALL 作为过渡形态被容忍直至其收尾,其子分支仍按旧规则创建。MUST NOT 存在 display 层分支与 `<branch>-complete` 临时分支。

#### Scenario: 普通需求也是一个 feature worktree
- **WHEN** 用户对一个可独立交付的普通需求执行 creating-feature 与 creating-worktree
- **THEN** MUST 存在一个 feature worktree(只含清单文档)与一个子变更 worktree(标题与父需求相同);主仓检出的 HEAD MUST NOT 被改变

#### Scenario: 大需求一个 feature 多个子变更
- **WHEN** 大需求经 creating-feature 创建 feature 分支 `feature/a1b2c3d4-checkout-flow`
- **THEN** 各子变更 MUST 从该 feature 分支当前 head 切出为 `worktree/a1b2c3d4-<标题>`,MUST NOT 另建集成分支

#### Scenario: 旧式集成分支被容忍
- **WHEN** 主仓检出在改造前创建的旧式集成分支上(带清单)
- **THEN** 其既有流程 MUST 继续可用直至 finishing-feature 收尾;命令 MUST NOT 为新需求创建这种形态

#### Scenario: 无 display 与 -complete 分支
- **WHEN** 检查 speccode 全流程创建的分支
- **THEN** MUST NOT 出现 display 分支或任何 `<branch>-complete` 分支

### Requirement: 大需求父实体与集成分支

编号命名生效后,「集成分支」就是 feature 分支本身:子变更经 `/speccode:creating-worktree` 从所属 feature 分支当前 head 切出;feature 的身份 = 带清单的分支(编号 feature 分支,或检出在主仓的旧式集成分支),没有任何注册表。`creating-worktree` 创建子分支时 MUST 把开工状态回写进清单文档的子变更状态表(该子变更已有的 `planned` 行翻成 `in_progress` 并填上分支名,没有则新增一行;见 feature-checklist)。若本子变更在清单状态表里的「依赖」列包含带 `:` 的跨仓依赖(`<repo>:<sub-slug>`),`creating-worktree` SHALL 在创建前向用户提示该跨仓依赖并提醒确认对应仓库的子变更或契约已就绪(只读提示,MUST NOT 访问或探测外部仓库目录)。creating-worktree 的父实体判定 MUST 按序消歧:①当前检出的分支经 `parse-branch` 解析为 `kind:"feature"` → 它就是父实体(编号路径,命令 MUST 在该 feature worktree 内运行);②解析为 `kind:"sub"`(子变更 worktree 内)→ 报错退出并说明清单只在 feature worktree 里修改,MUST NOT 走旧式路径、MUST NOT 创建分支;③否则主仓检出的当前分支带清单且经 `parse-branch` 解析为 `kind:"legacy"` → 它就是旧式父 feature(清单回写经 `git -C <主仓根>` 提交在主仓检出的父 feature 分支上;MUST NOT 自行 `checkout`);不满足 → 报错并引导先执行 `/speccode:creating-feature`。子分支间的并行/串行 MUST NOT 引入依赖机制:并行兄弟从同一 head 切出,串行后序在先序合入 feature 分支后再切(切点即依赖);子变更进度板 MUST 经 `/speccode:status` 从清单文档与 trailer 派生渲染(身份来自清单「子变更状态表」,状态来自清单行与 `Speccode-Sub` trailer,串并行由用户依进度板决策。

#### Scenario: 创建编号 feature
- **WHEN** 用户经 creating-feature 创建 `feature/a1b2c3d4-checkout-flow`
- **THEN** feature worktree MUST 位于 worktree_dir 之下并带清单文档 `speccode/features/<slug>/feature.md`(feature 的身份只由它表达)

#### Scenario: 子分支创建与路由
- **WHEN** 用户在 feature worktree(`feature/a1b2c3d4-checkout-flow`)内经 creating-worktree 创建标题为 `cart` 的子变更
- **THEN** 子分支 MUST 为 `worktree/a1b2c3d4-cart`、从 feature 分支当前 head 切出;其所属 feature 由分支名里的父编号表达;清单状态表里该子变更的 `planned` 行 MUST 翻成 `in_progress` 并填上分支名(没有对应 `planned` 行时新增一行)

#### Scenario: 旧式父实体走旧路径
- **WHEN** 主仓检出在带清单的旧式集成分支 `feature/git-native-flow` 上,用户在主仓检出内执行 creating-worktree
- **THEN** 命令 MUST 打印检测结果并经用户确认后,从该集成分支当前 head 切出 `<type>/<slug>` 子分支并翻转清单行(没有任何注册表)

#### Scenario: 无父实体时引导入口命令
- **WHEN** 主仓检出的当前分支不带清单(或不是旧式集成分支),当前检出也不是编号 feature,用户执行 creating-worktree
- **THEN** 命令 MUST 报错并引导先执行 `/speccode:creating-feature`,MUST NOT 从 trunk 直接切出

#### Scenario: 在子变更 worktree 内运行即报错
- **WHEN** 当前检出的分支是 `worktree/a1b2c3d4-cart`(解析为 `kind:"sub"`),主仓检出在带清单的旧式集成分支上
- **THEN** 命令 MUST 报错并说明应到 feature worktree 内运行,MUST NOT 提议从旧式父实体切出分支

#### Scenario: 进度派生渲染
- **WHEN** `/speccode:status` 在 feature 内渲染子变更进度板
- **THEN** 各子变更的状态 MUST 实时读取 feature 分支上的清单行与 trailer;`planned` 行 = 计划未开工,已落地只认 trailer

#### Scenario: 串行依赖由切点编码
- **WHEN** 子分支 p1 已本地 squash 合并进 feature 分支,用户随后创建 p3(依赖 p1)
- **THEN** p3 MUST 从 feature 分支当前 head 切出(含 p1 内容),系统 MUST NOT 要求任何依赖声明

#### Scenario: 子变更含跨仓依赖时提醒确认
- **WHEN** 清单里子变更 `a1b2c3d4-store` 的「依赖」列为 `order-service:a1b2c3d4-api`,用户经 `creating-worktree` 创建该子变更
- **THEN** 命令 MUST 在切出前提醒用户确认 `order-service:a1b2c3d4-api`(或其接口契约)已就绪,且 MUST NOT 访问外部仓库目录

### Requirement: finishing-feature 单 PR 流程

`/speccode:finishing-feature` MUST 先推导进度(归档目录与 PR 状态),未归档时经 finish 阻塞门禁,随后归档清单(`git mv speccode/features/<slug> speccode/archive/<YYYY-MM-DD>-<slug>-feature`,目标已存在则把内容放进去不报错;提交 `docs(speccode): archive feature <slug>`),再创建并阻塞等待唯一 PR(feature 分支→trunk);合并后 MUST 清理 feature worktree 与本地分支(远端分支保留作历史;旧式集成分支检出在主仓时 MUST 先切回 trunk 再删本地分支)、触发 onFeatureFinished,主仓检出的 HEAD MUST 已在 trunk(本命令 MUST NOT 改变任何既有检出的 HEAD;不在 trunk 时只 `fetch`、跳过 `pull`),只需 `fetch & pull`;全程 MUST NOT 创建 `-complete` 分支、MUST NOT 执行任何文档剥离操作。PR 菜单 MUST 恰好为三项:「PR + 等待合并」「PR + 不等待」「保留 worktree」,且 MUST 在推送与建 PR 之前呈现(「保留 worktree」= 不推送、不建 PR)。对于编号 feature,建 PR 时 PR 正文 SHALL 包含 `Feature-ID: <父编号>`,以便在代码托管平台按编号全局检索同一需求的跨仓 PR;若归档清单「概要」的「关联仓库」非空(且非「无」),建 PR 时正文 SHALL 一并附上该关联仓库信息,且在首次呈现三项 PR 菜单前 SHALL 提醒用户本需求涉及多仓协同(建议先选「PR + 不等待」对齐各仓 PR,再按清单约定的顺序合并,合并后逐仓重跑 `--resume` 收尾),该提醒只提示不阻断。`--resume` MUST 不依赖挂起状态字段:重跑时按 head 分支名查询 PR——已合并 → 只做收尾;仍开 → 跳过门禁与归档,直接重新进入等待;被关闭或冲突 → 报错退出;查不到 → 提示用户给出 PR 号或确认已合并后继续,确认尚未建 PR → 回到「单 PR 流程」开头重新呈现菜单(选等待/不等待才执行推送与建 PR)。编号 feature 的 worktree 有未提交改动 MUST 报告并停止;旧式集成分支(检出即用户的主仓,常带无关的未提交改动)仅在 `speccode/features/<slug>/` 下有未提交改动时停止。清单归档之后、PR 合并之前,命令 SHALL 提供「PR 阶段的修正」路径,由用户发起(CI 变红、评审要求修改、与 trunk 冲突),命令 MUST NOT 自行进入。小修正 MUST 同时满足三条:修的是已交付内容自身的缺陷或只是与 trunk 同步;不新增行为、能力、命令、verb 或 tool,不改契约版本,不扩大归档提案的范围;改动范围一个提交信息说得清。任一条不满足 → 命令 MUST 停下并说明超出在哪,请用户决定走哪条出路(先合并再另开 feature,或撤销归档后按正常子变更流程处理——后者是用户的手工路径:关闭 PR、把归档目录移回 `speccode/features/<slug>`、新增子变更、重跑本命令;命令 MUST NOT 在修正路径里代做),MUST NOT 在本 PR 里修。修正 MUST 以追加提交落到 feature 分支:MUST NOT 改写已推送的历史(rebase / force-push),MUST NOT 带 `Speccode-Sub` trailer;与 trunk 同步 MUST 用合并,且 MUST 在发起前查 `git config --get pull.twohead`:配置为 `octopus` 时 MUST 直接以点名策略的形式发起第一次同步(`git -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`,显式 `--no-autostash` 以免用户配置的 autostash 挪走未提交的改动,只对这一条命令生效,MUST NOT 改用户的配置;octopus 不做文件级合并,trunk 与 feature 分支改到同一个文件时 `pull` 直接退出,而被拒的 octopus 合并在 `submodule.recurse=true` 时会静默还原子模块工作区的未提交改动(未设置该配置时留下脏条目 ` M sub`),故 MUST NOT 先裸 pull 再重跑),之后按同一套判断处理;配置不是 `octopus` 时 MUST 用不带点名的同一条命令(`pull --no-rebase --no-autostash origin <default-branch>`)。该 `pull` 以非零退出而 `MERGE_HEAD` 不在(这次 pull 没有正常结束;检出未必原样,以 `git status --porcelain` 为准)时命令 MUST NOT 当作已同步继续:MUST 原样报告最后一次 `pull` 的输出与 `git status --porcelain` 并停下,请用户处理,合并停下时(`MERGE_HEAD` 还在——出现冲突,或合并是用 `--no-commit` 做的)MUST 不带路径限定地结束合并(git 在合并期间拒绝路径限定提交;MUST NOT 带 `-a`,索引核对在提交之前),MUST NOT 把无关文件加进合并提交——合并结果即合并停下那一刻索引与 HEAD 不同的路径:ort 策略(默认)在合并停下时写下 `AUTO_MERGE`,`git diff --name-only --no-renames HEAD AUTO_MERGE` 列出的路径加上未合并的路径(`git diff --name-only --diff-filter=U`)与那一刻的索引清单(`git diff --cached --name-only --no-renames`)逐项相同(重命名、目录搬动与带冲突标记的文件都在其中;`--no-renames` 让改名的旧、新路径都列出;「trunk 删除、feature 修改」这类冲突的文件与 HEAD 相同、不在 `AUTO_MERGE` 里),两者不一致或 `AUTO_MERGE` 读不到(非 ort 策略,或它是此前一次被拒的合并留下的)时用那一刻取的索引清单;提交前与 `git diff --cached --name-only --no-renames` 比对,多出来的只应是修正涉及的路径(解决冲突时有意新增的路径也算),少了的只应是解决冲突时有意处理的路径,MUST NOT 对合并结果里的路径 `restore --staged`(会悄悄退回 trunk 的改动);索引里进了无关文件 MUST 先 `git restore --staged` 移出,再结束合并或再 abort,MUST NOT 用 `merge --abort` 清索引(它丢弃合并期间加进索引的一切);修正已有提交而要整体放弃未推送的修正 MUST 用 `git reset --keep <BASE>`(`<BASE>` = 修正开始前的 HEAD;被 git 拒绝时先按路径另存之后丢弃、或直接丢弃本次修正的半成品再重跑,用户的改动要先问用户;MUST NOT `reset --hard`);`CHANGELOG.md` 的条目冲突时双方条目都保留;全量测试 MUST 通过,平台相关的失败 MUST 在目标平台上复跑确认(本机复现不了 → 推送后以 CI 为准);修正动了引擎代码(`lib/`、`bin/`)、命令正文(`skills/`、`references/`)、hook 配置(`hooks/`)或用户可见行为,或删除、跳过、放宽了测试时,推送前 MUST 经 `/speccode:requesting-code-review`(范围限定为修正的提交),其余只动测试与文档的修正不强制;修正改动了已交付内容时 MUST 与记录同一次提交落盘——在归档清单的「变更记录」追加一条已确认条目(见 feature-checklist「变更记录与确认门禁」);修正是合并提交时合并提交 MUST NOT 带记录,记录 MUST 落在合并之后修正的最后一个提交里(没有别的修正则单独成一个只改清单的提交);只与 trunk 同步、没有改已交付内容时不写记录;MUST NOT 改状态表,MUST NOT 在修正路径里把归档清单移回 `speccode/features/`;推送后命令回到轮询。

#### Scenario: 单 PR 到 trunk
- **WHEN** 用户执行 `/speccode:finishing-feature` 且门禁通过
- **THEN** 命令 MUST 先归档清单并提交,再创建以 trunk 为 base、feature 分支为 head 的唯一 PR 并阻塞等待合并

#### Scenario: 合并后的分支归宿
- **WHEN** trunk PR 合并完成
- **THEN** feature worktree 与本地分支 MUST 被清理(远端分支保留;旧式集成分支检出在主仓时 MUST 先切回 trunk 再删本地分支),主仓检出的 HEAD MUST 仍在 trunk 并已 `fetch & pull`

#### Scenario: 超时后无状态续跑
- **WHEN** trunk PR 在超时内未合并
- **THEN** 命令 MUST 打印 PR 链接并提示合并后重跑 `/speccode:finishing-feature --resume`,MUST NOT 写入任何挂起字段;`--resume` 重跑时按 head 分支查到 PR 已合并 → 只做收尾(归档已在、收尾未做——检出与本地分支还在就说明收尾没做完),MUST NOT 只报告「已交付」就退出

#### Scenario: 菜单在推送之前呈现
- **WHEN** 门禁通过、清单已归档提交
- **THEN** 命令 MUST 先呈现三项菜单;用户选「保留 worktree」时 MUST NOT 推送、MUST NOT 建 PR,之后重跑重新呈现菜单后再建 PR

#### Scenario: 查不到 PR
- **WHEN** `--resume` 重跑时按 head 分支名查不到 PR(或 `pr_tool` 为 `none`)
- **THEN** 命令 MUST 提示用户给出 PR 号或确认已合并后继续,MUST NOT 自行假定已合并

#### Scenario: 全程无 -complete 分支
- **WHEN** finishing-feature 完整执行
- **THEN** MUST NOT 创建 `<branch>-complete` 分支,MUST NOT 执行 `git rm --cached` 文档剥离

#### Scenario: 清单归档不与子变更归档撞名
- **WHEN** feature `a1b2c3d4-checkout-flow` 收尾,`speccode/archive/` 里已有子变更归档 `2026-11-30-a1b2c3d4-cart`
- **THEN** 清单 MUST 归档到 `speccode/archive/2026-11-30-a1b2c3d4-checkout-flow-feature/`,与子变更归档目录互不覆盖

#### Scenario: 编号 feature 建 PR 正文携带 Feature-ID 与关联仓库提醒
- **WHEN** 编号 feature `feature/a1b2c3d4-checkout-ui` 的清单「概要」登记了「关联仓库: order-service(先合)、web-frontend」,门禁通过并归档后进入「单 PR 流程」
- **THEN** 命令 MUST 在呈现三项 PR 菜单前打印多仓对齐与合并顺序提醒,并在实际建 PR 时于 PR 正文写入 `Feature-ID: a1b2c3d4` 及关联仓库信息

#### Scenario: 归档后的小修正
- **WHEN** 清单已归档提交、PR 开着,CI 因一条已落地的有竞态的测试变红,用户要求修正,修正同时满足三条界限
- **THEN** 命令 MUST 在 feature worktree 里追加修正提交(不带 `Speccode-Sub` trailer、不改写已推送的历史),全量测试通过后把修正与记录写在同一个提交里、向用户呈示后推送,随后回到轮询

#### Scenario: 修正超出界限
- **WHEN** 用户要求的修正会新增行为、改契约版本或扩大归档提案的范围
- **THEN** 命令 MUST 停下并说明超出在哪,请用户决定走哪条出路(先合并再另开 feature,或撤销归档后按正常子变更流程处理),MUST NOT 在本 PR 里修,MUST NOT 自行撤销归档

#### Scenario: 归档后与 trunk 冲突
- **WHEN** PR 状态为 CONFLICTING 且用户要求处理
- **THEN** 命令 MUST 在 feature worktree 里以合并方式同步 trunk(`pull --no-rebase --no-autostash origin <default-branch>`),解决冲突、不带路径限定地结束合并,全量测试通过后推送,MUST NOT rebase 已推送的分支;解决冲突改动了已交付内容 → 记录 MUST 落在合并之后修正的最后一个提交里(没有别的修正则单独成一个只改清单的提交),否则 MUST NOT 写记录

#### Scenario: 只同步 trunk
- **WHEN** 用户只要求把 trunk 合进来,合并(包括解决冲突)没有改本 feature 交付的内容
- **THEN** 命令 MUST 不写变更记录(评审阈值不变:解决冲突动了命令正文等 → 推送前评审,范围只有合并提交里与两个父提交都不同的部分),推送后回到轮询

#### Scenario: 放弃未推送的修正
- **WHEN** 修正(合并提交或修正提交)已经落在 feature 分支上但尚未推送,用户决定不要它们——修正超出了界限,或改用新的子变更
- **THEN** 用户要求时代理 MUST 先列出将退掉的提交、以 `git reset --keep <BASE>` 退掉它们(工作区里未提交的无关改动 MUST 保留),MUST NOT 用 `reset --hard`;被 git 拒绝(工作区里有改动了这些提交也改过的文件的未提交改动)时 MUST 先按路径另存之后丢弃、或直接丢弃本次修正的半成品再重跑,用户的改动 MUST 先问用户

#### Scenario: 合并索引里进了无关文件
- **WHEN** 合并开着时无关文件被加进了索引(提交之前、或合并开着而停下——冲突解决不了 / 超出界限——之前的核对发现它们)
- **THEN** 命令 MUST 先 `git restore --staged -- <路径>` 把它们移出索引,再结束合并或 abort,MUST NOT 用 `merge --abort` 清索引(它会把合并期间加进索引的文件从工作区删掉),MUST NOT 对合并结果里的路径这么做

#### Scenario: 修正需要评审
- **WHEN** 修正改了引擎代码(`lib/`、`bin/`)、命令正文、hook 配置或用户可见行为,或删除、跳过、放宽了测试
- **THEN** 推送前 MUST 经 `/speccode:requesting-code-review`,范围限定为修正的提交;其余只动测试与文档的修正不强制,由用户在 PR 里审

#### Scenario: octopus 配置下第一次同步就点名策略
- **WHEN** 用户要求把 trunk 合进来,而 `git config --get pull.twohead` 输出 `octopus`(octopus 不做文件级合并,trunk 与 feature 分支改到同一个文件时 `pull` 直接退出;被拒的 octopus 合并在 `submodule.recurse=true` 时还会静默还原子模块工作区的未提交改动)
- **THEN** 命令 MUST 直接以 `git -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>` 发起第一次同步(MUST NOT 先裸 pull 再重跑),MUST NOT 改用户的配置;合并停下就按「归档后与 trunk 冲突」处理,以非零退出而 `MERGE_HEAD` 不在则 MUST 报告该次 pull 的输出与 `git status --porcelain` 并停下,请用户处理

### Requirement: worktree 清理来源限定

`/speccode:finishing-worktree` 与 `/speccode:reset` 清理 worktree 时 MUST 仅处理「路径位于 `worktree_dir`(config 的 `worktree_dir`,缺省 `.speccode/worktrees`,相对仓库根)之下」的 worktree,分支名前缀 MUST NOT 作为清理判定条件;不满足条件的 worktree MUST 原样保留给宿主环境。`/speccode:reset` 在清理前 MUST 检查 `git worktree list --porcelain`:路径在 worktree_dir 之下且不是 `<worktree_dir>/test/` 的 worktree 存在 → 报错并退出,MUST NOT 清理;并 MUST 询问是否整体清理遗留的 `.speccode/state/`、`.speccode/memory/` 与 `.speccode/sdd/`、`.speccode/brainstorm/`,用户确认才删除。worktree_dir 配置变更前创建的旧目录下的 worktree 不再被识别(配置变更后请手工清理旧目录)。

#### Scenario: 配置目录内的 worktree 被清理
- **WHEN** worktree 路径位于 worktree_dir 之下(无论分支名形态)
- **THEN** 清理流程 MUST 执行 `git worktree remove` + `git worktree prune`

#### Scenario: worktree_dir 变更后旧目录的 worktree 不再被识别
- **WHEN** worktree_dir 已从 A 改为 B,旧目录 A 下仍有此前创建的 worktree
- **THEN** 清理流程 MUST 原样保留它们并提示手工清理旧目录 A,MUST NOT 按分支名或任何登记追认

#### Scenario: 外部 worktree 原样保留
- **WHEN** worktree 路径不在 worktree_dir 之下(由宿主环境创建)
- **THEN** 清理流程 MUST NOT 触碰该 worktree

#### Scenario: reset 在清理前检查在飞 worktree 并询问遗留目录
- **WHEN** 用户执行 `/speccode:reset`,worktree_dir 之下存在不是 `<worktree_dir>/test/` 的 worktree
- **THEN** 命令 MUST 报错并退出,MUST NOT 清理;没有这样的 worktree 时 MUST 询问是否整体清理遗留的 `.speccode/state/`、`.speccode/memory/` 与 `.speccode/sdd/`、`.speccode/brainstorm/`,用户确认才删除

### Requirement: creating-worktree 项目 setup 与基线测试

`/speccode:creating-worktree` 创建 worktree 后 MUST 按标记文件执行项目 setup(`package.json`→npm install、`Cargo.toml`→cargo build、`requirements.txt`→pip install、`pyproject.toml`→poetry install、`go.mod`→go mod download),随后 MUST 运行基线测试;基线测试失败时 MUST 报告并询问用户继续还是调查。

#### Scenario: 按标记文件 setup
- **WHEN** 新 worktree 根存在 `package.json`
- **THEN** 命令 MUST 执行 `npm install` 后再进入基线测试

#### Scenario: 基线测试失败询问
- **WHEN** 基线测试存在失败
- **THEN** 命令 MUST 展示失败摘要并询问「继续开发还是先行调查」,不擅自继续

### Requirement: creating-worktree 后续引导

`/speccode:creating-worktree` 成功创建 worktree 后 MUST 引导用户进入 `/speccode:proposing` 落地文档;auto 模式(按 Claude Code / Codex 等工具的会话执行模式判断)下 MUST 自动衔接;判断依据不充分时 MUST 默认询问。

#### Scenario: 手动模式询问
- **WHEN** worktree 创建成功且当前非 auto 模式
- **THEN** 命令 MUST 询问用户是否执行 `/speccode:proposing`

#### Scenario: auto 模式自动衔接
- **WHEN** worktree 创建成功且当前处于 auto 模式
- **THEN** 命令 MUST 自动衔接执行 `/speccode:proposing`

### Requirement: 开发完成收尾路由

`/speccode:subagent-driven-development` 与 `/speccode:executing-plans` 完成开发后 MUST 依据是否存在落地文档(`speccode/changes/<slug>/` 是否存在)路由收尾:
- 存在落地文档 → MUST 引导用户先执行 `/speccode:syncing` 合并规格,再 `/speccode:archiving` 归档,最后 `/speccode:finishing-worktree`;该顺序为硬约束——syncing/archiving 的 trunk 防护要求开发分支,而 finishing-worktree 会移除子变更 worktree,故 sync/archive 只能在 finishing-worktree 之前执行;归档之后、finishing-worktree 之前 MAY 执行可选的 `/speccode:testing`(把在飞子变更真实合并进测试分支做集成测试),路由 MUST 提示这一可选步骤;
- 不存在落地文档 → MUST 直接引导 `/speccode:finishing-worktree`,不引导 syncing/archiving。

路由引导 MUST 遵循手动/auto 模式约定:手动模式 MUST 用 AskUserQuestion 询问;auto 模式 MUST 自动衔接执行 `/speccode:syncing`;判断依据不充分时 MUST 默认询问。`/speccode:testing` MUST NOT 被自动衔接执行(它需要用户在场选择来源、处理结果)。

#### Scenario: 有落地文档的完整收尾
- **WHEN** 开发完成且 `speccode/changes/<slug>/` 存在
- **THEN** 命令 MUST 引导用户依次执行 `/speccode:syncing` → `/speccode:archiving` →(`/speccode:testing`,可选)→ `/speccode:finishing-worktree`

#### Scenario: 无落地文档直接收尾
- **WHEN** 开发完成且 `speccode/changes/<slug>/` 不存在
- **THEN** 命令 MUST 直接引导 `/speccode:finishing-worktree`,不引导 syncing/archiving

#### Scenario: auto 模式自动衔接
- **WHEN** 开发完成、落地文档存在且当前处于 auto 模式
- **THEN** 命令 MUST 自动衔接执行 `/speccode:syncing`,但 MUST NOT 自动执行 `/speccode:testing`

### Requirement: finishing-worktree 未归档变更警告

`/speccode:finishing-worktree` 在落地之前 MUST 检查当前分支是否仍有未归档的变更文档(`speccode/changes/<slug>/` 是否存在);存在 → MUST 打印 warn-only 警告「建议先执行 /speccode:syncing 与 /speccode:archiving」,然后 MUST 继续落地,警告 MUST NOT 阻断流程;变更文档与归档都缺失时的用户确认见「finishing-worktree 落地门禁与路由」。

#### Scenario: 存在未归档变更
- **WHEN** 执行 finishing-worktree 时 `speccode/changes/<slug>/` 仍存在
- **THEN** 命令 MUST 打印警告「建议先 syncing + archiving」并继续落地

#### Scenario: 无未归档变更
- **WHEN** 执行 finishing-worktree 时 `speccode/changes/<slug>/` 不存在(已归档)
- **THEN** 命令 MUST 不打印该警告,直接进入落地

### Requirement: trunk 保护 squash 合并

所有合并到 trunk 的变更 MUST 且 ONLY 能以 PR/MR(squash)形式进行,且 ONLY `/speccode:finishing-feature` 建 PR(feature 分支 → trunk,清单归档提交随该 PR 上 trunk);子变更经 `finishing-worktree` 本地 squash 进 feature 分支,MUST NOT 直接面向 trunk;`finishing-feature` MUST NOT 提供本地直接合并到 trunk 的路径。`pr_tool` 非 `none` 时,init 与 finishing-feature 创建 PR 前 MUST 经工具 API 探测仓库 merge 设置(`allow_squash_merge` / `allow_merge_commit` / `allow_rebase_merge`);非 squash-only 时 MUST 打印警告并给出设置指引,警告 MUST NOT 阻断。`pr_tool: "none"` 时 MUST 打印等效 PR 创建命令并中止(沿用既有降级)。

#### Scenario: 非 squash-only 警告
- **WHEN** 探测到仓库 `allow_merge_commit: true`(存在非 squash 合并通道)
- **THEN** 命令 MUST 打印警告建议启用 squash-only,并继续建 PR(警告不阻断)

#### Scenario: squash-only 通过
- **WHEN** 探测到仓库仅允许 squash 合并
- **THEN** 命令 MUST 静默继续,不打印警告

#### Scenario: 子到 feature 不走 PR
- **WHEN** 子变更分支经 finishing-worktree 合并到 feature 分支(编号 feature 或旧式集成分支)
- **THEN** MUST 为本地 squash 且落地提交带 `Speccode-Sub` trailer,MUST NOT 创建 PR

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

### Requirement: 本地 squash 的落点

本地 squash 路径 MUST 先推导目标 feature 分支(编号子变更 = 分支名里的父编号;旧式子变更 = 在飞 feature 里清单「子变更状态表」分支列等于 `<当前分支>` 的那一个——恰一个 → 它就是目标;零个 → 报错「清单里没有本子变更的行」并退出;多于一个 → 列出并请用户选),再按目标分支的形态选择落点:编号 feature 分支 MUST NOT 在主仓检出上 `git checkout` 目标分支。编号 feature 分支(检出在 feature worktree 里)→ squash、复测、清单回写都在 feature worktree 内执行(`git -C <feature worktree 根> …`,该根取自 `git worktree list` 中分支名等于目标分支的那一行);找不到 feature worktree → 报错并给出重建命令,MUST NOT 自行改在主仓落地。旧式分支(分支名解析为 `kind:"legacy"`)有 worktree → 在该 worktree 内执行;无 worktree(旧式集成分支,检出在主仓)→ 沿用旧做法,在主仓检出上 squash,且 MUST 先确认主仓检出在该分支上。目标检出有已暂存改动,或有与 squash 要写入路径重叠的未暂存/未跟踪文件时(git 会拒绝合并)MUST 报告并停止,MUST NOT 在用户不知情的情况下 stash;用户明确同意时 MAY 用「临时检出里做 squash,再让目标检出 `merge --ff-only --autostash`」的方式承接,临时检出固定为 `<worktree_dir>/landing-tmp-<子 slug>`(detached worktree;快进之前中断时 `status` 总览会把它列为「未登记的 worktree」);已存在的临时检出 MUST 先移除再重建,MUST NOT 复用其中的旧提交(子变更分支在上次之后可能有新提交,复测失败后的修复会让旧提交过期);落点 `--ff-only` 被拒(落点在此期间前进过)MUST 停止并报告;清理时按该确定性路径移除本子变更自己的那一个,MUST NOT 按前缀批删。

#### Scenario: 编号 feature:在 feature worktree 里落地
- **WHEN** 目标是 `feature/a1b2c3d4-checkout-flow`(检出在 `<worktree_dir>/feature/a1b2c3d4-checkout-flow`),子变更是 `worktree/a1b2c3d4-cart`
- **THEN** 命令 MUST 在 feature worktree 内执行 `git merge --squash worktree/a1b2c3d4-cart` 并提交,主仓检出的 HEAD 与工作区 MUST 保持不变

#### Scenario: feature worktree 不存在
- **WHEN** 目标 feature 分支存在,但 `git worktree list` 里没有它
- **THEN** 命令 MUST 报错并打印重建命令 `git -C <主仓根> worktree add <worktree_dir>/<feature 分支> <feature 分支>`,MUST NOT 在主仓落地

#### Scenario: 旧式集成分支沿用主仓落点
- **WHEN** 目标是旧式集成分支 `feature/git-native-flow`(解析为 `kind:"legacy"`,无 worktree),主仓检出在该分支上
- **THEN** 命令 MUST 在主仓检出上 `git merge --squash <子变更分支>`;主仓检出不在该分支上 → 先 `git -C <主仓根> checkout <目标分支>`

#### Scenario: 目标检出有未提交改动
- **WHEN** 目标检出(feature worktree 或主仓)有已暂存改动,或有与 squash 写入路径重叠的未暂存/未跟踪文件(未跟踪文件不出现在 `git diff --name-only` 里,须用 `ls-files --others --exclude-standard` 一并比对)
- **THEN** 命令 MUST 报告并停止;仅在用户明确同意后才以临时检出 + `merge --ff-only --autostash` 承接;与 squash 无关的未跟踪文件 MUST NOT 阻塞

### Requirement: 落地检测与无状态续跑

本地 squash 的落地提交 MUST 在提交信息末尾带一行 trailer `Speccode-Sub: <子变更分支全名>`(单行、不带引号与句号)。「子变更 X 已落地到 feature F」MUST 定义为:在 F 上 `git log --grep='^Speccode-Sub: X$'`(行首行尾锚定的正则)至少命中一个提交,MUST NOT 用 `--fixed-strings`(仍是子串匹配,会把标题互为前缀的子变更弄混);MUST NOT 用祖先关系判定(squash 不保留祖先)。清单状态表的行是派生视图:finishing-worktree MUST 在落地提交之后把该行翻成 `done` 并带路径限定提交到 F;回写失败 MUST NOT 回滚落地提交。`--resume` MUST 走与首次运行相同的推导,按观察到的事实继续:F 上有 trailer 且子变更 worktree 仍在 → 复测(一律重做——无状态续跑无法得知上一轮是否复测过),清单行已是 `done` → 清理,清单行不是 `done` → 回写后再清理(清单行未翻成 `done` 之前 MUST NOT 清理);F 上有 trailer、worktree 已清理、清单行是 `done` → 报告已落地、不重复任何步骤(清单行不是 `done` → 只补回写,不 squash、不清理);无 trailer 且子变更分支仍在 → 从前置检查开始;无 trailer 且子变更分支已不存在 → 报错。`pending_operation` 字段 MUST NOT 再被本命令读写。

#### Scenario: 落地提交带 trailer 且可精确检测
- **WHEN** 子变更 `worktree/a1b2c3d4-cart` 落地到 `feature/a1b2c3d4-checkout-flow`
- **THEN** 落地提交的信息 MUST 以 `Speccode-Sub: worktree/a1b2c3d4-cart` 结尾;`git log --grep='^Speccode-Sub: worktree/a1b2c3d4-cart$'` MUST 命中它;历史里只有 `Speccode-Sub: worktree/a1b2c3d4-cart2` 的落地提交时,同一查询 MUST NOT 命中(标题互为前缀的子变更不可混淆)

#### Scenario: 清单行随落地翻成 done
- **WHEN** 落地提交完成
- **THEN** 清单状态表中该子变更的行 MUST 变为 `done`,并以带路径限定的提交落到 feature 分支;该提交 MUST NOT 写进清单的变更记录

#### Scenario: 回写中断后续跑补做
- **WHEN** feature 分支上已有 `Speccode-Sub: worktree/a1b2c3d4-cart` 的落地提交,但清单里该行仍是 `in_progress`
- **THEN** `finishing-worktree --resume` MUST 复跑全量测试,把该行翻成 `done` 并提交,再继续清理,MUST NOT 重复 squash

#### Scenario: 已全部完成后续跑不重复
- **WHEN** feature 分支上已有 trailer、子变更 worktree 已清理、清单行已是 `done`
- **THEN** `finishing-worktree --resume` MUST 只报告「已落地」与落地提交短 sha,MUST NOT 创建提交或改动任何文件

#### Scenario: 子变更分支不存在且未落地
- **WHEN** 子变更分支在 git 中已不存在,feature 分支上也没有它的 trailer
- **THEN** 命令 MUST 报错「找不到子变更分支,无法落地」并退出

### Requirement: 子变更清理

本地 squash 路径完成(落地提交 + 清单回写)后,finishing-worktree MUST 清理子变更 worktree 与本地分支。本命令在子变更 worktree 内运行而 `git -C` 不切换 shell 的 cwd,所以 MUST 先 `cd <主仓根>` 离开被清理目录,再:`git -C <主仓根> worktree remove --force <路径>`、`git -C <主仓根> branch -D <子变更分支>`、询问是否删远端分支、`git -C <主仓根> worktree prune`,并按确定性路径移除本子变更自己的临时检出(不论本轮是否走了兜底)。清理的来源限定不变(路径在 worktree_dir 下)。随后 MUST 触发 onWorktreeFinished 钩子(payload 带 `feature_branch` 与 `worktree_branch`,不带 `pr_number`——本命令不建 PR)并给出收尾报告(落地提交短 sha、清单行状态、feature 进度 = 清单里 `done` 行数 / 总行数)。

#### Scenario: 落地后清理子变更
- **WHEN** 落地提交与清单回写都已完成
- **THEN** 命令 MUST 先离开子变更 worktree,再移除它、删除其本地分支、prune,feature worktree MUST 保留

#### Scenario: 收尾报告
- **WHEN** 清理完成
- **THEN** 报告 MUST 含:子变更已落地到 feature 分支、落地提交短 sha、清单里该行为 `done`、feature 进度

### Requirement: finishing-worktree 落地门禁与路由

`/speccode:finishing-worktree` 在落地前 MUST 先经确认门禁(读目标 feature 分支上的清单 `git show <目标分支>:speccode/features/<父 slug>/feature.md`:带本子变更 slug 标签的 `- [ ]` 变更记录条目非空 → 阻止并列出,提示先确认或驳回后重跑,MUST NOT 自动改清单;无标签的待确认条目不拦,只提示数量;清单文件不存在 → 报错「目标分支上没有清单」并退出——旧式路径靠它定位目标,两条路径的回写都要翻它的行,MUST NOT 静默跳过门禁),再 MUST 检查当前分支的变更文档(`speccode/changes/<slug>/` 或其归档 `speccode/archive/<YYYY-MM-DD>-<slug>/`):两者都缺失 MUST 警告(该分支疑似未走文档链,成果无法回溯)并经用户确认才继续,警告不硬阻断。随后 MUST 在子变更 worktree 内运行全量测试,测试失败 MUST 停止且不进入落地。落地 MUST 只有本地 squash 一条路径:目标是 feature 分支(编号子变更按分支名里的父编号;旧式子变更按清单分支列——见「本地 squash 的落点」),子变更只经 feature 的 PR(`/speccode:finishing-feature`)上 trunk,MUST NOT 呈现 PR 菜单、MUST NOT 推送、MUST NOT 建 PR 或轮询。丢弃路径 MUST NOT 出现在任何菜单中,仅当用户显式要求丢弃时进入,且 MUST 先展示分支名、完整 commit 列表与 worktree 路径,再要求用户逐字输入 `discard` 确认。本地 squash 在合并完成后 MUST 对合并结果复跑全量测试,失败 MUST 停止(此时未推送,现场可恢复)。`--resume` MUST 不依赖任何挂起状态字段:命令 MUST 每次从 git 与清单推导进度(见「落地检测与无状态续跑」),再从第一个未完成的步骤继续。

#### Scenario: 变更文档缺失警告
- **WHEN** finishing-worktree 检测到当前分支的变更文档与归档都不存在
- **THEN** MUST 警告并询问用户是否继续合并,用户确认才继续;MUST NOT 静默合并

#### Scenario: 测试失败即停
- **WHEN** 全量测试存在失败
- **THEN** 命令 MUST 展示失败并停止,不进入落地

#### Scenario: 目标恒为 feature 分支
- **WHEN** 落点推导得出目标分支(编号或旧式)且测试通过
- **THEN** 命令 MUST 直接执行本地 squash 到该 feature 分支并复测,MUST NOT 询问 PR 模式、MUST NOT 推送或建 PR

#### Scenario: 清单缺失不跳过门禁
- **WHEN** 目标分支上没有清单文件
- **THEN** 命令 MUST 报错并退出,MUST NOT 跳过确认门禁落地

#### Scenario: 丢弃需逐字确认
- **WHEN** 用户显式要求丢弃该 worktree 成果
- **THEN** 命令 MUST 展示分支名、commit 列表与 worktree 路径,且仅在用户逐字输入 `discard` 后才执行删除

#### Scenario: 本地合并后复测
- **WHEN** 本地 squash 合并提交完成
- **THEN** 命令 MUST 对合并后的 feature 分支复跑全量测试;失败 MUST 停止并保留 worktree 与分支现场

#### Scenario: 本子变更有待确认条目即停
- **WHEN** 清单「变更记录」段里有带本子变更 slug 标签的 `- [ ]` 条目
- **THEN** finishing-worktree MUST 在落地前阻止并列出该条目,MUST NOT 呈现合并选项或创建落地提交

### Requirement: 交付前回归提示

通用与 Codex 版 finishing-feature 在首次正常交付的既有门禁通过后、归档清单前 SHALL 提示核对最终 feature 提交及实际验证范围。提示 MUST NOT 新增阻塞条件、自动提测或修改任何测试分支。

#### Scenario: 共享验收与交付范围不同
- **WHEN** 共享环境混入其他需求、提测后发生修复或验收只覆盖部分来源
- **THEN** 说明覆盖差异并建议对最终 feature 做针对性回归，不把共享 CI 结果直接记作最终提交通过

#### Scenario: 无可核实的提测记录
- **WHEN** 仅完成本地收尾或没有匹配的验收证据
- **THEN** 明示未核实的范围，不从 done 或 trailer 推断验收，不要求先配置测试分支

#### Scenario: 已归档续跑
- **WHEN** 清单已归档且恢复已有 PR 的收尾流程
- **THEN** 沿用原有核对与续跑路径，不重复首次交付提示或触发新测试
