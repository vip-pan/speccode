---
tier: 1
---

# Proposal: release-0-9-3

> 发版 chore。0.9.2 之后 main 上落了一项变更(#87),`[Unreleased]` 有一条 Changed,没有契约变更、没有 BREAKING。轻档:没有 capability 语义变更,`specs/` 为空、省略 design.md;定层 **Tier 1**(发版 chore 按发布纪律走轻档),由 `/speccode:applying` 按 tasks.md 逐条实现。npm 发布本身由 `v0.9.3` tag 触发 CI,仓库内只负责版本号与 CHANGELOG。

## Why

1. **让 trusted publishing 的第一次真实发布落地。** #87 把发布工作流改成 OIDC 认证,维护者已在 npmjs.com 为该包配置 Trusted Publisher——npm 规定新配置须在保存后 2 天内完成一次成功发布,否则过期(删除后重建)。#87 自己的合并提交发不了(0.9.2 已发布并打了 tag),所以需要一个新的版本号。
2. **对外发布一个可用版本。** 0.9.2 之后交付的内容在 `[Unreleased]`:npm 发布改用 trusted publishing(OIDC)(#87)。

## What Changes

- 三处版本号同步升到 0.9.3:`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`(守卫钉住三方一致,并要求每个版本号在 CHANGELOG 有对应版本段)。
- CHANGELOG:`[Unreleased]` 定稿为 `[0.9.3] - 2026-12-05`(日期取定稿当天);那一条 Changed 连同已有的英文摘要行文字原样(摘要行由 feature 提交带进来,定稿后正好是这一版的版本级摘要——本版只有这一条);文末链接引用改为 `[Unreleased]: …/compare/v0.9.3...HEAD`,新增 `[0.9.3]: …/compare/v0.9.2...v0.9.3`。不保留空的 `[Unreleased]` 段(照 0.9.0–0.9.2 的先例;下一个变更加条目时再建)。
- 设计文档不动:`docs/DESIGN.md` / `docs/DESIGN_CN.md` 的契约升级句已在 0.9.1 写成「未升(仍是 4;…)」,对 0.9.3 同样成立(这次也没有契约 bump)。
- 不在这次发版里:PR #88(发版纪律与 CI)与守卫加固尚未合并,各自同步 main 后再合并,进下一个版本。
- 合并后(均为仓库外动作,记在 tasks 的「合并后动作」):在合并提交上打 `v0.9.3` tag 并推送,CI 以 trusted publishing 发布到 npm;核实发布者;建 GitHub Release;确认走通后退役 `NPM_TOKEN`。

## Capabilities

无。轻档不改任何 capability 的语义;`plugin-packaging`「版本发布纪律」要求「bump 版本的提交必须同步更新 CHANGELOG」,本变更照章执行。

## Impact

- 代码:引擎零改动;`CONTRACT_VERSION` 不变(4)。
- 测试:不改测试;全量应为 287 / 287(adapter 守卫的三方同步、门面守卫的版本段对应与契约升级句三处断言在「刚定稿、最新发布段没有 bump」的状态下都要绿)。
- 文档:`CHANGELOG.md`。
- 发布:tag 触发的 npm 发布第一次以 trusted publishing(OIDC)认证——`npm-publish.yml` 顶层声明 `id-token: write`,发布步 `npm publish --provenance --access public` 不带 token;Trusted Publisher 配置不符时发布步失败,只影响该任务,`gh run rerun <id> --failed` 可重跑,tag 与 Release 不必重做。

## 范围变更(2026-12-05)

起草时 #88(发版纪律与 CI)尚未合并,「What Changes」写它「进下一个版本」;其后 #88 先行合并,本子变更按「PR 阶段的修正」合入 main(一次同步合并解决 CHANGELOG 顶部冲突,#87 与 #88 两条条目都进 `[0.9.3]` 段),随后一个提交把英文摘要行改写为覆盖两条。0.9.3 最终携带 #87 与 #88 两项变更;其余范围不变。
