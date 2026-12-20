---
name: testing
description: "Test in-flight sub-changes together before they land: real-merge their branches into a disposable test branch based on trunk or a configured shared test branch and run the recorded test sources in a dedicated test worktree (测试分支循环) Interact in the user's language; ask when it cannot be determined."
---

> **引擎可用性(lite 探测)**:命令开始时运行 `command -v speccode`——在场则一切照本命令正文调用引擎;不在场(lite 模式)则本命令内的 `speccode <verb>` 调用按下列降级表替换,其余步骤照常执行:
>
> - `read-config` → `cat "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.speccode/config.json"`(主仓根定位;文件缺失 = 未初始化,按各命令的未初始化分支处理)
> - `write-config` → 仅 init / reset:手写或手改 config(JSON 数行,可 review);其余写类 verb 不可用
> - `plugin-root` → 本 skill 目录的上两级(`<skill base>/../..`;宿主加载 skill 时报告的 base directory)
> - `default-branch` → `git symbolic-ref --short refs/remotes/origin/HEAD`(剥 `origin/` 前缀),失败则依次 `git rev-parse --verify -q refs/heads/main`、`refs/heads/master`,全败兜底 `main`
> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)
> - `backup-config` → `cp` 主仓根 `.speccode/config.json` 为同目录 `config.json.bak.<timestamp>`(时间戳同引擎:`date -u +%Y-%m-%dT%H-%M-%S.000Z`,文件名即时间序;只保留最新 5 份;config 不存在则跳过)
> - `query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch` → **编排不可用**:lite 模式不支持并行编排;依赖之的命令中止并提示安装引擎(`npm i -g speccode` 或宿主 PATH shim)后重跑

临时模式把在飞的子变更**真实合并**进一个基于 trunk、可丢弃、可随时重建的测试分支,在 speccode 自管的测试 worktree 里按清单记录的测试来源做集成测试。位于 archiving 与 finishing-worktree 之间,可选;测试通过后再逐个 `/speccode:finishing-worktree`。参数:`--ask`(重新询问测试来源与命令)、`--clean`(只移除测试 worktree 与分支)。测试分支永远不是事实来源——冲突与修复回到子变更 worktree 与 feature 分支解决。

配置含 `test_branch` 时，使用已有的团队共享目标作为基准。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;lite 模式下本命令照常运行(核心是纯 git):`<worktree_dir>` 直接取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根;两种模式同一规则,不经锚点段,见第 3 步)。
1. `speccode read-config --cwd .` 加载 config;完整引擎（检查返回的 config）和 lite（解析原文件）均先检查配置。读取失败、解析失败或现有文件不是 JSON 对象（含数组、字符串、数字、布尔值和 null）时提示修正并退出，禁止进入临时模式或执行清理。只有确认文件缺失才按未初始化处理，提示先 `/speccode:init` 并退出。按 `test_branch` 键是否存在分流：存在 →「共享提测」；缺省 → 原临时模式。两种模式复用下列路径、feature 与清单定位步骤。
2. **判定 feature**(`<主仓根>` 的取法见第 3 步):当前分支被某个在飞 feature 的清单「子变更状态表」分支列收录(先看这一条:单子变更沿用父标题,它的 worktree 在同一个路径下带着父清单的副本,按清单路径会误判成 feature;在飞 feature 的发现规则同 `/speccode:status` 总览——本地分支上带清单、且不出现在任何清单分支列的)→ `<feature 分支>` = 那个 feature(在子变更 worktree 里运行;多于一个 → 列出请用户选);否则当前检出的分支带清单(`git -C <主仓根> cat-file -e <当前分支>:speccode/features/<slug>/feature.md`,`<slug>` = 分支名 `/` 之后的部分)→ `<feature 分支>` = 当前分支;否则列出在飞 feature 让用户选,没有 → 报错「没有在飞的 feature」并退出。
3. 取主仓根与 worktree 根:`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`(键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)(约定相对**仓库根**;git 把相对路径解析到当前工作目录,所以下文凡向 git 传路径一律 `git -C <主仓根>` 与绝对路径);`speccode default-branch --cwd .` 取 `branch` 记作 `<default-branch>`。`<测试 worktree>` = `<worktree_dir>/test/` 的绝对路径(`worktree_dir` 相对时是 `<主仓根>/<worktree_dir>/test/`,绝对时是 `<worktree_dir>/test/`);`<测试分支>` = `test/<default-branch>`。
4. **读清单**(只读,从 feature 分支上读):`<父 slug>` = `<feature 分支>` 的 slug 段;`git -C <主仓根> show <feature 分支>:speccode/features/<父 slug>/feature.md`。文件不存在 → 报错「该 feature 没有清单文档,请先在 feature 分支上建立」并退出。解析出「子变更状态表」与「约定」段的「测试来源」「测试命令」两条(两条缺失不报错,留给「测试约定」处理)。
5. **写回位置**(回写清单时用):`git -C <主仓根> worktree list --porcelain` 里分支名等于 `<feature 分支>` 的那一行 → `<写回位置>` = 该 worktree 的路径(旧式集成分支就是主仓检出本身);没有 → 报错「feature 分支没有检出,无法回写清单」并打印 `git -C <主仓根> worktree add <worktree_dir>/<feature 分支> <feature 分支>`,退出。

