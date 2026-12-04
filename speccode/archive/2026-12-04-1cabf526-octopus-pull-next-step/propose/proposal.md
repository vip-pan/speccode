---
tier: 1
---

# Proposal: octopus-pull-next-step

> 命令正文的缺陷修复。Tier 1:改一处命令正文、它的守卫与一条规格 delta(`git-workflow-lifecycle` 的「finishing-feature 单 PR 流程」只多一句、多一个 scenario),由 `/speccode:applying` 按 TDD 实现;design.md 精简(Decisions 不空)。

## Why

`finishing-feature`「PR 阶段的修正」第 2 步与 trunk 同步用的命令是 `git -C <feature worktree 根> pull --no-rebase --no-autostash origin <default-branch>`。正文只交代了一种后续——「`pull` 之后 `MERGE_HEAD` 还在」(冲突停下,或停在提交之前);其余情况读作 pull 完成。用户配置了 `pull.twohead=octopus` 时还有第三种出口,正文没有下一步(2026-12-04 一次性仓库实测,git 2.50.1,`verify-j7.sh`,11 组场景 134 项断言):

- trunk 与 feature 分支改到同一个文件——改的是不同行、本可干净合并时也一样——pull 退出 2、没有 `MERGE_HEAD`、没有 stash,HEAD 与检出都不变(演练过的形态;`AUTO_MERGE` 只在检出里有已跟踪文件的未暂存改动时留下——第一轮评审后的更正;带子模块且 `submodule.recurse=true` 时有例外,见「风险与已知边界」);输出 `error: Merge requires file-level merging` / `Trying really trivial in-index merge...` / `Nope.` / `Merge with strategy octopus failed.`。octopus 不做文件级合并,也不会退回去换策略。
- 各改各的文件、或可以快进时,同一条命令照常成功(octopus 的 in-index merge / 快进)——不是「配了 octopus 就一定失败」,而是只在需要文件级合并时失败,平时碰不到。
- 后果:只按「`MERGE_HEAD` 还在?」判断的代理会把这次失败读成「pull 完成、没有冲突」而继续第 3 步——feature 分支其实没有同步 trunk。

同样以非零退出、`MERGE_HEAD` 不在结束的还有三种,正文对它们同样没有交代:远端连不上(pull 退出 1);工作区里与 trunk 重叠的未提交改动(`--no-autostash` 下快进形态退出 1,分支已分叉时 ort 拒绝、退出 2,输出「Your local changes … would be overwritten by merge」);检出过程中必需的过滤器失败(如 LFS 对象拉不下来——退出 128、没有 `MERGE_HEAD`、HEAD 与索引不动,工作区却是半成品,再跑一次还可能再改——分支已分叉时每次重跑都再改一次,可以快进时重跑被拒、状态不变;第一轮评审的实验,作者重演于 `verify-j10.sh`,重跑的两种形态是第二轮评审的实验,作者重演于 `verify-j11.py`)。

## What Changes

- `skills/finishing-feature/SKILL.md`「PR 阶段的修正」步骤第 2 条:pull 命令那一句之后、「`pull` 之后 `MERGE_HEAD` 还在」之前插入三句(读序 = 执行序):
  - 判据:`pull` 以非零退出而 `MERGE_HEAD` 不在(`git -C <feature worktree 根> rev-parse --verify --quiet MERGE_HEAD` 退出码非 0)= 这次 pull 没有正常结束(冲突停下时 `MERGE_HEAD` 在、退出码 1;快进与干净合并退出码 0),MUST NOT 当作已同步继续到第 3 步;检出未必原样(例如检出过程中过滤器(如 LFS)失败时会留下半途的改动,重跑还可能再改),以 `git -C <feature worktree 根> status --porcelain` 为准。
  - 出路:`git -C <feature worktree 根> config --get pull.twohead` 输出 `octopus` → 用点名策略的同一条命令重跑 `git -C <feature worktree 根> -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`(只对这一条命令生效,MUST NOT 改用户的配置),只重跑这一次;重跑之后按同一套判断继续(退出 0 = 已同步;`MERGE_HEAD` 在 = 合并停下,按下文处理;仍以非零退出而 `MERGE_HEAD` 不在 → 按下句报告并停下)。
  - 兜底:此时配置不是 `octopus`,或重跑后仍以非零退出而 `MERGE_HEAD` 不在 → 原样报告最后一次 `pull` 的输出(重跑过时连同第一次的)与 `git -C <feature worktree 根> status --porcelain`,停下请用户处理。
