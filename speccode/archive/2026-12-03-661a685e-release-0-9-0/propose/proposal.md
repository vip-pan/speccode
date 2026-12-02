---
tier: 1
---

# Proposal: release-0-9-0

> 发版 chore。git-native-flow 已交付(PR #75),`[Unreleased]` 积累了整轮破坏性变更。轻档:没有 capability 语义变更,`specs/` 为空、省略 design.md;定层 **Tier 1**,由 `/speccode:applying` 按 tasks.md 逐条实现。npm 发布本身由 `v0.9.0` tag 触发 CI,仓库内只负责版本号、CHANGELOG 与随发版改写的文档句子。

## Why

1. **对外发布一个可用版本。** `main` 上的引擎与四份门面文档已定稿(11 个 verb / 10 个 MCP tool / 契约 4,双层分支拓扑),但版本号仍是 0.8.0,`[Unreleased]` 里是整轮重构的破坏性变更。发版让 `npm i -g speccode` 与插件市场拿到同一份定稿。
2. **两处「未发布」措辞只在发版时改。** DESIGN §11 的升级要点写的是「未发布的这次重构是破坏性的」和「契约版本自上个发布版起升了三次(1 → 4)」;门面守卫 `tests/docs-alignment.test.mjs` 的派生断言只读 CHANGELOG 第一段——发版当下仍绿(第一段就是定稿后的版本段),但下一轮开发一旦出现一个没有 bump 的新 `[Unreleased]` 段就会红。发版时把句子与断言一起改,是 lite-engine-docs 登记的联动义务。

## What Changes

- 三处版本号同步升到 0.9.0:`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`(守卫钉住三方一致)。
- CHANGELOG:`[Unreleased]` 定稿为 `[0.9.0] - 2026-12-03`,标题下补一行英文摘要(沿用 0.8.0 的体例);文末链接引用改为 `[Unreleased]: …/compare/v0.9.0...HEAD`,新增 `[0.9.0]`,并补上 0.8.0 发版时漏掉的 `[0.8.0]` 引用。
- DESIGN EN/CN §11:引导句「未发布的这次重构」改为不带时点的「这次重构是破坏性的」;契约句「自上个发布版起升了三次」改为「相对上一个发布版升了三次」。两版同改,不写版本号字面量(门面文档不得硬编码版本号)。
- `tests/docs-alignment.test.mjs`:契约 bump 的来源改为「`[Unreleased]` 段只要记了 bump 就以它为准,否则取最新的发布段」——发版把条目定稿到版本标题下之后计数不变,下一轮开发的新 bump 仍要求当次变更同步改写两版句子。其余断言不变:逐级 +1、终点等于 `CONTRACT_VERSION`、两版句子的区间与次数用词。另补一条断言:三处 manifest 的版本号在 CHANGELOG 里各有对应版本段——规格「版本发布纪律」称它由守卫钉死,此前实际只钉了三方同步(评审建议 1)。
- 合并后(均为仓库外动作):打 `v0.9.0` tag 并推送,CI 发布到 npm;按「版本发布纪律」建 GitHub Release(notes 摘自 CHANGELOG 该版本小节);核实 npm 上的包。

## Capabilities

无。轻档不改任何 capability 的语义;`plugin-packaging`「版本发布纪律」已要求「bump 版本的提交必须同步更新 CHANGELOG」,本变更照章执行。

## Impact

- 代码:引擎零改动。
- 测试:`tests/docs-alignment.test.mjs` 契约升级句的来源表达式改写,并在同一用例里新增「版本号 ↔ CHANGELOG 版本段」断言;用例数不变。
- 文档:`CHANGELOG.md`、`docs/DESIGN.md`、`docs/DESIGN_CN.md`。README 与 host-mapping 里「npm 包待首次发布」的说法(另含 `docs/DESIGN.md`、`docs/DESIGN_CN.md` 的同类说法——合计 10 个文件 18 行)等 npm 上真实存在后再改——发布结果在合并之后才知道,不在本变更内,合并后另开 chore 承接。
- 发布:tag 触发的 npm 发布需要仓库 secret `NPM_TOKEN` 是带 bypass 2FA 的 granular access token(v0.8.0 的两次发布都因 403 失败)。令牌由维护者在仓库外更新;失败的任务可直接重跑。