`--clean` 优先于两种模式的提测步骤，跳至下方保护检查。缺省模式在菜单、复用或重建前也必须先通过本检查。

**共享清理保护**：在清除 test_branch 之前检查原值。禁止删除远端、按名称认领本地分支或移除手工检出；归属不明、脏文件、未推送的独有提交一律保留并报告。仅对核实归属的共享检出执行 testing「共享清理预检」，先核实上游再移除，预检失败必须保留完整检出和分支并报告。共享清理结束即退出该资源处理，不能进入强制删除或远端删除询问。即使共享目标叫 test/main 也一样。

先用主仓的 git worktree list --porcelain 核对唯一真实路径 <worktree_dir>/test/ 和 refs/heads/test/<default-branch>，并读取该检出的 git reflog show --format="%H %gs" HEAD。共享配置存在时按 testing「共享提测」核验创建记录和基准，另要求状态干净且本地 HEAD 是最新已核实远端目标的祖先。目标不可用、校验失败或检出缺失时保留本地资源并报告，结束该资源处理。

即使配置已移除，发现 speccode-shared-test: 记录仍保留并报告，禁止临时复用、重建、推送或清理。临时模式仅在路径和分支均空闲时允许新建，清理时两者均不存在则直接跳过该资源。已有资源必须同时匹配上述路径和分支，且 HEAD 最早的非空操作说明恰为 speccode-temp-test:refs/heads/test/<default-branch>: updating HEAD。记录缺失、手工检出、分支单独残留或归属不明时保留并停止该资源的操作。

### 共享清理预检（--clean 与 reset 共用）

仅在清理共享检出时从主仓执行。沿用下节的 target、local、wt 与 fetch-target，reset 使用清理前的原配置。重新抓取目标并核实 base 后，先用 tracking-tip 确认远端跟踪引用与 base 完全一致，缺失或过期即停。共享检出从 SHA 创建，合入的提交可能尚未进入主仓 HEAD，不能依赖主仓 HEAD 判断能否安全删除。下列命令按 Git 参数列出，传给 shell 时逐个引用参数（例如 `'--format=%(upstream)'`）。

```text
tracking-tip | git rev-parse --verify refs/remotes/origin/{target}
set-upstream | git branch --set-upstream-to=refs/remotes/origin/{target} {local}
check-upstream | git for-each-ref --format=%(upstream) refs/heads/{local}
remove-shared | git worktree remove {wt}
delete-local | git branch -d {local}
```

用 check-upstream 查本地分支的上游。未设置才执行 set-upstream，已有其他上游则停止。再用 check-upstream 确认唯一输出恰为 `refs/remotes/origin/{target}`，复核 tracking-tip 仍等于 base、检出归属及干净状态未变，且本地分支 tip 仍等于检出 HEAD 并为 base 的祖先。任何一项失败都保留完整检出和分支并报告。全部通过才执行 remove-shared，成功后执行 delete-local。删除被拒即停并报告剩余资源，不强删。

