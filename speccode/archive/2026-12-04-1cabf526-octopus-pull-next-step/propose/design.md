# Design: octopus-pull-next-step

## Context

- 「PR 阶段的修正」第 2 步的同步命令:`git -C <feature worktree 根> pull --no-rebase --no-autostash origin <default-branch>`(显式 `--no-rebase` 盖过用户的 `pull.rebase` / `pull.ff=only`;显式 `--no-autostash` 不让 autostash 挪走未提交的改动)。正文只交代了「`MERGE_HEAD` 还在」这一种未完成状态。
- 主规格 `git-workflow-lifecycle` 的「finishing-feature 单 PR 流程」逐字写着这条命令与 autostash 的理由;`tests/cli.test.mjs` 逐句钉着这一节与主规格。
- git 的事实(2026-12-04 一次性仓库实测,git 2.50.1;`verify-j7.sh` 11 组场景 134 项断言、`verify-j8.sh`、`verify-j9.sh`、第一轮评审后的 `verify-j10.sh` 93 项断言、第二轮评审后的 `verify-j11.py`–`verify-j14.py`;标「评审者」的出自第一轮评审的实验,作者没有重跑):
  1. `pull.twohead=octopus` 且 trunk 与本分支改到同一个文件(不同行、本可干净合并时也一样)→ pull 退出 2,没有 `MERGE_HEAD`、没有 stash,HEAD 与检出不变(演练过的形态;例外见事实 12);输出 `Merge with strategy octopus failed`。`AUTO_MERGE` 只在检出里有已跟踪文件的未暂存改动时留下(干净检出、或只有未跟踪文件时不留;评审者 E2,`verify-j10.sh` b 复现),它不影响重跑之后的三份清单(评审者:A ∪ U 与 I 一致)。各改各的文件(in-index merge)与快进照常成功。`git merge origin/main` 同样退出 2(merge 自己也读 `pull.twohead`);`git rebase` 的 pick 停在第一条、没有冲突文件。
  2. 同一条 pull 加 `-c pull.twohead=recursive` → 真正开始合并:冲突 → 退出 1、`MERGE_HEAD`、`AUTO_MERGE`、`UU`;干净 → 退出 0、合并提交。重跑之后配置仍是 octopus(只对那一条命令生效)。配置在全局文件(`GIT_CONFIG_GLOBAL`)、检出是 linked worktree 时结果相同;评审者另证:配置来自 `GIT_CONFIG_COUNT` / `GIT_CONFIG_PARAMETERS`、或只写在 worktree 级配置(`extensions.worktreeConfig`)里时,探测读得到、`-c` 压得过。
  3. `git config --get pull.twohead`:配置在任一层级都读到同一个生效值(输出 `octopus`,退出 0);未配置时退出 1。评审者另证:`git pull --no-rebase` 不读 `merge.strategy`;大小写不同的值(`Octopus`)是坏值(pull 退出 1、`Could not find merge strategy`、没有 `MERGE_HEAD`),探测输出不等于 `octopus`,落到兜底。
  4. 远端连不上 → pull 退出 1(不是 128;不存在的本地路径、`file://`、ssh 失败三种都一样,`verify-j9.sh`),没有 `MERGE_HEAD`,什么都不改。工作区里与 trunk 重叠的未提交改动(`--no-autostash`)→ 快进形态退出 1、分支已分叉时 ort 拒绝并退出 2(`Merge with strategy ort failed.`,留下 `AUTO_MERGE`;`verify-j10.sh` c),都没有 `MERGE_HEAD`。两种在 octopus 配置下重跑后结果相同。
  5. `git rev-parse --verify --quiet MERGE_HEAD`:合并开着 → 退出 0(输出被合并的头;评审者:多头合并进行中同样退出 0);没开着 → 退出 1;linked worktree 里一样(`.git` 是文件,不能直接看路径)。
  6. 合并提交被 `pre-merge-commit` / `prepare-commit-msg` / `commit-msg` 钩子拒绝 → 「Not committing merge」,退出 1,`MERGE_HEAD` 还在;`post-merge` 钩子失败 → 退出 0,合并已提交。所以「非零退出且 `MERGE_HEAD` 不在」不会在合并提交前后因钩子出现。
  7. 本机 Apple Git 在 `zh_CN.UTF-8` / `fr_FR.UTF-8` 下仍输出英文(没带翻译);git 支持本地化,所以不拿英文句子当判据。
  8. 检出过程中必需的过滤器失败(评审者 E9;`verify-j10.sh` a / a2 / a3 复现):仓库带 `.gitattributes` 的 `filter`,克隆之后才配置、`smudge` 命令失败且 `required=true`(LFS 对象拉不下来的形态)。需要干净合并时 pull 退出 128,没有 `MERGE_HEAD`,HEAD 与索引不动,工作区是半成品(` M a.txt`、` D big.bin`);快进形态相同;再跑一次同一条 pull 还可能再改一次:分支已分叉时每次重跑都再改一次(工作区在「` M a.txt` + ` D big.bin`」与「只剩 ` D big.bin`」之间来回),可以快进时重跑被拒(退出 1,`Your local changes … would be overwritten by merge`,状态不变)——第二轮评审的实验,作者重演于 `verify-j11.py`。octopus 配置下:第一次 pull 被拒(2),重跑撞上过滤器。判据与「MUST NOT 当作已同步继续」都对;「检出没有变化」不成立。
  9. `merge.autostash=true` + 无关的脏文件 + 真冲突(`verify-j10.sh` d):带 `--no-autostash` 的 pull / 重跑停在冲突上,脏文件原地保留、`stash list` 为空、没有 `MERGE_AUTOSTASH`,abort 之后还在;不带 `--no-autostash` 时脏文件被挪走(`MERGE_AUTOSTASH` 在,`status` 只剩 `UU a.txt`)。
  10. `git init --bare` 不带 `-b`(评审者 F.1;`verify-j10.sh` e):裸远端的 HEAD 跟着环境的 `init.defaultBranch`;隔离系统与全局配置后是 `master`,随后的 `clone` 退出 0 却什么都不检出(stderr 一句 warning)。本机能过是因为 Apple 命令行工具的系统配置里有 `init.defaultBranch=main`。
  11. 子模块更新失败(第二轮评审 G1;作者重演于 `verify-j11.py g1`、`verify-j12.py`):`submodule.recurse=true`、子模块工作区里有与新指针冲突的本地改动时,同步 pull 在合并提交落地之后更新子模块失败 → 退出 1、没有 `MERGE_HEAD`、HEAD 已动(分叉形态是合并提交,快进形态是快进),子模块停在旧指针、本地改动原样,超项目 porcelain ` M sub`。配置不是 octopus → 兜底报告并停下;配置是 octopus、而各改各的文件或可以快进时第一次 pull 就这样退出,重跑仍以 1 退出(同一条报错,不会报 Already up to date)→ 同样落到兜底,不到第 3 步。
  12. **被拒的 octopus 合并还原子模块工作区**(作者实测,`verify-j13.py`、`verify-j14.py` 七个变体):`submodule.recurse=true`、子模块工作区里有未提交改动,而 octopus 拒绝一次需要文件级合并的 pull / merge 时——退出 2、超项目里什么都不合并,但子模块工作区被还原成它自己的 HEAD:未提交改动被丢弃、不留 stash、超项目 porcelain 为空、输出里没有任何提示(`GIT_TRACE=1`:`git-merge-octopus` 跑 `git read-tree -v --reset -u <树>`,它递归进子模块执行 `git read-tree -u --reset <子模块 HEAD>`)。trunk 没有动子模块指针时也一样;不带 `submodule.recurse`、不带 octopus(停在冲突上,子模块的改动原样)、或只跑 `git fetch`(含递归)时没有这件事。

