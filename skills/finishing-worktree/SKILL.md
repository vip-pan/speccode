---
name: finishing-worktree
description: "Finish a sub-change: squash it onto its feature branch with a Speccode-Sub trailer, flip the checklist row to done, clean up the worktree (PR to trunk for trunk targets; stateless --resume) (完成子变更) Interact in the user's language; ask when it cannot be determined."
---

> **引擎可用性(lite 探测)**:命令开始时运行 `command -v speccode`——在场则一切照本命令正文调用引擎;不在场(lite 模式)则本命令内的 `speccode <verb>` 调用按下列降级表替换,其余步骤照常执行:
>
> - `read-config` → `cat "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.speccode/config.json"`(主仓根定位;文件缺失 = 未初始化,按各命令的未初始化分支处理)
> - `read-memory --branch <F>` / `list-memory` → `cat` / `ls` 记忆文件(分支键 `<type>/<slug>` 编码为文件名 `<type>__<slug>.md`;分支记忆位于其 worktree 的 `.speccode/memory/`,保留键与 `_exploring__<topic>` 位于主仓 `.speccode/memory/`)
> - `write-memory` → 手动编辑对应文件(单分支假设;append 语义 = 文件末尾补一行)
> - `write-config` → 仅 init:手写最小 config(JSON 数行,可 review);其余写类 verb 不可用
> - `plugin-root` → 本 skill 目录的上两级(`<skill base>/../..`;宿主加载 skill 时报告的 base directory)
> - `default-branch` → `git symbolic-ref --short refs/remotes/origin/HEAD`(剥 `origin/` 前缀),失败则依次 `git rev-parse --verify -q refs/heads/main`、`refs/heads/master`,全败兜底 `main`
> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)
> - `reconcile` / state 读写 / PR / 清理 → **编排不可用**:lite 模式不支持并行编排;依赖之的命令中止并提示安装引擎(`npm i -g speccode` 或宿主 PATH shim)后重跑

