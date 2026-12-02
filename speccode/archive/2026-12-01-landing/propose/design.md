# Design: landing

## Context

- 已落地(feature-worktree):每个需求一个 feature 分支,检出在 `<worktree_dir>/<type>/<编号>-<标题>` 的 worktree 里,只维护清单 `speccode/features/<编号>-<标题>/feature.md`;子变更分支 `worktree/<父编号>-<标题>` 从 feature 分支切出,creating-worktree 创建时把清单里该行预填/翻成 `in_progress`。
- 现行 `finishing-worktree`(本变更前)的本地 squash 路径:确认主仓 checkout 在 `merge_target`(不是就 `git -C <主仓根> checkout`)→ `git -C <主仓根> merge --squash` → 主仓复测 → 子分支 state 置 completed → 主仓切到集成分支 `fetch & pull` → 清理。`--resume` 读 state 的 `pending_operation`。
- 现行 `finishing-feature`:门禁看父实体 `children` 全 completed → push → 建 PR → 阻塞等待 → 删父实体 state → `git checkout <trunk>` + `fetch & pull`。
- **实测(临时仓库,git 2.50.1)**:
  - feature 分支检出在自己的 worktree 时,`git -C <主仓根> checkout <feature>` 报 `fatal: '<feature>' is already used by worktree at …`——旧路径必然失败。
  - 在 feature worktree 里 `git merge --squash <子变更分支>` + commit 正常;提交信息末尾放 trailer `Speccode-Sub: worktree/<父编号>-<标题>` 后,行首行尾锚定的 `git log --grep='^Speccode-Sub: worktree/<父编号>-<标题>$'` 恰好命中 1 个提交,且不误匹配前缀相同的其他子变更;而 `--fixed-strings` 版本仍会命中(`…-cart` 会命中 `…-cart2` 的落地提交——2026-11-30 审查复现:`--fixed-strings` 只关掉正则,仍是子串匹配);`git log --format='%(trailers:key=Speccode-Sub,valueonly)'` 可单独取值。
  - squash 之后 `git merge-base --is-ancestor <子变更分支> <feature>` 为 false——trailer 是两者之间唯一的链接。
  - `git-native-flow` 这个需求自己的 feature 是**旧式集成分支**(检出在主仓,无 worktree),其剩余子变更经 creating-worktree 的旧式路径创建(`<type>/<slug>`)。本变更落地后,`landing` 自己的收尾与 `testing` 的创建都走旧式路径。
- 用户的主仓检出常带未提交的本机改动(本仓就有)。今天两次落地都改在 `git worktree add --detach` 的临时检出里做 squash,再让目标检出 `merge --ff-only --autostash`——这是「目标检出有脏文件」时的可行做法,值得写进 skill。

## Goals

- 编号 feature 的子变更能收尾:squash 回 feature 分支,不碰主仓检出。
- 「某个子变更已落地」能只凭 git 判定,不依赖 state。
- 清单随落地更新(行 → `done`),feature 终局时清单随 feature 归档。
- `--resume` 不依赖 `pending_operation`:任何一步中断后,重跑能从 git 与清单推导出该从哪继续。
- 引擎零改动;路径锚定规则与 creating-* 一致。

## Non-Goals

- 测试分支循环(testing 子变更):「合测试分支测试」是 archiving 与 finishing-worktree 之间的独立可选命令,本变更不碰。
- 变更记录的确认门禁、三处 status(checklist-status)。
- 移除 state / reconcile / memory(remove-state-memory)。本变更**保留**两个 skill 里过渡期的 state 步骤(子分支 state 置 completed、父实体 children 门禁、reconcile 入口),只改 git 侧流程与新增 trailer / 清单逻辑。
- README / DESIGN 的收尾描述(lite-engine-docs)。

## Decisions

### D1 squash 的落点 = feature worktree

`finishing-worktree` 的本地 squash 路径在 **feature 分支的 worktree** 里执行(`git -C <feature worktree 根> …`,`<feature worktree 根>` = `git -C <主仓根> worktree list --porcelain` 里分支名等于 feature 分支的那一行的路径;找不到 → 报错「feature worktree 不存在,请先重建」并给出重建命令 `git -C <主仓根> worktree add <worktree_dir>/<feature 分支> <feature 分支>`),不再 checkout 主仓。复测也在 feature worktree 里跑。

