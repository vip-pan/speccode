---
name: testing
description: "Test in-flight sub-changes together before they land: real-merge their branches into a disposable test branch based on trunk and run the recorded test sources in a dedicated test worktree (测试分支循环) Interact in the user's language; ask when it cannot be determined."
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

把在飞的子变更**真实合并**进一个基于 trunk、可丢弃、可随时重建的测试分支,在 speccode 自管的测试 worktree 里按清单记录的测试来源做集成测试。位于 archiving 与 finishing-worktree 之间,可选;测试通过后再逐个 `/speccode:finishing-worktree`。参数:`--ask`(重新询问测试来源与命令)、`--clean`(只移除测试 worktree 与分支)。测试分支永远不是事实来源——冲突与修复回到子变更 worktree 与 feature 分支解决。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;lite 模式下本命令照常运行(核心是纯 git):`<worktree_dir>` 直接取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根;两种模式同一规则,不经锚点段,见第 3 步)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. **判定 feature**(`<主仓根>` 的取法见第 3 步):当前分支被某个在飞 feature 的清单「子变更状态表」分支列收录(先看这一条:单子变更沿用父标题,它的 worktree 在同一个路径下带着父清单的副本,按清单路径会误判成 feature;在飞 feature 的发现规则同 `/speccode:status` 总览——本地分支上带清单、且不出现在任何清单分支列的)→ `<feature 分支>` = 那个 feature(在子变更 worktree 里运行;多于一个 → 列出请用户选);否则当前检出的分支带清单(`git -C <主仓根> cat-file -e <当前分支>:speccode/features/<slug>/feature.md`,`<slug>` = 分支名 `/` 之后的部分)→ `<feature 分支>` = 当前分支;否则列出在飞 feature 让用户选,没有 → 报错「没有在飞的 feature」并退出。
3. 取主仓根与 worktree 根:`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`(键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)(约定相对**仓库根**;git 把相对路径解析到当前工作目录,所以下文凡向 git 传路径一律 `git -C <主仓根>` 与绝对路径);`speccode default-branch --cwd .` 取 `branch` 记作 `<default-branch>`。`<测试 worktree>` = `<worktree_dir>/test/` 的绝对路径(`worktree_dir` 相对时是 `<主仓根>/<worktree_dir>/test/`,绝对时是 `<worktree_dir>/test/`);`<测试分支>` = `test/<default-branch>`。
4. **读清单**(只读,从 feature 分支上读):`<父 slug>` = `<feature 分支>` 的 slug 段;`git -C <主仓根> show <feature 分支>:speccode/features/<父 slug>/feature.md`。文件不存在 → 报错「该 feature 没有清单文档,请先在 feature 分支上建立」并退出。解析出「子变更状态表」与「约定」段的「测试来源」「测试命令」两条(两条缺失不报错,留给「测试约定」处理)。
5. **写回位置**(回写清单时用):`git -C <主仓根> worktree list --porcelain` 里分支名等于 `<feature 分支>` 的那一行 → `<写回位置>` = 该 worktree 的路径(旧式集成分支就是主仓检出本身);没有 → 报错「feature 分支没有检出,无法回写清单」并打印 `git -C <主仓根> worktree add <worktree_dir>/<feature 分支> <feature 分支>`,退出。

## 菜单(恰好三项)

向用户呈现,默认第 1 项:

1. **合入并测试**:按「合入对象」合入所选子变更,再按「测试约定」执行测试来源。
2. **只重跑测试**:不合并;测试 worktree 不存在 → 报错并提示改选第 1 或第 3 项。
3. **重建后合入并测试**:先按「重建」把测试分支重置到 trunk 最新,再同第 1 项。

`--clean`:跳过菜单与前置第 2、4、5 步,只执行「清理」后结束。`--ask`:与任一项组合,进入「测试约定」时重新询问。

## 测试 worktree(第 1、3 项;第 2 项要求它已存在)

先 `git -C <主仓根> worktree prune`(目录被手工删掉的条目会残留为 prunable,不该复用);比较路径前对 `<测试 worktree>` 取 realpath。`git -C <主仓根> worktree list --porcelain` 里有路径等于 `<测试 worktree>` 的条目 → 复用;否则:目录已残留在工作区 → 报错并提示手工处理(MUST NOT 自动删除);`<测试分支>` 已存在 → `git -C <主仓根> worktree add <测试 worktree> <测试分支>`;不存在 → 先 `git -C <主仓根> fetch origin <default-branch>`(无远端或失败 → 说明并改用本地 `<default-branch>`),`<trunk tip>` = `origin/<default-branch>`(或本地 `<default-branch>`),再 `git -C <主仓根> worktree add <测试 worktree> -b <测试分支> <trunk tip>`。测试分支不带编号,靠路径识别。

## 合入对象(第 1、3 项)

