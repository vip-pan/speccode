# Tasks: octopus-pull-next-step

> Tier 1:`/speccode:applying` 逐条实现。A1 → A2 是一组 TDD(先红、后绿)。基线:`main` 全量 285(`5ca69b6`)。
> 演练先于文字(`verify-j7.sh`、`verify-j8.sh`,一次性仓库,git 2.50.1;事实清单见 design.md 的 Context):octopus 在需要文件级合并时拒绝 pull(退出 2、没有 `MERGE_HEAD`、什么都不改),点名策略重跑后进入真正的合并;配置值是判据;远端连不上与未提交改动重叠也是「非零且没有 `MERGE_HEAD`」;钩子拒绝合并提交时 `MERGE_HEAD` 还在。

## A. 命令正文与守卫(TDD)

- [x] A1 `tests/cli.test.mjs` 先红。① PR 阶段修正那一节的门禁用例加钉子:新文字的三句整句;位置与次序(夹在 pull 命令那一句与「`pull` 之后 `MERGE_HEAD` 还在」之间,先后次序)。② 新增用例「the sync pull of the PR-stage fix path: octopus refuses it without leaving a trace and the named-strategy rerun starts the merge; its rules rest on rehearsed git behaviour (real repositories)」:命令从正文取(两条 pull 命令、`MERGE_HEAD` 探测、`config --get`),真冲突 / 同文件不同行 / 配置在全局文件 / linked worktree 四种入口,重跑的三种出口,远端连不上与未提交改动重叠两种「失败另有原因」的入口,各改各的文件与快进,没有 octopus 时的默认行为;每个仓库挂 `t.after`。确认红。
- [x] A2 改 `skills/finishing-feature/SKILL.md`「PR 阶段的修正」步骤第 2 条:在 pull 命令那一句之后插入判据、出路、兜底三句(措辞见提案),让 A1 转绿。

## B. 记录与验证

- [x] B1 `CHANGELOG.md`:新开 `[Unreleased]` 段(在 `[0.9.1]` 之上),加一条 Fixed(缺口、后果、修法、规格与演练用例)。
- [x] B2 全量 `node --test ./tests/*.test.mjs` 全绿(285 + 1 = 286)。变异验证(一次性副本,先 `git init && git add -A`):删掉三句中的任一句;重跑命令去掉 `-c pull.twohead=recursive` / 改成 `config pull.twohead recursive`(改用户配置)/ 去掉 `--no-autostash` / 去掉 `--no-rebase` / 换成 `pull --rebase` / 换成 `merge -s ort`;「MUST NOT 当作已同步」删掉或改成「可以继续」;判据改成只看退出码 / 只看 `MERGE_HEAD`;探测命令换成一个在 worktree 里读不到的路径写法;把这段挪到「`MERGE_HEAD` 还在」那句之后;三句次序对调。基线先绿,记 KILLED / SURVIVED / INVALID。(2026-12-04 实测:`mutate-j-1.py`,26 个变异——25 个被抓住、1 个存活、0 个无效。被抓住的:三句各自删掉;「MUST NOT 当作已同步继续」删掉或反过来写;探测命令换成 `test -f .git/MERGE_HEAD` 或删掉(单点变异下先死在钉子上;评审者把钉子与用例里的常量一起改时,才由演练用例在 linked worktree 场景抓住);重跑命令去掉点名策略、去掉 `--no-autostash`、去掉 `--no-rebase`、改成写配置、改成空值覆盖、改成 `pull --rebase`、改成 `merge -s ort`(同上;锁步改时由演练用例在「远端连不上」场景抓住);配置探测换成别的键;删掉「MUST NOT 改用户的配置」;改成按输出文字判定;兜底改成「按已同步继续」;三句挪到「`MERGE_HEAD` 还在」那句之后;S2、S3 对调;退出码对调;把拒绝收窄到同一行;「合并没有做成」反过来写;删掉「重跑之后按同一套判断继续」;报告里去掉 `status`。存活的 1 个是往句末追加相反规则——存在性钉子的边界,记入提案的已知边界。第一次运行有 3 个变异因锚点少写反引号而 INVALID,修正锚点后重跑,全部被抓住。)另:演练用例从 `sh -c` 取回的输出是修剪过的,文件内容与 porcelain 行的比对改用未修剪的输出(两处都是用例自己的笔误,与正文无关)。
- [x] B3 code review(BASE = propose 提交 `73e89ab`):范围 = 正文、守卫、delta、三份文档、CHANGELOG。第一轮结论「With fixes」(Critical 0 / Important 3 / Minor 9),处理见 C 节与「评审处理」;第二轮见文末。