完成一个子变更并落地到它的 feature 分支(目标为 trunk 时走 PR)。支持 `--resume`;**没有挂起状态字段**——每次运行都从 git 与清单推导进度,再从第一个未完成的步骤继续。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;引擎缺失 → 打印「本命令依赖编排引擎(state/对账/PR),lite 模式不可用;已中止,未做任何改动」并中止(不做任何 git/state/记忆操作)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. HEAD 必须在子变更分支(非 trunk):当前分支经 `speccode parse-branch --cwd . --branch <当前分支>` 解析,`kind` MUST 为 `sub`(编号)或 `legacy`(旧式);`kind` 为 `feature` → 报错「本命令完成的是子变更,不是 feature;feature 用 finishing-feature」并退出。本命令始终在子变更 worktree 内运行:子变更的 worktree 与分支已随清理删除时,无法再对它运行——「已落地」以 trailer 与清单 `done` 行为准,不需要重跑。
3. `speccode reconcile --cwd . --advance-pr`;`conflicts` 非空 → 报告并退出(恒应为空,出现即异常)。`orphans` 里有本子变更自己的残留 worktree(`landing-tmp-` 临时检出除外——「落点检查」会移除重建)→ 提示先清理(不阻断)。在其返回的 `features` 里找 `branch` 等于 `<当前分支>` 的条目(没有读 state 的 verb,reconcile 的结果就是 state 的只读视图);没有条目 → 报错「子变更分支没有 state 登记,无法确定落点——请经 /speccode:creating-feature 或 /speccode:creating-worktree 创建,或手工登记 state 后重跑」并退出(缺省 trunk 会绕过它的 feature);条目 `kind:"integration"`(旧式父实体)→ 同样报错「本命令完成的是子变更,不是 feature;feature 用 finishing-feature」并退出;否则读取其 `merge_target`(始终运行 `speccode default-branch --cwd .` 取 `branch` 字段,记作 `<default-branch>`;`merge_target` 缺省即它;下文把最终目标记作 `<目标分支>`)。
4. 取主仓根:`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;取 worktree 根:`speccode resolve-worktree-dir --cwd .` 取 `dir` 字段(`<worktree_dir>`,约定相对**仓库根**;git 把相对路径解析到当前工作目录,所以下文凡向 git 传路径一律用 `git -C <主仓根>` 与绝对路径)。
5. 名字:`<父 slug>` = `<目标分支>` 的 slug 段,`<子 slug>` = `<当前分支>` 的 slug 段(两条路径相同)。编号路径(解析结果 `kind:"sub"`):`parentId` 即 `<父编号>`、`title` 即 `<子标题>`,`<父标题>` = `<目标分支>` 经 `parse-branch` 的 `title`。清单文件是 `<落点>/speccode/features/<父 slug>/feature.md`(`<落点>` 见「判定落点」;旧式路径清单可能不存在,不存在则跳过回写)。
6. 读记忆 `speccode read-memory --cwd . --branch <当前分支>`(过渡期;返回非 null 时作上下文参考)。

## 判定落点(目标分支是什么形态)

`git -C <主仓根> worktree list --porcelain` 里找分支名等于 `<目标分支>` 的那一行:

- 目标为 trunk(`<目标分支>` = `default-branch` 的 `branch`)→ 不走本地 squash:跳过「推导进度」,**先经「确认门禁」,仍 MUST 经「变更文档检查」与「全量测试门禁」**,再进「trunk 路径」。
- **编号 feature**(`<目标分支>` 经 `parse-branch` 为 `kind:"feature"`)MUST 有 worktree:有 → 落点 = 该 worktree 的路径;没有 → 报错「feature worktree 不存在,请先重建」并打印 `git -C <主仓根> worktree add <worktree_dir>/<目标分支> <目标分支>`,退出。MUST NOT 改在主仓落地。
- **旧式分支**(`kind:"legacy"`)有 worktree → 落点 = 该 worktree 的路径;没有(旧式集成分支,检出在主仓)→ 落点 = `<主仓根>`,MUST 先确认主仓检出在 `<目标分支>` 上(`git -C <主仓根> rev-parse --abbrev-ref HEAD`),不在 → `git -C <主仓根> checkout <目标分支>`。

下文把落点检出记作 `<落点>`。

## 推导进度(`--resume` 与首次运行相同)

在落点检出上查 `git -C <落点> log --grep='^Speccode-Sub: <当前分支>$' --format=%h`(行首行尾锚定的正则——MUST NOT 用 `--fixed-strings`,那仍是子串匹配,`…-cart` 会命中 `…-cart2`),按结果分派:

| 观察到 | 含义 | 从哪继续 |
|---|---|---|
| 有 trailer,子变更 worktree 仍存在,清单行已是 `done`(或清单不存在) | 回写已做,清理未做 | 复测 → 清理 → 收尾 |
| 有 trailer,子变更 worktree 仍存在,清单行不是 `done` | 回写未做或失败 | 复测 → 回写清单 → 清理 → 收尾 |
| 有 trailer,子变更 worktree 已不存在 | 清理已做 | 清单行已是 `done`(或清单不存在)→ 报告「已落地」(落地提交短 sha)并退出,MUST NOT 创建提交或改动任何文件;清单行不是 `done` → 只在落点检出上补回写(带路径限定),不 squash、不清理 |
| 无 trailer,子变更分支存在 | 尚未落地 | 确认门禁 → 变更文档检查 → 测试门禁 → squash → … |
| 无 trailer,子变更分支在 git 中已不存在 | 无法落地 | 报错「找不到子变更分支,无法落地」并退出 |

复测一律重做:无状态续跑无法得知上一轮是否复测过,重跑只多花一次全量测试。

`--resume` 与不带参数的运行 MUST 走同一张表;MUST NOT 读写 state 的 `pending_operation`(残留值忽略)。

## 确认门禁(落地前,两条路径共用)

`git -C <主仓根> show <目标分支>:speccode/features/<父 slug>/feature.md` → 文件不存在(没有清单的旧式 feature,或目标为 trunk)→ 跳过本节;否则只取「变更记录」段里以 `- [ ]` 开头的行,归属 = 紧跟复选框的括号标签 `(<子 slug>)`(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<子 slug>`),没有标签 = feature 级——MUST NOT 用正文里的子变更名推断。带本子变更标签的条目非空 → 阻止,逐条列出,提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」并退出,MUST NOT 自动改清单,MUST NOT 进入任何合并路径。无标签的待确认条目不拦落地,只在报告里提示「feature 级待确认 N 条,发 PR 前须清零」;括号里不是本子变更 slug 的条目(其他子变更的标签或无法归属)同样不拦落地,另计「其他子变更待确认 M 条」。每次运行重新读取(无状态)。

## 变更文档检查(Tier 0 防线)