## Goals / Non-Goals

- Goals:同步 pull 的每一种出口都有下一步;失败的 pull 不被读成「已同步」;octopus 配置下不改用户配置就能完成同步。
- Non-Goals:改引擎;替用户改 git 配置;「工作区有未提交改动时同步」的新出路;`exploring` 的 `git pull`;`testing` 的合并命令在 octopus 下的措辞。

## Decisions

1. **规则写成「非零退出 + `MERGE_HEAD` 不在」的一般判据,octopus 只是它第一种已知原因。** 远端连不上、未提交改动重叠、过滤器失败也是这个形态(事实 4、8),只写 octopus 的话这些仍会被读成「pull 完成」。兜底是报告最后一次 pull 的输出与 `status --porcelain`、停下请用户处理,不替用户猜原因。
2. **判 octopus 用配置值,不用输出文字。** 输出随语言环境本地化(事实 7);`git config --get pull.twohead` 在仓库配置、全局配置、linked worktree 里读到同一个生效值(事实 3)。配置是 octopus 而失败另有原因时,重跑一次只是白跑,结果同样落到兜底(事实 4)。
3. **出路是同一条命令点名策略重跑:`-c pull.twohead=recursive`,只重跑这一次。** 被否的备选:(a) 让用户改配置——把每次同步都会碰到的坑留给用户,改全局配置也不是命令该做的事;(b) `git merge -s ort origin/<default-branch>`——失败的那次 pull 已经 fetch 过,可行,但多一条命令与一个要解释的前置条件;(c) `pull --rebase`——正文禁止 rebase 已推送的分支,而且 octopus 配置下 pick 同样停在第一条;(d) `-c pull.twohead=`(空值)——实测无效。「只重跑这一次」与「→ 按下句报告并停下」是第一轮评审 N-1 后加的:初版的「按同一套判断继续 … → 同下」字面上包含再重跑的条件。
4. **位置:紧跟 pull 命令那一句,在「`pull` 之后 `MERGE_HEAD` 还在」之前。** 读序 = 执行序:先看到出口的三分法(退出 0 / `MERGE_HEAD` 在 / 非零且不在),再进冲突处理。
5. **规格 delta 只多一句、多一个 scenario;scenario 追加在 requirement 块末尾。** MODIFIED 的正文按主规格原文整段带上(未改动的部分逐字相同——delta 由脚本从主规格切出)。syncing 时先核对「delta 去掉新句与 scenario == 主规格现块」(主规格自切出 delta 之后没被别人改过),合并之后核对「delta 的 requirement 块 == 主规格的 requirement 块」,再跑一遍无 diff。主规格的钉子在 syncing 之后补(tasks D1):applying 结束时全量必须全绿,钉子先于合并写进去会红。scenario 的 THEN 只写 WHEN 之内到得了的分支(第一轮评审 N-6);分句里的括号挪到 MUST 之后,免得被读成只在「改到同一个文件」时适用。
6. **判据句不断言 git 留下了什么(第一轮评审 I-3)。** 初版写「合并没有做成,检出没有变化」:后半句在过滤器失败时不成立(事实 8)。现在写「这次 pull 没有正常结束」与「检出未必原样,以 `status --porcelain` 为准」。评审者建议的措辞里有「HEAD 没动」——没有采用:合并之后的子模块更新失败那时没有演练过,合并提交可能已经落地(第二轮评审实测确实如此,事实 11);判据句只说命令该怎么判断,不替 git 下结论。
7. **第 2 步(到第 3 步之前)整块由钉子逐字重建(第一轮评审 I-1)。** 初版的两条反向断言只认 `--global` 与 `config pull.twohead recursive` 两种拼法、只看被拒 pull 那个片段:`config --local …` 或挪到第 2 步末尾的同一句话都活得下来。现在第 2 步的 15 条整句钉子收进一个清单,加一条「第 2 步从第一行到第 3 步之前 === `STEP2_PINS.join('')` 加一个换行」:第 2 步里任何新增、删除、改写都变红——只盯第一行时,在它下面另起一行(续行,或空行加段落)插一句话能存活,作者自测时抓到并补上——比黑名单可靠,也把「往第 2 步句末追加相反规则」这个存在性钉子的边界关掉了。`pull.twohead` 的白名单在第二轮评审后放到整个 skill 上(M-4):它挡住任何提到 `pull.twohead` 的写配置,不管挂在哪一步(实测「写配置的句子挂到第 4 步行尾」原本对全量也存活);其余六步仍是整句的存在性钉子(往句末追加相反规则的边界)——逐步重建与「一步恰一行」的形状断言(第 6 步下面本来就有代码块与续行,评审者的第一版在未变异的正文上就红)记后续项,见 `speccode/archive/2026-12-04-1fe6795b-pr-stage-fix-path/propose/tasks.md` 的 G / H / I 三节。
8. **测试:整句钉子 + 重建相等 + 读序断言 + 真实仓库演练。** 演练用例的命令从正文取(第一轮评审 N-4):同步 pull 按引子取后面反引号里的命令,被拒 pull 那三句里的每条 `git -C <feature worktree 根> …` 命令按次序取出、与期望清单比对后执行——正文里的命令一改,取出来的就是改后的命令。十二个场景:真冲突、同文件不同行、配置在全局文件、linked worktree、各改各的文件与快进、远端连不上、未提交改动重叠、没有 octopus 时的默认行为、过滤器失败、autostash 下的重跑与同步 pull 本身、`pull.rebase=true`。建站显式 `-b main`(事实 10);演练用例的每个 git 进程关掉系统级与全局 git 配置(第二轮评审 M-2),场景 9 只断言 `status --porcelain` 非空且与兜底命令的输出相同(M-3);兜底的 `status` 命令在场景 1 / 6 / 7 / 9 里真的跑。

