---
name: finishing-feature
description: "Finish a feature: gate on the checklist (every row done with a Speccode-Sub trailer), archive the checklist, single PR from the feature branch to trunk, clean up the feature worktree (stateless --resume); PR-stage fixes between the archive and the merge go straight onto the feature branch (完成 feature) Interact in the user's language; ask when it cannot be determined."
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

feature 的终局:归档清单,feature 分支 → trunk 一次 PR,清理 feature worktree。在 **feature worktree** 内运行(旧式集成分支则在主仓检出上运行)。支持 `--resume`;**没有挂起状态字段**——每次运行都从 git 与 PR 状态推导进度。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;引擎缺失 → 打印「本命令依赖编排引擎(分支编号 / PR),lite 模式不可用;已中止,未做任何改动」并中止(不做任何 git 操作)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. 当前检出的分支经 `speccode parse-branch --cwd . --branch <当前分支>` 解析,`kind` MUST 为 `feature`(编号 feature)或 `legacy`(旧式集成分支);`kind` 为 `sub` → 报错「本命令完成的是 feature,不是子变更;子变更用 finishing-worktree」并退出;`ok:false`(如 trunk)或其他 `kind` → 同样报错并退出。下文记当前分支为 `<feature 分支>`,其 slug 段为 `<父 slug>`(编号 feature 即 `<父编号>-<父标题>`)。本命令始终在 feature 的检出里运行:feature worktree 与分支已随收尾删除时,无法再对它运行——「已交付」以 trunk 上的合并提交为准,不需要重跑。
3. `<feature 分支>` = `git rev-parse --abbrev-ref HEAD`(本命令在 feature 的检出上运行:编号 feature 在它的 worktree 里,旧式集成分支在主仓;第 2 步已拒绝子变更分支)。
4. 取主仓根与 worktree 根(同 creating-worktree「前置」第 2 步):`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<feature worktree 根>` = 当前检出的根 `$(git rev-parse --show-toplevel)`(旧式集成分支即 `<主仓根>`);`kind` 为 `legacy` 而 `<feature worktree 根>` ≠ `<主仓根>`(在 worktree 里运行——旧式子变更分支与旧式集成分支同为 `kind:"legacy"`)→ 报错「本命令完成的是 feature,不是子变更;子变更用 finishing-worktree」并退出;凡向 git 传路径一律 `git -C <主仓根>` / `git -C <feature worktree 根>` 与绝对路径。运行 `speccode default-branch --cwd .` 取 `branch` 字段,记作 `<default-branch>`。

## 推导进度(`--resume` 与首次运行相同)

用户在这次调用里明确要求修正(CI 变红 / 评审意见 / 与 trunk 冲突)→ 归档目录存在就不查下表,直接按「PR 阶段的修正」处理;归档目录不存在则告知用户修正路径不适用(清单未归档 → 归档之前的修正走子变更流程;没有清单 → 直接提交到该分支),照常查表。没有用户要求时,命令 MUST NOT 自行进入那条路径。先按 head 查 PR:`speccode query-pr --cwd . --number <feature 分支>`(该位置接受分支名)。`--resume` 与不带参数的运行 MUST 走同一张表,无挂起状态字段:

| 观察到 | 含义 | 从哪继续 |
|---|---|---|
| 清单目录 `speccode/features/<父 slug>/` 不存在,归档目录(`speccode/archive/` 下以 `-<父 slug>-feature` 结尾)存在,且 PR 已合并(`MERGED`) | 归档已做,PR 已合并,收尾未做——本命令只能在 feature 的检出里运行(「前置」第 2 步),检出与本地分支还在就说明收尾没做完;收尾做完后它们已被删除,无法再对本命令运行 | 先做表下的归档核对,再跳过门禁、归档与第 1–7 项,直接进「收尾」(从第 0 步 `cd <主仓根>` 开始;`<PR 号>` 按 head 查,取不到则省略) |
| 归档目录存在,PR 开着 | 归档已做,PR 未合并 | 先做表下的归档核对,再跳过门禁、归档与第 1–4 项,直接从第 5 项的轮询继续(按 head 查;`<PR 号>` 未知时省略) |
| 归档目录存在,PR 被关闭或冲突 | PR 不可合并 | 先做表下的归档核对,再报错退出,提示处理(与 trunk 冲突 → 可要求按「PR 阶段的修正」把 trunk 合进来后重跑;其余 → 处理后重开 PR),MUST NOT 自动再建一个 |
| 归档目录存在,按 head 查不到 PR(`state` 为 `UNKNOWN` 或 `ok:false`) | 归档已做,PR 未建或查询失败 | 先做表下的归档核对,再提示用户三选一,MUST NOT 自行假定、MUST NOT 重复建 PR:已合并 → 「收尾」;仍开(给出 PR 号,或修复登录后重查)→ 第 5 项的轮询;尚未建 PR → 回到「单 PR 流程」开头(重新呈现三项菜单,选第 5/6 项才执行第 1–4 项) |
| 清单目录存在(未归档),且按 head 查不到 PR(`UNKNOWN`/`ok:false`)或查到的 PR 已关闭未合并(`CLOSED`) | 尚未归档 | 门禁 → 归档 → 建 PR |
| 清单目录存在(未归档),按 head 查到 PR 开着或冲突(`OPEN`/`CONFLICTING`) | 清单未归档却有开着的 PR(异常) | 报错:先关闭该 PR 再重跑(归档提交还不在 PR 里),MUST NOT 归档或再建 |
| 清单目录存在(未归档),按 head 查到 PR 已合并(`MERGED`) | 清单未归档却有已合并的 PR(异常) | 报错并列出该 PR,请用户决定后续(补归档的后续 PR 或手工归档),MUST NOT 自动归档或再建 |
| 清单目录与归档目录都不存在(清单机制之前创建的旧式集成分支) | 无清单——没有「归档」这一步,进度只看按 head 查到的 PR | (没有归档清单,「PR 阶段的修正」不适用——修正直接提交到该分支,没有记录位置)`MERGED` → 同第 1 行进「收尾」;PR 开着 → 第 5 项的轮询;被关闭或冲突 → 同第 3 行报错退出;其余(未建 PR;查不到 → 同第 4 行的三选一,确认尚未建才走这里)→ 跳过「门禁」→ 跳过归档 → 建 PR |

