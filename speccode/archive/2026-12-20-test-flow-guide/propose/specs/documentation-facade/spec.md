## ADDED Requirements

### Requirement: 测试路径与协作指引

中英文 README 和 DESIGN MUST 一致说明默认本地验证、按需临时联测和共享提测。DESIGN SHALL 说明配置变更、远端保护和 Codex 本地检出与目标的区别。

#### Scenario: 无共享测试环境
- **WHEN** 用户未配置 test_branch
- **THEN** 文档引导归档后直接 finishing-worktree，说明仅主动 testing 才准备临时检出，无需独立 CI 或额外参数

#### Scenario: 多人共享 staging
- **WHEN** 团队通过 init 将 test_branch 设为 staging
- **THEN** 文档说明以最新远端为基准，依次合入 feature 和所选子变更，确认后普通推送已验 SHA，正常并发前进最多重新合入、复验和确认一次，禁止强推、删除或重建共享目标

#### Scenario: Codex 自定义前缀
- **WHEN** 本地受管分支名受宿主设置影响
- **THEN** 指引区分本地名称和共享远端短名，不要求用户把本地分支改名为 staging

## MODIFIED Requirements

## REMOVED Requirements

## RENAMED Requirements
