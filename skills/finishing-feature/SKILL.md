---
name: finishing-feature
description: "Finish a feature: gate on the checklist (every row done with a Speccode-Sub trailer), archive the checklist, single PR from the feature branch to trunk, clean up the feature worktree (stateless --resume) (完成 feature) Interact in the user's language; ask when it cannot be determined."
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

feature 的终局:归档清单,feature 分支 → trunk 一次 PR,清理 feature worktree。在 **feature worktree** 内运行(旧式集成分支则在主仓检出上运行)。支持 `--resume`;**没有挂起状态字段**——每次运行都从 git 与 PR 状态推导进度。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;引擎缺失 → 打印「本命令依赖编排引擎(state/对账/PR),lite 模式不可用;已中止,未做任何改动」并中止(不做任何 git/state/记忆操作)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. 当前检出的分支经 `speccode parse-branch --cwd . --branch <当前分支>` 解析,`kind` MUST 为 `feature`(编号 feature)或 `legacy`(旧式集成分支);`kind` 为 `sub` → 报错「本命令完成的是 feature,不是子变更;子变更用 finishing-worktree」并退出。下文记当前分支为 `<feature 分支>`,其 slug 段为 `<父 slug>`(编号 feature 即 `<父编号>-<父标题>`)。本命令始终在 feature 的检出里运行:feature worktree 与分支已随收尾删除时,无法再对它运行——「已交付」以 trunk 上的合并提交为准,不需要重跑。
3. `speccode reconcile --cwd . --advance-pr`;`conflicts` 非空 → 报告并退出;`orphans` 中有本 feature 的**子变更**残留 worktree → 提示先清理(等于当前检出根 `$(git rev-parse --show-toplevel)` 的那一项不算——父实体 state 删除后对账会把本 feature 自己的 worktree 列为孤儿,它由「收尾」第 4 步移除)。在其返回的 `features` 里找 `branch` 等于 `<feature 分支>` 的条目,下文称父实体条目。
4. 取主仓根与 worktree 根(同 creating-worktree「前置」第 3 步):`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<feature worktree 根>` = 当前检出的根 `$(git rev-parse --show-toplevel)`(旧式集成分支即 `<主仓根>`);凡向 git 传路径一律 `git -C <主仓根>` / `git -C <feature worktree 根>` 与绝对路径。运行 `speccode default-branch --cwd .` 取 `branch` 字段,记作 `<default-branch>`。
5. 过渡期:父实体条目的 `kind` MUST 为 `"integration"`,否则——若 `features` 里已无本分支的条目、且按 head 查到 PR 已合并(归档目录存在与否都算——无清单的旧式集成分支没有归档目录)→ 向用户确认这是收尾进行到一半(父实体 state 已删、PR 已合并;`kind:"legacy"` 分不开旧式集成分支与同形态的旧式子变更分支),确认后视为收尾进行到一半(第 1 步 `delete-state` 已做),直接进「收尾」(同「推导进度」表第 1 行:从第 0 步 `cd <主仓根>` 开始,第 1 步已做过则跳过;PR 状态按「推导进度」段的按 head 查询判定;各步幂等:目标已不存在则跳过);其他情况报错「本命令仅适用于 feature 分支,子变更用 finishing-worktree」并退出。旧式集成分支的 state 自 creating-feature 起就带 `kind:"integration"`;编号 feature 的 state 由 creating-feature 登记(同 `kind`,不带 `worktree` 字段)。

## 推导进度(`--resume` 与首次运行相同)

先按 head 查 PR:`speccode query-pr --cwd . --number <feature 分支>`(该位置接受分支名)。`--resume` 与不带参数的运行 MUST 走同一张表,MUST NOT 读写 state 的 `pending_operation`(残留值忽略):

