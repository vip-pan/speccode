## MODIFIED Requirements

### Requirement: finishing-feature 单 PR 流程

`/speccode:finishing-feature` MUST 先推导进度(归档目录与 PR 状态),未归档时经 finish 阻塞门禁,随后归档清单(`git mv speccode/features/<slug> speccode/archive/<YYYY-MM-DD>-<slug>-feature`,目标已存在则把内容放进去不报错;提交 `docs(speccode): archive feature <slug>`),再创建并阻塞等待唯一 PR(feature 分支→trunk);合并后 MUST 清理 feature worktree 与本地分支(远端分支保留作历史;旧式集成分支检出在主仓时 MUST 先切回 trunk 再删本地分支)、触发 onFeatureFinished,主仓检出的 HEAD MUST 已在 trunk(本命令 MUST NOT 改变任何既有检出的 HEAD;不在 trunk 时只 `fetch`、跳过 `pull`),只需 `fetch & pull`;全程 MUST NOT 创建 `-complete` 分支、MUST NOT 执行任何文档剥离操作。PR 菜单 MUST 恰好为三项:「PR + 等待合并」「PR + 不等待」「保留 worktree」,且 MUST 在推送与建 PR 之前呈现(「保留 worktree」= 不推送、不建 PR)。`--resume` MUST 不依赖挂起状态字段:重跑时按 head 分支名查询 PR——已合并 → 只做收尾;仍开 → 跳过门禁与归档,直接重新进入等待;被关闭或冲突 → 报错退出;查不到 → 提示用户给出 PR 号或确认已合并后继续,确认尚未建 PR → 回到「单 PR 流程」开头重新呈现菜单(选等待/不等待才执行推送与建 PR)。编号 feature 的 worktree 有未提交改动 MUST 报告并停止;旧式集成分支(检出即用户的主仓,常带无关的未提交改动)仅在 `speccode/features/<slug>/` 下有未提交改动时停止。清单归档之后、PR 合并之前,命令 SHALL 提供「PR 阶段的修正」路径,由用户发起(CI 变红、评审要求修改、与 trunk 冲突),命令 MUST NOT 自行进入。小修正 MUST 同时满足三条:修的是已交付内容自身的缺陷或只是与 trunk 同步;不新增行为、能力、命令、verb 或 tool,不改契约版本,不扩大归档提案的范围;改动范围一个提交信息说得清。任一条不满足 → 命令 MUST 停下并说明超出在哪,请用户决定走哪条出路(先合并再另开 feature,或撤销归档后按正常子变更流程处理——后者是用户的手工路径:关闭 PR、把归档目录移回 `speccode/features/<slug>`、新增子变更、重跑本命令;命令 MUST NOT 在修正路径里代做),MUST NOT 在本 PR 里修。修正 MUST 以追加提交落到 feature 分支:MUST NOT 改写已推送的历史(rebase / force-push),MUST NOT 带 `Speccode-Sub` trailer;与 trunk 同步 MUST 用合并,且 MUST 在发起前查 `git config --get pull.twohead`:配置为 `octopus` 时 MUST 直接以点名策略的形式发起第一次同步(`git -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`,显式 `--no-autostash` 以免用户配置的 autostash 挪走未提交的改动,只对这一条命令生效,MUST NOT 改用户的配置;octopus 不做文件级合并,trunk 与 feature 分支改到同一个文件时 `pull` 直接退出,而被拒的 octopus 合并在 `submodule.recurse=true` 时会静默还原子模块工作区的未提交改动(未设置该配置时留下脏条目 ` M sub`),故 MUST NOT 先裸 pull 再重跑),之后按同一套判断处理;配置不是 `octopus` 时 MUST 用不带点名的同一条命令(`pull --no-rebase --no-autostash origin <default-branch>`)。该 `pull` 以非零退出而 `MERGE_HEAD` 不在(这次 pull 没有正常结束;检出未必原样,以 `git status --porcelain` 为准)时命令 MUST NOT 当作已同步继续:MUST 原样报告最后一次 `pull` 的输出与 `git status --porcelain` 并停下,请用户处理,合并停下时(`MERGE_HEAD` 还在——出现冲突,或合并是用 `--no-commit` 做的)MUST 不带路径限定地结束合并(git 在合并期间拒绝路径限定提交;MUST NOT 带 `-a`,索引核对在提交之前),MUST NOT 把无关文件加进合并提交——合并结果即合并停下那一刻索引与 HEAD 不同的路径:ort 策略(默认)在合并停下时写下 `AUTO_MERGE`,`git diff --name-only --no-renames HEAD AUTO_MERGE` 列出的路径加上未合并的路径(`git diff --name-only --diff-filter=U`)与那一刻的索引清单(`git diff --cached --name-only --no-renames`)逐项相同(重命名、目录搬动与带冲突标记的文件都在其中;`--no-renames` 让改名的旧、新路径都列出;「trunk 删除、feature 修改」这类冲突的文件与 HEAD 相同、不在 `AUTO_MERGE` 里),两者不一致或 `AUTO_MERGE` 读不到(非 ort 策略,或它是此前一次被拒的合并留下的)时用那一刻取的索引清单;提交前与 `git diff --cached --name-only --no-renames` 比对,多出来的只应是修正涉及的路径(解决冲突时有意新增的路径也算),少了的只应是解决冲突时有意处理的路径,MUST NOT 对合并结果里的路径 `restore --staged`(会悄悄退回 trunk 的改动);索引里进了无关文件 MUST 先 `git restore --staged` 移出,再结束合并或再 abort,MUST NOT 用 `merge --abort` 清索引(它丢弃合并期间加进索引的一切);修正已有提交而要整体放弃未推送的修正 MUST 用 `git reset --keep <BASE>`(`<BASE>` = 修正开始前的 HEAD;被 git 拒绝时先按路径另存之后丢弃、或直接丢弃本次修正的半成品再重跑,用户的改动要先问用户;MUST NOT `reset --hard`);`CHANGELOG.md` 的条目冲突时双方条目都保留;全量测试 MUST 通过,平台相关的失败 MUST 在目标平台上复跑确认(本机复现不了 → 推送后以 CI 为准);修正动了引擎代码(`lib/`、`bin/`)、命令正文(`skills/`、`references/`)、hook 配置(`hooks/`)或用户可见行为,或删除、跳过、放宽了测试时,推送前 MUST 经 `/speccode:requesting-code-review`(范围限定为修正的提交),其余只动测试与文档的修正不强制;修正改动了已交付内容时 MUST 与记录同一次提交落盘——在归档清单的「变更记录」追加一条已确认条目(见 feature-checklist「变更记录与确认门禁」);修正是合并提交时合并提交 MUST NOT 带记录,记录 MUST 落在合并之后修正的最后一个提交里(没有别的修正则单独成一个只改清单的提交);只与 trunk 同步、没有改已交付内容时不写记录;MUST NOT 改状态表,MUST NOT 在修正路径里把归档清单移回 `speccode/features/`;推送后命令回到轮询。