## 共享提测
键存在即走此路径，先执行 init「共享目标校验」。失败停止。仅提供「合入并测试」和「只重跑测试」，不得进入临时重建。目标短名为 target，本地 local 沿用 test/<default-branch>，wt 为约定绝对路径。展示目标、路径及基准。
fetch-target | git fetch --no-tags origin refs/heads/{target}
create-local | git worktree add -b {local} {wt} {base}
merge-source | git merge --no-ff --no-edit {sha}
在主仓成功 fetch 后立即取 git rev-parse --verify FETCH_HEAD^{commit} 为 base，与精确远端 SHA 核对。失败不得读旧 FETCH_HEAD。创建只在本地路径与分支均空闲时运行。只重跑要求已有受管检出，显示旧 SHA，不能把过期基准直接推送。
复用先核对 worktree list 的实际路径、分支、干净状态和未完成操作。手工检出、来源不明或无法解释的独有提交均停止。已知安全且本地 HEAD 是 base 祖先时只做 git merge --ff-only <base>。旧检出无法安全复用时保留并报告，不要混入先前临时内容。
「合入并测试」每轮从 base 开始记录预期 HEAD 和空的合并列表。每次合入前核对实际 HEAD 等于预期值，用 `git merge-base --is-ancestor {sha} <预期 HEAD>` 判断来源是否已包含。返回 0（Already up to date）时合入后 HEAD 必须不变，不追加合并记录。返回 1 时合入成功后立即核对新提交恰有两个父提交，依次为预期 HEAD 和本次来源 SHA，记录这一行「新 SHA 第一父 SHA 第二父 SHA」，以新 SHA 更新预期 HEAD。其他返回码、意外变化或双亲不符立即停止。合入失败按下段处理。

按合入对象记录父分支和选中子分支的精确 SHA，在 wt 先合父再逐个合子。沿用原 pull.twohead=octopus 的 ort 例外。每次合入前查询 wt 的 `git config --get pull.twohead`，若值为 `octopus`，首次改用 `git merge -s ort --no-ff --no-edit {sha}`。退出非零先判冲突，有冲突才 merge --abort，停止并报告，禁止建议重建共享远端。全部成功后沿用 onTestMerged、testing 状态回写、测试来源与 onTested。

在主仓执行 fetch 和创建命令，在 wt 执行合入命令。创建命令单次设置 `GIT_REFLOG_ACTION=speccode-shared-test:origin/refs/heads/{target}`，由 Git 把出处和创建基准写入该检出的 HEAD reflog。用 `git ls-remote --exit-code --heads origin refs/heads/{target}` 取得精确目标 SHA；仅接受返回的同名唯一引用，若与 base 不符则停止并报告。共享路径的「只重跑测试」通过复用检查后保持原 HEAD，只走「测试约定」和「执行测试」；「合入并测试」走「合入对象」筛选、执行本节合入并进入公共钩子与回写。复用时在 wt 读取 `git reflog show --format="%H %gs" HEAD`。查验最早的非空操作说明恰为 `speccode-shared-test:origin/refs/heads/{target}: updating HEAD`，并核对该记录的提交同时是当前 HEAD 与已验证 base 的祖先。找不到记录、目标不符或祖先校验失败时停止并保留检出。目录与分支名匹配不能替代该检查。共享模式不执行临时模式的推送和 `--clean` 删除命令。

### 共享推送与复验

```text
verify-chain | git rev-list --first-parent --reverse --parents {base}..{verified}
retry-base | git reset --keep {next}
publish-verified | git push --no-follow-tags origin {verified}:refs/heads/{target}
```

合入后只以最后的预期 HEAD 为 verified，实际 HEAD 必须与之相同。首次推送前、重试重置前及重试推送前都在 wt 执行 verify-chain，从 base 至 verified 的完整第一父链必须与本轮记录逐行相等，核对每个合并 SHA、顺序及双亲。没有新合并时要求输出为空且 verified 等于 base。执行失败、遗漏或多出任何提交均立即停止，禁止推送或重置。

所选本地测试失败即停止。仅在选择推送并确认目标后推送；推送前复核配置、检出归属、干净状态、HEAD、目标完整 ref、远端基准及来源 SHA。清单回写仅允许本轮已核对的清单提交，其他源码变化必须重新确认。用 git merge-base --is-ancestor 逐个验证基准及来源是 verified 的祖先。禁止强推或删除。显示本地分支、远端目标、实际 SHA 和 CI 查看入口，保留现有 hook 字段。推送成功不代表验收通过。