| 观察到 | 含义 | 从哪继续 |
|---|---|---|
| 清单目录 `speccode/features/<父 slug>/` 不存在,归档目录(`speccode/archive/` 下以 `-<父 slug>-feature` 结尾)存在,且 PR 已合并(`MERGED`) | 归档已做,PR 已合并,收尾未做——本命令只能在 feature 的检出里运行(「前置」第 2 步),检出与本地分支还在就说明收尾没做完;收尾做完后它们已被删除,无法再对本命令运行 | 跳过门禁、归档与第 1–7 项,直接进「收尾」(从第 0 步 `cd <主仓根>` 开始;`<PR 号>` 按 head 查,取不到则省略) |
| 归档目录存在,PR 开着 | 归档已做,PR 未合并 | 跳过门禁、归档与第 1–4 项,直接从第 5 项的轮询继续(按 head 查;`<PR 号>` 未知时省略) |
| 归档目录存在,PR 被关闭或冲突 | PR 不可合并 | 报错退出,提示处理后重开 PR,MUST NOT 自动再建一个 |
| 归档目录存在,按 head 查不到 PR(`state` 为 `UNKNOWN` 或 `ok:false`) | 归档已做,PR 未建或查询失败 | 提示用户三选一,MUST NOT 自行假定、MUST NOT 重复建 PR:已合并 → 「收尾」;仍开(给出 PR 号,或修复登录后重查)→ 第 5 项的轮询;尚未建 PR → 回到「单 PR 流程」开头(重新呈现三项菜单,选第 5/6 项才执行第 1–4 项) |
| 清单目录存在(未归档),且按 head 查不到 PR(`UNKNOWN`/`ok:false`)或查到的 PR 已关闭未合并(`CLOSED`) | 尚未归档 | 门禁 → 归档 → 建 PR |
| 清单目录存在(未归档),按 head 查到 PR 开着或冲突(`OPEN`/`CONFLICTING`) | 清单未归档却有开着的 PR(异常) | 报错:先关闭该 PR 再重跑(归档提交还不在 PR 里),MUST NOT 归档或再建 |
| 清单目录存在(未归档),按 head 查到 PR 已合并(`MERGED`) | 清单未归档却有已合并的 PR(异常) | 报错并列出该 PR,请用户决定后续(补归档的后续 PR 或手工归档),MUST NOT 自动归档或再建 |
| 清单目录与归档目录都不存在(清单机制之前创建的旧式集成分支) | 无清单——没有「归档」这一步,进度只看按 head 查到的 PR | `MERGED` → 同第 1 行进「收尾」;PR 开着 → 第 5 项的轮询;被关闭或冲突 → 同第 3 行报错退出;其余(未建 PR;查不到 → 同第 4 行的三选一,确认尚未建才走这里)→ 只跑「门禁」第 4 条(过渡期 state 门禁)→ 跳过归档 → 建 PR |

## 门禁(清单为准,过渡期加一道 state)

本节在「推导进度」表落在「清单目录存在(未归档)」且去向为「门禁 → 归档 → 建 PR」的那一行时全部执行,落在「无清单」那一行时只执行第 4 条;归档目录已存在时清单文件已随归档移走,MUST 跳过本节(表中各行已写明)。读清单前先按护栏确认检出无未提交改动(编号 feature:整个 worktree;旧式:`speccode/features/<父 slug>` 下),有 → 报告并停止;各条逐项检查,汇总全部未过项后一次列出并退出(第 3 条的补记例外照该条:列出后经用户确认再补记、重跑)。