#### Scenario: 单 PR 到 trunk
- **WHEN** 用户执行 `/speccode:finishing-feature` 且门禁通过
- **THEN** 命令 MUST 先归档清单并提交,再创建以 trunk 为 base、feature 分支为 head 的唯一 PR 并阻塞等待合并

#### Scenario: 合并后的分支归宿
- **WHEN** trunk PR 合并完成
- **THEN** feature worktree 与本地分支 MUST 被清理(远端分支保留;旧式集成分支检出在主仓时 MUST 先切回 trunk 再删本地分支),主仓检出的 HEAD MUST 仍在 trunk 并已 `fetch & pull`

#### Scenario: 超时后无状态续跑
- **WHEN** trunk PR 在超时内未合并
- **THEN** 命令 MUST 打印 PR 链接并提示合并后重跑 `/speccode:finishing-feature --resume`,MUST NOT 写入任何挂起字段;`--resume` 重跑时按 head 分支查到 PR 已合并 → 只做收尾(归档已在、收尾未做——检出与本地分支还在就说明收尾没做完),MUST NOT 只报告「已交付」就退出

#### Scenario: 菜单在推送之前呈现
- **WHEN** 门禁通过、清单已归档提交
- **THEN** 命令 MUST 先呈现三项菜单;用户选「保留 worktree」时 MUST NOT 推送、MUST NOT 建 PR,之后重跑重新呈现菜单后再建 PR

#### Scenario: 查不到 PR
- **WHEN** `--resume` 重跑时按 head 分支名查不到 PR(或 `pr_tool` 为 `none`)
- **THEN** 命令 MUST 提示用户给出 PR 号或确认已合并后继续,MUST NOT 自行假定已合并

#### Scenario: 全程无 -complete 分支
- **WHEN** finishing-feature 完整执行
- **THEN** MUST NOT 创建 `<branch>-complete` 分支,MUST NOT 执行 `git rm --cached` 文档剥离