「只重跑测试」禁止推送，仅可查看该 SHA 已有的 CI 结果。仅「合入并测试」且选择「推送后 CI」时，向用户展示并请其逐次确认 `origin refs/heads/{target}` 和 verified。未确认即停。确认后执行上述复核，重做 init 共享目标校验，确保 origin 的唯一推送地址与抓取地址一致，配置、检出或 HEAD 变化即停。父分支若前进，只接受从原 SHA 连续追加且逐笔核实仅含本轮清单回写的提交，祖先检查和重合仍用原 SHA。其他来源变化停止，重新确认后另起一轮。远端 SHA 仍为 base 才在主仓执行 publish-verified。普通推送不能排除最后一刻目标被删后重建的竞态，需服务端限制创建和删除。

推送前发现远端变化，或普通推送因非快进被拒，重新获取并核对目标。只有远端从原基准正常前进且来源未变才可最多自动重试一次。先确认 wt 干净且 HEAD 仍等于本轮 verified，新增历史仅为本轮生成的合并，独有提交归属有疑问时停止。仅在本地受管 wt 执行 retry-base，next 为新基准，禁止重置团队分支。按原顺序重合相同来源，重新运行选中测试、复核并确认新 SHA 后才可再次普通推送。再次失败、远端删除或改写、权限或网络错误均停止。CI 或人工验收必须匹配报告的提交或构建。

重试前用 fetch-target 成功后的 FETCH_HEAD 取 next，与精确远端引用再核对，要求 `next != base` 且 `git merge-base --is-ancestor {base} {next}` 成功。重做配置、来源和 wt 归属检查，通过上述 verify-chain 检查才可执行 retry-base。失败即停。成功后以 next 替换 base，重新从空列表记录合并并更新 verified，重新走公共钩子和测试。推送前检测和被拒共用一次重试额度。

打印 `gh run list --branch <target> --commit <verified>` 或 GitLab 流水线页，请用户回报对应结果，不轮询。最终推送失败按 ci 失败上报并停止。未获得所选 CI 或人工测试对应 SHA 的结果时报告待验收，禁止报告通过。

## 菜单(恰好三项)

本菜单仅用于缺省的临时模式。

向用户呈现,默认第 1 项:

1. **合入并测试**:按「合入对象」合入所选子变更,再按「测试约定」执行测试来源。
2. **只重跑测试**:不合并;测试 worktree 不存在 → 报错并提示改选第 1 或第 3 项。
3. **重建后合入并测试**:先按「重建」把测试分支重置到 trunk 最新,再同第 1 项。

`--clean`:跳过菜单与前置第 2、4、5 步,只执行「清理」后结束。`--ask`:与任一项组合,进入「测试约定」时重新询问。

## 测试 worktree(第 1、3 项;第 2 项要求它已存在)

本节仅用于缺省的临时模式。

新建临时检出时仅为 worktree add 设置 `GIT_REFLOG_ACTION=speccode-temp-test:refs/heads/test/<default-branch>`。已有资源先执行上述归属检查，通过后才按下述步骤操作。下述已有分支的 add 仅限本轮已核实创建且由本轮暂时移除检出的临时分支，其他单独残留的分支不得挂载。

先 `git -C <主仓根> worktree prune`(目录被手工删掉的条目会残留为 prunable,不该复用);比较路径前对 `<测试 worktree>` 取 realpath。`git -C <主仓根> worktree list --porcelain` 里有路径等于 `<测试 worktree>` 的条目 → 复用;否则:目录已残留在工作区 → 报错并提示手工处理(MUST NOT 自动删除);`<测试分支>` 已存在 → `git -C <主仓根> worktree add <测试 worktree> <测试分支>`;不存在 → 先 `git -C <主仓根> fetch origin <default-branch>`(无远端或失败 → 说明并改用本地 `<default-branch>`),`<trunk tip>` = `origin/<default-branch>`(或本地 `<default-branch>`),再 `git -C <主仓根> worktree add <测试 worktree> -b <测试分支> <trunk tip>`。测试分支不带编号,靠路径识别。归属仍须核对创建记录。

## 合入对象(两种模式的合入选项)