1. **清单门禁**:读清单 `<feature worktree 根>/speccode/features/<父 slug>/feature.md` 的「子变更状态表」:每行状态 MUST ∈ {`done`, `cancelled`};每个 `done` 行 MUST 能在 feature 分支上找到对应 trailer——`git -C <feature worktree 根> log --grep='^Speccode-Sub: <该行分支列的分支名>$' --format=%h` 非空(分支列为 `—` 的行按 `<父编号>-<子标题>` 拼出 `worktree/<…>`,旧式按 `<type>/<slug>`)。清单为空(没有数据行)且 feature 分支上没有本 feature 的 trailer → 放行(有 trailer 而表为空按第 3 条反向检查阻止)。
2. **待确认门禁**:读同一清单的「变更记录」段:任何以 `- [ ]` 开头的条目(有无归属标签都算)非空 → 阻止,逐条列出并标注归属(括号标签里的子变更;无标签 = feature 级),提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」。MUST NOT 自动改清单。
3. **不一致即阻止**:清单说 `done` 而无 trailer → 阻止,逐行列出,提示「先经 `/speccode:finishing-worktree --resume` 补齐」。MUST NOT 自动改清单。例外:该子变更的分支与 worktree 已不存在(本机制之前落地的历史子变更,`--resume` 无从补齐)时,列出这些行,经用户确认后(补记前 `git -C <feature worktree 根> status --porcelain -- speccode/features/<父 slug>` 非空 → 先按护栏停止并请用户处理)在 feature 分支上为每个补一个带 trailer 的空提交:`git -C <feature worktree 根> commit --allow-empty -m "chore: record landed sub-change (<分支名>)" -m "Speccode-Sub: <分支名>" -- speccode/features/<父 slug>`(带路径限定——旧式集成分支是在用户的主仓里提交,不带路径限定会把用户已暂存的改动一并带进补记提交;该目录按护栏必须干净,提交仍是空的),再重跑本命令。反向一并查:feature 分支上全部落地提交的 trailer(`git -C <feature worktree 根> log --format='%(trailers:key=Speccode-Sub,valueonly)'`,空行忽略)里每个分支名都 MUST 对应一个 `done` 行。`git log` 不带范围会一路走到 trunk 的历史——别的 feature 落地后 trailer 会随合并留在 trunk 上,不属于本清单:编号 feature 只核对以 `worktree/<父编号>-` 开头的分支名,其余忽略;旧式集成分支把范围限定为 `git -C <feature worktree 根> log origin/<default-branch>..HEAD --format='%(trailers:key=Speccode-Sub,valueonly)'`(`origin/<default-branch>` 不存在时先 `git -C <主仓根> fetch origin <default-branch>`,仍不存在则报错)。有 trailer 而清单行不是 `done` → 同样阻止并列出,提示「先经 `/speccode:finishing-worktree --resume` 补齐」。行状态不在集合内且无 trailer(尚未落地)→ 阻止并提示先经 `/speccode:finishing-worktree` 完成该子变更。
4. **过渡期 state 门禁**:父实体 `children` 全 `completed`(有 slug 无子 state = `pending`);任一 `pending` / `in_progress` / `pr_open` → 阻止并列出(pr_open 附 PR 号)。两道门禁都过才放行。子 state 的定位:编号 feature 的 slug → `worktree/<slug>`;旧式 → `features` 里 `branch` 以 `/<slug>` 结尾的条目。

## 归档清单

清单目录不存在(无清单的旧式集成分支)→ 跳过归档;否则 `mkdir -p <feature worktree 根>/speccode/archive`;目标目录 `speccode/archive/<YYYY-MM-DD>-<父 slug>-feature`(`-feature` 后缀避免与子变更归档目录撞名;**绝不叠加第二个日期**)。目标已存在 → `cp -R <feature worktree 根>/speccode/features/<父 slug>/. <feature worktree 根>/speccode/archive/<YYYY-MM-DD>-<父 slug>-feature/`,再 `git -C <feature worktree 根> rm -r -q speccode/features/<父 slug>`,不报错;否则 `git -C <feature worktree 根> mv speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature`。提交(带路径限定):

```bash
git -C <feature worktree 根> add speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature
git -C <feature worktree 根> commit -m "docs(speccode): archive feature <父 slug>" -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature
```

## 单 PR 流程(feature → trunk)——菜单恰好三项

首次运行:**先向用户呈现第 5–7 项的三项菜单**(归档提交已在 feature 分支上,尚未推送)——选第 5 或第 6 项才执行第 1–4 项;选第 7 项不建 PR、不推送、不清理,直接结束(之后重跑时按「推导进度」表进入——经「查不到 PR」那一行确认尚未建 PR 后重新呈现菜单)。`--resume` 按「推导进度」表进入。

1. 同步 base:`git -C <主仓根> push origin <default-branch>`;non-fast-forward → 中止提示处理分叉。
2. 建 PR 前探测:`speccode repo-merge-config --cwd .`;`squashOnly:false` → 打印警告「建议在仓库设置启用 squash-only 合并」+ 指路,不阻断;`config:null` → 静默(无法探测)。
3. `git -C <主仓根> push -u origin <feature 分支>`;pr_tool 建 PR(base=`<default-branch>`, head=`<feature 分支>`);`pr_tool=none` → 打印等效命令并中止。
4. onPrOpened 钩子(payload 带 pr_number;失败仅警告,不阻断):
   ```bash
   echo '{"command":"finishing-feature","feature_branch":"<feature 分支>","pr_number":<PR 号>}' | speccode run-hook --cwd . --event onPrOpened
   ```