`speccode/archive/<YYYY-MM-DD>-<slug>/` 存在且 `speccode/changes/<slug>/` 不存在 → 通过;`speccode/changes/<slug>/` 存在(不论归档目录是否也在)→ 打印 warn-only 警告「建议先执行 /speccode:syncing 与 /speccode:archiving」后继续(警告 MUST NOT 阻断);都缺失 → 警告「本分支疑似未走文档链(vibe coding),成果将无法回溯」并向用户提问(给出选项)是否继续,用户确认才继续,警告不硬阻断。`<slug>` = 当前分支名的 slug 段。

## 全量测试门禁

按标记文件探测测试命令(探测表见 `/speccode:testing`)——表在该命令「测试约定」节的「测试命令」条下,只读引用、MUST NOT 为此执行 testing;均无 → 询问用户或明确跳过。在**子变更 worktree** 内全量运行;子变更 worktree 有未提交改动 → 报告并停止。失败 → 展示摘要并停止,不进入落地。

## 本地 squash 路径(目标为 feature 分支)

### 落点检查

落点检出有已暂存改动(`git -C <落点> diff --name-only --cached` 非空——目标分支已分叉时的三方合并对任何已暂存改动都拒绝,无关文件也算),或未暂存/未跟踪文件与 squash 要写入的文件重叠(`git -C <落点> diff --name-only` ∪ `git -C <落点> ls-files --others --exclude-standard` 与 `git -C <落点> diff --name-only <目标分支>...<当前分支>` 有交集——未跟踪的同名文件同样被拒绝覆盖)→ git 会拒绝合并。此时 MUST 报告并停止;向用户说明后,经用户**明确同意**可改走「临时检出兜底」:`<临时目录>` 为绝对路径:`<worktree_dir>` 相对时是 `<主仓根>/<worktree_dir>/landing-tmp-<子 slug>`,绝对时是 `<worktree_dir>/landing-tmp-<子 slug>`(放在 `<worktree_dir>` 下,快进之前中断时对账会把这个未登记的 detached worktree 当孤儿暴露,不会静默遗留);`<临时目录>` 已存在(`git -C <主仓根> worktree list --porcelain` 里有它,或目录已在工作区)→ 一律先按「清理」第 6 项移除再重建(未登记的残留目录直接删除):快进之前落点上没有 trailer,临时检出里的 squash 提交随时可以重做,而子变更分支在上次之后可能有新提交(复测失败后的修复),复用旧提交会把过期的结果快进上去;复测也一律重做,不做「跳过 squash 直接快进」的捷径。在 `git -C <主仓根> worktree add --detach <临时目录> <目标分支>` 里做下面的 squash 与复测(复测 `cd <临时目录>` 跑),`<落地提交>` = 临时检出里 squash 提交的 sha;再让落点 `git -C <落点> merge --ff-only --autostash <落地提交>`——快进要求落点 HEAD 仍是临时检出的基点,`--ff-only` 被拒(落点在这期间前进过)→ 停止并报告,落地提交仍在临时检出里,重跑会移除后重新 squash;临时检出在「清理」第 6 项移除。与 squash 无关的未跟踪文件不阻塞。MUST NOT 在用户不知情的情况下 stash。

### squash 并提交

走「临时检出兜底」时本节凡 `git -C <落点>` 一律是 `git -C <临时目录>`——落点上此时有已暂存的用户改动,在落点上提交会把它们连同 trailer 一起提交。

`git -C <落点> merge --squash <当前分支>`;冲突 → 停止并解决(路径 A 在落点;兜底时在 `<临时目录>` 里,或先把 `<目标分支>` 合进子变更分支后重跑——重跑会重建临时检出),解决后的提交 MUST 用下面的信息模板(带 trailer)——`--resume` 只认**落点上**的 trailer。提交信息固定为下面的形状(第一行按子变更的性质选 `feat|fix|refactor|chore`,一句话说清做了什么;空行;一句来源;空行;trailer 单独一行):

```
<feat|fix|refactor|chore>: <一句话> (<当前分支>)

Sub-change of <目标分支>, squashed from <当前分支>.

Speccode-Sub: <当前分支>
```

trailer 行 MUST 恰为 `Speccode-Sub: <当前分支>`,不带引号、不带句号、不换行——检测靠行首行尾锚定的正则精确命中(前缀相同的其他子变更不会被误匹配;`--fixed-strings` 做不到这一点)。第一行的一句话说清子变更做了什么(取自归档的 proposal 或清单的说明列),不要照抄子变更分支的提交标题堆砌。