测试分支 = trunk + `<feature 分支>`(全部已落地子变更)+ 所选在飞子变更——「合入」会先合入 feature 分支,这样切出点之后落地的兄弟子变更也在被测内容里。清单「子变更状态表」里同时满足的行(下文把行里的分支名记作 `<分支>`):状态 ∉ {`done`, `cancelled`};分支列不是 `—` 且分支存在(`git -C <主仓根> rev-parse --verify --quiet <分支>` 成功);feature 分支上没有它的落地 trailer(`git -C <主仓根> log <feature 分支> --grep='^Speccode-Sub: <分支>$' --format=%h` 为空——行首行尾锚定的正则,MUST NOT 用 `--fixed-strings`,那仍是子串匹配)。分支列是 `—` 或分支不存在的行跳过并说明「尚未开工」。按清单行顺序列出,默认全部;用户可指定子集。为空 → 报告「没有在飞的子变更」;询问是否只测 `<feature 分支>` 现状(发 PR 前的集成测试),用户确认 → 「合入」只合入 `<feature 分支>`,再按「测试约定」执行;否则退出。被选子变更的 worktree(`git -C <主仓根> worktree list --porcelain` 里该分支的那一行)有未提交改动 → 提示「其未提交改动未包含在测试里」,不阻断。

## 重建(第 3 项)

本节 MUST 在「测试 worktree」与「合入对象」两节之后执行(菜单第 3 项的「先重建」指先于「合入」,不是先于测试 worktree 的创建/复用):测试 worktree 本轮刚按「测试 worktree」节首次创建时已在 `<trunk tip>` 上——视同重建,下面的 status / reset 照做是空操作;MUST NOT 对不存在的目录执行 `git -C <测试 worktree>`。`git -C <主仓根> fetch origin <default-branch>`(同上降级)取 `<trunk tip>`;`git -C <测试 worktree> status --porcelain` 非空 → 提示这些改动将被丢弃;`git -C <测试 worktree> reset --hard <trunk tip>`;询问是否 `git -C <测试 worktree> clean -fd`(默认否)。

## 合入(第 1、3 项)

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

## 测试约定(三项都要经过)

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
- **推送后 CI**:`git -C <主仓根> push -u origin <测试分支>`(本轮重建过 → 加 `--force-with-lease`);普通推送被拒(non-fast-forward——远端还是此前某轮重建前的历史)→ 加 `--force-with-lease` 重推一次(测试分支可丢弃,远端副本不作数),仍失败才按下面报告;不轮询——打印查看方式(`gh run list --branch <测试分支>` / GitLab 流水线页),请用户回报结果;推送失败 → 报告,`result:"fail"`,停止。
- **人工测试**:请用户在 `<测试 worktree>` 里测试并回报结果。

任一项失败或用户中止 → 报告「测试未通过」并停止(清单行保持 `testing`;修复在子变更 worktree 里做,提交后重跑本命令——真实合并只带入新提交)。全部通过 → 报告「测试通过」并列出被合入的子变更,引导对每个子变更执行 `/speccode:finishing-worktree`。只合入了 `<feature 分支>` 的路径(在飞为空)没有子变更可列:通过 → 清单里还有 `planned` 行 → 引导下一个子变更经 `/speccode:creating-worktree` 开始,没有 → 引导 `/speccode:finishing-feature`;未通过 → 引导经 `/speccode:creating-worktree` 开修复子变更(feature 分支不做实现)。第 2 项没有本轮合入:「被合入的子变更」取测试分支上已包含的子变更分支——清单「子变更状态表」分支列里的分支中,`git -C <测试 worktree> branch --merged <测试分支>` 列出的那些(该列表还含 `<测试分支>` 自身与 `<default-branch>`、`<feature 分支>` 等恰好是祖先的无关分支,一律不算),并说明它们在本轮未重新合入;有新提交的子变更分支不在列表里,那些提交不在被测内容里。结果只报告,MUST NOT 写进清单。

## 清理(`--clean`)

`git -C <主仓根> worktree list --porcelain` 里有 `<测试 worktree>` → `git -C <主仓根> worktree remove --force <测试 worktree>`(没有则跳过);`git -C <主仓根> branch -D <测试分支>`(已不存在则跳过);`git -C <主仓根> rev-parse --verify --quiet origin/<测试分支>` 成功 → 询问是否删远端分支(用户同意才 `git -C <主仓根> push origin --delete <测试分支>`);`git -C <主仓根> worktree prune`。

## 护栏

- MUST NOT 对测试分支 `merge --squash`(反复 squash 会 add/add 冲突,真实合并只带入新提交);MUST NOT 在测试分支上提交冲突解决;冲突 → `merge --abort` 后停止。
- 测试分支可丢弃:MUST NOT 把它当事实来源;其他 speccode 命令 MUST NOT 在测试 worktree 里运行;本地测试用 `(cd <测试 worktree> && …)`,其余步骤 MUST NOT 把 shell 的 cwd 切进测试 worktree。
- 所有 `git worktree` 操作 `git -C <主仓根> …`;清单回写 MUST 带路径限定,绝不在子变更 worktree 内改清单。
- 本地测试失败 MUST NOT 推送测试分支;CI 结果 MUST NOT 轮询等待。
- 测试结果 MUST NOT 写进清单;本命令 MUST NOT 被其他命令自动衔接执行。
