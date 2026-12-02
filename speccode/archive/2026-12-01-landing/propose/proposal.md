---
tier: 2
---

# Proposal: landing

> **提案确认状态**:proposing 阶段向用户提出的四个取舍先按控制器的推荐项写成,2026-11-30 经用户逐项确认(见 design.md 的「Open Questions」):落地检测以 trailer 为准;squash 在 feature worktree 里做、目标检出有脏改动时以临时检出 + 快进兜底;过渡期 state 步骤保留;确认后进入 writing-plans。

## Why

`creating-feature` 落地后,feature 分支检出在它自己的 worktree 里,主仓 HEAD 留在 trunk。现行 `finishing-worktree` 的本地 squash 路径仍假定「集成分支检出在主仓」,会执行 `git -C <主仓根> checkout <merge_target>`——实测 git 直接拒绝(`fatal: … is already used by worktree`),所以编号 feature 的子变更目前无法收尾(AGENTS.md 已写明这个缺口)。同时,squash 落地后子变更分支与 feature 分支之间没有祖先关系(`git merge-base --is-ancestor` 返回 false),「某个子变更是否已落地」目前没有任何检测手段;清单的 `done` 回写和清单归档也没人做。本变更补齐 landing:让子变更能落地、让「已落地」可从 git 派生、让清单随落地更新、让 feature 能发 PR 回 trunk。

## What Changes

- **BREAKING** `finishing-worktree` 重写本地 squash 路径:squash 在 **feature worktree** 里做(不再 checkout 主仓),提交带 trailer `Speccode-Sub: worktree/<父编号>-<标题>`,落地后把清单里该子变更的行翻成 `done` 并提交到 feature 分支,再清理子变更 worktree 与分支。
- **新增** 落地检测:`git log --grep='^Speccode-Sub: <分支名>$'`(行首行尾锚定的正则;配 `%(trailers:key=Speccode-Sub)` 取值)作为「已落地」的唯一判据;清单状态行是给人看的派生视图,不一致时报告、不自动修。
- **BREAKING** `finishing-worktree --resume` 改为**无状态续跑**:从 git 重新推导进度(子变更分支还在?trailer 已在 feature 分支?清单行翻了吗?worktree 还在?),不再读 `pending_operation`。
- **BREAKING** `finishing-feature` 重写:门禁改为「清单状态表所有行都是 `done` 或 `cancelled`,且每行都能在 feature 分支上找到 trailer」(过渡期同时仍看父实体 children 全 completed);先归档清单(`speccode/features/<slug>/` → `speccode/archive/<date>-<slug>-feature/`),再 feature → trunk 一次 PR;合并后清理 feature worktree、切回 trunk。
- 两个 skill 的路径锚定与今天的 creating-feature / creating-worktree 一致(`git -C <feature worktree 根>`、`git -C <主仓根>`、路径限定提交)。
- 规格与开发文档:MODIFIED delta 覆盖 `git-workflow-lifecycle`(finishing-worktree / finishing-feature / 门禁 / 收尾路由 / 清理)、`speccode-config-management`(pending_operation 退役)、`feature-checklist`(落地回写与归档)、`hook-event-integration`(若有事件语义变化);AGENTS.md 的收尾段与 CHANGELOG。
- **不做**:测试分支循环(子变更 testing)、变更记录的确认门禁与三处 status(checklist-status)、移除 state / reconcile / memory(remove-state-memory)。

## Capabilities

### Modified Capabilities

- `git-workflow-lifecycle`:finishing-worktree 的 squash 落点、trailer、清单回写与清理;finishing-feature 的门禁、清单归档、PR 与收尾;finish 阻塞门禁;阻塞等 PR 合并(切换目标分支的语义改为「feature worktree 清理后主仓已在 trunk」);pending_operation 相关场景移除。
- `feature-checklist`:子变更状态表的 `done` 回写由 finishing-worktree 负责;清单随 finishing-feature 归档。
- `speccode-config-management`:`pending_operation` 字段退役(改为从 git 派生);其余 state 语义过渡期不变。
- `hook-event-integration`:`onFeatureFinished` 的触发时机与 payload(带 PR 号)不变;`onWorktreeFinished` 不变——仅核对,预计无 delta。

## Impact

- **Skills**:`finishing-worktree`(大幅重写)、`finishing-feature`(大幅重写)。其余 skill 不动(creating-* 已在 feature-worktree 落地;`status` / `reset` 留给 checklist-status / remove-state-memory)。
- **Engine**:预计零改动。所需 verb 均已存在:`query-pr`、`repo-merge-config`、`default-branch`、`resolve-worktree-dir`、`write-state` / `delete-state`(过渡期)、`purge-memory`、`run-hook`、`parse-branch`。落地检测是纯 git(`git log --grep`),不加 verb。
- **Specs**:上述 3–4 份主规格的合并。
- **Docs**:AGENTS.md「架构」首段里的「收尾命令尚未改造」那句、第 79 行(单 PR 直通 trunk 段)、CHANGELOG `[Unreleased]`。
- **Tests**:新增守卫与端到端演练(临时仓库里:feature worktree + 子变更 worktree → squash 落地 → trailer 检测 → 清单行翻转 → 清理;finishing-feature 的门禁判定与清单归档用 `pr_tool=none` 走「打印等效命令并中止」的分支,不建真 PR)。`tests/lite.test.mjs` 的锚点守卫不受影响(两个 skill 仍含带前缀的引擎调用)。
- **过渡期已知取舍**:state 相关步骤(子分支 state 置 completed、父实体 children、reconcile 入口)在本变更中原样保留,由 remove-state-memory 统一移除——见 design「Open Questions」Q3。