## Risks

- 代理只看「`MERGE_HEAD` 还在?」→ 判据句写明 MUST NOT 当作已同步继续到第 3 步;整句钉住。
- 输出被本地化 → 判据不依赖输出文字(决策 2)。
- 重跑也失败 → 兜底报告并停下;正文写明只重跑这一次。
- 第 2 步整块钉死之后,改第 2 步的任何文字都要同时改钉子清单——这是有意的:这一步是代理照着执行的命令。
- 这一步之外的存在性钉子仍有「往句末追加相反规则抓不住」的边界(同 `speccode/archive/2026-12-04-1fe6795b-pr-stage-fix-path/propose/tasks.md` 的 G / H / I 三节);第二轮评审实测「写配置的句子挂到第 4 步行尾」对全量也存活——`pull.twohead` 的白名单因此放到整个 skill 上,其余各步的逐步重建记后续项。
- 检出是半成品时重跑还可能再改一次(事实 8)→ 以 `status --porcelain` 为准、只重跑一次;半成品的清理留给用户(兜底停下)。
- 带子模块的仓库:合并之后的子模块更新失败(事实 11)→ 兜底报告并停下,不到第 3 步;判据句不写「合并没有做成」是对的(演练用例不含子模块站点,记为已知边界)。被拒的 octopus 合并还原子模块工作区里的未提交改动(事实 12)→ 命令层面看不到(status 为空),记为已知边界与后续项;正文与规格因此不在 octopus 的拒绝上写「什么都不改」。

## Open Questions

无。