否决的备选:沿用「主仓 checkout」——实测被 git 拒绝。临时检出 + 快进(今天的实战做法)不作为主路径(多一步、正文更长),但见 D7 的脏 worktree 处理。

**旧式集成分支**(分支名 `kind:"legacy"`、检出在主仓、无 worktree):沿用旧做法——主仓检出上 squash。判定:feature 分支经 `parse-branch` 是 `kind:"legacy"` 且 `git worktree list` 里没有它的 worktree → 旧式落点;否则 feature worktree。本需求自己的剩余子变更走前者。

### D2 落地提交带 trailer,trailer 是「已落地」的唯一判据

squash 提交的信息按下面的形状(第一行 `feat|fix|refactor|chore: <一句话> (<子变更分支名>)`,空行,一句 `Sub-change of <feature 分支>, squashed from <子变更分支>.`,空行,trailer):

```
feat: add cart (worktree/a1b2c3d4-cart)

Sub-change of feature/a1b2c3d4-checkout-flow, squashed from worktree/a1b2c3d4-cart.

Speccode-Sub: worktree/a1b2c3d4-cart
```

- trailer 行固定为 `Speccode-Sub: <子变更分支全名>`(一行,不带引号、不带句号),这样行首行尾锚定的正则 `git log --grep='^Speccode-Sub: <分支全名>$'` 精确命中、不会被子串误匹配(MUST NOT 用 `--fixed-strings`——仍是子串匹配)。
- 「子变更 X 已落地到 feature F」⟺ `git -C <feature worktree 根> log --grep='^Speccode-Sub: X$' --format=%h` 非空(在 feature 分支上查,不是在子变更分支上)。
- 清单状态表的行是**派生视图**:finishing-worktree 落地后把该行翻成 `done`;status(后续子变更)与 finishing-feature 以 trailer 为准,清单行与之不一致时报告并提示补回写,**不自动改清单**。
- 落地提交本身不写进清单的变更记录(清单只记计划与决定,落地由 trailer 派生)。

否决的备选:只看清单状态列——清单提交与 squash 提交不在同一个 commit,存在窗口;且这是「读文档判状态」,不如 trailer 可靠。

### D3 落地回写清单

squash 提交之后,在 feature worktree 里把清单「子变更状态表」中该子变更的行(`子变更` 列 = `<父编号>-<标题>`,按 creating-worktree 的定位方式)状态改成 `done`,说明列保留;提交信息 `docs(speccode): checklist <父编号>-<父标题> - land <父编号>-<标题>`,**带路径限定**。旧式集成分支同样回写(清单存在时)。

回写失败 MUST NOT 回滚 squash 提交(它已经在 feature 分支上):报告并提示手工补行;`--resume` 会据 trailer 与清单的不一致补做(D5)。

### D4 清理与收尾

1. 清理前 MUST 先 `cd <主仓根>` 离开子变更 worktree(本命令在其中运行;`git -C` 只切换 git 的工作目录,不切换 shell 的 cwd——Task 2 审查发现计划初稿把它写成了「cwd 已在 worktree 之外」的断言,已改)。子变更 worktree 与分支:先 `purge-memory`(过渡期,MUST 先于 worktree remove)→ 子分支 state 置 `completed`(第 2 点,趁 worktree 与分支仍在)→ `git -C <主仓根> worktree remove --force <子变更 worktree 路径>` → `git -C <主仓根> branch -D <子变更分支>` → 询问是否删远端 → `git -C <主仓根> worktree prune` → 按确定性路径移除本子变更自己的临时检出(D7)。来源限定不变(路径在 worktree_dir 下 ∪ state 登记)。清理与收尾为 squash 与 trunk 两条路径共用;丢弃路径跳过 state 置 `completed`。
2. 过渡期 state:子分支 state 置 `completed` + `completed_at`(父实体 MUST NOT 被写)。保留,由 remove-state-memory 移除。
3. 钩子:`onWorktreeFinished`(payload 带 `feature_branch` / `worktree_branch`;有 PR 时带 `pr_number`)。
4. 收尾报告:子变更已落地到 feature 分支(落地提交短 sha)、清单行已翻成 done、feature 进度(清单里 `done` 行数 / 总行数)。不写分支记忆(分支记忆随清理消亡;与现行口径一致)。

