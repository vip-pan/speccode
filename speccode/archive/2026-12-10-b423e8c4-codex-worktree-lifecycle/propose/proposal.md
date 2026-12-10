---
tier: 2
---

# Codex 工作树生命周期

## Why

Codex 预览版已能读原生设置，但安装物仍停用工作树入口；直接运行共享流程会错误使用编号分支或其他宿主的目录规则。

## What Changes

- Codex 发行物接线独立的工作树创建、身份、落地、状态、测试和收尾入口。
- 文档链以已登记子变更 slug 为准，兼容空前缀及多段前缀。
- 不改其他宿主的源码、安装入口、引擎和配置契约。

## Capabilities

- 修改 `codex-worktree-adapter`。

## Impact

Codex staging、适配层、Codex 宿主说明及隔离 Git 端到端验收。