归档目录存在的各行(清单目录已不存在),继续之前先重跑「归档清单」的后三条核对命令(`<YYYY-MM-DD>` 取归档目录名里的日期,同「PR 阶段的修正」第 1 步):都符合 → 按该行的去向继续;任一条不符 → 先按下面处理,不进菜单、不建 PR。

- PR 已合并 → 归档没有完成而 PR 已经进了 trunk:报告(附三条核对的输出),请用户决定后续(补归档的后续 PR 或手工归档),MUST NOT 自动补救,MUST NOT 进「收尾」。
- PR 未合并(开着 / 被关闭或冲突 / 查不到)→ 第一或第二条不符 = 上次的归档没有完成(提交命令失败、提交不完整,或崩在两条命令之间):先按那一节的补救处理,再重跑核对。只有第三条不符(新位置在提交里、旧位置不在)= 多半归档早已完成、落下的是之后出现的无关文件,目标目录里原有同名清单时的缺文件残局也是这个样子,两者在核对上分不开:列出落下的路径报告用户,由用户决定,MUST NOT `git add` 它们。补救落下了新提交 → 它们还没推送:PR 开着 → 呈给用户过目后 `git -C <主仓根> push origin <feature 分支>`,再回轮询(用户不要推送 → 停下报告);其余去向(报错退出、三选一)→ 在提示里写明这些提交尚未推送。

清单目录与归档目录同时存在 → 上次的归档停在目标已存在分支的中途(`cp -R` 之后、`git rm` 之前):归档没有完成,按清单目录存在的行处理(回门禁 → 归档清单;那条分支的命令重跑是安全的),不按归档目录存在的行处理。「门禁」的护栏若因归档目录下上次拷贝留下的未跟踪文件停下 → 报告用户,由用户处理,MUST NOT 自行删除或提交它们。

## 门禁(清单为准)

本节在「推导进度」表落在「清单目录存在(未归档)」且去向为「门禁 → 归档 → 建 PR」的那一行时全部执行,落在「无清单」那一行时跳过本节;归档目录已存在时清单文件已随归档移走,MUST 跳过本节(表中各行已写明)。读清单前先按护栏确认检出无未提交改动(编号 feature:整个 worktree;旧式:`speccode/features/<父 slug>` 下),有 → 报告并停止;各条逐项检查,汇总全部未过项后一次列出并退出(第 3 条的补记例外照该条:列出后经用户确认再补记、重跑)。

