# test-branch-loop Delta: checklist-status

## MODIFIED Requirements

### Requirement: 测试执行与结果

`/speccode:testing` SHALL 按记录的来源执行测试:本地运行 MUST 在测试 worktree 内执行记录的测试命令,失败时展示摘要并停止,不推送;推送后 CI MUST 以 `git -C <主仓根> push -u origin test/<default-branch>` 推送测试分支(本轮重建过则 `--force-with-lease`),MUST NOT 轮询,打印查看方式并请用户回报结果;人工测试 MUST 请用户在测试 worktree 内测试并回报结果。所选来源全部通过 SHALL 报告「测试通过」并引导对每个被合入的子变更执行 `/speccode:finishing-worktree`;只合入了 feature 分支(在飞为空)时 MUST 按清单引导:还有 `planned` 行 → 引导下一个子变更经 `/speccode:creating-worktree` 开始;没有 → 引导 `/speccode:finishing-feature`;任一失败 SHALL 报告「测试未通过」并停止。每个来源出结果时 MUST 触发 `onTested`(载荷含 `test_branch`、`source`、`result`)。来源 MUST 按固定顺序执行(本地运行 → 推送后 CI → 人工测试);CI 推送被拒(non-fast-forward)时 MUST 以 `--force-with-lease` 重推一次;「只重跑测试」下「被合入的子变更」SHALL 取测试分支上已包含的子变更分支,并说明其后的新提交不在被测内容里。结果 MUST 只报告,MUST NOT 写进清单。

#### Scenario: 重建后的跨轮推送被拒
- **WHEN** 上一轮重建过测试分支但本地测试失败未推送,本轮普通推送被远端以 non-fast-forward 拒绝
- **THEN** 命令 MUST 以 `--force-with-lease` 重推一次,仍失败才报告

#### Scenario: 本地测试失败即停
- **WHEN** 本地运行存在失败
- **THEN** 命令 MUST 展示失败摘要并停止,MUST NOT 推送测试分支

#### Scenario: 全部通过引导落地
- **WHEN** 所选来源全部通过
- **THEN** 命令 MUST 报告「测试通过」并引导对每个被合入的子变更执行 `/speccode:finishing-worktree`

#### Scenario: CI 不轮询
- **WHEN** 来源含「推送后 CI」且本地运行通过
- **THEN** 命令 MUST 推送测试分支、打印查看方式并等待用户回报结果,MUST NOT 自行轮询

#### Scenario: 只测 feature 分支现状且还有计划行
- **WHEN** 在飞子变更为空,用户确认只测 feature 分支现状,测试通过,而清单里还有 `planned` 行
- **THEN** 命令 MUST 引导下一个子变更经 `/speccode:creating-worktree` 开始,MUST NOT 引导 finishing-feature
