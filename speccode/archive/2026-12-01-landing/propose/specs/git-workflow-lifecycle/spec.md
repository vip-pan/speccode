# git-workflow-lifecycle Delta: landing

## MODIFIED Requirements

### Requirement: 阻塞等 PR 合并

`/speccode:finishing-worktree`(trunk 目标)与 `/speccode:finishing-feature` 在创建 PR/MR 后 MUST 支持阻塞等待合并,默认超时 30 分钟。轮询 MUST 以引擎 `query-pr` 单次查询 verb 为基础在命令层实现(每 30 秒一次),引擎 MUST NOT 提供阻塞式等待 verb。`query-pr` 状态含 CONFLICTING,冲突 MUST 立即报错而非等到超时。PR 合并动作完成(MERGED)后,命令 MUST 以「主仓检出在 trunk 并 `fetch & pull` 最新代码」标志本轮合并收尾;编号 feature 的 worktree 不占主仓 HEAD,所以 MUST NOT 执行 `git checkout`(旧式集成分支检出在主仓时仍需切回 trunk)。超时后 MUST NOT 写 `pending_operation`,改为提示 `--resume` 无状态续跑(见「finishing-feature 单 PR 流程」)。trunk 目标的 `--resume` MUST 在同步 base 与建 PR 之前先按 head 查 PR(`query-pr --number <当前分支>`):MERGED → 清理与收尾;仍开 → 跳过同步 base / 建 PR / 钩子,直接从轮询继续(轮询同样按 head 查);CLOSED/CONFLICTING → 同首次运行报错退出;查不到(UNKNOWN 或查询失败)→ 提示用户给出 PR 号或确认已合并,MUST NOT 重复建 PR。MERGED 后 MUST 经「清理」进入「收尾」(钩子 payload 带 `pr_number`,续跑取不到则省略该字段并在报告里说明);清理与收尾为 squash 与 trunk 两条路径共用。

#### Scenario: PR 正常合并
- **WHEN** 用户选择「PR + 等待合并」模式且 PR 状态变为 MERGED
- **THEN** 命令 MUST 继续执行后续清理、收尾钩子与收尾报告

#### Scenario: PR 超时未合并
- **WHEN** 用户选择「PR + 等待合并」模式且 30 分钟内未合并
- **THEN** 命令 MUST 中止,保留 PR 链接,并提示用户稍后执行 `/speccode:<cmd> --resume`

#### Scenario: trunk 目标续跑不重复建 PR
- **WHEN** 上一次等待超时后用户执行 `finishing-worktree --resume`,PR 仍开
- **THEN** 命令 MUST 先按 head 查到该 PR 并直接从轮询继续,MUST NOT 重复同步 base 或再建一个 PR

#### Scenario: PR 被关闭或冲突
- **WHEN** PR 状态为 CLOSED 或 CONFLICTING
- **THEN** 命令 MUST 立即报错退出,不执行后续 squash 或 state 更新

#### Scenario: 合并后切换目标分支
- **WHEN** PR 合并(MERGED)完成且清理与 state 更新结束
- **THEN** 命令 MUST 让主仓检出停在 trunk 并 `fetch & pull`(旧式集成分支检出在主仓时切回 trunk),失败时 MUST 仅警告不阻断

### Requirement: finishing-feature 单 PR 流程