1. **清单门禁**:读清单 `<feature worktree 根>/speccode/features/<父 slug>/feature.md` 的「子变更状态表」:每行状态 MUST ∈ {`done`, `cancelled`};每个 `done` 行 MUST 能在 feature 分支上找到对应 trailer——`git -C <feature worktree 根> log --grep='^Speccode-Sub: <该行分支列的分支名>$' --format=%h` 非空(分支列为 `—` 的行按 `<父编号>-<子标题>` 拼出 `worktree/<…>`,旧式按 `<type>/<slug>`)。清单为空(没有数据行)且 feature 分支上没有本 feature 的 trailer → 放行(有 trailer 而表为空按第 3 条反向检查阻止)。
2. **待确认门禁**:读同一清单的「变更记录」段:任何以 `- [ ]` 开头的条目(有无归属标签都算)非空 → 阻止,逐条列出并标注归属(括号标签里的子变更;无标签 = feature 级),提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」。MUST NOT 自动改清单。
3. **不一致即阻止**:清单说 `done` 而无 trailer → 阻止,逐行列出,提示「先经 `/speccode:finishing-worktree --resume` 补齐」。MUST NOT 自动改清单。例外:该子变更的分支与 worktree 已不存在(本机制之前落地的历史子变更,`--resume` 无从补齐)时,列出这些行,经用户确认后(补记前 `git -C <feature worktree 根> status --porcelain -- speccode/features/<父 slug>` 非空 → 先按护栏停止并请用户处理)在 feature 分支上为每个补一个带 trailer 的空提交:`git -C <feature worktree 根> commit --allow-empty -m "chore: record landed sub-change (<分支名>)" -m "Speccode-Sub: <分支名>" -- speccode/features/<父 slug>`(带路径限定——旧式集成分支是在用户的主仓里提交,不带路径限定会把用户已暂存的改动一并带进补记提交;该目录按护栏必须干净,提交仍是空的),再重跑本命令。反向一并查:feature 分支上全部落地提交的 trailer(`git -C <feature worktree 根> log --format='%(trailers:key=Speccode-Sub,valueonly)'`,空行忽略)里每个分支名都 MUST 对应一个 `done` 行。`git log` 不带范围会一路走到 trunk 的历史——别的 feature 落地后 trailer 会随合并留在 trunk 上,不属于本清单:编号 feature 只核对以 `worktree/<父编号>-` 开头的分支名,其余忽略;旧式集成分支把范围限定为 `git -C <feature worktree 根> log origin/<default-branch>..HEAD --format='%(trailers:key=Speccode-Sub,valueonly)'`(`origin/<default-branch>` 不存在时先 `git -C <主仓根> fetch origin <default-branch>`,仍不存在则报错)。有 trailer 而清单行不是 `done` → 同样阻止并列出,提示「先经 `/speccode:finishing-worktree --resume` 补齐」。行状态不在集合内且无 trailer(尚未落地)→ 阻止并提示先经 `/speccode:finishing-worktree` 完成该子变更。

## 归档清单

**交付前回归提示**。仅首次正常交付且清单仍在、原门禁已通过时执行。已归档续跑、补救、无清单与 PR 修正跳过。

核对当前 feature 提交与可验证的来源、构建和覆盖范围。done 和 trailer 不证明验收，证据不足说明未核实。
共享环境混入其他需求、只覆盖部分来源、提测后修复或冲突解决时，说明差异，建议在最终 feature 做针对性回归或核对匹配构建。squash 后 SHA 变化本身不能证明内容不同。
仅提示，不阻塞，不要求测试分支，不自动执行 testing，不改变分支或清单。

清单目录不存在(无清单的旧式集成分支)→ 跳过归档;否则 `mkdir -p <feature worktree 根>/speccode/archive`;目标目录 `speccode/archive/<YYYY-MM-DD>-<父 slug>-feature`(`-feature` 后缀避免与子变更归档目录撞名;**绝不叠加第二个日期**)。目标已存在 → `cp -R <feature worktree 根>/speccode/features/<父 slug>/. <feature worktree 根>/speccode/archive/<YYYY-MM-DD>-<父 slug>-feature/`,再 `git -C <feature worktree 根> rm -r -q speccode/features/<父 slug>`,不报错;否则 `git -C <feature worktree 根> mv speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature`。提交(带路径限定),再核对:

```bash
git -C <feature worktree 根> add speccode/archive/<YYYY-MM-DD>-<父 slug>-feature
git -C <feature worktree 根> commit -m "docs(speccode): archive feature <父 slug>" -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature
git -C <feature worktree 根> ls-tree HEAD speccode/archive/<YYYY-MM-DD>-<父 slug>-feature/feature.md
git -C <feature worktree 根> ls-tree HEAD speccode/features/<父 slug>
git -C <feature worktree 根> status --porcelain --untracked-files=all -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature
```

`git add` 只带新路径:旧路径的删除已由 `git mv` / `git rm` 暂存,再 `git add` 它会 fatal(`pathspec … did not match any files`);目标已存在时,`cp -R` 拷进来的新文件只靠这一步暂存。提交 MUST 带上新旧两个路径:少了旧路径,旧位置的清单仍留在提交里;少了新路径,新位置的清单不进提交。后三条命令是核对,依次 MUST:有输出(`feature.md` 在提交里的新位置——存在性核对,不是内容核对)、没有输出(旧位置不在提交里)、没有输出(两个路径下没有落下的改动;`--untracked-files=all` 不让用户的 `status.showUntrackedFiles` 配置把 `??` 报警关掉)。任一条不符 = 归档没有完成,不继续建 PR:先重跑 `git add`,再看 `ls-tree HEAD speccode/features/<父 slug>` 的输出——仍有输出(旧位置还在提交里:提交命令没有成功,或只提交了新路径)→ 重跑 `commit`(两个路径都带),没有输出(新位置的文件没进提交;此时再带旧路径会被 git 拒绝)→ 同一条 `commit` 只带新路径;然后重跑后三条核对,仍不符合 → 停下报告用户。补救一律是新提交,MUST NOT `commit --amend`——提交命令失败时 HEAD 还是上一个提交(旧式集成分支上那是用户自己的提交,可能已经推送),续跑时归档提交可能已经推送。

