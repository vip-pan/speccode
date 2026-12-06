---
tier: 1
---

# Proposal: octopus-submodule-guard

> octopus 后续(J/#85 留下的最后一项)。轻档 + delta + 简短 design(先例:J `bugfix/1cabf526-octopus-pull-next-step` 同为 tier 1 + delta;本变更与其同一条命令、同一片钉子,基础是 #90 刚重建的逐块钉子)。定层 **Tier 1**,由 `/speccode:applying` 按 tasks.md 逐条实现。

## Why

1. **被拒的 octopus 合并对子模块有实际损害。** 实测(2026-12-04/05,一次性仓库,记录在 design 决策 1):配置 `pull.twohead=octopus` 且需要文件级合并时,`git pull` / `git merge` 以 2 退出、什么都不合并,但 `git-merge-octopus` 内部跑的 `git read-tree -v --reset -u <树>` 递归进子模块,把子模块工作区的未提交改动**静默还原**(`submodule.recurse=true` 时不留 stash、无提示;未设置该配置时留下脏条目 ` M sub`,改动幸存)。「被拒后再点名策略重跑」救不回这些损害——重跑发生在损害之后。(2026-12-06 演练在 git 2.50.1 上复核:2026-12-04 记录的「128 + 悬空 `<子模块>/.git`」形态未复现——拒绝发生在碰子模块之前。)
2. **`testing` 的被拒处理在 octopus 下会无限撞墙。** 测试分支的合并被拒、未合并文件为空时,现行文推去「改选第 3 项(重建)」;octopus 下重建后仍被拒,循环没有出口,也没告诉用户原因。

## What Changes

- `skills/finishing-feature/SKILL.md`「PR 阶段的修正」第 2 步:同步 pull **发起之前**先探测 `git config --get pull.twohead`;是 `octopus` → 第一次 pull 就用点名策略的形式(`-c pull.twohead=recursive`),删除「先裸 pull 被拒、再点名重跑一次」的路径;不是 `octopus` → 照旧裸 pull。「非零退出而 `MERGE_HEAD` 不在」的兜底(报告输出 + `status --porcelain` 并停下)只留给非 octopus 形态。
- `skills/testing/SKILL.md`「合入」:合并退出非零时**先**查 `pull.twohead`;是 `octopus` → 用点名策略的同一条命令重跑一次(`merge -s ort --no-ff --no-edit <分支>`),重跑后按现有分支处理;不是 `octopus` → 现有各分支不变。
- 两处的守卫钉子(`tests/cli.test.mjs`)同场更新:#90 把「PR 阶段的修正」整节钉子重建为逐块相等,本变更按新文重建;testing 的钉子同步。
- 演练用例:octopus 组的期望命令序列改为「探测 → 点名 pull → status」(无重跑);新增子模块三态(子模块带未提交改动 / 子模块未初始化 / 无子模块对照),断言点名形式不触发被拒的 octopus 合并(损害不发生)。
- 规格 delta:`git-workflow-lifecycle`「finishing-feature 单 PR 流程」的同步子句与「同步的 pull 没有正常结束」场景改为探测先行;`test-branch-loop`「真实合并与冲突处理」加 octopus 分支。主规格钉子照 J 的 D1 做法,在 syncing 之后补。
- `CHANGELOG.md`:`[Unreleased]` 一条中文条目(不写英文摘要行——那是发版定稿时写的)。

## Capabilities

- `git-workflow-lifecycle`(MODIFIED:同步命令子句 + octopus 场景)
- `test-branch-loop`(MODIFIED:「真实合并与冲突处理」加 octopus 分支)

## Impact

- 代码:引擎零改动;`CONTRACT_VERSION` 不变(4)。
- 测试:`tests/cli.test.mjs` 的钉子与演练更新;全量基线 296(0.9.3 + #90),本变更净增 0 条(演练整段重写,用例数不变);敌意全局文件形态(pull.twohead=octopus 写进全局文件)同样全绿——这正是本变更的主题。
- 行为可见面:两条命令的正文变化;其余命令不动;不改用户的 git 配置(点名只经 `-c` / `-s` 对单条命令生效)。
- 已知不解决(记 design 决策 4):经 `GIT_CONFIG_COUNT` / `GIT_CONFIG_PARAMETERS` 传入的 octopus 配置探测不到(两个开关本就管不到环境变量形态);`submodule.recurse` 的 git 侧行为可报上游,不在本变更。
