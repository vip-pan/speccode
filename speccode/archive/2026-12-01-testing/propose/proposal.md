---
tier: 2
---

# Proposal: testing

> **提案确认状态**:proposing 阶段向用户提出的四个取舍先按控制器的推荐项写成,2026-12-01 经用户确认(见 design.md 的「Open Questions」):每仓库一个测试 worktree 与测试分支 `test/<default-branch>`;测试分支上冲突即停并建议先落地其一;合入即把清单行翻成 `testing`、来源与命令问一次记进清单;引擎只加「对账排除测试 worktree」与两个通知事件。已确认,进入 writing-plans。

## Why

子变更全部在各自的 worktree 里开发,直到 `finishing-worktree` 才 squash 回 feature 分支。几个在飞的子变更彼此没有一起跑过,第一次「合在一起」就是落地那一刻;大需求在 `finishing-feature` 发 PR 之前,也没有一个「把在飞的东西放到 trunk 之上整体测一遍」的环节。现行仓库里没有任何测试分支逻辑(只有清单模板里一个 `testing` 状态词),而 `finishing-worktree` 正文里的「既有探测表」在仓库中并不存在——测试命令探测表要在这里补上。

探索定稿(2026-11-29,用户确认)已把这件事的形态定死:测试分支循环是 **archiving 与 finishing-worktree 之间的独立可选命令**,不是 hooks(hooks 不能提问、不能推理冲突);测试分支检出在 speccode 按需创建、复用的专用 worktree 里;合入用**原始提交真实合并**,不用 squash;测试分支可随时从 trunk 重建;测试来源问一次记进清单。

## What Changes

- **新增** `/speccode:testing`:先把 feature 分支、再把所选子变更分支以 `git merge --no-ff` 真实合并进测试分支(基于 trunk:trunk + feature 分支的全部已落地内容 + 所选在飞子变更),在测试 worktree 里按记录的测试来源跑测试(本地运行 / 推送后 CI / 人工测试),报告结果并引导下一步(`finishing-worktree`)。菜单恰好三项:「合入并测试」「只重跑测试」「重建后合入并测试」;清理为显式参数 `--clean`。
- **新增** 测试 worktree 与分支的约定:每仓库一个,worktree 固定在 `<worktree_dir>/test/`,分支固定为 `test/<default-branch>`(如 `test/main`),不带编号、不是 feature 也不是子变更、不登记 state;识别靠路径。
- **测试来源与命令问一次记进清单**:首次运行时询问来源(多选)并确认测试命令,写进清单「约定」段的两个条目(模板新增这两条占位);之后每次运行直接读清单,`--ask` 重新询问。补上测试命令探测表(按标记文件),`finishing-worktree` 的「既有探测表」从此指向它。
- **状态**:`testing` 状态词投入使用——子变更被合入测试分支后,清单行翻成 `testing`(路径限定提交);`finishing-worktree` 落地时再翻成 `done`。`finishing-feature` 的门禁只接受 `done`/`cancelled`,所以停在 `testing` 的行会拦住终局——这是对的(还没落地)。
- **引擎(两处小改)**:对账的 orphan 规则 ② 排除 `<worktree_dir>/test/` 下的 worktree(否则每个入口的对账都会把测试 worktree 报成孤儿);hooks 事件枚举加 `onTestMerged` 与 `onTested`(14 → 16)。
- **路由**:`subagent-driven-development` / `executing-plans` 的收尾路由在 archiving 与 finishing-worktree 之间提示可选的 `/speccode:testing`,不自动衔接。
- **不做**:变更记录的确认门禁与三处 status 的最终形态(checklist-status;status 是否展示测试分支留给它);移除 state / reconcile / memory(remove-state-memory;届时对账规则 ② 连同排除条款一起消失,测试 worktree 的识别改为纯路径);README / DESIGN 对测试分支循环的描述与 lite 边界重画(lite-engine-docs)。

## Capabilities

### New Capabilities

- `test-branch-loop`:测试 worktree 与分支、真实合并与冲突处理、测试来源与命令的记录与探测、测试执行与结果、重建与清理、命令菜单。

### Modified Capabilities

- `git-workflow-lifecycle`:「命令清单」22 → 23(加 `testing`);「对账 orphan 判定」排除测试 worktree;「开发完成收尾路由」加入可选的 testing 步骤。
- `feature-checklist`:「子变更状态表」的 `testing` 翻转由 testing 负责;「清单结构」的约定段新增测试来源与测试命令两条(首次 testing 时填写)。
- `hook-event-integration`:事件枚举加 `onTestMerged`、`onTested`;载荷上下文字段加 `test_branch`、`result`、`source`;调用节点加 testing。
- `plugin-packaging`:「命令命名空间」22 → 23(加 `testing`)。
- `sdd-document-lifecycle`:「命令衔接链」的公共后段加入可选的 testing(syncing → archiving → testing(可选)→ finishing-worktree → finishing-feature)。

## Impact

- **Skills**:新增 `testing`(整文件);`creating-feature` 的模板文件加两条占位;`subagent-driven-development` 与 `executing-plans` 各一处路由文案;`finishing-worktree` 的「既有探测表」改为指向 testing 的探测表(一处措辞)。`status` / `reset` 不动(reset 现行「路径位于 worktree_dir 之下」的规则已经覆盖测试 worktree 与 `test/…` 分支;status 展示测试分支留给 checklist-status)。
- **Engine**:`lib/reconcile.mjs` orphan 规则 ② 加一条路径排除;`lib/hooks.mjs` 事件枚举 +2。其余全是纯 git 与文档。
- **Specs**:新建 `test-branch-loop` 主规格(6 块 ADDED);上述 5 份主规格共 9 个 MODIFIED 块。`hook-event-integration` 的 Purpose 里写死的「14 个」要随 syncing 手工改为 16(Purpose 不经 delta)。
- **Docs**:AGENTS.md「22 个 slash 命令」→ 23;CHANGELOG `[Unreleased]` 加 Added 条目(testing 命令、两个事件)。
- **Tests**:`tests/reconcile.test.mjs`(测试 worktree 不计 orphan)、`tests/hooks.test.mjs`(16 个事件)、`tests/cli.test.mjs` 新增 testing 的文本守卫与一个真实临时仓库演练(trunk 之上建测试分支 → 两个子变更真实合并 → 其中一个追加提交后再合并不冲突 → 重建后再合并 → 清理);lite / frontmatter 守卫自动覆盖新 skill。
- **过渡期已知取舍**:测试 worktree 不登记 state,靠路径识别;对账的排除条款写在引擎里,remove-state-memory 移除对账时一并消失。