`/speccode:finishing-feature` MUST 先推导进度(归档目录与 PR 状态),未归档时经 finish 阻塞门禁,随后归档清单(`git mv speccode/features/<slug> speccode/archive/<YYYY-MM-DD>-<slug>-feature`,目标已存在则把内容放进去不报错;提交 `docs(speccode): archive feature <slug>`),再创建并阻塞等待唯一 PR(feature 分支→trunk);合并后 MUST 清理 feature worktree 与本地分支(远端分支保留作历史;旧式集成分支检出在主仓时 MUST 先切回 trunk 再删本地分支)、过渡期删除父实体 state 并 purge 父主记忆、触发 onFeatureFinished,主仓检出的 HEAD MUST 已在 trunk(本命令 MUST NOT 改变任何既有检出的 HEAD;不在 trunk 时只 `fetch`、跳过 `pull`),只需 `fetch & pull`;全程 MUST NOT 创建 `-complete` 分支、MUST NOT 执行任何文档剥离操作。PR 菜单 MUST 恰好为三项:「PR + 等待合并」「PR + 不等待」「保留 worktree」,且 MUST 在推送与建 PR 之前呈现(「保留 worktree」= 不推送、不建 PR)。`--resume` MUST 不依赖挂起状态字段:重跑时按 head 分支名查询 PR——已合并 → 只做收尾;仍开 → 跳过门禁与归档,直接重新进入等待;被关闭或冲突 → 报错退出;查不到 → 提示用户给出 PR 号或确认已合并后继续,确认尚未建 PR → 回到「单 PR 流程」开头重新呈现菜单(选等待/不等待才执行推送与建 PR)。编号 feature 的 worktree 有未提交改动 MUST 报告并停止;旧式集成分支(检出即用户的主仓,常带无关的未提交改动)仅在 `speccode/features/<slug>/` 下有未提交改动时停止。

#### Scenario: 单 PR 到 trunk
- **WHEN** 用户执行 `/speccode:finishing-feature` 且门禁与对账通过
- **THEN** 命令 MUST 先归档清单并提交,再创建以 trunk 为 base、feature 分支为 head 的唯一 PR 并阻塞等待合并

#### Scenario: 合并后的分支归宿
- **WHEN** trunk PR 合并完成
- **THEN** feature worktree 与本地分支 MUST 被清理(远端分支保留;旧式集成分支检出在主仓时 MUST 先切回 trunk 再删本地分支),过渡期父实体 state 文件 MUST 被删除,主仓检出的 HEAD MUST 仍在 trunk 并已 `fetch & pull`

#### Scenario: 超时后无状态续跑
- **WHEN** trunk PR 在超时内未合并
- **THEN** 命令 MUST 打印 PR 链接并提示合并后重跑 `/speccode:finishing-feature --resume`,MUST NOT 写入 `pending_operation`;`--resume` 重跑时按 head 分支查到 PR 已合并 → 只做收尾(归档已在、收尾未做——检出与本地分支还在就说明收尾没做完),MUST NOT 只报告「已交付」就退出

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

### Requirement: finish 阻塞门禁

`/speccode:finishing-feature` 开头 MUST 先跑对账,再检查清单:状态表每一行的状态 MUST ∈ {`done`, `cancelled`},且每个 `done` 行 MUST 能在 feature 分支上找到对应的落地 trailer(`Speccode-Sub: <分支名>`);清单与 trailer 不一致(清单说 `done` 而无 trailer,或有 trailer 而清单行不是 `done`)MUST 阻止并列出,提示先经 finishing-worktree `--resume` 补齐。反向检查只核对本 feature 的 trailer——编号 feature 即分支名以 `worktree/<父编号>-` 开头的,旧式集成分支即 `origin/<trunk>..HEAD` 范围内的;trunk 历史里别的 feature 的 trailer 不属于本清单,MUST NOT 据此阻止。清单为空且分支上没有本 feature 的 trailer才放行。升级前已落地(有 `done` 行而无 trailer)且分支与 worktree 已不存在的历史子变更:MUST 列出这些行,经用户确认后以带 trailer 的空提交补记(提交带路径限定 `-- speccode/features/<slug>`,不带入用户已暂存的其他改动)后重跑本命令,MUST NOT 自动改清单。清单机制之前创建、没有清单的旧式集成分支:只跑过渡期 state 门禁,跳过归档,进度只看按 head 查到的 PR(已合并 → 只做收尾)。过渡期 MUST 同时检查父实体 state 的 `children` 全 `completed`(两道都过才放行);对账 orphans 中若有本父实体的残留 worktree MUST 提示先清理。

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

### Requirement: finishing-worktree 测试验证与选项菜单