临时测试分支 = trunk + `<feature 分支>`(全部已落地子变更)+ 所选在飞子变更；共享模式以本节选出的同一组合入对象叠加到已验证的共享基准。「合入」会先合入 feature 分支,这样切出点之后落地的兄弟子变更也在被测内容里。清单「子变更状态表」里同时满足的行(下文把行里的分支名记作 `<分支>`):状态 ∉ {`done`, `cancelled`};分支列不是 `—` 且分支存在(`git -C <主仓根> rev-parse --verify --quiet <分支>` 成功);feature 分支上没有它的落地 trailer(`git -C <主仓根> log <feature 分支> --grep='^Speccode-Sub: <分支>$' --format=%h` 为空——行首行尾锚定的正则,MUST NOT 用 `--fixed-strings`,那仍是子串匹配)。分支列是 `—` 或分支不存在的行跳过并说明「尚未开工」。按清单行顺序列出,默认全部;用户可指定子集。为空 → 报告「没有在飞的子变更」;询问是否只测 `<feature 分支>` 现状(发 PR 前的集成测试),用户确认 → 「合入」只合入 `<feature 分支>`,再按「测试约定」执行;否则退出。被选子变更的 worktree(`git -C <主仓根> worktree list --porcelain` 里该分支的那一行)有未提交改动 → 提示「其未提交改动未包含在测试里」,不阻断。

## 重建(第 3 项)

本节仅用于缺省的临时模式。

本节 MUST 在「测试 worktree」与「合入对象」两节之后执行(菜单第 3 项的「先重建」指先于「合入」,不是先于测试 worktree 的创建/复用):测试 worktree 本轮刚按「测试 worktree」节首次创建时已在 `<trunk tip>` 上——视同重建,下面的 status / reset 照做是空操作;MUST NOT 对不存在的目录执行 `git -C <测试 worktree>`。`git -C <主仓根> fetch origin <default-branch>`(同上降级)取 `<trunk tip>`;`git -C <测试 worktree> status --porcelain` 非空 → 提示这些改动将被丢弃;`git -C <测试 worktree> reset --hard <trunk tip>`;询问是否 `git -C <测试 worktree> clean -fd`(默认否)。

## 合入(第 1、3 项)

下段合入命令与重建建议仅用于缺省的临时模式；共享模式完成其合入后直接进入本节的公共钩子。

先合入 feature 分支:`git -C <测试 worktree> merge --no-ff --no-edit <feature 分支>`(「Already up to date」即已包含,继续)。两处合并(feature 分支与每个子变更分支)发起前都先查 `git -C <测试 worktree> config --get pull.twohead`:输出 `octopus` = octopus 不做文件级合并(需要文件级合并时 `git merge` 直接退出,输出形如 `Merge with strategy octopus failed`,没有未合并文件;`submodule.recurse=true` 时被拒的合并还会静默还原子模块工作区的未提交改动,不留 stash、无提示;该配置未设置时留下脏条目 ` M sub`)→ 直接以点名策略的形式发起第一次合并:`git -C <测试 worktree> merge -s ort --no-ff --no-edit <分支>`(只对这一条命令生效,MUST NOT 改用户的配置;MUST NOT 先裸合并再重跑——重跑发生在被拒合并的损害之后);配置不是 `octopus` → 照下文原样执行。两种形态的合并退出非零都按下文各分支处理(有未合并文件 = 冲突;没有 = 非冲突的合并失败)。这一步(feature 分支)退出非零:没有未合并文件 → 同下(改选第 3 项);有未合并文件 → 先记下冲突文件(`git -C <测试 worktree> diff --name-only --diff-filter=U`),再 `git -C <测试 worktree> merge --abort`,报告「`<feature 分支>` 合入测试分支冲突」与文件并停止,建议改选第 3 项——冲突的另一方要么是复用的旧测试分支里残留的、其后已落地(或本轮先合入)的子变更原始提交(重建即消失),要么是 trunk 的最新提交(feature 分支落后于 trunk;重建后仍冲突 → 先把 `<default-branch>` 合进 `<feature 分支>` 或 rebase 再重跑);这一步 MUST NOT 给出落地子变更的建议(它解决不了,在飞为空时也无从落地)。再对每个所选子变更,按清单行顺序:`git -C <测试 worktree> merge --no-ff --no-edit <分支>`。退出非零但 `git -C <测试 worktree> diff --name-only --diff-filter=U` 为空(不是冲突——通常是测试 worktree 里的未提交改动挡住了合并)→ 报告并建议改选第 3 项(重建会丢弃它们),MUST NOT `merge --abort`;退出非零 → 先记下冲突文件(`git -C <测试 worktree> diff --name-only --diff-filter=U`),再 `git -C <测试 worktree> merge --abort`,报告冲突的子变更与文件并停止;建议「先经 `/speccode:finishing-worktree` 落地其中一个子变更(落地时的 squash 会在 feature 分支上真正解决冲突),落地后改选第 3 项(重建)再重跑本命令」(重跑会先合入 feature 分支,刚落地的内容随之进入测试分支;复用的测试分支里还留着先合入的那个子变更的原始提交,不重建会在合入 feature 分支这一步再次冲突)。MUST NOT 在测试分支上解决冲突并提交。

