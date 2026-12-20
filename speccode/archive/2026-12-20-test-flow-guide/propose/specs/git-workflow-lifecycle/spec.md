## ADDED Requirements

### Requirement: 交付前回归提示

通用与 Codex 版 finishing-feature 在首次正常交付的既有门禁通过后、归档清单前 SHALL 提示核对最终 feature 提交及实际验证范围。提示 MUST NOT 新增阻塞条件、自动提测或修改任何测试分支。

#### Scenario: 共享验收与交付范围不同
- **WHEN** 共享环境混入其他需求、提测后发生修复或验收只覆盖部分来源
- **THEN** 说明覆盖差异并建议对最终 feature 做针对性回归，不把共享 CI 结果直接记作最终提交通过

#### Scenario: 无可核实的提测记录
- **WHEN** 仅完成本地收尾或没有匹配的验收证据
- **THEN** 明示未核实的范围，不从 done 或 trailer 推断验收，不要求先配置测试分支

#### Scenario: 已归档续跑
- **WHEN** 清单已归档且恢复已有 PR 的收尾流程
- **THEN** 沿用原有核对与续跑路径，不重复首次交付提示或触发新测试

## MODIFIED Requirements

## REMOVED Requirements

## RENAMED Requirements