## 单 PR 流程(feature → trunk)——菜单恰好三项

首次运行:**先向用户呈现第 5–7 项的三项菜单**(归档提交已在 feature 分支上,尚未推送)——选第 5 或第 6 项才执行第 1–4 项;选第 7 项不建 PR、不推送、不清理,直接结束(之后重跑时按「推导进度」表进入——经「查不到 PR」那一行确认尚未建 PR 后重新呈现菜单)。`--resume` 按「推导进度」表进入。

> **多仓关联与 PR 正文**:若归档清单「概要」里的「关联仓库」填有非空且非「无」的值,弹出三项菜单前先提醒用户这是多仓需求,建议先选第 6 项(**PR+不等待**)把各仓 PR 对齐并按清单记录的合并顺序逐个合入(只提示不阻断)。建 PR 时在 PR 正文带上 `Feature-ID: <8位编号>`(从当前 feature 分支提取;无编号旧式分支可省略),并在有「关联仓库」时附上关联仓库与合并顺序说明,便于跨仓检索与评审对齐。

1. 同步 base:`git -C <主仓根> push origin <default-branch>`;non-fast-forward → 中止提示处理分叉。
2. 建 PR 前探测:`speccode repo-merge-config --cwd .`;`squashOnly:false` → 打印警告「建议在仓库设置启用 squash-only 合并」+ 指路,不阻断;`config:null` → 静默(无法探测)。
3. `git -C <主仓根> push -u origin <feature 分支>`;pr_tool 建 PR(base=`<default-branch>`, head=`<feature 分支>`);`pr_tool=none` → 打印等效命令并中止。
4. onPrOpened 钩子(payload 带 pr_number;失败仅警告,不阻断):
   ```bash
   echo '{"command":"finishing-feature","feature_branch":"<feature 分支>","pr_number":<PR 号>}' | speccode run-hook --cwd . --event onPrOpened
   ```
5. **PR+等待**:每 30s `speccode query-pr --cwd . --number <PR 号>`,超时 30min;MERGED → 「收尾」;CLOSED/CONFLICTING → 报错退出;UNKNOWN 连续 3 次中止;**超时 → 只打印 PR 链接并提示「合并后重跑 `/speccode:finishing-feature --resume`」,MUST NOT 写任何挂起字段**。
6. **PR+不等待**:只报告 PR 链接,不清理不阻塞(进度由按 head 查到的 PR 状态与归档目录推导)。
7. **保留 worktree**:不建 PR,不推送,不清理。

## PR 阶段的修正(归档之后、合并之前)

清单归档之后、PR 合并之前,CI 变红、评审要求修改或与 trunk 冲突时,按本节处理。它由用户发起(「CI 红了,修一下」「合一下 main」);命令自己 MUST NOT 因为 PR 开着就进入本节——轮询只管等合并。本节始终在 feature 的检出里运行。

### 界限(三条都满足才是小修正)

1. 修的是已交付内容自身的缺陷(测试竞态、断言写错、文档笔误、CI 环境差异),或只是与 trunk 同步。
2. 不新增行为、能力、命令、verb 或 tool,不改契约版本,不扩大归档提案写的范围。
3. 改动范围一个提交信息说得清,不需要重新走一遍「实现 + 评审」的循环(第 5 步的评审要求不因这一条豁免)。

一看就知道「超出」的信号:需要改提案、规格或主规格;需要新增依赖、hook 事件或 config 字段;一轮评审之后仍要大改。

任一条不满足 → MUST NOT 在本 PR 里修:停下,向用户说明超出在哪,请用户决定走哪条出路:

- **先合并,再另开 feature**:PR 能合并时可用——已交付的内容随 PR 合入,超出的部分另开 feature。
- **暂缓本 PR,按正常子变更流程处理**:撤销归档是用户的手工路径(用户要求时代理可以代跑这些 git 命令),「PR 阶段的修正」MUST NOT 代做——关闭 PR → `mkdir -p <feature worktree 根>/speccode/features` 与 `git -C <feature worktree 根> mv speccode/archive/<归档日期>-<父 slug>-feature speccode/features/<父 slug>`(路径限定提交,如 `docs(speccode): unarchive feature <父 slug>`)→ 此后与归档之前相同:creating-worktree … finishing-worktree 做新的子变更 → 重跑本命令(重新门禁、归档、建 PR)。

