# bugfix/b235fbee-octopus-submodule-guard — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:让 octopus 配置下的两条命令第一次就避开「被拒的 octopus 合并」——被拒的 octopus pull / merge 在 `submodule.recurse=true` 时会静默还原子模块工作区里的未提交改动(`git-merge-octopus` 内部跑 `git read-tree -v --reset -u <树>`,递归进子模块执行 reset,不留 stash、无提示;未设置该配置时留下脏条目 ` M sub`),重跑救不回。改法:**先探测后执行**——`finishing-feature`「PR 阶段的修正」第 2 步在第一次同步 pull 之前就查 `pull.twohead`,是 `octopus` 就直接用点名策略的形式(`-c pull.twohead=recursive`)发起第一次 pull,删掉「先裸 pull 被拒、再重跑一次」的路径;`/speccode:testing` 的测试分支合并被拒时先查 `pull.twohead`,是 `octopus` 就点名原因(octopus 不做文件级合并),不再走「没有未合并文件 → 重建测试分支」的重建路径(重建后仍被拒)。
- **动机**:J(#85)留下的后续项。实测(2026-12-04 一次性仓库调查;2026-12-06 演练在 git 2.50.1 上复核):配置是 octopus 且需要文件级合并时,`git pull` / `git merge` 直接退出(2),什么都不合并,但 `submodule.recurse=true` 时子模块工作区的未提交改动被还原(未设置该配置时留下脏条目 ` M sub`);`testing` 现有处理(「没有未合并文件 → 重建测试分支」)在 octopus 下会无限撞墙;「被拒后再点名策略重跑」对子模块场景救不回损害。
- **范围**:`skills/finishing-feature/SKILL.md`「PR 阶段的修正」第 2 步(探测提前、第一次 pull 点名、删重跑句)、`skills/testing/SKILL.md` 的测试分支合并被拒路径(查配置、点名原因)、两处的守卫钉子(`tests/cli.test.mjs`——#90 刚把整节钉子重建为逐块相等,本变更同场更新)、规格 `git-workflow-lifecycle` 的对应子句(经 delta;J 的先例:改命令的行为必须改规格)、演练用例(octopus + 子模块三态:无子模块 / 子模块带未提交改动 / 子模块未初始化)、CHANGELOG 一条中文条目。
- **不做**:不改 `submodule.recurse` 的任何行为(git 的这个行为可以报上游,不在本变更);不给「工作区有未提交改动时同步」找出路(⑥d,等实际碰到);不动敌意配置形态(`GIT_CONFIG_COUNT`)的已知边界(守卫加固已记录);MUST NOT 改用户的 git 配置(点名策略只经 `-c` 对单条命令生效)。

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正;清单归档后(PR 合并前)的小修正按 `finishing-feature`「PR 阶段的修正」处理。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。清单归档后(PR 合并前)的修正条目直接写 `- [x]`、以「PR 阶段的修正:」开头(`finishing-feature`):它表示修正由用户发起,不是逐条确认。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| b235fbee-octopus-submodule-guard | worktree/b235fbee-octopus-submodule-guard | — | in_progress | octopus 后续:第一次 pull 就点名策略、testing 被拒时点名原因 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录

- 2026-12-06 建立需求。
- [x] (b235fbee-octopus-submodule-guard) 2026-12-06 执行期裁决(需你确认;超出你选范围时看到的内容)。当初的跟进项写的是「不改同步命令」的两种出路;调查(2026-12-05,一次性仓库;2026-12-06 由演练用例在 git 2.50.1 上复核)发现「被拒后再点名策略重跑」对子模块不安全——被拒的 octopus pull / merge 在 `submodule.recurse=true` 时会静默还原子模块工作区的未提交改动(不留 stash、无提示;未设置该配置时留下脏条目 ` M sub`),重跑发生在损害之后,救不回。因此设计改为:配置是 octopus 时**第一次** pull 就用 `-c pull.twohead=recursive` 点名策略(改第一次命令的形式,删掉重跑句);`/speccode:testing` 的测试分支合并被拒时查配置并点名原因。影响:`skills/finishing-feature/SKILL.md` 第 2 步、`skills/testing/SKILL.md`、`tests/cli.test.mjs` 的钉子与演练、规格 `git-workflow-lifecycle` 对应子句(delta)。确认 = 把本条改 `- [x]`(路径限定提交)后继续;驳回 = 改 `- [x]` 并以「已驳回:」开头,写明改走哪条出路(保持「被拒后重跑」并只补 testing 的点名,或其余)。
