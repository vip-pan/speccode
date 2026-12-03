# Tasks: pr-stage-fix-path

> Tier 1:`/speccode:applying` 逐条实现。A1 是先行的守卫(先红),B–D 让它转绿;C3 在 syncing 之后做。基线:`main` 全量 278(`d1a37c7`)。

## A. 守卫先行(TDD)

- [x] A1 `tests/cli.test.mjs` 新增用例,钉住:`skills/finishing-feature/SKILL.md` 新节(初版钉关键句;评审后改为逐句整句钉——界限三条逐字、七步的承重从句、护栏三条,两处出现的禁令用 `countIn === 2`,见 F4);模板约定行的指针;`support/speccode-workflow/SKILL.md` 与 `AGENTS.md` 的说明(连动词整句);`docs/DESIGN.md` 与 `docs/DESIGN_CN.md` 的 §8 bullet 整句、同一行、§8 之下,命令表与第 13 步的半句。先确认红(新节尚不存在)。

## B. 命令正文与模板

- [x] B1 `skills/finishing-feature/SKILL.md`:新增「PR 阶段的修正(归档之后、合并之前)」一节(界限三条、步骤七步、记录格式与路径限定的提交命令);「推导进度」的引言加一句(评审 I3:初版是表末加一行),「PR 被关闭或冲突」行的提示语补一句;「护栏」加三条。既有被钉住的句子原样保留。
- [x] B2 `skills/creating-feature/feature-template.md`:「已落地的子变更…」那条约定末尾追加半句指向新节,原文保留。

## C. 规格 delta

- [x] C1 `speccode/changes/<slug>/propose/specs/git-workflow-lifecycle/spec.md`:MODIFIED「finishing-feature 单 PR 流程」(正文追加修正路径,场景 +7——初版 +5,两轮评审各加一个),既有场景原样重述。
- [x] C2 `speccode/changes/<slug>/propose/specs/feature-checklist/spec.md`:MODIFIED「变更记录与确认门禁」(正文追加,场景 +2),既有场景原样重述。
- [x] C3 syncing 把两份 delta 合进主规格之后,在 A1 的用例里补上对主规格的钉子(2026-12-04 完成:按第二轮评审 m9 的建议,钉同步命令、合并结果的定义(合并停下那一刻索引与 HEAD 不同的路径——与 `AUTO_MERGE` 加未合并路径逐项相同,不一致或读不到时用索引清单;第六轮 m1 / m8 之后的措辞)、abort 的处置(一处禁令、一处出口)、放弃的出路与被拒的一支、记录先于提交与两个例外,以及新增场景的标题——gwl 7 个、fc 2 个;其中五条钉子取自 delta 原文;`speccode/spec/git-workflow-lifecycle/spec.md` 含「PR 阶段的修正」与新场景标题、记录的两个例外;`speccode/spec/feature-checklist/spec.md` 含记录规则与新场景标题)。

## D. 文档

- [x] D1 `docs/DESIGN.md` / `docs/DESIGN_CN.md`:§8 各加一条「归档后的修正(PR 阶段)」;§2 命令表的 finishing-feature 行与基础工作流第 13 步各补半句;两版逐行对应。
- [x] D2 `support/speccode-workflow/SKILL.md`(原生链路加一条说明)、`AGENTS.md`(「单 PR 直通 trunk」那条加一句)。
- [x] D3 `CHANGELOG.md`:`[Unreleased]` 加一条 Changed。

## E. 验证与评审

- [x] E1 全量 `node --test ./tests/*.test.mjs` 全绿(278 + 1 = 279)。变异验证(一次性副本):删掉新节 → A1 红;去掉「MUST NOT 带 `Speccode-Sub` trailer」→ A1 红;去掉模板指针 → A1 红;去掉 AGENTS 或 support 的说明 → A1 红;DESIGN 只改一版 → 双语成对断言红。(2026-12-03 实测:12 个变异全部被抓住——删掉新节 / 去掉 trailer 禁令 / 允许命令自行进入 / 界限只剩两条 / 界限改成「满足任一条」/ 新节挪到收尾之后 / 去掉模板指针 / AGENTS 不点名 / support 不点名 / DESIGN 中文版丢掉那一条 / 允许 rebase / 允许顺手扩大范围,均由 A1 的用例抓住。精度说明(评审 K1):trailer / rebase / 扩大范围三条禁令各在正文出现两处,按自然读法「去掉禁令」是两处都改才红;只改一处时初版守卫放行——见 F4 的变异复验。实现中的一处自纠:步骤 3 初版写「探测表同『全量测试门禁』」,而那是 finishing-worktree 的节名,本命令里没有这一节——改为「按标记文件探测,探测表见 `/speccode:testing`」。)
- [x] E2 code review(BASE `ef87b20`..HEAD `5a0d1d5`):结论「With fixes」(Critical 0 / Important 5 / Minor 13),按 receiving-code-review 逐条核实后处理,见下方「评审处理」;修正本身记在 F 节。

## F. 评审后的修正

