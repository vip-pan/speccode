---
tier: 1
---

# Proposal: release-0-9-2

> 发版 chore。0.9.1 之后 main 上落了一项变更(#85),`[Unreleased]` 有一条 Fixed,没有契约变更、没有 BREAKING。轻档:没有 capability 语义变更,`specs/` 为空、省略 design.md;定层 **Tier 1**(发版 chore 按发布纪律走轻档),由 `/speccode:applying` 按 tasks.md 逐条实现。npm 发布本身由 `v0.9.2` tag 触发 CI,仓库内只负责版本号与 CHANGELOG。

## Why

1. **对外发布一个可用版本。** 用户决定发版 0.9.2(GitHub 与 npmjs)。0.9.1 之后交付的内容在 `[Unreleased]`:`finishing-feature`「PR 阶段的修正」第 2 步对「同步的 pull 以非零退出而 `MERGE_HEAD` 不在」的下一步(#85)。
2. **让插件宿主拿到 0.9.1 之后的修复。** 用户同时要把 ZCode、Claude Code、Codex 三个宿主里的插件更新到 0.9.2——插件更新检测靠 marketplace git 拉取后 `plugin.json` 的 version 变化,所以主干上要先有 0.9.2 的 `plugin.json`。

## What Changes

- 三处版本号同步升到 0.9.2:`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`(守卫钉住三方一致,并要求每个版本号在 CHANGELOG 有对应版本段)。
- CHANGELOG:`[Unreleased]` 定稿为 `[0.9.2] - 2026-12-04`,标题下补一行英文摘要(沿用 0.9.0 / 0.9.1 的体例);那一条 Fixed 文字原样;文末链接引用改为 `[Unreleased]: …/compare/v0.9.2...HEAD`,新增 `[0.9.2]: …/compare/v0.9.1...v0.9.2`。不保留空的 `[Unreleased]` 段(照 0.9.0 / 0.9.1 的先例;下一个变更加条目时再建)。
- 设计文档不动:`docs/DESIGN.md` / `docs/DESIGN_CN.md` §11 的契约升级句已在 0.9.1 写成「未升(仍是 4;…)」,对 0.9.2 同样成立(这次也没有契约 bump)。
- 合并后(均为仓库外动作,记在 tasks 的「合并后动作」):在合并提交上打 `v0.9.2` tag 并推送,CI 发布到 npm;建 GitHub Release(notes 摘自 CHANGELOG 0.9.2 段);`npm view speccode@0.9.2` 核实。

## Capabilities

无。轻档不改任何 capability 的语义;`plugin-packaging`「版本发布纪律」要求「bump 版本的提交必须同步更新 CHANGELOG」,本变更照章执行。

## Impact

- 代码:引擎零改动;`CONTRACT_VERSION` 不变(4)。
- 测试:不改测试;全量应为 286 / 286(adapter 守卫的三方同步、门面守卫的版本段对应与契约升级句三处断言在「刚定稿、最新发布段没有 bump」的状态下都要绿)。
- 文档:`CHANGELOG.md`。
- 发布:tag 触发的 npm 发布用仓库 secret `NPM_TOKEN`(0.9.1 发布时已验证可用);失败只影响该任务,`gh run rerun <id> --failed` 可重跑,tag 与 Release 不必重做。
