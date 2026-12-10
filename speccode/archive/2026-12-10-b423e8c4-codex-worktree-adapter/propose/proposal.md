---
tier: 2
---

# Codex worktree adapter

## Why

Codex 已为工作树与分支命名提供自己的设置；与 speccode 原生编号工作流共用同一命名和目录约定会发生冲突。先交付独立的 Codex 安装产物和解析层，下一子变更再接入生命周期。

## What Changes

- 从共享 skills 生成单独的 Codex 本地 marketplace 产物，不维护重复正文。
- 从 Codex 读取工作树根与有效分支前缀，生成不带 8 位编号的父、子分支名。
- 仅提供读取与命名接口；不创建、收尾或清理工作树，也不使用 speccode 的 worktree_dir。

## Capabilities

- 新增 codex-worktree-adapter。
- 更新 host-adapters 的 Codex 发行路径，保留其他宿主契约。

## Impact

影响 Codex 适配目录、生成脚本、对应安装文档和测试。非 Codex 安装、共享 skills、PATH 引擎与 MCP 不变。