停下时本次修正已有提交(合并提交或修正提交)而用户决定不要它们 → 先 `git -C <feature worktree 根> log --oneline --first-parent <BASE>..HEAD` 让用户看到将退掉的是哪些提交(`<BASE>` 是第 1 步记下的 HEAD;`--first-parent` 不列合并带进来的 trunk 提交),再核对这些提交都还没推送(本轮的提交到第 7 步才推送):`git -C <feature worktree 根> rev-parse --verify --quiet origin/<feature 分支>` 只看退出码——非 0 = 分支从没推过,没有已推送的提交;0 → `git -C <feature worktree 根> log --oneline <BASE>..origin/<feature 分支>` 列出其中已在远端的提交,非空 → MUST NOT 退(那是改写已推送的历史),只能追加提交。核对通过再 `git -C <feature worktree 根> reset --keep <BASE>`:退掉的就是列出的提交,工作区里未提交的无关改动保留在工作区——已暂存的会变成未暂存,内容不丢;MUST NOT `reset --hard`——它会连带丢掉用户其它已跟踪文件的未提交改动。被 git 拒绝(`Entry … not uptodate` / `would be overwritten by merge`,什么都不改)= 工作区里有改动了这些提交也改过的文件的未提交改动——先分清是谁的:本次修正自己的半成品 → 按路径另存之后丢弃,或直接丢弃(另存同第 2 步 abort 前的做法;丢弃:编号 feature 的 worktree 里可以 `git -C <feature worktree 根> restore --staged --worktree .`,旧式集成分支只 `git -C <主仓根> restore --staged --worktree -- <那些路径>`,MUST NOT 不带路径地 restore 整个检出;从未 `git add` 的新文件 restore 碰不到,丢弃时一并删掉或另存),用户的改动 → 停下问用户;处理完重跑 `reset --keep <BASE>`。停下时本次修正的改动还在工作区(未提交)→ 同样问用户留还是丢。

MUST NOT 借修正扩大范围。

### 步骤