### D5 `--resume` = 无状态续跑

不再读写 `pending_operation`。`--resume` 与首次运行走**同一条**路径:命令一开始就从 git 与清单推导当前进度,然后从第一个未完成的步骤继续。推导表(按 feature 分支上的状态判定):

| 观察到 | 推导 | 从哪继续 |
|---|---|---|
| 子变更分支不存在,且 feature 分支上没有 `Speccode-Sub: <子变更>` trailer | 子变更从未落地、分支已被删 | 报错:找不到子变更分支,无法落地 |
| feature 分支上有 trailer,子变更 worktree 仍存在,清单行已是 `done`(或清单不存在) | squash 已做,清理未做 | 复测 → 清理(D4)→ 收尾 |
| feature 分支上有 trailer,子变更 worktree 仍存在,清单行不是 `done` | 回写未做或失败 | 复测 → 先补回写(D3),再清理(清单行未翻成 `done` 之前 MUST NOT 清理) |
| feature 分支上有 trailer,worktree 已清理 | 清理已做 | 清单行是 `done` → 报告「已落地」,不重复任何步骤;清单行不是 `done` → 只在落点检出上补回写,不 squash、不清理 |
| 没有 trailer,子变更分支存在 | 尚未落地 | 从前置检查开始(测试门禁 → squash → …) |

复测一律重做:无状态续跑无法得知上一轮是否复测过,重跑只多花一次全量测试。目标为 trunk 时不走这张表:`--resume` 在建 PR 之前先按 head 查 PR——MERGED → 清理 → 收尾;仍开 → 直接从轮询继续;查不到 → 提示用户给 PR 号或确认已合并,MUST NOT 重复建 PR。目标为 trunk 仍 MUST 经变更文档检查与全量测试门禁。

被中断在「等 PR 合并」(finishing-feature)的情形:重跑时用 PR 号查询——PR 号不在 state 里了,所以 finishing-feature 的 PR 分支改为**不阻塞等待的默认 + 可选等待**:见 D6。

### D6 finishing-feature:门禁、归档、PR

