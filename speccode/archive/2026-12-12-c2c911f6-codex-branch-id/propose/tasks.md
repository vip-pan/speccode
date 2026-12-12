# tasks — Codex 分支命名加入 8 位十六进制标识

> 本清单已由 plan/2026-12-12-codex-branch-id-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## 适配器命名生成

- worktree.mjs:抽出 genId/crypto 随机 8 位小写十六进制与 buildBranchName 纯函数,调用点改走新命名;genId 支持测试注入
- lifecycle.mjs:create 路径接入随机 id + buildBranchName;branchFree 撞名有界重试(至多 5 次,耗尽即停止并明确报错,不落工作树)
- lifecycle.mjs:子变更复用父 feature 标识(按前缀后定长 8 位切片从父分支名解析);测试分支改 <prefix><id>-speccode-test(创建时独立生成,替代固定 TEST_SLUG 拼接)

## 守卫

- lifecycle.mjs:创建前按「前缀 + slug + '-' + 类型」(及测试尾段)对本地与远端跟踪分支做同形检查,命中即拒(含 create-feature 重跑场景)

## 测试同步

- tests/codex-worktree.test.mjs:命名断言更新(标识位置、slug 前 type 收尾),固定注入 id,新增纯函数用例
- tests/codex-lifecycle.test.mjs:子复用父标识、测试分支带标识、同形拒绝用例

## 文档同步

- .codex-plugin/skill-overlays.mjs:命名文案同步
- references/host-mapping/codex.md:「工作树配置与命名」章节示例与规则更新
- CHANGELOG.md:[Unreleased] 增补条目(含 EN 摘要与链接引用)

## 收尾

- 全量测试 node --test ./tests/*.test.mjs 绿
