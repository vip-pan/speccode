# Design: octopus-submodule-guard

## 决策 1:探测先行,而不是被拒后重跑(本次的裁决点,清单上有待确认条目)

原跟进项(用户选范围时看到)写的是「不改同步命令」的两种出路:第一次 pull 就点名策略,**或**同步前对 `submodule.recurse` 给出提示。调查发现第三条路(当时正文的「被拒后再点名重跑」)对子模块不安全,于是改为**第一种**:

- **三态实测**(2026-12-04/05 一次性仓库调查;2026-12-06 由本变更的演练用例在 git 2.50.1 上复核并修正一处——静默还原需要 `submodule.recurse=true`,形态与措辞以下述为准;`pull.twohead=octopus` 写在全局或仓库配置):
  1. 无子模块、trunk 与分支改到同一文件(不同行):裸 pull 以 2 退出,什么都不改,点名重跑成功——现行文安全;
  2. 子模块已初始化、工作区有未提交改动、`submodule.recurse=true`:裸 pull 以 2 退出,超项目什么都不合并(porcelain 为空),但 `git-merge-octopus` 内部 `git read-tree -v --reset -u <树>` 递归进子模块执行 reset——**未提交改动被还原,不留 stash、无提示**;点名重跑后合并成功,但子模块的改动已经丢了。`submodule.recurse` 未设置时不发生还原(子模块改动幸存),但超项目留下脏条目 ` M sub`;
  3. 子模块未初始化 + `submodule.recurse=true`、需要文件级合并:裸 pull 同样以 2 退出(octopus 在碰子模块之前就拒绝),不触发 2026-12-04 记录的「128 + 悬空 `<子模块>/.git`」形态——那次调查的具体前置已不可复得,按现行 git 2.50.1 的实测为准:拒绝形态下子模块未被触碰;点名形式的 recursive pull 合并干净、status 可用。「合并成功之后子模块更新才失败(HEAD 已动)」是另一条与 octopus 无关的路径(见决策 4)。
- 结论:损害发生在「被拒的 octopus 合并」执行的那一刻,重跑发生在其后——只有**不发起**那次注定被拒的合并才能避免。所以探测提前到第一次 pull 之前;现行文的「重跑」句删除(它描述的路径不再存在)。
- 判据不变的部分:`git config --get pull.twohead` 输出 `octopus`(未设置时退出 1、无输出);点名形式 `git -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`(只对这一条命令生效,MUST NOT 改用户的配置;`-c pull.twohead=` 空值无效);之后的判断同一套(0 = 已同步;`MERGE_HEAD` 在 = 合并停下;非零而无 `MERGE_HEAD` = 报告 + status 并停下)。「检出未必原样,以 `status --porcelain` 为准」的告诫保留(过滤器失败等形态与 octopus 无关)。

## 决策 2:testing 用 `-s ort` 点名

testing 的合并是 `git merge --no-ff --no-edit <分支>`(单头)。`pull.twohead` 名义上是 pull 的配置,但实测 plain `git merge` 同样受它影响(hostile 全局文件下测试分支循环用例变红,这正是 #90 把它隔离进 `GIT_ENV` 的原因之一)。对 merge,点名策略的拼写是 `-s ort`(ort 是 2.34 起的默认策略;`recursive` 是上一代默认策略,两者是不同的策略名、都是真合并;显式 `-s` 恒覆盖默认策略选择,包括 octopus;选 `-s ort` 与现行默认一致,演练已证实有效)。评审 F5 之后 testing 与决策 1 完全同款:**发起前探测**,octopus 下第一次合并就点名(`-s ort`),不先裸合并被拒再重跑——同样的损害时序。

## 决策 3:rehearsal 的三态与期望序列

- octopus 组的期望命令序列从「pull → probe → status → retry → status」改为「probe → named pull → status」;
- 新增子模块三态(见决策 1),断言:点名形式下不存在「被拒的 octopus 合并」这一步——子模块的未提交改动在同步前后逐字节一致(状态 2),仓库 status / diff 在同步后可用(状态 3);
- 对照组:配置非 octopus 时命令序列与损害面不变(裸 pull,现文路径);
- 演练环境:`GIT_ENV` 快照隔离(#90 的约定),octopus 写进临时全局文件,不用环境变量形态。

## 决策 4:已知不解决(如实记录)

- `GIT_CONFIG_COUNT` / `GIT_CONFIG_PARAMETERS` 传入的 octopus 配置:`git config --get` 读不到环境变量形态的注入(它读配置文件层)——那种形态下探测不到,行为退回现文?不:探测不到 → 走非 octopus 路径 → 裸 pull 被拒 → 兜底报告(损害面同今天;守卫加固已把这一形态记为已知边界)。**不为此加第二探测**(`git pull` 的实际退出输出匹配)——误报面大,收益仅剩这一种罕见形态。
- git 侧的损害(`git-merge-octopus` 还原子模块)可以报上游,不在本变更。
- 不动「工作区有与 trunk 重叠的未提交改动」的出路(⑥d)。
- `submodule.recurse=true` 且子模块更新失败的形态(#85 ㊱:合并提交落地后更新子模块失败,HEAD 已动)不在本变更处理——它与 octopus 无关,任何策略下都会发生,出路仍是兜底报告。