`/speccode:finishing-worktree` 在执行任何合并路径前 MUST 检查当前分支的变更文档(`speccode/changes/<slug>/` 或其归档 `speccode/archive/<YYYY-MM-DD>-<slug>/`):两者都缺失 MUST 警告(该分支疑似未走文档链,成果无法回溯)并经用户确认才继续,警告不硬阻断。随后 MUST 在子变更 worktree 内运行全量测试,测试失败 MUST 停止且不呈现合并选项。合并路径 MUST 按目标路由:目标是 feature 分支(过渡期即 state 的 `merge_target` 为非 trunk 分支)时 MUST 走本地 squash 路径,MUST NOT 呈现 PR 菜单;目标为 trunk 时菜单 MUST 恰好为三项:「PR + 等待合并」「PR + 不等待」「保留 worktree」,且 MUST 在推送与建 PR 之前呈现(「保留 worktree」= 不推送、不建 PR)。丢弃路径 MUST NOT 出现在菜单中,仅当用户显式要求丢弃时进入,且 MUST 先展示分支名、完整 commit 列表与 worktree 路径,再要求用户逐字输入 `discard` 确认。本地 squash 路径在合并完成后 MUST 对合并结果复跑全量测试,失败 MUST 停止(此时未推送,现场可恢复)。`--resume` MUST 不依赖任何挂起状态字段:命令 MUST 每次从 git 与清单推导进度(见「落地检测与无状态续跑」),再从第一个未完成的步骤继续。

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
- **THEN** 该分支的 state(过渡期)MUST 保持原状态(不新增状态值),status 命令按既有枚举正常展示

### Requirement: 开发完成收尾路由

`/speccode:subagent-driven-development` 与 `/speccode:executing-plans` 完成开发后 MUST 依据是否存在落地文档(`speccode/changes/<slug>/` 是否存在)路由收尾:
- 存在落地文档 → MUST 引导用户先执行 `/speccode:syncing` 合并规格,再 `/speccode:archiving` 归档,最后 `/speccode:finishing-worktree`;该顺序为硬约束——syncing/archiving 的 trunk 防护要求开发分支,而 finishing-worktree 会移除子变更 worktree,故 sync/archive 只能在 finishing-worktree 之前执行;
- 不存在落地文档 → MUST 直接引导 `/speccode:finishing-worktree`,不引导 syncing/archiving。

路由引导 MUST 遵循手动/auto 模式约定:手动模式 MUST 用 AskUserQuestion 询问;auto 模式 MUST 自动衔接执行 `/speccode:syncing`;判断依据不充分时 MUST 默认询问。

#### Scenario: 有落地文档的完整收尾
- **WHEN** 开发完成且 `speccode/changes/<slug>/` 存在
- **THEN** 命令 MUST 引导用户依次执行 `/speccode:syncing` → `/speccode:archiving` → `/speccode:finishing-worktree`

#### Scenario: 无落地文档直接收尾
- **WHEN** 开发完成且 `speccode/changes/<slug>/` 不存在
- **THEN** 命令 MUST 直接引导 `/speccode:finishing-worktree`,不引导 syncing/archiving

#### Scenario: auto 模式自动衔接
- **WHEN** 开发完成、落地文档存在且当前处于 auto 模式
- **THEN** 命令 MUST 自动衔接执行 `/speccode:syncing`

### Requirement: trunk 保护 squash 合并

所有合并到 trunk 的变更 MUST 且 ONLY 能以 PR/MR(squash)形式进行;`finishing-worktree`(trunk 目标)与 `finishing-feature` MUST NOT 提供本地直接合并到 trunk 的路径;`finishing-feature` 的 PR 以 feature 分支为 head,清单归档提交随该 PR 上 trunk。`pr_tool` 非 `none` 时,init 与 finishing-worktree 创建 PR 前 MUST 经工具 API 探测仓库 merge 设置(`allow_squash_merge` / `allow_merge_commit` / `allow_rebase_merge`);非 squash-only 时 MUST 打印警告并给出设置指引,警告 MUST NOT 阻断。`pr_tool: "none"` 时 MUST 打印等效 PR 创建命令并中止(沿用既有降级)。