1. **前提**:本节在「前置」之后运行(`<主仓根>`、`<feature 分支>`、`<父 slug>`、`<default-branch>` 已绑定)。`<feature worktree 根>` = `$(git rev-parse --show-toplevel)`;归档目录 `speccode/archive/<归档日期>-<父 slug>-feature/` 存在(`<归档日期>` = 归档目录名里的日期,即归档那天,按「以 `-<父 slug>-feature` 结尾」找到它,不预设是哪一天),并重跑「归档清单」的后三条核对命令(`<YYYY-MM-DD>` 即 `<归档日期>`):任一条不符 → 归档没有完成,报告并停止,MUST NOT 在没完成的归档上做修正。按 head 查 PR(`speccode query-pr --cwd . --number <feature 分支>`):`MERGED` → 不进入本节(已交付以 trunk 为准,修正另开 feature),按「推导进度」表继续;开着 / 冲突 / 已关闭 → 进入;查不到 → 同「推导进度」表第 4 行问用户,不自行假定——已合并 → 不进入本节;仍开(用户给出 PR 号 → `<PR 号>` 取它)或尚未建 PR → 进入(后者第 7 步不推送)。`<PR 号>` 取号同「收尾」第 1 步(`gh pr list --head <feature 分支> --state all` / `glab mr list --source-branch <feature 分支> --all`),取不到则省略。动手前记下 `<BASE>`(评审与放弃时的起点):`git -C <feature worktree 根> rev-parse HEAD`。检出有未提交改动 → 报告并停止:编号 feature 查整个 worktree(`git -C <feature worktree 根> status --porcelain` 非空);旧式集成分支查归档目录(`git -C <主仓根> status --porcelain -- speccode/archive/<归档日期>-<父 slug>-feature` 非空——归档之后清单不在 `speccode/features/` 下,「门禁」一节的护栏对它是空检查)。
2. **修正**:在 feature worktree 里改。与 trunk 同步时做合并,发起前先探测:`git -C <feature worktree 根> config --get pull.twohead` 输出 `octopus` = 用户配置了 octopus 策略:它不做文件级合并,trunk 与本分支改到同一个文件时(改的是不同行、本可干净合并时也一样)`pull` 直接退出(输出形如 `Merge with strategy octopus failed`),不会退回去换策略;被拒的 octopus 合并在 `submodule.recurse=true` 时还会静默还原子模块工作区的未提交改动(`git-merge-octopus` 内部递归进子模块 reset,不留 stash、无提示);该配置未设置时留下脏条目 ` M sub`,子模块的改动幸存。配置是 `octopus` 时第一次 pull 就用点名策略的形式:`git -C <feature worktree 根> -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`(只对这一条命令生效,MUST NOT 改用户的配置;MUST NOT 先裸 pull 再重跑——重跑发生在被拒合并的损害之后,救不回子模块);配置不是 `octopus` 时用不带点名的同一条命令:`git -C <feature worktree 根> pull --no-rebase --no-autostash origin <default-branch>`(显式 `--no-autostash`:用户配置了 autostash 时,合并会先把未提交的改动挪走,与合并重叠时留下带冲突标记的文件和一条 stash)。`pull` 以非零退出而 `MERGE_HEAD` 不在(`git -C <feature worktree 根> rev-parse --verify --quiet MERGE_HEAD` 退出码非 0)= 这次 pull 没有正常结束(冲突停下时 `MERGE_HEAD` 在、退出码 1;快进与干净合并退出码 0),MUST NOT 当作已同步继续到第 3 步;检出未必原样(例如检出过程中过滤器(如 LFS)失败时会留下半途的改动,重跑还可能再改),以 `git -C <feature worktree 根> status --porcelain` 为准。两种形态的 `pull` 按同一套判断继续:退出 0 = 已同步;`MERGE_HEAD` 在 = 合并停下,按下文处理;以非零退出而 `MERGE_HEAD` 不在 → 原样报告最后一次 `pull` 的输出与 `git -C <feature worktree 根> status --porcelain`,停下请用户处理(远端连不上、工作区有与 trunk 重叠的未提交改动时,也都是这样退出)。`pull` 之后 `MERGE_HEAD` 还在(出现了冲突,或合并是用 `--no-commit` 做的、停在提交之前)时合并没有结束,git 在合并期间拒绝一切路径限定提交。合并停下时先取三份清单(之后的 `git add` 会改掉第三份、清空第二份):A = `git -C <feature worktree 根> diff --name-only --no-renames HEAD AUTO_MERGE`(命令失败 = 读不到)、U = `git -C <feature worktree 根> diff --name-only --diff-filter=U`(未合并的路径)、I = `git -C <feature worktree 根> diff --cached --name-only --no-renames`(索引此刻与 HEAD 不同的路径)。A 读得到、且 A 加 U 与 I 一致 → 合并结果 = A 加 U:`AUTO_MERGE` 由 ort 策略(默认)在合并停下时写下(合并写进工作区的内容对应的树),trunk 带进来的改动、重命名与目录搬动、带冲突标记的文件都在 A 里,之后的 `git add` 不改变它,合并结束或 abort 之后它才消失;`--no-renames` 让改名的旧、新路径都列出(不带它时配对成功的改名只列新路径,修正再动那个文件、配对断开后旧路径会像「多出来」的一样);U 补的是树里留着 feature 版本的冲突文件——trunk 删除、feature 修改的 modify/delete,二进制文件的 add/add——它们与 HEAD 相同,不在 A 里。A 读不到(用户配置了非 ort 的合并策略),或与 I 不一致(`AUTO_MERGE` 是此前一次被拒的合并留下的——ort 的下一次冲突合并会重写它,非 ort 的不会)→ 合并结果 = I,即合并停下那一刻记下的那一份。U 没来得及取的:`$(git -C <feature worktree 根> rev-parse --path-format=absolute --git-path MERGE_MSG)` 末尾 `# Conflicts:` 下的注释行列着冲突文件,解决之后仍在。三点 diff(`HEAD...MERGE_HEAD`)不能当合并结果用:trunk 重命名文件时它漏掉旧路径。冲突在本 worktree 里解决,`CHANGELOG.md` 的 `[Unreleased]` 条目冲突时双方条目都保留。解决冲突只 `git add` 要保留的冲突文件与修正涉及的路径(解决冲突时有意新增的路径也算修正涉及的路径)(MUST NOT `add -A` / `add .` / `add -u` / 按目录批量 add——合并进行中加进索引的无关文件会原样进合并提交)。提交前取 `git -C <feature worktree 根> diff --cached --name-only --no-renames` 与合并结果比对:多出来的只应是修正涉及的路径,少了的只应是解决冲突时有意处理的路径(删掉,或内容变得与 HEAD 相同);多出来的其余路径都是无关文件 → 先 `git -C <feature worktree 根> restore --staged -- <那些路径>` 把它们移出索引(改动留在工作区)再提交;少了的出现其余路径 = 有合并结果被移出了索引 → 停下,把它放回索引(工作区里还是合并内容的 `git add -- <路径>`,合并删掉的文件 `git rm --cached -- <路径>`)后重新比对;MUST NOT 对合并结果里的路径 `restore --staged`(那会在合并提交里悄悄退回 trunk 的改动),MUST NOT 用 `merge --abort` 清索引——它丢弃合并期间加进索引的一切(新加的文件被删、改动被还原)。I 没来得及取的(已经 `git add` 过了):以 `git -C <feature worktree 根> diff --name-only --no-renames HEAD...MERGE_HEAD` 加冲突文件(U 没取到的看 `MERGE_MSG` 末尾 `# Conflicts:` 的注释行)加索引里删除(D)、改名(R)的路径保守近似,拿不准的路径按合并结果处理(不移出),结束合并后用 `git -C <feature worktree 根> show --cc --name-only HEAD` 复核——列表里只应有冲突文件、两侧都改过而自动合并的文件与修正涉及的路径,出现其余路径 = 合并提交卷进了无关文件 → 停下报告用户(合并提交未推送,可按界限段「停下时本次修正已有提交」处置)。然后不带路径限定地结束合并:`git -C <feature worktree 根> commit --no-edit`(MUST NOT 带 `-a`——核对在提交之前,`-a` 会在提交那一刻把工作区的改动卷进来)。合并开着时停下(冲突解决不了 / 超出界限)→ 先按上面的命令核对索引、无关文件同样先移出,再 `git -C <feature worktree 根> merge --abort`,MUST NOT 在 `MERGE_HEAD` 状态下离开;abort 被拒(`Entry … not uptodate`,什么都不改)= 这些文件上还有没 `git add` 的改动:要留的先用下面的命令另存、再 `git restore` 掉,不要的直接 `git restore` 掉,再 abort;abort 会连同解决冲突与修正的已暂存改动一起丢弃(从未 `git add` 的新文件会留在检出里),要留作新子变更起点的,abort 前先另存(新增的文件先 `git add`,否则不进补丁):`git -C <feature worktree 根> diff --binary HEAD -- <修正涉及的路径> > "$(mktemp -d)"/pr-stage-fix.patch`(补丁放在 worktree 之外的一次性目录里,路径告诉用户)。MUST NOT rebase 或以任何方式改写已推送的历史,一律追加提交。
3. **测试**:全量——测试命令先读归档清单「约定」段里 `/speccode:testing` 确认写回的「测试命令」与「测试来源」,没有再按标记文件探测(探测表见 `/speccode:testing`,与 finishing-worktree 的测试门禁同一张表;均无 → 询问用户或明确跳过)。本机全量失败 → 继续修(测试通过后修正按第 4 步提交),或按界限停下;不推送。与本机平台相关的失败(例如只在 Linux CI 上出现的竞态)本机绿不算数:能在目标平台复现 → 在那里复跑确认;复现不了 → 推送后以 CI 为准,CI 仍红 → 用户再发起,重走本节。
4. **提交**:不写记录的纯同步第 4 步没有要做的提交(合并提交已在第 2 步结束合并时落地),直接到第 5 步。其余与记录同一次提交——先按第 6 步在归档清单里写好记录,再用第 6 步的提交命令(修正涉及的路径 + 归档清单)提交,MUST NOT 先单独提交修正再补记录;结束合并的提交(`commit --no-edit`,见第 2 步)除外。提交信息写明是 PR 阶段的修正与原因;MUST NOT 带 `Speccode-Sub` trailer——trailer 的含义是「一个子变更经 finishing-worktree 落地」,清单里没有对应的行。
5. **评审**:修正动了引擎代码(`lib/`、`bin/`)、命令正文(`skills/`、`references/`)、hook 配置(`hooks/`)或任何用户可见行为 → 推送前 MUST 经 `/speccode:requesting-code-review`(范围 = 修正的提交,BASE 用第 1 步记下的那个;有合并提交时范围用 `git log --first-parent <BASE>..HEAD` 列出,并让审查者用 `git show --cc <合并提交>` 只看解决冲突的部分——合进来的 trunk 提交不在范围内);删除、跳过或放宽测试的修正视同改变用户可见行为(改的是 CI 接受什么);其余只动测试与文档 → 不强制,由用户在 PR 里审。评审要求修补 → 修补再提交一次(同第 6 步的提交命令),记录在那个提交里改准。
6. **记录(与修正的提交一起落盘,路径限定;合并提交除外)**:第 4 步已随修正提交落盘的记录不重复写;只有修正是合并提交、没有别的修正、且它改动了本 feature 交付的内容时,才在这里单独成一个只改清单的提交(路径限定)。修正改动了本 feature 交付的内容 → 在归档清单的「变更记录」追加一条已确认条目——`- [x] (<子 slug>) <YYYY-MM-DD> PR 阶段的修正:<改了什么、为什么、影响谁>(PR #<号>)`(`<YYYY-MM-DD>` 是写记录的当天;`<PR 号>` 未知时省略括号,提交信息里连同 `for #<PR 号>`),修的是某个子变更交付的内容就带该子变更的标签,否则不带标签(feature 级);条目直接写 `- [x]`——它表示修正由用户发起,不是逐条确认。只与 trunk 同步、没有改本 feature 交付的内容(包括只解决冲突)时不写。修正不止一个提交时记录随最后一个落盘;修正是合并提交时(同步 trunk 出现冲突)合并提交本身不带记录,记录落在它之后的最后一个修正提交里。`CHANGELOG.md` 里本 feature 的条目若因修正变得不准确,在同一个提交里改准。提交命令(新增的文件先 `git -C <feature worktree 根> add <新文件>`——路径限定提交不收未跟踪文件,会报 `pathspec … did not match any file(s) known to git`):
   ```bash
   git -C <feature worktree 根> commit -m "<fix|refactor|docs|test|chore>: <一句话>(PR-stage fix for #<PR 号>)" -- <修正涉及的路径> speccode/archive/<归档日期>-<父 slug>-feature/feature.md
   ```
   只写记录(没有别的修正)时 `<修正涉及的路径>` 留空。
