---
tier: 1
---

# Proposal: release-0-9-4

## Why

按维护者指定发版 0.9.4，将已合并的 Codex 工作树集成（#92）与工作流修正（#90、#91）纳入同一发布，并更新 npm 引擎包。

## What Changes

- 三处版本号与 CHANGELOG 同提交定稿；保留此前未发布条目，补齐 Codex 集成条目和英文摘要，更新比较链接。
- PR 合并后，在合并提交打 tag，通过现有 trusted publishing (OIDC) workflow 更新 npm，并创建 GitHub Release。

## Capabilities

无 capability 语义变更；按发版 chore 约定走 Tier 1 轻档，无 design.md、无规格 delta。

## Impact

仅发布元数据和 CHANGELOG；引擎契约仍为 4。npm 仍分发通用引擎；Codex 用户须从源码标签生成并安装本地市场包。Claude Code 等其他宿主不启用 Codex 适配，保留原有分支命名与工作树归属规则。