#### Scenario: 清单归档不与子变更归档撞名
- **WHEN** feature `a1b2c3d4-checkout-flow` 收尾,`speccode/archive/` 里已有子变更归档 `2026-11-30-a1b2c3d4-cart`
- **THEN** 清单 MUST 归档到 `speccode/archive/2026-11-30-a1b2c3d4-checkout-flow-feature/`,与子变更归档目录互不覆盖

#### Scenario: 归档后的小修正
- **WHEN** 清单已归档提交、PR 开着,CI 因一条已落地的有竞态的测试变红,用户要求修正,修正同时满足三条界限
- **THEN** 命令 MUST 在 feature worktree 里追加修正提交(不带 `Speccode-Sub` trailer、不改写已推送的历史),全量测试通过后把修正与记录写在同一个提交里、向用户呈示后推送,随后回到轮询

#### Scenario: 修正超出界限
- **WHEN** 用户要求的修正会新增行为、改契约版本或扩大归档提案的范围
- **THEN** 命令 MUST 停下并说明超出在哪,请用户决定走哪条出路(先合并再另开 feature,或撤销归档后按正常子变更流程处理),MUST NOT 在本 PR 里修,MUST NOT 自行撤销归档

#### Scenario: 归档后与 trunk 冲突
- **WHEN** PR 状态为 CONFLICTING 且用户要求处理
- **THEN** 命令 MUST 在 feature worktree 里以合并方式同步 trunk(`pull --no-rebase --no-autostash origin <default-branch>`),解决冲突、不带路径限定地结束合并,全量测试通过后推送,MUST NOT rebase 已推送的分支;解决冲突改动了已交付内容 → 记录 MUST 落在合并之后修正的最后一个提交里(没有别的修正则单独成一个只改清单的提交),否则 MUST NOT 写记录

#### Scenario: 只同步 trunk
- **WHEN** 用户只要求把 trunk 合进来,合并(包括解决冲突)没有改本 feature 交付的内容
- **THEN** 命令 MUST 不写变更记录(评审阈值不变:解决冲突动了命令正文等 → 推送前评审,范围只有合并提交里与两个父提交都不同的部分),推送后回到轮询

#### Scenario: 放弃未推送的修正
- **WHEN** 修正(合并提交或修正提交)已经落在 feature 分支上但尚未推送,用户决定不要它们——修正超出了界限,或改用新的子变更
- **THEN** 用户要求时代理 MUST 先列出将退掉的提交、以 `git reset --keep <BASE>` 退掉它们(工作区里未提交的无关改动 MUST 保留),MUST NOT 用 `reset --hard`;被 git 拒绝(工作区里有改动了这些提交也改过的文件的未提交改动)时 MUST 先按路径另存之后丢弃、或直接丢弃本次修正的半成品再重跑,用户的改动 MUST 先问用户

#### Scenario: 合并索引里进了无关文件
- **WHEN** 合并开着时无关文件被加进了索引(提交之前、或合并开着而停下——冲突解决不了 / 超出界限——之前的核对发现它们)
- **THEN** 命令 MUST 先 `git restore --staged -- <路径>` 把它们移出索引,再结束合并或 abort,MUST NOT 用 `merge --abort` 清索引(它会把合并期间加进索引的文件从工作区删掉),MUST NOT 对合并结果里的路径这么做

#### Scenario: 修正需要评审
- **WHEN** 修正改了引擎代码(`lib/`、`bin/`)、命令正文、hook 配置或用户可见行为,或删除、跳过、放宽了测试
- **THEN** 推送前 MUST 经 `/speccode:requesting-code-review`,范围限定为修正的提交;其余只动测试与文档的修正不强制,由用户在 PR 里审

#### Scenario: octopus 配置下第一次同步就点名策略
- **WHEN** 用户要求把 trunk 合进来,而 `git config --get pull.twohead` 输出 `octopus`(octopus 不做文件级合并,trunk 与 feature 分支改到同一个文件时 `pull` 直接退出;被拒的 octopus 合并在 `submodule.recurse=true` 时还会静默还原子模块工作区的未提交改动)
- **THEN** 命令 MUST 直接以 `git -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>` 发起第一次同步(MUST NOT 先裸 pull 再重跑),MUST NOT 改用户的配置;合并停下就按「归档后与 trunk 冲突」处理,以非零退出而 `MERGE_HEAD` 不在则 MUST 报告该次 pull 的输出与 `git status --porcelain` 并停下,请用户处理
