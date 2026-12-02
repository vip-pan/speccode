---
tier: 2
---

# Proposal: feature-worktree

> **提案确认状态**:proposing 阶段向用户提出的三个问题(exploring 停写 `_exploring` 记忆、创建时不推送、定层 Tier 2)先按控制器的推荐项写成,2026-11-30 经用户逐项确认;见 design.md 的「Open Questions」与清单变更记录里已勾选的条目。

## Why

旧的 `creating-feature` 在主仓检出里 `git checkout -b` 集成分支,占用了主仓唯一的 HEAD,两个需求无法并行;不经拆分的需求也没有一份入库的地方记录目标与进度。把每个需求做成一个 feature worktree(主仓 HEAD 留在 trunk),worktree 里只放一份入库的清单文档,可以同时解决这两件事。编号命名的解析与生成已由 branch-naming 落地,本变更让两个创建命令成为它的第一批消费者。

## What Changes

- **BREAKING** `creating-feature` 从「大需求 opt-in」变为所有工作类型(需求、修复、重构、chore)的入口:`new-branch-id` 取编号 → 分支 `<type>/<编号>-<标题>` → 在 worktree_dir 下建 feature worktree → 用模板建清单文档并提交 → 登记父实体 state → 钩子。不再在主仓 `checkout -b`,不再要求主仓 HEAD,不再承接 `_exploring` 记忆,创建时不再推送远端。
- 新增清单文档模板与约定:`speccode/features/<编号>-<标题>/feature.md`,五段结构,子变更状态表与状态用词。
- **BREAKING** `creating-worktree` 变为「给当前 feature 增加一个子变更」:编号路径在 feature worktree 内运行,从 feature 分支顶端切出 `worktree/<父编号>-<标题>`,把开工状态回写进清单。保留旧式父实体路径(改造前创建的集成分支照旧切 `<type>/<slug>` 子分支),否则本需求自己的剩余子变更无法创建。
- `exploring` 的出口从三岔改为三种形态一律引导 `creating-feature`;探索结论改由清单概要段承载,不再写 `_exploring/<topic>` 记忆。
- 过渡期(到 remove-state-memory 落地为止):编号 feature 分支仍登记父实体 state(不带 `worktree`),子变更 state 的 `type` 为 `worktree`、`merge_target` 指向 feature 分支。**引擎零改动。**
- 规格与开发文档:新 capability `feature-checklist`;`git-workflow-lifecycle`、`sdd-document-lifecycle`、`session-memory`、`speccode-config-management` 的 MODIFIED delta;`AGENTS.md` 的拓扑与命名段;`CHANGELOG.md` `[Unreleased]`。

## Capabilities

### New Capabilities

- `feature-checklist`:清单文档的位置、结构、子变更状态表与写入规则。

### Modified Capabilities

- `git-workflow-lifecycle`:命令清单(`creating-feature` 成为入口)、功能分支命名规则的落地、分支拓扑双层结构、大需求父实体与集成分支(过渡期口径与父实体判定)、对账 orphan 判定(编号 feature 的 worktree)、exploring 出口。
- `sdd-document-lifecycle`:文档目录布局(新增 `speccode/features/`)、exploring 的衔接引导与代码智能工具措辞。
- `session-memory`:exploring 出口不再写 topic 记忆;承接只保留在旧式父实体路径;`creating-feature` 不再移动记忆。
- `speccode-config-management`:编号 feature 的父实体 state、子变更登记、worktree 形态父实体的对账配对。

## Impact

- **Skills**:`creating-feature`(重写,新增模板文件)、`creating-worktree`(重写)、`exploring`(形态确认与结论交付两段)。
- **Engine**:无改动。所需 verb 均已存在:`new-branch-id`、`parse-branch`、`resolve-worktree-dir`、`default-branch`、`write-state`、`reconcile`、`run-hook`。
- **Specs**:`speccode/spec/feature-checklist/spec.md`(syncing 时新建)与四份主规格的合并。
- **Docs**:`AGENTS.md`「架构」首段与「命名规则」行;`CHANGELOG.md`。README / DESIGN 中英四份留给 lite-engine-docs。
- **Tests**:`tests/lite.test.mjs` 的锚点守卫不受影响(三个 skill 仍含带 `speccode ` 前缀的引擎调用,锚点文本不动);`tests/cli.test.mjs` 对 exploring「代码智能工具」的断言保留;新增模板守卫用例,具体断言在计划阶段定。
- **过渡期已知缺口**:旧版 `finishing-worktree` 会在主仓 `git checkout <merge_target>`,而编号 feature 检出在自己的 worktree 里,git 会拒绝——编号 feature 的子变更在 `landing` 落地前无法收尾。`landing` 是紧接着的下一个子变更,其间不会有编号 feature 进入收尾;旧式父实体(本需求自己)不受影响。
