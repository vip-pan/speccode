---
tier: 1
---

# 共享测试分支配置契约

## Why
团队需要将提测目标指向已有远端分支。显式错误值若被当作缺省，将误入临时测试流程。

## What Changes
- config v3 增加可选 test_branch，保存 origin 下的分支短名。
- 校验不合法的配置，拒绝写入并保护原文件。缺省不补值。

## Capabilities
- 修改 speccode-config-management。

## Impact
lib/config.mjs 与共用写入路径，配置单测、CLI 与 MCP。无新增 verb 或版本迁移。后续 shared-test-flow 负责远端存在性检查和提测路由。