- `specs/git-workflow-lifecycle/spec.md`(delta):MODIFIED「finishing-feature 单 PR 流程」——正文「与 trunk 同步 MUST 用合并(…)」之后加同一条规则,块末追加 scenario「同步的 pull 没有正常结束」;其余正文与 14 个 scenario 逐字不动(delta 的 requirement 块由脚本从主规格切出)。经 syncing 合进主规格。
- `tests/cli.test.mjs`:
  - PR 阶段修正那一节的门禁用例:新文字的三句整句钉子,连同第 2 步原有的 12 条收进一个清单;**第 2 步从它的第一行到第 3 步之前的全部内容必须等于这 15 条按序拼接**——第 2 步里任何新增、删除、改写都变红,在它下面另起一行续写或另起一段也一样;读序断言(夹在 pull 命令那一句与「`pull` 之后 `MERGE_HEAD` 还在」之间);`pull.twohead` 在第 2 步只以「`config --get pull.twohead`」与「`-c pull.twohead=recursive …`」两种形态出现。
  - 新增真实仓库演练用例(十二个场景),命令从正文取:同步 pull 按「与 trunk 同步时做合并:」这个引子取后面反引号里的命令;被拒 pull 那三句里的每一条 `git -C <feature worktree 根> …` 命令按出现次序取出、与期望清单比对后执行(占位符绑定,经 `sh -c`)。场景:真冲突(重跑停在冲突)、同文件不同行(重跑干净合并)、配置写在全局文件、linked worktree;各改各的文件与快进照常成功;远端连不上、工作区有与 trunk 重叠的未提交改动两种「失败另有原因」的入口(重跑后同样失败,兜底的 `status` 命令如实报告);没有 octopus 配置时同一条命令停在冲突(缺口只在 octopus 下存在);检出过程中必需的过滤器失败(HEAD 不动、工作区是半成品);`merge.autostash=true` 下的重跑与同步 pull 本身(不 stash,无关的脏文件原地保留);`pull.rebase=true` 下同步 pull 停在合并冲突上。裸远端显式 `-b main`(不依赖环境里的 `init.defaultBranch`);演练用例的每个 git 进程关掉系统级与全局 git 配置(场景 3 自带全局文件);每个仓库挂 `t.after`。
  - syncing 之后:主规格那组钉子加新句子与新 scenario 的标题(tasks 的 D1)。
- `CHANGELOG.md`:新开 `[Unreleased]` 段,加一条 Fixed。

## Capabilities

- `git-workflow-lifecycle`(修改):「finishing-feature 单 PR 流程」多一句(同步的 pull 没有正常结束时的下一步)与一个 scenario。不改 verb、tool、契约版本与门面文档(它们只指向这一节)。

## Impact