7. **推送与回到等待**:推送前把修正的提交(范围)与记录条目呈给用户过目——用户发起的是「修一下」,不是「推这个」。`git -C <主仓根> push origin <feature 分支>`(PR 尚未建 → 不推送,推不推由「单 PR 流程」的菜单决定);PR 正文需要时补充说明;然后重跑本命令(`--resume` 同):PR 仍开 → 按 head 查 PR 时推送后 GitHub 的 mergeability 要隔几秒才重算,`CONFLICTING` 时隔几秒重查 2–3 次再判定,回到「单 PR 流程」第 5 项的轮询;PR 已关闭 → 推送后提示用户重开 PR(或另建)再重跑,免得用户以为修正失败了;PR 尚未建 → 由「单 PR 流程」的菜单接手。

## 收尾(PR MERGED 后)

0. 先离开 feature worktree:本命令在其中运行,`git -C` 只切换 git 的工作目录、不切换 shell 的 cwd——第 2 步会删除当前目录,所以 MUST 先 `cd <主仓根>`,之后带 `--cwd .` 的调用才有有效的 cwd;全程用 `git -C`。
1. onFeatureFinished 钩子(有 PR 时 payload 加 `"pr_number":<PR 号>`;`<PR 号>` 取本次建 PR 的返回,续跑时经 pr_tool 按 head 查号——`gh pr list --head <feature 分支> --state all` / `glab mr list --source-branch <feature 分支> --all`(默认只列开着的,合并后的 PR 要带状态参数)——仍取不到则省略该字段并在报告里说明,省略时连同前面的逗号一起去掉):
   ```bash
   echo '{"command":"finishing-feature","feature_branch":"<feature 分支>","pr_number":<PR 号>}' | speccode run-hook --cwd . --event onFeatureFinished
   ```
   输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。