1. **门禁**:读清单状态表——每行状态 MUST ∈ {`done`, `cancelled`};每个 `done` 行 MUST 在 feature 分支上找到对应 trailer(`Speccode-Sub: worktree/<父编号>-<标题>`;旧式集成分支则为 `Speccode-Sub: <type>/<slug>`)。反向检查只核对本 feature 的 trailer(Task 3 审查:`git log` 不带范围会走进 trunk 的历史,别的 feature 落地后 trailer 随合并留在 trunk 上,不限定范围会把之后的每个 feature 都误拦):编号 feature 只看分支名以 `worktree/<父编号>-` 开头的,旧式集成分支限定 `origin/<default-branch>..HEAD`;反向检查的命令是 `git log --format='%(trailers:key=Speccode-Sub,valueonly)'`。清单为空且分支上没有本 feature 的 trailer 才放行。升级前已落地、有 `done` 行而无 trailer 且分支与 worktree 已不存在的历史子变更(本仓 git-native-flow 有 3 行):列出并经用户确认后用带 trailer 的空提交补记(`chore: record landed sub-change (<分支名>)` + trailer),MUST NOT 自动改清单;补记提交带路径限定(`-- speccode/features/<父 slug>`,旧式路径是在用户的主仓里提交)——裁决理由:「只认 trailer」是用户定的唯一判据,按 state 放行会引入第二判据,且 remove-state-memory 落地后失效。任何不一致(清单说 done 但没有 trailer、有 trailer 而清单行不是 done)→ 阻止并列出,提示先经 finishing-worktree `--resume` 补齐;尚未落地的行 → 提示先经 finishing-worktree 完成。过渡期**同时**沿用父实体 children 全 completed 的检查(两道都过才放行)。门禁只在未归档时执行:推导在前、门禁在后(归档后清单文件已移走)。
2. **归档清单**:清单目录不存在(清单机制之前创建的旧式集成分支)→ 跳过归档;目标已存在时不整目录替换,同名文件以现清单为准(设计定稿)。`mkdir -p speccode/archive && git mv speccode/features/<slug> speccode/archive/<YYYY-MM-DD>-<slug>-feature`(`-feature` 后缀避免与同名子变更归档目录撞名);提交 `docs(speccode): archive feature <slug>`。同名目录已存在 → 放进去不报错(设计定稿)。这一步在 feature 分支上提交,随 PR 上 trunk。
3. **PR**:菜单恰好三项:「PR + 等待合并」「PR + 不等待」「保留 worktree」——与 finishing-worktree 的 trunk 路径一致(复用同一套轮询规则:每 30 秒 `query-pr`,超时 30 分钟)。菜单 MUST 在同步 base、推送与建 PR **之前**呈现(Task 3 审查:放在建 PR 之后「保留 worktree」无法兑现);选等待/不等待才执行同步 base → 探测 → `git push -u origin <feature 分支>` → 建 PR(base = trunk, head = feature 分支)→ `onPrOpened`。
4. **合并后收尾**(顺序即执行顺序):先 `cd <主仓根>` 离开 feature worktree(本命令在其中运行,`git -C` 不切换 shell 的 cwd——Task 3 预检发现初稿把 purge 排在删 worktree 之后、且只「提示用户 cd」);过渡期删父实体 state → purge 父主记忆(先于 worktree remove)→ `onFeatureFinished`(payload 带 pr_number;续跑时经 pr_tool 按 head 查号——`gh pr list --head … --state all`,默认只列开着的——取不到则省略并说明)→ 清理 feature worktree 与本地分支(远端分支保留作历史;旧式集成分支检出在主仓时 MUST 先切回 `<default-branch>` 再 `branch -D`——git 拒绝删除当前检出的分支)→ `fetch` + `pull --ff-only`(失败仅警告;主仓 HEAD 不在 trunk 时只 `fetch`,MUST NOT 改变既有检出的 HEAD);各步幂等(目标已不存在则跳过),`delete-state` 之后中断的重跑按「父实体条目已无、归档目录在、PR 已合并」直接进收尾。旧式集成分支检出在主仓时先 `git -C <主仓根> checkout <default-branch>`。脏检出范围:编号 feature 的 worktree 有未提交改动即停;旧式集成分支只在 `speccode/features/<父 slug>/` 下有未提交改动时停(主仓常带无关的未提交改动,本命令全程路径限定且不删 worktree)。
5. **超时**:不再写 `pending_operation`。打印 PR 链接,提示用户合并后重跑 `/speccode:finishing-feature --resume`;`--resume` 重跑时推导:PR 已合并(trunk 上能找到 feature 分支的合并提交,或 `query-pr` 返回 MERGED)→ 只做收尾(归档已在、收尾未做——能在 feature 检出里运行本身就说明收尾没做完,MUST NOT 只报告「已交付」就退出);PR 仍开 → 跳过门禁、归档与建 PR 的第 1–4 项,直接从轮询继续(按 head 查);PR 被关闭或冲突 → 报错退出,MUST NOT 自动再建;按 head 查不到(UNKNOWN / `pr_tool=none`)→ 提示三选一(已合并 → 收尾;仍开 → 轮询;尚未建 → 回到「单 PR 流程」开头重新呈现菜单——Task 3 复审:直接去建 PR 会绕过菜单,MUST NOT)。无清单的旧式集成分支没有归档这一步,进度只看按 head 查到的 PR;「父实体条目已无 + PR 已合并」要先向用户确认是收尾进行到一半(`kind:"legacy"` 分不开旧式集成分支与同形态的旧式子变更分支)。PR 号的恢复:续跑时经 pr_tool 按 head 查号——`gh pr list --head … --state all`——取不到则省略并说明。查不到 → 提示用户给 PR 号或确认已合并。

### D7 脏检出与失败处理