- 代码:命令正文、规格、守卫;引擎不动。
- 测试:全量 +1(新增演练用例,约 6 秒);主规格的钉子在 syncing 之后补。
- 风险与已知边界:
  - 判 octopus 靠配置值而不是输出文字——`Merge with strategy octopus failed` 会随 git 的语言环境本地化(git 自带翻译;本机的 Apple Git 在 `zh_CN.UTF-8` / `fr_FR.UTF-8` 下仍输出英文,本地化没法在本机实证,只是不拿英文句子当判据的理由)。配置是 `octopus` 而失败另有原因时,重跑一次只是白跑,结果同样落到兜底。
  - 判据句不断言 git 留下了什么(第一轮评审 I-3:初版写「检出没有变化」,在带必需 smudge 过滤器的仓库里不成立)。写的是「这次 pull 没有正常结束」而不是「合并没有做成」。带子模块的仓库里合并之后子模块更新失败的形态(第二轮评审的实验,作者重演于 `verify-j11.py`、`verify-j12.py`):`submodule.recurse=true`、子模块工作区里有与新指针冲突的本地改动时,pull 退出 1、没有 `MERGE_HEAD`,合并提交却已经落地;配置是 octopus 时重跑仍以 1 退出(不会报 Already up to date)→ 都落到「报告并停下」,不到第 3 步。这种写法是对的;演练用例不含子模块站点,记为已知边界。
  - 检出是半成品时(过滤器失败)再重跑一次还可能再改一次;正文因此写「只重跑这一次」,并以 `status --porcelain` 为准。
  - 第 2 步(从第一行到第 3 步之前)由钉子重建之后,往第 2 步里追加相反规则的变异也抓得住;这一节其余各步与别处的存在性钉子仍有 `speccode/archive/2026-12-04-1fe6795b-pr-stage-fix-path/propose/tasks.md` 的 G / H / I 三节记下的边界(往句末追加相反规则;第二轮评审实测,「写配置的句子挂到第 4 步行尾」对全量也存活)——`pull.twohead` 的白名单因此放到整个 skill 上,其余各步的逐步重建记后续项。
  - 不给「工作区有未提交改动时与 trunk 同步」写新的出路(先提交修正再同步之类):按兜底报告并停下,另记后续项。
  - **被拒的 octopus 合并会还原子模块工作区里的未提交改动**(作者在第二轮评审之后实测,`verify-j13.py`、`verify-j14.py`,git 2.50.1):`submodule.recurse=true` 且子模块工作区里有未提交改动时,需要文件级合并的 `git pull` / `git merge` 在 octopus 下虽然退出 2、超项目里什么都不合并,`git-merge-octopus` 内部跑的 `git read-tree --reset -u` 会递归进子模块,把子模块工作区还原成它自己的 HEAD——子模块里的未提交改动被丢弃、不留 stash,超项目的 `status --porcelain` 为空,输出里没有任何提示;不带 `submodule.recurse`、或不用 octopus(停在冲突上,子模块的改动原样)时没有这件事。这是 git 在这组配置下的行为,改动前的同一条 pull 一样,命令层面看不到;正文、规格与 CHANGELOG 因此不在 octopus 的拒绝上写「什么都不改」。可能的后续项:配置是 octopus 时第一次 pull 就点名策略(不经过拒绝那一步),或同步前对 `submodule.recurse` 给出提示——都要先演练,另开变更。
  - 演练用例的每个 git 进程都关掉系统级与全局 git 配置(第二轮评审 M-2:此前只有场景 8 这么做,开发机全局配置里写着 `pull.twohead=octopus` 时场景 9 会红——评审者的环境探针,作者复现并验证修后通过);全量在 `GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null` 下通过(第一轮评审 I-2 之后)。别的真实仓库用例(归档清单的提交步骤、测试分支循环、冲突标记守卫)仍读开发机的全局配置,全局 `merge.strategy=octopus` 下会红——不在本变更范围,记后续项。
- 不做:改引擎;改用户的 git 配置;`exploring` 里尽力而为的 `git pull`(失败只告警);门面文档与 AGENTS.md(它们只指向这一节,不写同步命令的细节);「未提交改动时同步」的出路(见上);`testing` 的 `git merge --no-ff --no-edit` 在 octopus 下同样被拒(那里已有「非零退出而没有冲突文件 = 不是冲突 → 报告并建议重建」的处理,原因可以借用这次的配置探测——评审者的后续项)。