## C. 第一轮评审后的修正(2026-12-04)

> 结论「With fixes」(Critical 0 / Important 3 / Minor 9)。评审者的每条结论先在一次性仓库里重演(`verify-j10.sh`,93 项断言全过:过滤器失败的三种形态与 octopus 下的次序、`AUTO_MERGE` 的条件、快进与分叉两种形态的退出码、autostash、`-b main`),再改文字。

- [x] C1(Important I-3)判据句不再断言 git 留下了什么:「合并没有做成,检出没有变化」改成「这次 pull 没有正常结束」「检出未必原样(例如检出过程中过滤器(如 LFS)失败时会留下半途的改动,重跑还会再改),以 `git -C <feature worktree 根> status --porcelain` 为准」。(「重跑还会再改」在第二轮评审后改成「重跑还可能再改」,见 E1。)评审者措辞里的「HEAD 没动」没有采用——合并之后的子模块更新失败当时没有演练,可能 HEAD 已动,同样不该写成事实(第二轮评审实测 HEAD 确实会动,见 design 事实 11)。
- [x] C2(Important I-1)第 2 步的 15 条整句钉子收进清单 `STEP2_PINS`,加重建相等断言:第 2 步从第一行到第 3 步之前的全部内容 === 15 条钉子按序拼接加一个换行——第 2 步里任何新增、删除、改写都变红(自测时另抓到一个洞:只盯第 2 步那一行时,在它下面另起一行续写或另起一段插一句话能存活,`712fd0f` 补上);两条只认特定拼法的反向断言换成整个第 2 步上的 `pull.twohead` 白名单。
- [x] C3(Important I-2)建站 `init -q --bare -b main`;演练用例与全量都在 `GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null` 下跑过:2 / 2、286 / 286(改前隔离运行 1 / 2、285 / 286,评审者 F.3)。
- [x] C4(Minor N-4)演练用例的命令改为真的从正文取:同步 pull 按「与 trunk 同步时做合并:」取后面反引号里的命令;被拒 pull 三句里的每条 `git -C <feature worktree 根> …` 命令按次序取出、与期望清单比对后执行。注释、design、提案、CHANGELOG 的说法同步;B2 里两处「演练用例抓住」的说法改准;tasks 里的用例名改对(N-5)。
- [x] C5(Minor N-9;兼 I-3 的事实)演练新增四个场景:9 检出过程中必需的过滤器失败(非零、没有 `MERGE_HEAD`、HEAD 不动、工作区是半成品——兜底的 `status` 命令把它列出来);10 `merge.autostash=true` + 无关脏文件 + 真冲突 + octopus(重跑不 stash,脏文件 abort 之后还在);11 同上而没有 octopus(压同步 pull 自己的 `--no-autostash`);12 `pull.rebase=true` + 真冲突(同步 pull 停在合并冲突上、`MERGE_HEAD` 在——压 `--no-rebase`)。兜底的 `status --porcelain` 在场景 1 / 6 / 7 / 9 里真的跑并断言输出。
- [x] C6(Minor N-1 / N-2 / N-3 / N-6)措辞:「只重跑这一次」「→ 按下句报告并停下」;兜底以「此时」开头、报告「最后一次 `pull` 的输出(重跑过时连同第一次的)」;delta 重建(分句写「这次 pull 没有正常结束;检出未必原样」,括号挪到 MUST 之后,scenario 改名「同步的 pull 没有正常结束」,THEN 只留 WHEN 之内到得了的分支);CHANGELOG 条目跟着改。
- [x] C7(Minor N-8)事实精度写进 design:被拒的八爪鱼 pull 在检出里有已跟踪文件的未暂存改动时留下 `AUTO_MERGE`;与 trunk 重叠的未提交改动在快进形态退出 1、分支已分叉时退出 2。
- [x] C8 变异复验(一次性副本,`mutate-j-2.py`;基线先绿):50 个变异全部被抓住、0 存活、0 无效。① 正文单点变异 31 个(K01–K31):三句各自删掉、「MUST NOT 当作已同步继续」删掉或反过来写、探测命令换掉或删掉、重跑命令的七种改法、配置探测换键、「MUST NOT 改用户的配置」删掉、按输出文字判定、兜底改成继续、三句挪位与对调、退出码对调、拒绝收窄、「没有正常结束」反过来写、「只重跑这一次」删掉、「检出未必原样」改回「检出没有变化」、「以 status 为准」删掉、「连同第一次的」删掉、兜底丢掉「此时」;② 评审者第一轮存活的追加类变异 8 个(重试循环插在三句之前或第二句之后、写配置带或不带 `--local`、rebase 出路、「视为已同步」挂在 `MERGE_HEAD` 那句之后、倒过来的规则副本挂在第 2 步末尾)全部被第 2 步的重建相等断言抓住——上一轮存活的 K26(第三句句末追加相反规则)现在也被抓住;③ 锁步变异 9 个(正文、它的钉子与演练的命令清单一起改):同步 pull 去掉 `--no-autostash`(L08)、去掉 `--no-rebase`(L09)、兜底的 `status` 改成查主仓(L06)——只有演练用例变红(L08 / L09 死在场景 11 / 12;L06 先死在命令清单比对上——兜底命令不再以 `git -C <feature worktree 根>` 开头,取出来 3 条、清单 5 条,还没走到场景;第二轮评审 M-8 更正,此前这里写成死在场景 1 / 6 / 7 / 9);重跑命令的五种改法与探测命令换成路径判断(L01–L05、L07)演练用例自己也变红,门禁用例同时因读序标记与白名单里残留的字面量变红。L06 第一次运行因我把 `status` 命令在两个文件里的出现次数数错而 INVALID,改成按上下文定位后重跑,被抓住;④ 在第 2 步下面另起一行(RM20)或另起一段(RM21)插入一句话——补上「到第 3 步之前」之前存活,补上之后被抓住。