全部合入后触发 onTestMerged 钩子(失败仅警告,不阻断):

```bash
echo '{"command":"testing","feature_branch":"<feature 分支>","worktree_branches":["<分支1>","<分支2>"],"test_branch":"<测试分支>"}' | speccode run-hook --cwd . --event onTestMerged
```

## 状态回写(合入之后)

回写前 `git -C <写回位置> status --porcelain -- speccode/features/<父 slug>` 非空 → 报告并请用户先处理(检查先于改文件)。在 `<写回位置>` 里把每个被合入子变更的行翻成 `testing`(已是 `testing` 的不动;`子变更` 列 = `<父编号>-<子标题>`,旧式的写 `<子 slug>`)。本轮没有行被翻转(被合入的行都已是 `testing`)→ 跳过本节余下步骤。有行被翻转才提交(无变化的路径限定提交会以 nothing to commit 退出非零,那不是回写失败),带路径限定:

```bash
git -C <写回位置> add speccode/features/<父 slug>/feature.md
git -C <写回位置> commit -m "docs(speccode): checklist <父 slug> - testing <子 slug 列表>" -- speccode/features/<父 slug>/feature.md
```

回写失败 MUST NOT 回滚合并:报告并提示手工补行。该提交 MUST NOT 写进清单的变更记录。

## 测试约定(两种模式的全部菜单项)

「测试来源」与「测试命令」两条在「约定」段里缺失(模板加占位之前建立的清单,如旧式 feature)→ 视同占位,走下面的询问,写回时在「约定」段末尾补上这两条。清单「约定」段的「测试来源」与「测试命令」,任一条的值含「待填写」,或带 `--ask` → 询问,否则直接使用:

- **测试来源**:多选,至少一项——本地运行 / 推送后 CI / 人工测试;都不选 → 「只合并不测试」(第 2 项下直接结束)。来源一个都不选时不询问测试命令、不写回清单(占位保留,下次仍询问)。
- **测试命令**:在 `<测试 worktree>` 根按标记文件探测(先命中先用),请用户确认或改写;均无匹配 → 询问用户:

| 标记 | 命令 |
|---|---|
| `package.json` 且 `scripts.test` 存在 | `npm test` |
| `package.json` 且存在 `tests/*.test.mjs` | `node --test ./tests/*.test.mjs` |
| `Cargo.toml` | `cargo test` |
| `go.mod` | `go test ./...` |
| `pyproject.toml` / `pytest.ini` / `setup.cfg` | `pytest` |
| `pom.xml` | `mvn test` |
| `build.gradle` / `build.gradle.kts` | `./gradlew test` |

询问后把两条写回 `<写回位置>` 的清单(同一回写纪律;提交 `docs(speccode): checklist <父 slug> - test conventions`);两条与清单里已有的完全相同 → 不提交,直接继续;写回失败 → 报告并继续(本次按用户的回答执行)。

## 执行测试

执行顺序固定为下面三条的顺序(本地运行 → 推送后 CI → 人工测试),清单里的记录顺序不参与——本地失败不推送的护栏依赖它。按记录的来源逐项执行;每项出结果时触发 onTested 钩子(失败仅警告,不阻断),`source` ∈ `local` / `ci` / `manual`,`result` ∈ `pass` / `fail`:

```bash
echo '{"command":"testing","feature_branch":"<feature 分支>","test_branch":"<测试分支>","source":"local","result":"pass"}' | speccode run-hook --cwd . --event onTested
```