- [x] F1(Important I1)合并提交的落盘方式:步骤 2 写明出现冲突时合并停在 `MERGE_HEAD` 状态、git 拒绝一切路径限定提交——只 `git add` 修正涉及的路径(MUST NOT `add -A` / `add .`)、提交前核对 `git diff --cached --name-only`、不带路径限定地 `git commit --no-edit` 结束合并;中途停下 `merge --abort`。步骤 6 写明修正是合并提交时合并提交本身不带记录,记录落在合并之后修正的最后一个提交里(没有别的修正就单独成一个只改清单的提交)。评审给的两个修法里选了「记录紧随其后」,没选 `--no-commit` 把记录并进合并提交:这样「记录随最后一个提交落盘」对合并 + 修正、修正 + 评审后的修补两种形态都成立。一次性仓库实测:路径限定提交在合并期间 fatal(exit 128);不带路径 `commit --no-edit` 之后路径限定的记录提交成功;合并前已有已暂存改动 → git 拒绝合并(exit 2);合并进行中 `add -A` 会把未跟踪文件卷进索引。
- [x] F2(Important I2)「只与 trunk 同步不写记录」的例外补齐到所有规范性文字:skill 护栏第 3 条、gwl delta 正文、场景「归档后与 trunk 冲突」、design.md Decision 3;新增场景「只同步 trunk」;fc delta 的记录格式补 `(PR #<号>)`(Minor M2),并加「修正是合并提交」的场景。
- [x] F3(Important I3)进度表:删掉与第 2、3 行重合的末行,改在表的引言里写「用户明确要求修正且归档目录存在 → 不查下表,直接按修正路径处理;没有用户要求时 MUST NOT 自行进入」——用户的要求不是观察到的状态,不该占表的行。守卫断言表恰好 8 行数据、任一行都不含「用户要求修正」、这句话位于查 PR 之前。没有采用评审建议的「表引言加命中优先级 + 第 2 行补指针」。
- [x] F4(Important I4)守卫重写:新节逐句整句钉(界限三条逐字 `deepEqual`、七步的承重从句、护栏三条整句);三条两处出现的禁令改 `countIn === 2` 且新节内恰一处;support / AGENTS 钉连动词的整句;DESIGN 另断言 bullet 整句、两版同一行、在 §8 之下、命令表与第 13 步的半句。先红可复现:新守卫对评审前的文本(`5a0d1d5`)第一句就红。变异复验(一次性副本;评审的 54 个按新措辞重建 + 新文本带来的 31 个):85 个变异,83 个被抓住、2 个存活——存活的两条都是 CHANGELOG 条目(删掉 / 改反;CHANGELOG 按设计不在钉子清单里)。评审第一轮存活的 38 个全部转红,包括三条禁令只改一处的 6 个变体、评审阈值整句拿掉、界限内容改反、记录步骤只剩格式串、推导进度的那句删除;新文本带来的 31 个(合并的不带路径提交、`add -A` 禁令、`merge --abort`、合并提交例外、PR 取号与评审 BASE、旧式护栏的检查路径、测试命令先读清单、「超出」信号、手工出口、mergeability 重查等)全部被抓住。
- [x] F5(Important I5,计划层面)「超出界限」补两条出路的下一句:「先合并再另开 feature」只在 PR 能合并时可用;「暂缓本 PR」= 用户的手工路径(关闭 PR → `mkdir -p speccode/features` + `git mv` 撤销归档,路径限定提交 → creating-worktree … finishing-worktree → 重跑本命令),修正路径 MUST NOT 代做——与护栏「不移回清单」一致。提案里被否的备选改准:否决的是把「重开子变更」做成小修正的路径,不是否决它作为超出界限时的出路。实测:`git mv` 的目标父目录不存在时失败,所以手工路径先 `mkdir -p`。
- [x] F6(Minor M1 / M6 / M7 / M10b)DESIGN 双语与 CHANGELOG 的评审阈值摘要补「命令正文」;第 3 行提示语改「把 trunk 合进来后重跑」;提交类型去掉 `feat`(与界限第 2 条相抵),补 `docs` / `test`;无清单的旧式集成分支那一行注明修正路径的前提不成立(没有归档清单,没有记录位置)。
- [x] F7(Minor M3 / M4 / M5 / M10a)步骤 1 重写:声明在「前置」之后运行;`<PR 号>` 取号同「收尾」第 1 步,取不到省略(提交信息里连同 `for #<PR 号>`);动手前记评审用的 BASE;未提交改动的检查写成可执行的命令(编号 feature 查整个 worktree;旧式查归档目录——归档后清单不在 `speccode/features/` 下,门禁的护栏对它是空检查);PR 状态前提从「仅 OPEN / CONFLICTING」放宽为「未合并」:`MERGED` 不进入,已关闭 / 尚未建 PR 也可以进入(初版与「被关闭 → 处理后重开 PR」的提示、与「保留 worktree」之后的修正都对不上),步骤 7 相应写明 PR 尚未建 → 不推送。
- [x] F8(Minor M8 / M9 / M11 / M12 / M13,评审建议 7,风险判断 1–3)步骤 3:测试命令先读清单「约定」段里 testing 确认写回的,没有再探测;平台相关失败本机复现不了 → 推送后以 CI 为准。界限第 3 条改「改动范围一个提交信息说得清」并列举允许的多提交形态,另加三条「超出」信号。步骤 5 把 `references/`、`hooks/` 归入评审阈值,删除 / 跳过 / 放宽测试视同改行为。步骤 7 推送前把修正与记录呈给用户过目,mergeability 滞后时重查 2–3 次。条目直接 `- [x]` 的含义写进 skill、模板「变更记录」行与 fc delta;skill 的 `description` 提一句修正路径。
- [x] F9 第二轮范围受限复审(BASE `5a0d1d5`..HEAD `baf8d75`):结论「With fixes」(Critical 0 / Important 2 / Minor 12),按 receiving-code-review 逐条核实后处理,见 G 节。
- [x] F10 第三轮范围受限复审(BASE `baf8d75`..HEAD `27c37f9`):结论「With fixes」(Critical 0 / Important 2 / Minor 11),按 receiving-code-review 逐条核实后处理,见 H 节。动手之前把本轮要写的每个出口在一次性仓库里先走了一遍(`verify-i3.sh`,九节),git 事实记进 design.md 的 Context。
- [x] F11 第四轮范围受限复审(BASE `27c37f9`..HEAD `d54a7f7`):结论「With fixes」(Critical 0 / Important 1 / Minor 6),按 receiving-code-review 逐条核实后处理,见 I 节。

## G. 第二轮评审处理(2026-12-03)

