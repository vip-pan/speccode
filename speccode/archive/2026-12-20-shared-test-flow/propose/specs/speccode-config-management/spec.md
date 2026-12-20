## ADDED Requirements

## MODIFIED Requirements

### Requirement: init 字段级幂等

init SHALL 支持 test_branch。首次留空省略，已配置时修改或移除需确认。reset 可清除此键但不得删除共享远端。完整引擎和 lite 均须核验短名、默认主干和远端存在性。

`/speccode:init` 二次执行时 MUST 按字段逐个询问 `[旧值]→[新值]` diff,而非整体覆盖。

#### Scenario: 字段未变化
- **WHEN** 二次 init 时某字段值与之前一致
- **THEN** 命令 MUST 跳过该字段,不写入

#### Scenario: 字段值变化
- **WHEN** 二次 init 时 `worktree_dir` 字段从 `".speccode/worktrees"` 变为 `".wt"`
- **THEN** 命令 MUST 显示 diff 并询问用户确认是否更新,只有用户确认后才写入

#### Scenario: 目标不安全或无法确认
- **WHEN** 指定默认主干、非法或不存在的目标，或无法确认远端
- **THEN** 停止并保留现有配置

## REMOVED Requirements

## RENAMED Requirements