## D. syncing 之后(合并主规格时做)

- [x] D1 syncing 把 delta 合进主规格之后,主规格那组钉子加新句子、新 scenario 的标题与它的 THEN 行(加进 `tests/cli.test.mjs` 既有的规格钉子列表,紧随 syncing 的提交),变异核对主规格上的这几句。(2026-12-04 实测:syncing 提交 `cd6f1a2`——合并前核对「delta 减分句与 scenario == 主规格现块」、合并后核对「delta 的 requirement 块 == 主规格的块」、重跑报告已同步;钉子提交 `f525314`、`02fdf5e`:五条钉子(分句两句、scenario 的标题 / WHEN / THEN)从合并后的主规格按锚点切出,另加两条「相邻」断言——分句两句与其后的「合并停下时(…」句之间不插任何东西,scenario 恰为三行、其后是下一个 requirement;`mutate-j-3.py` 27 个规格变异全部被抓住,首轮存活的 2 个(句末追加相反规则)由相邻断言抓住;全量 286 / 286。)

## 收尾路由(不设勾选)

syncing(先核对「delta 去掉新句与 scenario == 主规格现块」,再把 delta 合进主规格;合并后核对 delta 的 requirement 块 == 主规格的 requirement 块,再跑一遍无 diff)→ D1 → archiving → finishing-worktree → finishing-feature。

## 评审处理(code review,2026-12-04,第一轮)

- 结论「With fixes」(Critical 0 / Important 3 / Minor 9):三条 Important 全部采纳 → C1–C3;九条 Minor 全部处理 → C4–C7 与 C2(C6 含 N-1 / N-2 / N-3 / N-6);评审者建议措辞里的「HEAD 没动」未采用,理由见 C1。Recommendation 5(`testing` 的 `git merge --no-ff --no-edit` 在 octopus 下同样会被拒,那里已有安全的处理、原因可以借用这次的配置探测)记为后续项,不在本次范围。
- 评审者的实验:作者重演了支撑三条 Important 与 N-8、N-9 的那些(`verify-j10.sh`,93 项断言全过);配置来自环境变量与 worktree 级配置、`merge.strategy` 不被 pull 读取、大小写不同的值、`pull.ff=only`、多头 `MERGE_HEAD` 的探测、三种钩子这几组没有重跑,按评审者报告记入 design 并注明出处。
- Expected 七项:提交链、正文只有一行变化、测试的结构、delta、全量 286 / 286、CHANGELOG、引擎与其它文件无 diff——相符。两处不符属实:简报写「四条命令从正文取」,实现当时是常量经断言钉在正文上(→ C4);「不依赖开发机的全局 git 配置」不成立(→ C3)。
- 评审者自设的 20 个变异里 9 个存活:6 个是追加类(M05、M06、M10、M11 是存在性钉子的边界;M07、M18 是负向断言的洞 → C2),2 个是演练没压到的旗标与命令(M13、M17 → C5),M07 兼跨两类。C2、C5 之后的复验见 C8。
- 过程披露的核实:评审者两条命令的 `cd` 或参数里出现过主仓路径(一条 git 用 `-C` 指向 worktree,一条脚本启动即崩,评审者称均未读写主仓)。作者核实主仓没被动过:HEAD `5ca69b6`、分支 `main`、未跟踪文件与发版收尾后的快照逐字节一致、tag 只有 `v0.9.0` 与 `v0.9.1`。

## E. 第二轮评审后的修正(2026-12-04)

> 结论「Yes」(Critical 0 / Important 0 / Minor 8)。八条 Minor 全部按评审者的修法落地,每条先重演;评审循环到此为止(某一轮没有 Important 即停)。评审者的每条结论与作者的实测见 design 的事实 8、11、12。

- [x] E1(Minor M-1)判据句括号里的「重跑还会再改」改成「重跑还可能再改」:过滤器失败之后重跑,分支已分叉时每次都再改一次,可以快进时被拒(退出 1)、状态不变——作者重演于 `verify-j11.py`(评审者 G2 的六个站点)。钉子清单同步。
- [x] E2(Minor M-2)演练用例的每个 git 进程关掉系统级与全局 git 配置(`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=/dev/null`;场景 3 自带全局文件时覆盖后者):此前只有场景 8 这么做,开发机全局配置里写着 `pull.twohead=octopus` 时场景 9 会红(评审者的环境探针;作者在改动前的副本上复现——`the working tree carries a half-made merge`,actual 为空——并验证修后在「只有 octopus」与「octopus + rebase + ff=only + autostash + init.defaultBranch=master」两份全局配置下都通过)。
- [x] E3(Minor M-3)场景 9 不再钉半成品的精确形态(` M a.txt` + ` D big.bin`):只断言 `status --porcelain` 非空、且与兜底命令的输出相同——正文声称的只有这两点;精确的两行留在注释里(Linux 的 git 上是否逐字相同没法在本机实证)。
- [x] E4(Minor M-4 (b))`pull.twohead` 白名单的作用域从第 2 步扩到整个 skill:「写配置的句子挂到第 4 步行尾」原本对全量也存活(评审者 O4),现在被抓住。(a) 其余各步的形状断言不采纳——评审者的第一版在未变异的正文上就红(第 6 步下面本来就有代码块与续行),修订版没有演练过,而且那六步是 #82 交付的内容;不提 `pull.twohead` 的相反规则挂在别步句尾仍然抓不住,记后续项。
- [x] E5(Minor M-5、M-7)CHANGELOG 与 design 里的「整行」改成「(到第 3 步之前)整块」(CHANGELOG 那一处同时补上缺的右括号);「同 G / H / I」写出路径。
- [x] E6(Minor M-8)C8 里 L06 的死因改准(见上)。评审者建议的锁步变异(兜底命令仍以 `git -C <feature worktree 根>` 开头、但换成 `log --oneline -1`,钉子与演练的命令清单一起改)作者跑了:KILLED——只有演练用例变红,死在场景 1 的断言 `and the fallback command reports exactly that`(兜底命令的输出不再是空),门禁用例照常绿:场景里对兜底命令输出的断言有牙。
- [x] E7(评审建议 4 与作者的实测)子模块的两种形态写进 design 的事实 11、12 与提案的已知边界;octopus 的拒绝不再写「什么都不改」(规格 delta 的括号、CHANGELOG、提案):`submodule.recurse=true` 时被拒的 octopus 合并会还原子模块工作区里的未提交改动(作者实测,`verify-j13.py`、`verify-j14.py`)。
- [x] E8 复验(`mutate-j-4.py`,一次性副本;基线先绿):58 个变异——56 个被抓住、2 个存活、0 个无效。① 正文单点变异 32 个(K01–K32;K32 是把「可能再改」改回无条件的说法)全部被抓住;② 插入类 14 个:第 2 步里的 10 个(RM05–RM21)由重建相等断言抓住,挂在第 1 / 3 / 4 / 5 步的 4 个写配置变体(O1、O2、O4、O4b,含 `--global` 拼法)由整个 skill 上的白名单抓住;③ 锁步 10 个(L01–L10):L08、L09 只有演练用例变红(场景 11 的「脏文件原地保留」、场景 1 的「octopus 拒绝」),L06 只有演练用例变红(死在命令清单比对上),L10 见 E6;④ 记在案的边界 2 个(B1、B2:不提 `pull.twohead` 的相反规则挂在第 4 步行尾、或第 7 步之后另起一段)按预期存活。全量 286 / 286(常规配置、隔离配置各一次)。

## 评审处理(code review,2026-12-04,第二轮)

- 范围 `cf43066..fc569aa`(只看第一轮的修法)。结论「Yes」(Critical 0 / Important 0 / Minor 8):第一轮的 I-1…I-3、N-1…N-9 十二条逐条关闭;八条 Minor 全部采纳 → E1–E7,其中 M-4 的 (a) 没有采纳(理由见 E4)。评审循环到此为止。
- 评审者的实验:作者重演了支撑 M-1 的 G2(六个站点,`verify-j11.py`)与 G1(子模块,`verify-j11.py` / `verify-j12.py`),其余变异没有全部重跑,按报告记入 E4 / E6 的只限重演过的那些。
- 评审者的 G1 引出的两项实测(作者,`verify-j12.py`–`verify-j14.py`):octopus 配置下子模块更新失败之后重跑仍以 1 退出(落到兜底,不会静默通过);被拒的 octopus 合并在 `submodule.recurse=true` 时还原子模块工作区里的未提交改动(design 事实 12)→ E7。
- Expected 七项:相符(评审者 F 节;两条钉子用例约 5 秒,简报说约 6 秒)。
- 过程披露的核实:评审者两次因上游流错误中断,报告分三次写成(中断不影响内容,每一节写完才跑下一步);主仓路径没有出现在任何命令里;20 份一次性副本与 3 个一次性实验根目录全部删除,系统临时目录无残留;变异 16 次、git 实验 3 个,都在上限内。作者核实主仓没被动过:HEAD `5ca69b6`、分支 `main`、未跟踪文件与发版收尾后的快照逐字节一致、tag 只有 `v0.9.0` 与 `v0.9.1`。
- 本轮报告写成之后、评审者没有再看过的改动:E1–E8(都是本轮 Minor 的修法与事实更正;正文只动了「可能」两个字,规格 delta 只删了一个不再成立的括号断言,没有新的规则文字)。
- 评审点名的范围外跟进(记后续项):其余六步的存在性钉子;重跑命令自己的 `--no-rebase` 没有带 `pull.rebase=true` 的站点(演练靠分支已分叉、`pull.rebase` 未配置时的退出 128 抓住它);别的真实仓库用例仍读开发机的全局配置。