- [x] G1(Important I-1,`merge --abort` 丢弃合并期间加进索引的一切)索引核对发现无关文件时的处置写成 `git -C <feature worktree 根> restore --staged -- <那些路径>`(改动留在工作区)再提交,MUST NOT 用 `merge --abort` 清索引;并注明 abort 会连同解决冲突与修正的改动一起丢弃,要留作新子变更起点的先另存。一次性仓库实测(`verify-i2.sh`):旧式检出上 `add -A` 后 abort → 用户的未跟踪文件从磁盘消失、已跟踪文件的改动被还原(exit 0,`git status` 为空);`restore --staged` 后 `commit --no-edit` → 两者保留,合并提交只含相关文件;不 add 就 abort → 两者保留。gwl delta 正文同步,新增场景「合并索引里进了无关文件」。
- [x] G2(Important I-2,步骤 2 已结束合并却把「测试失败」列为 abort 的情形)顺序说清:步骤 2 先结束合并(`commit --no-edit`),步骤 3 才测试;abort 的括号改成「冲突解决不了 / 超出界限」;界限段补「合并已结束而要整体放弃 → `git reset --keep <BASE>`」(`<BASE>` = 第 1 步记下的 HEAD;只退掉未推送的提交,保留未提交的无关改动;MUST NOT `reset --hard`)。没有选评审给的另一个修法(结束合并挪到测试之后):那样修正的改动要在未提交的状态下跨步骤存活,abort 也仍带着 I-1 的风险;先结束合并则测试失败后修正另起提交,放弃走 `reset --keep`。实测:合并结束后 `merge --abort` fatal(exit 128);`reset --keep` 退掉 3 个未推送的提交并保留用户的未暂存改动与未跟踪文件;`reset --hard` 丢掉前者。新增场景「放弃未推送的修正」;守卫另断言新节不再出现「测试失败 / 超出界限」。
- [x] G3(m4、m6,记录怎么进「已经提交的修正」)步骤 4 改成「与记录同一次提交——先按第 6 步写好记录,再用第 6 步的提交命令(修正涉及的路径 + 归档清单)提交,MUST NOT 先单独提交修正再补记录」;评审要求修补 → 修补再提交一次(同一条命令),记录在其中改准;删掉「允许的多提交形态只有…」的闭集;步骤 6 标题改「与修正的提交一起落盘,路径限定;合并提交除外」。不靠 `--amend`。实测(`verify-i2.sh` 第 6、7 节):无冲突自动合并后测试失败 → 路径限定的「修正 + 记录」提交成功且不带走无关改动;评审后的修补用同一条命令再提交。
- [x] G4(m1、m2、m3)步骤 1:查不到 PR → 同表第 4 行问用户,不自行假定;步骤 7:PR 已关闭 → 推送后提示用户重开 PR(或另建)再重跑,PR 尚未建 → 由「单 PR 流程」的菜单接手;表引言句补「归档目录不存在则告知用户修正路径不适用,照常查表」;无清单那一行的括号挪到行首,对它的每个分支都成立。
- [x] G5(m5、m7、m10、m11、m12)有合并提交时评审范围用 `git log --first-parent <BASE>..HEAD` 列出、`git show --cc <合并提交>` 只看解决冲突部分;`<归档日期>`(目录名里的日期)与记录条目的 `<YYYY-MM-DD>`(当天)分开绑定;CHANGELOG 的「半句」改准并补 `restore --staged` 与 `reset --keep`;「只 `git add` 要保留的冲突文件与修正涉及的路径」;场景「归档后的小修正」的 THEN 把记录写在推送之前。
- [x] G6(m8、m9)守卫补钉第二轮评审的 10 处存活(写成 `#0`、同步即 rebase、全量、平台相关失败的条件、步骤 1 的查 PR 命令、在 feature worktree 里改、PR 正文、一律追加提交、步骤 7 标题、`description`),并为第二轮新写的句子加变异。变异复验(一次性副本):113 个变异,111 个被抓住、2 个存活(都是 CHANGELOG 条目,按设计不钉)——前两轮的全部变异按现行措辞重建,加第二轮评审点名的 10 处存活与第二轮新句子的 22 个(abort 的处置、`reset --keep`、步骤 4 的提交顺序、评审范围、`<归档日期>`、查不到 PR 问用户、已关闭 PR 的提示等),全部被抓住。
- 结论「With fixes」(Critical 0 / Important 2 / Minor 12):第一轮的五条 Important 逐条确认到位;两条新 Important 都出在上一轮新写的合并机制里,全部采纳 → G1–G2;Minor 12 条全部采纳 → G3–G6(m9 的 C3 钉子建议在 C3 时落实:(包含两个例外的整句与新增场景标题,gwl 7 个、fc 2 个——第三轮 m8 更正:当时已是 7 个)。
- 评审 K1:Expected 全部相符(三个线性提交、13 个文件、279 / 279 / 0)。一处顺序偏离(git 实测做在 A–C 首次落盘之前)由评审者自己披露,没有影响。作者上一轮记的「85 / 83」只能部分复现:评审者自设的 48 个里 16 个存活——4 个按设计不钉(CHANGELOG 与尚未 syncing 的 delta / design.md),12 个在 skill 里(7 处承重),已由 G6 补钉。

## H. 第三轮评审处理(2026-12-03)

- [x] H1(Important I-A,`merge --abort` 这条出口不经索引核对)步骤 2 的 abort 句改成「合并开着时停下(冲突解决不了 / 超出界限)→ 先按上面的命令核对索引、无关文件同样先移出,再 `git -C <feature worktree 根> merge --abort`」;gwl delta 正文同步(「先 `git restore --staged` 移出再提交或再 abort」)。实测(`verify-i3.sh` 第 4 节):旧式检出上冲突合并 → `add -A` → abort → 用户的未跟踪文件从磁盘消失、已跟踪文件的改动被还原(exit 0);先 `restore --staged` 再 abort → 两者保留。
- [x] H2(Important I-B,`reset --keep` 被拒绝时没有下一步;未提交的半成品没有处置)界限段补整句:先 `git log --oneline --first-parent <BASE>..HEAD` 让用户看到将退掉的提交,并用 `<BASE>..origin/<feature 分支>` 核对这一轮的提交都还没推送(非空 MUST NOT 退);被 git 拒绝(`Entry … not uptodate` / `would be overwritten by merge`,什么都不改)= 工作区里有改动了这些提交也改过的文件的未提交改动——分清是谁的:本次修正自己的半成品 → 按路径另存或丢弃(编号 feature 的 worktree 里可以 `restore --staged --worktree .`;旧式集成分支只 `git -C <主仓根> restore --staged --worktree -- <那些路径>`,MUST NOT 不带路径地 restore 整个检出——形式见下方自纠 (3)),用户的改动 → 停下问用户;处理完重跑;停下时修正的改动还在工作区(未提交)→ 同样问用户。精度:已暂存的无关改动在 `reset --keep` 之后变成未暂存(「保留在工作区,内容不丢」)。gwl 场景「放弃未推送的修正」的 THEN 补被拒的一支。实测(第 5、6 节):合并提交 + 修正提交之后在 `a.txt`(合并提交改过)或 `newfix.txt`(修正提交新增)上留未提交改动 → exit 128(`not uptodate`;已暂存的变体是 `would be overwritten by merge`),`HEAD` 与 status 不变;按路径 restore 后重跑 exit 0,用户的无关改动保留;已暂存的无关改动在成功之后变成未暂存。
- [x] H3(m1、m6)步骤 2:合并结果 = `git diff --name-only HEAD...MERGE_HEAD` 列出的路径加上冲突文件,MUST NOT 对合并结果里的路径 `restore --staged`;MUST NOT 清单补 `add -u`;结束合并 MUST NOT 带 `-a`(核对在提交之前);abort 前另存给出做法(`git diff HEAD -- <修正涉及的路径> > <worktree 之外的路径>.patch`)。实测(第 1–3、9 节):`HEAD...MERGE_HEAD` 与 `merge-base` 写法结果相同;对 trunk 干净改过的 `c.txt` `restore --staged` 后结束合并 → 合并提交里 `c.txt` = feature 一侧内容;核对通过后 `commit -a` → 无关的 `u.txt` 进了合并提交;补丁在 abort 之后仍可 `git apply --check`。
- [x] H4(m11)同步命令改成 `pull --no-rebase --no-autostash origin <default-branch>` 并写明显式 `--no-autostash` 的理由;守卫同步。实测(第 8 节):`merge.autostash=true` 下 `pull --no-rebase` 冲突时打印 `Created autostash`,结束合并时 `Applying autostash resulted in conflicts`,检出里留下 `UU a.txt` 与一条 stash;加 `--no-autostash` 后重叠的本地改动让合并拒绝(exit 2),不重叠的留在工作区。
- [x] H5(m10)步骤 6 的提交命令上方写明新增的文件先 `git add`(路径限定提交不收未跟踪文件,报 `pathspec … did not match any file(s) known to git`)。实测(第 7 节):exit 1;`git add` 之后三个文件同在一个提交里。
- [x] H6(m2、m3、m4、m5)步骤 3 改「继续修(测试通过后修正按第 4 步提交)」;步骤 4 开头写明纯同步没有新的提交、直接到第 5 步;步骤 6 开头写明第 4 步已落盘的记录不重复写,单独的只改清单提交只在「修正是合并提交、没有别的修正、且改动了已交付内容」时发生;gwl 场景「只同步 trunk」补「评审阈值不变」;查不到 PR 而用户给出 PR 号 → `<PR 号>` 取它;表引言的括号改成对「无清单」那一行也成立的写法。自纠(见下方「自纠三处」):步骤 4 的去向初稿写成「直接到第 7 步」,核对时发现它让解决冲突不经评审(评审建议的是第 5 步)——提交前改正,守卫另加变异(第 5 步改回第 7 步 → 红)。
- [x] H7(m7、m8)design.md Decision 5 与 Risks 对齐(「要保留的冲突文件与修正涉及的路径」、`add -u`、合并结果、`-a`、`--no-autostash`、abort 出口的核对),Context 的事实改成编号清单并补第三轮的四条,新增 Decision 12(被拒绝的下一步与纯同步的去向);gwl delta 正文给 `<BASE>` 绑定(= 修正开始前的 HEAD);「按头查 PR」统一成「按 head 查 PR」;计数更正(gwl 7 个新场景,C1 与 proposal 的「场景 +5」→「+7」,G6 的「gwl 6 个」→ 7 个)。
- [x] H8(m9)守卫:步骤 2 加顺序断言(核对索引 → `restore --staged` → `commit --no-edit` → abort 前再核对 → `merge --abort`);钉新节首句;反向断言改成「步骤 2 这一行不含『测试失败』」。另钉第三轮列出的 4 处存活(R01 步骤 1 对 `<feature worktree 根>` 的重新绑定、R06「本节始终在 feature 的检出里运行」、两处理由从句)与第三轮新写的句子。变异复验(一次性副本,`mutate-h-4.py`):145 个,143 个被 A1 抓住、2 个存活——前两轮的全部变异按现行措辞重建,加第三轮点名的 3 处非等价存活(O01 句序、O02 首句、O08 追加句)与第三轮新句子的变异(abort 出口的核对、合并结果的定义、`commit -a`、`add -u`、`--no-autostash`、被拒的下一步、新文件先 `git add`、纯同步的去向、记录不重写、列出的提交带 `--first-parent`、必须都还没推送、处置同时还原索引与工作区等),存活的全是 CHANGELOG 条目(按设计不钉)。
- 结论「With fixes」(Critical 0 / Important 2 / Minor 11):两条 Important 都是修第二轮那两条时留下的边角,全部采纳 → H1–H2;Minor 11 条全部采纳 → H3–H8(m10、m11 是增量之外验证时撞到的既有问题,一并修)。
- 评审 K1:Expected 全部相符(三个线性提交、7 个文件、279 / 279 / 0)。作者上一轮记的「113 / 111」只能部分复现:评审者自己的 68 个里除 CHANGELOG 之外还有 10 个存活——其中 R01、R06 两处近等价变异不在作者的清单里,已由 H8 补钉;「只有 2 个存活」只对作者自己的清单成立。作者记的实测结论(`add -A` 后 abort 删文件、`restore --staged` 后提交保留、合并结束后 abort 是 fatal、`reset --keep` 成功的一支)评审者全部复现,但 G2 的实测没有覆盖被拒的一支(I-B)——本轮的 `verify-i3.sh` 把成功与被拒两支都走了。
- 自纠三处(均在提交之前):(1)步骤 4 的去向初稿写成「直接到第 7 步」——让解决冲突不经评审,改回评审建议的第 5 步;(2)列出将退掉的提交,初稿写 `git log --oneline origin/<feature 分支>..HEAD`——分支从未推送时 fatal(exit 128,`unknown revision`,而「PR 尚未建 → 进入」是支持的入口),不带 `--first-parent` 时合并带进来的 trunk 提交也在列表里;改为 `--first-parent <BASE>..HEAD`(实测 `verify-i3d.sh`:列出的恰是 `reset --keep <BASE>` 退掉的提交),并补「必须都还没推送」的核对(`<BASE>..origin/<feature 分支>` 非空 MUST NOT 退;实测推送之前为空、推送之后非空)。顺带实测确认:`pull.autostash` 不是 git 的设置项(`git help --config` 只列 `merge.autoStash` 与 `rebase.autoStash`),design.md 的事实清单只写 `merge.autostash`。(3)被拒后的处置,初稿写 `restore .` / `restore -- <那些路径>`——只把工作区还原到索引,已暂存的半成品原样留着,`reset --keep` 再次被拒(exit 128);改成 `restore --staged --worktree`(都从 HEAD;实测 `verify-i3e.sh`:已暂存的半成品 `restore .` 之后仍被拒,`restore --staged --worktree .` 之后 exit 0;未暂存的按路径同样有效)。

## I. 第四轮评审处理(2026-12-04)

- [x] I1(Important I-1,「合并结果」用三点 diff 定义在 trunk 重命名文件时漏掉旧路径)合并结果改定义为**合并停下那一刻索引里的路径**:`pull` 冲突停下后、任何 `git add` 之前先取 `git -C <feature worktree 根> diff --cached --name-only` 记下来;提交前再取一次清单与它比对,多出来的只应是修正涉及的路径。没有及时记下的(已经 `git add` 过了)→ 以 `--no-renames` 三点清单加冲突文件加索引里删除(D)、改名(R)的路径保守近似,拿不准的按合并结果处理(不移出),结束合并后 `git show --cc --name-only HEAD` 复核(列表里只应有冲突文件与修正涉及的路径)。没有选评审的最小修法(只给三点 diff 加 `--no-renames`):它盖住文件级改名,盖不住目录搬动。gwl delta 正文与 design.md(事实 3、Decision 5、Risks)同步。实测(`verify-i4.sh` 第 1–4 节):trunk 把 `m.txt` 改名为 `m2.txt` 并改前 4 行、feature 改了同一文件的前 5 行 → 三点清单(重命名检测开)只有 `m2.txt`,索引里是 `D m.txt` + `U m2.txt`,旧路径像「无关文件」,照旧文 `restore --staged -- m.txt` 后合并提交里 `m.txt` 复活、重命名被退回;合并停下那一刻的索引清单是 `m.txt m2.txt`——`add -A`(模拟失误)后再取清单,多出的是 `fix.txt notes.txt u.txt`,前者是修正自己的,后两者是无关文件,移出后合并提交里没有 `m.txt`。目录搬动(trunk 把 `old/` 移到 `new/`、feature 新增 `old/b`):停下那一刻的索引是 `D old/b;M x.txt;R100 old/a new/a;U new/b`,`old/b` 在清单里;`--no-renames` 三点清单(`new/a old/a x.txt`)没有它。提交前自查又改两处(`verify-i4b.sh`):① 快照一句初稿在「冲突在本 worktree 里解决」之后——自上而下读会先开始解决冲突(已经 `git add` 了)才读到「任何 `git add` 之前先记下」,现挪到 `pull` 命令之后;② 复核命令初稿写 `git show --stat --cc HEAD`——实测它输出的是相对第一父提交的全部改动(trunk 带进来的都在里面,看不出无关文件),改成 `git show --cc --name-only HEAD`(只列与两个父提交都不同的文件:冲突解决与修正,无关文件混在里面一眼可见)。
另实测(`verify-i4c.sh`):检出里有已暂存改动时合并根本不会开始(exit 2,`MERGE_HEAD` 不出现),所以「合并停下那一刻的索引」里不会混进用户已暂存的改动;撤掉暂存后合并开始,快照里只有合并结果。
- [x] F12 第五轮范围受限复审(BASE `d54a7f7`..HEAD `c561b8d`):结论「With fixes」(Critical 0 / Important 1 / Minor 5),按 receiving-code-review 逐条核实后处理,见 J 节。
- [x] F13 第六轮范围受限复审(BASE `c561b8d`..HEAD `8fa103c`):结论「Ready」(Critical 0 / Important 0 / Minor 9),按 receiving-code-review 逐条核实后处理,见 K 节。
- [x] I2(m1)未推送的核对写成可执行的判断并挪到 reset 之前:`git -C <feature worktree 根> rev-parse --verify --quiet origin/<feature 分支>` 只看退出码——非 0 = 分支从没推过(没有已推送的提交);0 → `log --oneline <BASE>..origin/<feature 分支>` 非空 MUST NOT 退。实测(第 5 节):从未推送 exit 1,推过 exit 0(成功时它仍会打印对象名,所以写明只看退出码)。design.md 事实 5 与 Decision 12 补记。
- [x] I3(m2)半成品的「另存」给出做法(同 abort 前:新增的文件先 `git add` 才进得了补丁)、「丢弃」写明从未 `git add` 的新文件 restore 碰不到、丢弃时一并删掉或另存;abort 前另存的命令改为 `git diff --binary HEAD -- <修正涉及的路径> > "$(mktemp -d)"/pr-stage-fix.patch`(二进制文件进得了补丁;补丁有具体去处,不落在检出里)。实测(第 6 节):带着已暂存新文件的 `--binary` 补丁在 abort 之后 `git apply --check` 通过。
- [x] I4(m3)步骤 4 改成「不写记录的纯同步第 4 步没有要做的提交(合并提交已在第 2 步结束合并时落地),直接到第 5 步」——有合并提交时「没有新的提交」字面不成立。守卫同步。
- [x] I5(m4)tasks.md H2 括号里记的处置形式回填成与 skill 一致(`restore --staged --worktree`,见「自纠三处」(3))。
- [x] I6(m5)gwl 场景「合并索引里进了无关文件」的 WHEN 补「或合并开着而停下(冲突解决不了 / 超出界限)」,THEN 改成两条出口都先移出、再分别结束合并 / abort,并写明 MUST NOT 对合并结果里的路径这么做。
- [x] I7(m6)守卫:`countIn(section, 'merge --abort') === 2`(两处都在步骤 2——一处是「MUST NOT 用 abort 清索引」的禁令、一处是合并开着时的出口——步骤 3 末尾追加「测试失败时合并还开着 → merge --abort」这类变异因此转红);顺序断言的标记扩到七个(记下合并结果 → 解决冲突的 `git add` → 提交前再取清单 → `restore --staged` → `commit --no-edit` → abort 前再核对 → `merge --abort`),并断言每个标记在步骤 2 这一行恰出现一次。追加在别处的相反句子本就超出 `includes` 守卫的能力,不钉。变异复验(一次性副本,`mutate-h-5.py`):160 个,158 个被 A1 抓住、2 个存活——前三轮的全部变异按现行措辞重建,加第四轮新句子的变异(快照在 `git add` 之前、比对规则、三点 diff 的禁令、没有快照时的近似、rev-parse 判断及其位置、新文件条款、`--binary`、`merge --abort` 的出现次数等);存活的全是 CHANGELOG 条目(按设计不钉)。
- 结论「With fixes」(Critical 0 / Important 1 / Minor 6):Important 是修第三轮 m1 时新写进去的(三点 diff 在重命名下的缺口),采纳评审的稳妥修法 → I1;Minor 6 条全部采纳 → I2–I7。
- 评审 K1:Expected 全部相符(三个线性提交、7 个文件、279 / 279 / 0);第三轮的 13 条逐条有落点;作者自纠的三处评审者逐一核实改对了。作者上一轮记的「145 / 143 / 2」只能部分复现:评审者自己的 68 个里 9 个存活——6 个按设计不钉(CHANGELOG、尚未 syncing 的 delta 与 design.md),3 个在 skill 里(两个追加类、一个句序),都在 m6 的范围之内,已由 I7 处理其可钉的部分。
- 方法上的教训:第三轮把合并结果写成一条「看起来可执行」的取法(三点 diff)而没有在重命名 / 目录搬动下演练——新写的 git 取法要按它可能漏掉的情形演练(重命名、目录搬动、相似度低的改动),不只是按它声称覆盖的情形。

## J. 第五轮评审处理(2026-12-04)

- [x] J1(Important I-1′,两次清单都开着重命名检测)合并结果改用 **`AUTO_MERGE`**:`git -C <feature worktree 根> diff --name-only --no-renames HEAD AUTO_MERGE`。ort 策略(默认)在冲突停下时写下 `AUTO_MERGE`(`git-merge(1)` 有记载),它等于那一刻索引与 HEAD 之差,之后的 `git add` 不改变它,合并结束或 abort 之后消失——所以不再需要「任何 `git add` 之前先记下」的快照,取法不依赖时机;提交前取 `git diff --cached --name-only --no-renames` 与它比对。两次清单都带 `--no-renames`:每次都是「与 HEAD 不同的全部路径」,只随 `git add` / `git rm` 增减(评审建议的修法)。`AUTO_MERGE` 不存在(非 ort 策略)时才退回「冲突停下那一刻的索引清单」,再没有时做保守近似。比对看两个方向(评审建议 2):多出来的只应是修正涉及的路径,少了的只应是解决冲突时有意删掉的路径。实测(`verify-i5.sh` 第 1–5 节):冲突停下时 `git diff --cached --name-only`(重命名检测开)只列 `p2.txt s2.txt new/a.txt` 等新路径,`--no-renames` 列出 `p.txt p2.txt s.txt s2.txt old/a.txt new/a.txt`;`AUTO_MERGE` 的清单在两种设置下与索引清单逐项相同;修正把干净改名的 `s2.txt` 改一行后,带重命名检测的第二次清单多出 `s.txt`(I-1′ 复现),带 `--no-renames` 时多出的只有修正的文件,与 `AUTO_MERGE` 比对同样只有修正的文件、少了的为零;`add -A` 之后 `AUTO_MERGE` 清单不变,`commit --no-edit` 之后它消失(exit 1);abort 之后同样消失;`diff.renames=false` 下 `AUTO_MERGE` 清单照常可得(索引的 `--name-status` 里没有 R 条目);`pull.twohead=resolve`(非 ort)下 `AUTO_MERGE` 不存在,索引清单照常可取。gwl delta、design.md(事实 3、Decision 5、Risks)同步。入口状态自查又补一处(`verify-i5b.sh`):`git pull --no-commit`(或 `pull.no-commit`)下干净合并也停在提交之前(`MERGE_HEAD` 与 `AUTO_MERGE` 都在),git 同样拒绝路径限定提交——原文只说「出现冲突时」,照做会在第 4 步撞上 `cannot do a partial commit during a merge`;条件改成「`pull` 之后 `MERGE_HEAD` 还在(出现了冲突,或用户的配置让合并不自动提交)」。(`-c merge.commit=false` 对 `git pull` 不生效,pull 自己提交。)另实测(`verify-i5c.sh`、`verify-i5d.sh`):`pull.ff=only` 下不带 `--no-rebase` 的 `git pull` 在分叉的分支上 fatal(exit 128),同步命令带着显式 `--no-rebase`,合并照常进行——不需要再加 `--no-ff`。再一处(`verify-i5f.sh`):`AUTO_MERGE` 在「trunk 删除、feature 修改」的 modify/delete 冲突里不列该路径(树里是 feature 的版本,与 HEAD 相同),索引里它是未合并态——保留并再改它(这是解决冲突,不是修正路径)时它会「多出来」;合并结果因此加上冲突停下时用 `git diff --name-only --diff-filter=U` 记下的冲突文件(目录搬动、双方修改的冲突 `AUTO_MERGE` 都列,实测与索引清单逐项相同;feature 删除、trunk 修改的方向也列),没记下的看 `MERGE_MSG` 末尾 `# Conflicts:` 的注释行(解决之后仍在)。「少了的」相应放宽为「解决冲突时有意处理的路径(删掉,或内容变得与 HEAD 相同)」。(第六轮 m1 / m9 之后定稿为「合并停下时取 A / U / I 三份清单,A 加 U 与 I 一致时用 A 加 U、否则用 I」,见 K1;「`pull.no-commit` 不是配置项」见 K4;本条记的是当时的第一版。)
- [x] J2(m1)`--cc --name-only` 复核:期望改成「冲突文件、两侧都改过而自动合并的文件与修正涉及的路径」,出现其余路径 = 合并提交卷进了无关文件 → 停下报告用户(合并提交未推送,可按界限段处置);「少了」的方向由提交前的双向比对负责(复核命令看不出)。复核只保留在保守近似那一支(主路径靠 `AUTO_MERGE` 比对,不再需要它)。
- [x] J3(m2)abort 被拒(`Entry … not uptodate`,什么都不改、合并仍开着)= 这些文件上还有没 `git add` 的改动:要留的先用另存的命令存成补丁,不要的 `git restore` 掉,再 abort。实测(第 6 节):未暂存改动落在合并改过的 `c.txt` 上 → exit 128;`git restore -- c.txt` 后 abort exit 0。
- [x] J4(m3、m4)守卫的标记表加入「冲突在本 worktree 里解决」等八个标记(各恰一次、升序)——快照句取消后自纠 ① 不再适用,但「先解决冲突、再定义/比对」的读序仍有钉子;保守近似里冲突文件给出取法(`git add` 之前 `git diff --name-only --diff-filter=U` 的输出;已经加了又没记下的,三点清单里没有的 `A` 态路径一律按合并结果处理——盖住 `diff.renames=false` 下目录搬动产生的 `new/b.txt`)。
- [x] J5(m5、建议 3)界限段改成「按路径另存之后丢弃,或直接丢弃」(只另存不丢弃,`reset --keep` 仍会被拒);abort 一句写准:丢弃的是已暂存的改动,从未 `git add` 的新文件会留在检出里(实测第 7 节:abort 之后 `half.txt` 仍在磁盘上);守卫断言消息、I7 与提交说明里的「两条出口」改准成「一处禁令、一处出口」。
- [x] J6 变异复验(一次性副本,`mutate-h-6.py`;补上冲突文件之后的最终数):175 个,173 个被 A1 抓住、2 个存活——前四轮的全部变异按现行措辞重建,加第五轮新句子的变异(`AUTO_MERGE` 的定义与 `--no-renames`、双向比对、非 ort 时的退路、复核的期望与下一步、abort 被拒的下一步、「另存之后丢弃」等);存活的全是 CHANGELOG 条目(按设计不钉)。
- 结论「With fixes」(Critical 0 / Important 1 / Minor 5):Important 仍是「合并结果」取法的一个残余(第四轮修法自己的命令),采纳评审的建议(`AUTO_MERGE` + `--no-renames`)→ J1;Minor 5 条全部采纳 → J2–J5。
- 评审 K1:Expected 全部相符(两个线性提交、5 个文件、279 / 279 / 0);第四轮的 7 条逐条有落点;两处自纠评审者逐一核实改对了;评审者首轮的一条 Minor(「另存的补丁对没 `git add` 的冲突文件不存内容」)被它自己的实测推翻并撤下。作者上一轮记的「160 / 158 / 2」只能部分复现:评审者自己的 49 个里 6 个存活——4 个按设计不钉,2 个在 skill 里(快照句的位置、追加类),前者已随快照句的取消而消失、后者超出 `includes` 守卫的能力。
- 方法上的教训:连续三轮(第三轮 m1 → 第四轮 I-1 → 第五轮 I-1′)的 Important 都出在同一个取法上,每轮修的只是上一轮文字暴露的那一面。新写一个「取法」时先问它依赖哪些默认行为(重命名检测、相似度阈值、策略),再问它是否依赖代理的执行时机;评审者本轮的建议(用 git 自己在冲突停下时写下的 `AUTO_MERGE`)比作者自己设计的「及时记下」稳——**优先找 git 已经持久化的事实,而不是让代理去维护一份快照**。


## K. 第六轮评审处理(2026-12-04)

- 结论「Ready」(Critical 0 / Important 0 / Minor 9):评审者在一次性仓库里把 14 种冲突形态各走一遍,合并停下那一刻「索引与 HEAD 不同的路径」逐项等于 `AUTO_MERGE` 的路径加未合并的路径;它首次落盘时列为待核实的一条 Important(`pull.ff=only` 下 `--no-rebase` 是否盖得过配置)被它自己的实测推翻并撤下。按「一轮没有 Important 即收敛」的约定,评审循环到此为止——本节的处理不再发起下一轮;每一条都是评审者自己给出的修法,落地前在一次性仓库演练(`verify-i6.sh`、`verify-i6b.sh`)。
- [x] K1(m1、m9、建议 1)被拒的合并会留下一个内容不是合并结果的 `AUTO_MERGE`,ort 的下一次冲突合并会重写它,非 ort 的不会——只看「`AUTO_MERGE` 存在」会把旧引用当成这次合并的结果(把 trunk 的全部改动认成无关文件;三重非默认条件才触发)。改法:合并停下时先取三份清单——A(`git diff --name-only --no-renames HEAD AUTO_MERGE`,读不到记作空)、U(`git diff --name-only --diff-filter=U`)、I(`git diff --cached --name-only --no-renames`)——**A 加 U 与 I 一致 → 合并结果 = A 加 U(它不随之后的 `git add` 改变);不一致或 A 读不到 → 合并结果 = I**。「`AUTO_MERGE` 不存在」这个非 ort 的判断随之由一致性判据替掉。实测(`verify-i6.sh` 第 1 节):内容冲突 + 干净改名 + 两侧都改而自动合并 + trunk 单侧删除、modify/delete + 二进制 add/add(A 为空)、rename/rename(1to2)三种形态下 A ∪ U 与 I 逐项相同;(`verify-i6b.sh`)与 trunk 重叠的未暂存改动让 ort 的 pull 被拒(exit 2)并留下 `AUTO_MERGE`,同一检出里 `pull.twohead=resolve` 下的冲突合并不重写它 → A ∪ U ≠ I(差 `c.txt s.txt`),回到 ort 后又被重写、重新一致。取清单的句子挪到「冲突在本 worktree 里解决」之前(读序 = 执行序:自上而下读到「记下冲突文件」时可能已经 `git add` 过了),守卫的首标记随之在前。U 的例子补上二进制文件的 add/add(评审建议 2)。
- [x] K2(m2)解决冲突时有意新增的路径(rename/rename 解到第三个名字、file/directory 冲突解成改名)算修正涉及的路径——它们两边都不在,照旧文会在提交前「多出来」、被当成无关文件移出索引。实测(`verify-i6.sh` 第 5 节):解到 `final.txt` 后它在提交前的清单里多出来。
- [x] K3(m3)abort 被拒的处置补全:要留的另存之后同样 `git restore` 掉(只另存不 restore,再 abort 仍被拒——第五轮 m5 在界限段指出的同一处读法),不要的直接 restore 掉(第五轮实测 `git restore -- c.txt` 后 abort exit 0,与评审本轮的 D4 一致)。
- [x] K4(m4、m6)「如 `pull.no-commit`」不是配置项(`git help --config` 没有 `pull.no-commit` 与 `merge.commit`),例子改成「合并是用 `--no-commit` 做的」;design.md 与本文件 J1 的说法同步更正(J1 保留原文、加注)。`rev-parse --git-path MERGE_MSG` 在旧式检出上给相对路径、cwd 不在根时读不到,改用 `rev-parse --path-format=absolute --git-path MERGE_MSG`(实测两种检出都给绝对路径;评审的脚本自己在这里踩过——见下方评审 K1)。
- [x] K5(m5、m7)保守近似支里「三点清单里没有的 `A` 态路径一律按合并结果处理」删掉——非 ort 下没有目录搬动,它点名要盖住的情形不会出现,实际效果只是把 `add -A` 卷进来的未跟踪文件留在合并提交里;靠事后的 `--cc` 复核。比对补「少了的出现其余路径」的下一步(合并结果被移出了索引 → 停下,把它放回索引:工作区里还是合并内容的 `git add -- <路径>`,合并删掉的文件 `git rm --cached -- <路径>`;实测第 4 节放回后少了的为零);U 的说明改准成「`git add` 之后才空」。
- [x] K6(m8)文档口径跟上 skill:gwl 场景「放弃未推送的修正」与正文里的「另存或丢弃」改「另存之后丢弃、或直接丢弃」;gwl 正文写明合并结果 = 合并停下那一刻索引与 HEAD 不同的路径(与 `AUTO_MERGE` + 未合并路径逐项相同;不一致或读不到时用那份索引清单),条件里的「用户的配置让合并不自动提交」改「合并是用 `--no-commit` 做的」;design.md Decision 5 的「少了的」、Risks 的「加上冲突文件」、事实 3 的「除未合并的冲突文件外等于那一刻的索引」都改准,二进制 add/add 补进例子。
- [x] K7 变异复验(一次性副本,`mutate-h-7.py`):206 个,204 个被 A1 抓住、2 个存活——前五轮的全部变异按现行措辞重建,加本轮新句子的变异(三份清单、一致性判据的两个分支、U 补的冲突文件、新路径算修正路径、少了的下一步、`--path-format=absolute`、另存之后 restore、取清单在读到解决冲突之前等);存活的全是 CHANGELOG 条目(按设计不钉)。
- 记为已知限制(评审的观察,不计入):`pull.twohead=octopus` 下需要真合并时 `git pull` 直接报 `Merge requires file-level merging`(exit 2),同步命令没有下一步——两头的 octopus 不是合理配置。
- 评审 K1:Expected 全部相符(四个线性提交 `7f434ad` → `3f49311` → `6524fe3` → `8fa103c`、5 个文件、279 / 279 / 0);第五轮的 9 条逐条有落点(m5 在 gwl 场景里没跟改,已由 K6 补上);需要加精度的五处各有落点——`pull.no-commit`(K4)、「`AUTO_MERGE` 等于那一刻的索引」对未合并的冲突文件不成立(K6)、「175 / 173 / 2 只能部分复现」(变异清单在仓库之外、无法逐行核对;最终数见 K7)、二进制 add/add 的例子(K1、K6)。评审者自设的 64 个变异里 11 个存活——6 个按设计不钉,5 个是追加在步骤 2 末尾的相反句子(超出 `includes` 守卫的能力,已知缺口)。评审者披露过一处过程偏离:它的一次脚本因相对路径读到了 worktree 里的 `.git` 文件(只读,没有写入)——正是 m6 指出的那个坑。


## 评审处理(code review,2026-12-03)

- 结论「With fixes」(Critical 0 / Important 5 / Minor 13)。Important I1–I5 全部采纳 → F1–F5;Minor M1–M13 全部采纳 → F2、F6–F8(M12 的「syncing 后复核 CHANGELOG」留到 C3 时做);评审建议 1–3、5–7 采纳(建议 4 即 I5);风险判断 1–3 的低成本建议采纳;风险判断 4 的记录位置维持不变,`Speccode-Fix` trailer 是范围外的将来项(记进 design.md 的 Non-Goals)。
- **两处没有照评审建议的写法**:I1 选了「合并提交不带记录、记录紧随其后」(评审的 (b)),不是 `--no-commit` 的 (a),理由见 F1;I3 把用户要求移出进度表(引言句),不是加命中优先级,理由见 F3。
- 评审 K1 的三处精度:① E1 的「12 个变异全部被抓住」按自然读法成立,但三条禁令要两处都改才红——已在 E1 里注明,并由 F4 的 `countIn` 补上;② 任务书说的「成对」实际是各自只断言子串出现——已由 F4 改为整句与同行断言;③ 例外不在 design.md 的八条 Decisions 里——已补进 Decision 3,连同 I1 的合并提交例外。
- 过程披露的核实:评审者在 worktree 里误建过一个未跟踪文件 `a.txt`(`&&` 链在 `cd` 之前断开后,链后用 `;` 分隔的命令照常执行),已自行删除。我核对 `git status --porcelain --ignored` 为空、HEAD 仍为 `5a0d1d5`、提交线性。这条偏离的成因与本仓控制器约定一致:失败必须中断的链只用 `&&`。


## 收尾路由(不设勾选)

syncing(有 delta:`git-workflow-lifecycle`、`feature-checklist`;同步后做 C3)→ archiving → finishing-worktree → finishing-feature。