#### Scenario: 非 squash-only 警告
- **WHEN** 探测到仓库 `allow_merge_commit: true`(存在非 squash 合并通道)
- **THEN** 命令 MUST 打印警告建议启用 squash-only,并继续建 PR(警告不阻断)

#### Scenario: squash-only 通过
- **WHEN** 探测到仓库仅允许 squash 合并
- **THEN** 命令 MUST 静默继续,不打印警告

#### Scenario: 子到集成不走 PR
- **WHEN** 子变更分支经 finishing-worktree 合并到 feature 分支(过渡期的集成分支)
- **THEN** MUST 为本地 squash 且落地提交带 `Speccode-Sub` trailer,MUST NOT 创建 PR

## ADDED Requirements

### Requirement: 本地 squash 的落点

本地 squash 路径 MUST 按目标 feature 分支的形态选择落点:MUST NOT 在主仓检出上 `git checkout` 目标分支。编号 feature 分支(检出在 feature worktree 里)→ squash、复测、清单回写都在 feature worktree 内执行(`git -C <feature worktree 根> …`,该根取自 `git worktree list` 中分支名等于目标分支的那一行);找不到 feature worktree → 报错并给出重建命令,MUST NOT 自行改在主仓落地。旧式分支(分支名解析为 `kind:"legacy"`)有 worktree → 在该 worktree 内执行;无 worktree(旧式集成分支,检出在主仓)→ 沿用旧做法,在主仓检出上 squash,且 MUST 先确认主仓检出在该分支上。目标检出有已暂存改动,或有与 squash 要写入路径重叠的未暂存/未跟踪文件时(git 会拒绝合并)MUST 报告并停止,MUST NOT 在用户不知情的情况下 stash;用户明确同意时 MAY 用「临时检出里做 squash,再让目标检出 `merge --ff-only --autostash`」的方式承接,临时检出固定为 `<worktree_dir>/landing-tmp-<子 slug>`(未登记的 detached worktree,快进之前中断时对账会把它当孤儿暴露);已存在的临时检出 MUST 先移除再重建,MUST NOT 复用其中的旧提交(子变更分支在上次之后可能有新提交,复测失败后的修复会让旧提交过期);落点 `--ff-only` 被拒(落点在此期间前进过)MUST 停止并报告;清理时按该确定性路径移除本子变更自己的那一个,MUST NOT 按前缀批删。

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

本地 squash 路径完成(落地提交 + 清单回写)后,finishing-worktree MUST 清理子变更 worktree 与本地分支;清理与收尾为 squash 与 trunk 两条路径共用。本命令在子变更 worktree 内运行而 `git -C` 不切换 shell 的 cwd,所以 MUST 先 `cd <主仓根>` 离开被清理目录,再:过渡期先 `purge-memory`(MUST 先于 worktree remove),趁 worktree 与分支仍在把子分支 state 置 `completed` + `completed_at`(父实体 MUST NOT 被写),然后 `git -C <主仓根> worktree remove --force <路径>`、`git -C <主仓根> branch -D <子变更分支>`、询问是否删远端分支、`git -C <主仓根> worktree prune`,并按确定性路径移除本子变更自己的临时检出(不论本轮是否走了兜底)。清理的来源限定不变(路径在 worktree_dir 下 ∪ state 登记)。丢弃路径 MUST 跳过 state 置 `completed` 那一步。随后 MUST 触发 onWorktreeFinished 钩子(有 PR 时 payload 带 `pr_number`,续跑时经 pr_tool 按 head 查号,取不到则省略该字段并在报告里说明)并给出收尾报告(落地提交短 sha、清单行状态、feature 进度 = 清单里 `done` 行数 / 总行数)。

#### Scenario: 落地后清理子变更
- **WHEN** 落地提交与清单回写都已完成
- **THEN** 命令 MUST 先离开子变更 worktree,再移除它、删除其本地分支、prune,过渡期把子分支 state 置 `completed`(在移除 worktree 之前);feature worktree MUST 保留

#### Scenario: 收尾报告
- **WHEN** 清理完成
- **THEN** 报告 MUST 含:子变更已落地到 feature 分支、落地提交短 sha、清单里该行为 `done`、feature 进度