- **本地运行**:`(cd <测试 worktree> && <测试命令>)`——括号让 cwd 只在子 shell 里切换;退出非零 → 展示失败摘要(输出的最后若干行),`result:"fail"`,停止,MUST NOT 推送测试分支;通过 → `result:"pass"`。
- **推送后 CI**:共享模式只走「共享推送与复验」。临时推送（含重推）前必须核实远端归属：确认配置仍缺省，核验 origin 唯一推送地址与抓取地址一致，用 `git ls-remote --exit-code --heads origin refs/heads/<测试分支>` 仅接受唯一精确引用（退出 2 才表示不存在）。向用户展示地址、完整引用和当前 SHA 或不存在状态，确认专供临时测试。移除配置、同名或本地跟踪引用均不能证明归属，团队共享、查询失败、归属不明或未确认即停止。仅临时模式记录测试前的 HEAD 为已测 SHA，核实推送时仍干净且 HEAD 未变。即使本轮重建过也先按普通快进规则检查：已有目标先抓取并核对 FETCH_HEAD 与已确认 SHA 相同，`git merge-base --is-ancestor <已确认 SHA> <已测 SHA>` 返回 0 才允许普通快进，返回 1 表示普通推送在本地被拒，只有明确非快进且用户单独授权覆盖该确切 SHA 才允许重推一次，其他错误停止。新建时已确认 SHA 留空（保留冒号）。三种情况均以显式期望值锁定目标，执行 `git -C <主仓根> push --force-with-lease=refs/heads/<测试分支>:<已确认 SHA> origin <已测 SHA>:refs/heads/<测试分支>`。状态变化或实际推送被拒即停止，禁止更新期望值重试。成功后为本地测试分支设置对应 origin 上游。不轮询——打印查看方式(`gh run list --branch <测试分支>` / GitLab 流水线页),请用户回报结果;推送失败 → 报告,`result:"fail"`,停止。
- **人工测试**:请用户在 `<测试 worktree>` 里测试并回报结果。

任一项失败或用户中止 → 报告「测试未通过」并停止(清单行保持 `testing`;修复在子变更 worktree 里做,提交后重跑本命令——真实合并只带入新提交)。全部通过 → 报告「测试通过」并列出被合入的子变更,引导对每个子变更执行 `/speccode:finishing-worktree`。只合入了 `<feature 分支>` 的路径(在飞为空)没有子变更可列:通过 → 清单里还有 `planned` 行 → 引导下一个子变更经 `/speccode:creating-worktree` 开始,没有 → 引导 `/speccode:finishing-feature`;未通过 → 引导经 `/speccode:creating-worktree` 开修复子变更(feature 分支不做实现)。第 2 项没有本轮合入:「被合入的子变更」取测试分支上已包含的子变更分支——清单「子变更状态表」分支列里的分支中,`git -C <测试 worktree> branch --merged <测试分支>` 列出的那些(该列表还含 `<测试分支>` 自身与 `<default-branch>`、`<feature 分支>` 等恰好是祖先的无关分支,一律不算),并说明它们在本轮未重新合入;有新提交的子变更分支不在列表里,那些提交不在被测内容里。结果只报告,MUST NOT 写进清单。

## 清理(`--clean`)

先执行共享清理保护。以下命令仅用于已通过归属检查的临时模式。临时远端清理在询问删除前及实际删除前均须按「临时推送」核实远端归属，同名共享目标、状态变化或不能确认时停止，禁止删除。

`git -C <主仓根> worktree list --porcelain` 里有 `<测试 worktree>` → `git -C <主仓根> worktree remove --force <测试 worktree>`(没有则跳过);`git -C <主仓根> branch -D <测试分支>`(已不存在则跳过);精确查询确认临时远端分支存在且已确认 SHA 非空 → 询问是否删远端分支(用户同意才 `git -C <主仓根> push --force-with-lease=refs/heads/<测试分支>:<已确认 SHA> origin :refs/heads/<测试分支>`)，删除被拒即停止。`git -C <主仓根> worktree prune`。

## 护栏

- MUST NOT 对测试分支 `merge --squash`(反复 squash 会 add/add 冲突,真实合并只带入新提交);MUST NOT 在测试分支上提交冲突解决;冲突 → `merge --abort` 后停止。
- 临时测试分支可丢弃:MUST NOT 把它当事实来源;其他 speccode 命令 MUST NOT 在测试 worktree 里运行;本地测试用 `(cd <测试 worktree> && …)`,其余步骤 MUST NOT 把 shell 的 cwd 切进测试 worktree。
- 所有 `git worktree` 操作 `git -C <主仓根> …`;清单回写 MUST 带路径限定,绝不在子变更 worktree 内改清单。
- 本地测试失败 MUST NOT 推送测试分支;CI 结果 MUST NOT 轮询等待。
- 测试结果 MUST NOT 写进清单;本命令 MUST NOT 被其他命令自动衔接执行。
