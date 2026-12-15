---
tier: 1
---

# Proposal: release-0-9-6

## Why

按维护者指定发版 0.9.6，将 0.9.5 后已合并的多仓协作改动（#96、#97）纳入发布，并更新 npm 引擎包。

## What Changes

- 三处版本号（package.json、.claude-plugin/plugin.json、.zcode-plugin/plugin.json）与 CHANGELOG 0.9.6 段同一提交定稿；既有 `[Unreleased]` 小节（多仓协作：共享 feature-id 与 multi-repo collaborators）并入该版本段，刷新比较链接。
- PR 合并后，在主干合并提交打 tag `v0.9.6`，通过现有 trusted publishing (OIDC) workflow 更新 npm，并创建 GitHub Release。

## Capabilities

无 capability 语义变更；按发版 chore 约定走 Tier 1 轻档，无 design.md、无规格 delta。

## Impact

仅发布元数据和 CHANGELOG；引擎契约仍为 4。npm 仍分发通用引擎；Codex 用户须从源码标签生成并安装本地市场包（staging 产物随 0.9.6 标签更新）。Claude Code 等其他宿主不受影响。