提交命令:`git -C <落点> commit -m "<第一行>" -m "<来源句>" -m "Speccode-Sub: <当前分支>"`(或等价的多行 `-F` 形式)。落地提交 MUST NOT 带路径限定——`merge --squash` 之后索引里就是 squash 的结果,不带路径的 `commit` 只提交索引;带路径限定(如 `-- .`)会把落点里与合并无关的未暂存改动一并带进落地提交并随 feature 上 trunk。

### 复测

在落点检出(兜底时在 `<临时目录>`)上复跑全量测试;失败 → 停止,保留现场(落地提交已在落点或临时检出上,未推送),提示调查。MUST NOT 回滚落地提交。

### 回写清单

清单文件存在时:把「子变更状态表」中该子变更的行(`子变更` 列 = `<父编号>-<子标题>`,或旧式的 `<子 slug>`)状态改成 `done`,说明列保留;没有该行 → 追加 `| <父编号>-<子标题> | <当前分支> | — | done | <一句话> |`(旧式路径的子变更列写 `<子 slug>`)。回写前该文件有未提交改动 → 报告并先请用户处理(路径限定的提交会把它们一并带进去)。提交信息 `docs(speccode): checklist <父 slug> - land <子 slug>`,**带路径限定**:

```bash
git -C <落点> add speccode/features/<父 slug>/feature.md
git -C <落点> commit -m "docs(speccode): checklist <父 slug> - land <子 slug>" -- speccode/features/<父 slug>/feature.md
```

该提交 MUST NOT 写进清单的变更记录。回写失败 MUST NOT 回滚落地提交:报告并提示手工补行(`--resume` 会补做);清单行未翻成 `done` 之前 MUST NOT 进入「清理」。回写完成后进「清理」→「收尾」(推导表第 3 行的补回写除外:补完报告后退出,不进「清理」与「收尾」)。

## trunk 路径(目标为 trunk)——菜单恰好三项

`--resume` 时先按 head 查 PR(`speccode query-pr --cwd . --number <当前分支>`,该位置接受分支名):MERGED → 「清理」→「收尾」→ 第 8 项;仍开 → 跳过第 1–4 项,直接从第 5 项的轮询继续(轮询同样按 head 查,`<PR 号>` 未知时省略);CLOSED/CONFLICTING → 同第 5 项报错退出;查不到(`state` 为 UNKNOWN 或 `ok:false`)→ 提示用户:确认已合并 → 「清理」→「收尾」→ 第 8 项;给出 PR 号 → 以该号查询;尚未建 PR → 重新呈现三项菜单;MUST NOT 自行假定,MUST NOT 重复建 PR。首次运行:**先向用户呈现第 5–7 项的三项菜单**——选第 5 或第 6 项才执行第 1–4 项;选第 7 项(保留 worktree)不推送、不建 PR、不清理,直接结束(之后重跑按本段规则进入):

1. 同步 base:`git push origin <default-branch>`;non-fast-forward → 中止提示处理分叉。
2. 建 PR 前探测:`speccode repo-merge-config --cwd .`;`squashOnly:false` → 打印警告「建议在仓库设置启用 squash-only 合并」+ 指路,不阻断;`config:null` → 静默(无法探测)。
3. `git push -u origin <当前分支>`;pr_tool 建 PR(base=trunk);`pr_tool=none` → 打印等效命令并中止。
4. onPrOpened 钩子(payload 带 pr_number)。
5. **PR+等待**:每 30s `speccode query-pr --cwd . --number <PR 号>`,超时 30min;MERGED → 「清理」(含过渡期 state 置 `completed`)→「收尾」(钩子 payload 加 `"pr_number":<PR 号>`,报告写「已合并进 trunk」)→ 第 8 项;CLOSED/CONFLICTING → 报错退出;UNKNOWN 连续 3 次中止;**超时 → 只打印 PR 链接并提示「合并后重跑 `/speccode:finishing-worktree --resume`」,MUST NOT 写 `pending_operation`**。
6. **PR+不等待**:过渡期 state 置 `pr_open` + pr_number,不清理不阻塞。
7. **保留 worktree**:不合并不清理,state 不动,清单行不动(`testing` 行不翻回、不翻 `done`)。
8. 任一合并完成路径(MERGED)后:主仓检出的 HEAD 在 trunk(编号 feature 不占主仓)→ `git -C <主仓根> fetch origin` 与 `git -C <主仓根> pull --ff-only`;不在 trunk(用户的私人分支)→ 只 `fetch origin`,MUST NOT 改变既有检出的 HEAD;旧式集成分支检出在主仓时先 `git -C <主仓根> checkout <default-branch>`(有未提交改动先报告并请用户处理);`fetch & pull` 失败仅警告,不阻断。

