# Codex Worktree Lifecycle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (- [x]) syntax for tracking.

**Goal:** 打通 Codex 工作树生命周期，保护宿主及其他工具的工作树。

**Architecture:** Codex staging 从共享技能定点生成入口，专用 Node 适配器读取原生配置并校验私有 Git worktree 标记。拓扑和落地进度由已提交清单、Git refs 及 trailer 派生。

**Tech Stack:** Node ≥24, pure ESM, Git, Codex CLI app-server, Node test runner.

## Global Constraints

- 不修改共享技能、npm/CLI/MCP 契约或其他宿主入口。
- 不采用、覆盖或清理无法验证分支、路径和仓库绑定的检出。
- 子变更路由和落地 trailer 按完整分支字面比对，不从前缀猜测。

---

### Task 1: Codex 生命周期适配与发行物

- [x] 用临时 Git 仓库锁定原生位置、命名、精确身份、完整落地和非受管工作树的反例。
- [x] 实现 Git 归属、清单路由、精确 squash/trailer、断点恢复及受保护清理。
- [x] 接线 staging 的创建、收尾、状态、测试、重置和文档流，并更新 Codex 安装说明。
- [x] 运行 node --test ./tests/*.test.mjs、隔离 Codex 安装与生命周期验收，完成独立评审与修复。

## Verification

- 全量 Node 测试：324 通过，0 失败；包括原生设置、清单门禁、落地续跑与清理反例。
- 隔离 Codex CLI 0.159.0 安装：缓存发现 23 个 skills，以含空格的自定义工作树根和多段分支前缀完成创建、squash、标记完成、清理与交付门禁；主仓保持在 trunk。
- 独立代码评审后的修复已复验。远端仓库与合并证明使用测试夹具验证，未创建真实 PR/MR；未实测 Desktop UI。