2. 清理 feature worktree 与本地分支:旧式集成分支无 worktree,跳过 worktree remove;否则 `git -C <主仓根> worktree remove --force <feature worktree 根>`(已不存在则跳过)。然后 `git -C <主仓根> branch -D <feature 分支>`(已不存在则跳过;远端分支保留作历史;**旧式集成分支检出在主仓时,`branch -D` 之前 MUST 先按第 3 步切回 `<default-branch>`**——git 拒绝删除当前检出的分支)→ `git -C <主仓根> worktree prune`。
3. 编号 feature:主仓检出的 HEAD MUST 已在 trunk(不占主仓)——是 → `git -C <主仓根> fetch origin` 与 `git -C <主仓根> pull --ff-only`(失败仅警告,不阻断);不是(用户的私人分支)→ 报告并保持不动(MUST NOT 改变既有检出的 HEAD),只 `fetch origin`、跳过 `pull`。旧式集成分支检出在主仓时先 `git -C <主仓根> checkout <default-branch>`(主仓检出有未提交改动时先报告并请用户处理)再 `fetch` + `pull`;已在第 3 步切回的只做 `fetch` + `pull`。
4. 打印:feature 已交付,`<feature 分支>` 已合并进 trunk(PR 链接;续跑时取不到 PR 号则写分支名)。摘要直接呈现在报告里。

## 护栏

- MUST NOT 在清单门禁、待确认门禁或不一致门禁未过时归档或建 PR。
- MUST NOT 创建 `-complete` 分支,MUST NOT 执行 `git rm --cached` 类文档剥离。
- 归档提交 MUST 带路径限定;绝不叠加第二个日期前缀;目标已存在不整目录替换,同名文件以现清单为准。
- MUST NOT 在用户不知情的情况下 stash 用户改动。编号 feature:feature worktree 有未提交改动 → 报告并停止(收尾第 2 步会连带删掉它们;路径限定的归档提交也会把清单目录下的改动一并带进去)。旧式集成分支(检出就是用户的主仓,常带与本需求无关的未提交改动;本命令对它全程路径限定,也不删 worktree):仅当 `git -C <主仓根> status --porcelain -- speccode/features/<父 slug>` 非空时停止并请用户处理,其余未提交改动不阻塞(切回 trunk 时按「收尾」第 3 步处理)。
- 清单与 trailer 不一致时 MUST NOT 自动改清单。
- 「PR 阶段的修正」只收小修正:MUST NOT 借修正扩大范围、新增行为或改动契约版本;超出界限即停下问用户,由用户选出路(先合并再另开 feature,或撤销归档后按正常子变更流程处理)。
- 修正提交 MUST NOT 带 `Speccode-Sub` trailer;MUST NOT rebase 或以任何方式改写已推送的历史。
- 修正改动了本 feature 交付的内容 → 记录 MUST 写进归档清单的「变更记录」(只与 trunk 同步时不写);MUST NOT 改状态表,MUST NOT 在修正路径里把归档的清单移回 `speccode/features/`(撤销归档只是「界限」里用户的手工路径)。
