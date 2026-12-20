## ADDED Requirements

## MODIFIED Requirements

### Requirement: 命令衔接链

归档后 SHALL 依据 test_branch 引导下一步，缺省引导 finishing-worktree，已配置则优先提示 testing。自动模式不得自动提测。

文档与执行命令的「下一步」引导 SHALL 构成分级链路。公共前段:exploring→creating-feature→creating-worktree→proposing(定层)。分层段:Tier 1 走 applying→requesting-code-review;Tier 2 走 writing-plans→subagent-driven-development 或 executing-plans;Tier 3 走 brainstorming→writing-plans(硬门禁)→subagent-driven-development 或 executing-plans。公共后段:(syncing→archiving)→(testing,可选,需用户在场,auto 模式 MUST NOT 自动衔接)→finishing-worktree→finishing-feature。其中:writing-plans 完成后 MUST 引导二选一执行命令;三条执行路径(subagent-driven-development / executing-plans / applying)的完成点 MUST 走 requesting-code-review;systematic-debugging 的修复实现阶段 MUST 联动 test-driven-development 与 verification-before-completion。

#### Scenario: writing-plans 终态引导
- **WHEN** writing-plans 完成计划编写
- **THEN** 命令 MUST 呈现 `/speccode:subagent-driven-development`(推荐)与 `/speccode:executing-plans` 二选一引导

#### Scenario: SDD 整支审查走 requesting-code-review
- **WHEN** subagent-driven-development 全部 task 完成进入整支审查
- **THEN** MUST 按 requesting-code-review 的 reviewer 模板派发审查子代理

#### Scenario: executing-plans 完成点 review
- **WHEN** executing-plans 全部任务完成并验证
- **THEN** MUST 按 requesting-code-review 派发审查后才进入收尾(syncing/archiving/可选 testing/finishing-worktree)

#### Scenario: applying 完成 review
- **WHEN** applying 全部条目完成并验证
- **THEN** MUST 走 requesting-code-review 后才引导 syncing → archiving

#### Scenario: 调试联动 TDD 与验证
- **WHEN** systematic-debugging 进入修复实现阶段
- **THEN** MUST 先写失败测试(test-driven-development)并在修复后按 verification-before-completion 取证

#### Scenario: 主动临时提测
- **WHEN** 未配置共享目标，用户自行执行 testing
- **THEN** 继续支持原有临时联合测试

## REMOVED Requirements

## RENAMED Requirements