## 清理(两条路径共用)

0. 先离开子变更 worktree:本命令一直在子变更 worktree 内运行,`git -C` 只切换 git 的工作目录、不切换 shell 的 cwd——第 3 步会删除当前目录,所以 MUST 先 `cd <主仓根>`(复测时 `cd` 进了 `<临时目录>` 的同样先离开),之后带 `--cwd .` 的调用才有有效的 cwd;全程用 `git -C`。
1. 过渡期:`speccode purge-memory --cwd . --branch <当前分支>`(MUST 先于 worktree remove——显式、可报告的清理)。
2. 过渡期:子分支 state 置 `completed` + `completed_at`(经 `speccode write-state --cwd . --branch <当前分支> --json-stdin` 读后整写;**父实体 MUST NOT 被写**)。
3. `git -C <主仓根> worktree remove --force <子变更 worktree 路径>`(路径取自 state 登记或 `git worktree list`;来源限定:路径在 `<worktree_dir>` 下 ∪ state 登记;不满足 → 原样保留并说明)。
4. 第 3 步保留了 worktree(来源不满足)→ 跳过本步并说明(分支仍被该 worktree 检出,git 拒绝删除);否则 `git -C <主仓根> branch -D <当前分支>`;询问是否删远端分支(有远端时)。
5. `git -C <主仓根> worktree prune`。
6. 兜底的临时检出:按「落点检查」的定义拼出 `<临时目录>`,不论本轮是否走了兜底都执行——无状态续跑分不清上一轮是否走过;只删本子变更自己的那一个,MUST NOT 按前缀批删(并行落地的另一个子变更可能正用着它的临时检出):`git -C <主仓根> worktree remove --force <临时目录>`(不在 `git worktree list` 里则跳过;目录残留在工作区则直接删除)。

## 收尾(两条路径共用)

1. 过渡期:`speccode feature-progress --cwd . --branch <目标分支>` 取进度。
2. onWorktreeFinished 钩子(无 PR 时去掉 `pr_number` 字段连同前面的逗号;有 PR 时 payload 带 `"pr_number":<PR 号>`;`<PR 号>` 取本次建 PR 的返回,续跑时经 pr_tool 按 head 查号——`gh pr list --head <当前分支> --state all` / `glab mr list --source-branch <当前分支> --all`(默认只列开着的,合并后的 PR 要带状态参数)——仍取不到则省略该字段并在报告里说明):
   ```bash
   echo '{"command":"finishing-worktree","feature_branch":"<目标分支>","worktree_branch":"<当前分支>","pr_number":<PR 号>}' | speccode run-hook --cwd . --event onWorktreeFinished
   ```
   输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。
3. 状态报告:子变更已落地到 `<目标分支>`(落地提交短 sha;trunk 路径写「已合并进 trunk」)、清单行已翻成 `done`(squash 路径;trunk 路径无清单回写,略去此项)、feature 进度 = 清单里 `done` 行数 / 总行数(清单不存在时按父实体 children 派生),并列出每个子变更的状态;没有 `done`/`cancelled` 之外的行时建议下一步 `/speccode:finishing-feature`,否则建议下一个待办子变更经 `/speccode:creating-worktree` 开始。不写分支记忆(分支记忆已随清理消亡)。

## 丢弃路径(仅显式要求;两条路径共用)

展示分支名、完整 commit 列表、worktree 路径 → 用户逐字输入 `discard` → 「清理」(跳过 state 置 `completed` 那一步;不落地、不建 PR)+ 过渡期 `speccode delete-state --cwd . --branch <当前分支>`(父实体 children 不动——slug 保留供重开)。丢弃不翻清单行;要取消该子变更,再按清单「约定」在 feature 分支上把行改成 `cancelled` 并写一条带标签的变更记录条目(同一提交,路径限定)。

## 护栏

- MUST NOT 在主仓检出上 `git checkout` 编号 feature 分支(它检出在自己的 worktree 里)。
- 落地提交的 trailer MUST NOT 省略、MUST NOT 改写格式;检测「已落地」只认 trailer。
- 回写清单 MUST 带路径限定,绝不在子变更 worktree 内改清单。
- MUST NOT 自行回滚已做的 squash 提交;失败就停,`--resume` 续跑。
- MUST NOT 在用户不知情的情况下 stash 用户改动。
- 确认门禁只读:MUST NOT 自动改清单,归属只看括号标签。
