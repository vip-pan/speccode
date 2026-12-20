---
tier: 2
---

# 通用宿主共享提测流程

## Why
现有测试流程假定远端可丢弃，重建和非快进重推会影响团队。配置已具备短名校验，仍需确保提测选择正确的基准与目标。

## What Changes
- init、reset 和归档引导识别 test_branch。缺省不增加操作。
- 通用 testing 分离本地检出与共享目标，验证远端和待推提交，遇到正常并发更新重新验证。
- 共享模式不提供重建、强推和删除远端操作。

## Capabilities
修改 speccode-config-management、sdd-document-lifecycle 和 test-branch-loop。

## Impact
通用技能、必要的引擎逻辑与真实 Git 演练。Codex 专用适配与交付文档分开实施。