- 落点检出有已暂存改动,或未暂存/未跟踪文件与 squash 要写入的文件有重叠 → squash 前报告并停止(提示先提交或 stash),MUST NOT autostash 用户不知情的改动。2026-12-01 实测(git 2.50.1):目标分支已分叉时的三方合并对**任何**已暂存改动都拒绝(无关文件也算),可快进时不拒绝;与写入路径重叠的未暂存文件、以及未跟踪的同名文件(不出现在 `diff --name-only` 里,须用 `ls-files --others --exclude-standard` 比对)一律拒绝;与合并无关的未跟踪文件不阻塞。用户明确同意时可用「`<worktree_dir>/landing-tmp-<子 slug>` 临时 detached 检出里做 squash,再让落点 `git -C <落点> merge --ff-only --autostash <落地提交>`」承接(落点有无关的已暂存改动也可用,autostash 自动复原),作为**可选路径**写进 skill,不是默认;临时检出放在 `worktree_dir` 下,快进之前中断时对账会把它当孤儿暴露;已存在的临时检出一律移除后重建、不复用(复测失败后的修复会让旧提交过期,`--ff-only` 也可能因落点前进被拒——此时停止并报告);清理时只按确定性路径删本子变更自己的那一个,不按前缀批删(并行落地的另一个子变更可能正用着它的临时检出)。
- 子变更 worktree 有未提交改动 → 测试门禁前报告并停止。
- squash 之后任一步失败:见 D3 / D5,`--resume` 能续。
- 全量测试门禁:在**子变更 worktree** 里跑一次(落地前),在 **feature worktree**(squash 之后)复跑一次;任一失败 → 停止并保留现场。

### D8 引擎零改动

trailer 检测是纯 git;清单回写是纯文件 + git;PR 轮询用现有 `query-pr`;不新增 verb。`pending_operation` 相关的 state 字段在过渡期只是不再被两个 skill 读写(字段仍在形状契约里,由 remove-state-memory 一并清理)。

### D9 路径锚定

与 creating-* 一致:所有 `git worktree` 操作 `git -C <主仓根> …`;squash / 清单回写 `git -C <feature worktree 根> …`;提交带路径限定;feature worktree 根取自 `git worktree list`(不依赖当前 cwd)。

## Risks

- **R1 trailer 被改写**:用户或工具改了落地提交的信息 → 检测失效。→ 缓解:清单行是第二道线索;finishing-feature 门禁会把不一致列出来;文档里写明「落地提交的信息不要改」。
- **R2 旧式集成分支与编号 feature 两条路径并存**:正文分支变多。→ 缓解:判定写死(先 `parse-branch` + `git worktree list`),每条路径各有 scenario 与演练。
- **R3 归档目录撞名**:`speccode/archive/<date>-<slug>-feature` 与子变更归档 `<date>-<子标题>` 不同名,但同一 feature 两次归档(重跑)会撞。→ 缓解:目标已存在则放进去(设计定稿)。
- **R4 等待 PR 的续跑依赖按 head 查 PR**:`pr_tool=none` 时查不到。→ 缓解:提示用户给 PR 号,或直接走收尾(用户确认已合并)。
- **R5 过渡期两套并存**(state 的 completed 与 trailer):finishing-feature 门禁两道都查,不一致时报告不自动修。

## Open Questions

以下四项向用户提出后先按推荐项写入,2026-11-30 经用户逐项确认(清单变更记录已勾选):

- **Q1 落地检测以什么为准**——已确认:trailer 为准,清单行是派生视图(D2)。
- **Q2 squash 在哪里做**——已确认:A 为主(feature worktree 里做),B 兜底(目标检出有未提交改动且 squash 会碰到时,经用户同意改走「临时检出 + `merge --ff-only --autostash`」,D1 / D7)。git 对「未提交改动与合并冲突」本身就会拒绝合并并中止,所以 A 遇脏不会静默出错;与合并无关的未跟踪文件不阻塞。
- **Q3 过渡期 state 步骤**——已确认:本变更原样保留,由 remove-state-memory 移除。
- **Q4 本轮推进到哪**——已确认:问题解决清楚后进入下一步(writing-plans)。