5. **PR+等待**:每 30s `speccode query-pr --cwd . --number <PR 号>`,超时 30min;MERGED → 「收尾」;CLOSED/CONFLICTING → 报错退出;UNKNOWN 连续 3 次中止;**超时 → 只打印 PR 链接并提示「合并后重跑 `/speccode:finishing-feature --resume`」,MUST NOT 写 `pending_operation`**。
6. **PR+不等待**:只报告 PR 链接,不清理不阻塞(过渡期不写 state 的 `pr_open`——父实体 state 只做身份登记,状态由子分支与 trailer 派生)。
7. **保留 worktree**:不建 PR,不推送,不清理。

## 收尾(PR MERGED 后)

0. 先离开 feature worktree:本命令在其中运行,`git -C` 只切换 git 的工作目录、不切换 shell 的 cwd——第 4 步会删除当前目录,所以 MUST 先 `cd <主仓根>`,之后带 `--cwd .` 的调用才有有效的 cwd;全程用 `git -C`。
1. 过渡期:`speccode delete-state --cwd . --branch <feature 分支>`(父实体 state;已不存在则跳过;子分支 state 已随各自 finishing-worktree 完成)。
2. 过渡期:`speccode purge-memory --cwd . --branch <feature 分支>`(父记忆在主仓,终局清理;MUST 先于 worktree remove;已不存在则跳过)。
3. onFeatureFinished 钩子(有 PR 时 payload 加 `"pr_number":<PR 号>`;`<PR 号>` 取本次建 PR 的返回,续跑时经 pr_tool 按 head 查号——`gh pr list --head <feature 分支> --state all` / `glab mr list --source-branch <feature 分支> --all`(默认只列开着的,合并后的 PR 要带状态参数)——仍取不到则省略该字段并在报告里说明,省略时连同前面的逗号一起去掉):
   ```bash
   echo '{"command":"finishing-feature","feature_branch":"<feature 分支>","pr_number":<PR 号>}' | speccode run-hook --cwd . --event onFeatureFinished
   ```
   输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。
4. 清理 feature worktree 与本地分支:旧式集成分支无 worktree,跳过 worktree remove;否则 `git -C <主仓根> worktree remove --force <feature worktree 根>`(已不存在则跳过)。然后 `git -C <主仓根> branch -D <feature 分支>`(已不存在则跳过;远端分支保留作历史;**旧式集成分支检出在主仓时,`branch -D` 之前 MUST 先按第 5 步切回 `<default-branch>`**——git 拒绝删除当前检出的分支)→ `git -C <主仓根> worktree prune`。
5. 编号 feature:主仓检出的 HEAD MUST 已在 trunk(不占主仓)——是 → `git -C <主仓根> fetch origin` 与 `git -C <主仓根> pull --ff-only`(失败仅警告,不阻断);不是(用户的私人分支)→ 报告并保持不动(MUST NOT 改变既有检出的 HEAD),只 `fetch origin`、跳过 `pull`。旧式集成分支检出在主仓时先 `git -C <主仓根> checkout <default-branch>`(主仓检出有未提交改动时先报告并请用户处理)再 `fetch` + `pull`;已在第 4 步切回的只做 `fetch` + `pull`。
6. 打印:feature 已交付,`<feature 分支>` 已合并进 trunk(PR 链接;续跑时取不到 PR 号则写分支名)。不写记忆(父记忆已清理;摘要直接呈现在报告里)。

## 护栏

- MUST NOT 在清单门禁、待确认门禁或 state 门禁未过时归档或建 PR。
- MUST NOT 创建 `-complete` 分支,MUST NOT 执行 `git rm --cached` 类文档剥离。
- 归档提交 MUST 带路径限定;绝不叠加第二个日期前缀;目标已存在不整目录替换,同名文件以现清单为准。
- MUST NOT 在用户不知情的情况下 stash 用户改动。编号 feature:feature worktree 有未提交改动 → 报告并停止(收尾第 4 步会连带删掉它们;路径限定的归档提交也会把清单目录下的改动一并带进去)。旧式集成分支(检出就是用户的主仓,常带与本需求无关的未提交改动;本命令对它全程路径限定,也不删 worktree):仅当 `git -C <主仓根> status --porcelain -- speccode/features/<父 slug>` 非空时停止并请用户处理,其余未提交改动不阻塞(切回 trunk 时按「收尾」第 5 步处理)。
- 清单与 trailer 不一致时 MUST NOT 自动改清单。
