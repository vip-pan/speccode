---
tier: 1
---

# Proposal: release-0-9-1

> 发版 chore。0.9.0 之后 main 上落了七项变更(#77–#83),`[Unreleased]` 积累了三条 Fixed、三条 Changed、一条 Added,没有契约变更、没有 BREAKING。轻档:没有 capability 语义变更,`specs/` 为空、省略 design.md;定层 **Tier 1**(发版 chore 按发布纪律走轻档),由 `/speccode:applying` 按 tasks.md 逐条实现。npm 发布本身由 `v0.9.1` tag 触发 CI,仓库内只负责版本号、CHANGELOG 与随发版改写的文档句子。

## Why

1. **对外发布一个可用版本。** 用户决定发版 0.9.1(GitHub 与 npmjs)。0.9.0 之后交付的内容都在 `[Unreleased]`:`run-hook` 对不读 stdin 的 hook 不再误报失败(#77)、发版后的文档与元数据收尾(#78)、发布纪律的三条后续(#79)、`runVerb` / `callTool` 不再命中 `Object.prototype` 上的名字(#80)、Markdown 冲突标记守卫(#81)、finishing-feature 的 PR 阶段修正路径(#82)、归档清单提交步骤的修正(#83)。
2. **设计文档的契约升级句只在发版时改。** `docs/DESIGN.md` / `docs/DESIGN_CN.md` §11 现在写的是「契约版本相对上一个发布版升了三次(1 → 4)」;门面守卫 `tests/docs-alignment.test.mjs` 的派生断言在 `[Unreleased]` 定稿为 0.9.1 段之后读到的是一个没有契约 bump 的最新发布段,要求两版句子写「未升」(0.9.0 发版时评审留下的 Minor 3,已由 #79 的守卫分支承接)。版本号、CHANGELOG 段与这句话放进同一个提交,合入后立即自洽。

## What Changes

- 三处版本号同步升到 0.9.1:`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`(守卫钉住三方一致,并要求每个版本号在 CHANGELOG 有对应版本段)。
- CHANGELOG:`[Unreleased]` 定稿为 `[0.9.1] - 2026-12-04`,标题下补一行英文摘要(沿用 0.9.0 的体例);七条条目文字原样,顺序按类型分组——Fixed ×3、Changed ×3、Added ×1,组内最新在前(评审 Minor 2:定稿前第一条最新在前、其余六条最旧在前;发布纪律写的是「分组条目」);文末链接引用改为 `[Unreleased]: …/compare/v0.9.1...HEAD`,新增 `[0.9.1]: …/compare/v0.9.0...v0.9.1`。不保留空的 `[Unreleased]` 段(照 0.9.0 的先例;下一个变更加条目时再建)。
- DESIGN EN/CN §11:契约句「升了三次(1 → 4)」改为「未升(仍是 4;无状态重构本身把它从 1 升上来)」——守卫钉住的两个短语写「未升」,括号里补回重构自己的跨度(评审 Minor 1:这一小节的读者多是从 0.8.x 直接升上来,只写「未升」读起来像重构没动契约);后半句语义保留、措辞随改(`answer … now` → `stay retired — they answer …`)。两版同改,不写版本号字面量。
- 合并后(均为仓库外动作,记在 tasks 的「合并后动作」):在合并提交上打 `v0.9.1` tag 并推送,CI 发布到 npm;建 GitHub Release(notes 摘自 CHANGELOG 0.9.1 段);`npm view speccode@0.9.1` 核实。

## Capabilities

无。轻档不改任何 capability 的语义;`plugin-packaging`「版本发布纪律」要求「bump 版本的提交必须同步更新 CHANGELOG」,本变更照章执行。

## Impact

- 代码:引擎零改动;`CONTRACT_VERSION` 不变(4)。
- 测试:不改测试;全量应为 285 / 285(门面守卫的三方同步、版本段对应、契约升级句三条断言在「刚定稿、最新发布段没有 bump」的状态下都要绿)。
- 文档:`CHANGELOG.md`、`docs/DESIGN.md`、`docs/DESIGN_CN.md`。
- 发布:tag 触发的 npm 发布用仓库 secret `NPM_TOKEN`(0.9.0 发布时已验证可用);失败只影响该任务,`gh run rerun <id> --failed` 可重跑,tag 与 Release 不必重做。
