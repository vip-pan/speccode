---
tier: 2
---

# 测试流程指引与交付回归

## Why
现有用户文档仍把测试目标统一描述为可重建的一次性分支。团队可能误用清理操作，也可能把共享环境的验收结果当作最终 feature 提交的验证结论。

## What Changes
- 用三种使用场景说明归档后的选择、配置、多人并发和 Codex 本地命名。
- 在首次交付前提示核对测试范围和最终提交，按风险建议针对性回归，保持原有门禁。
- 补充双语文档守卫、生成包检查和本地端到端验收。

## Capabilities
- documentation-facade
- git-workflow-lifecycle

## Impact
涉及中英文 README 与 DESIGN、项目开发及工作流指引、Codex 映射、finishing-feature 和相应测试。沿用现有配置与测试生命周期，无新命令、参数、CI 或持久化字段。
