## ADDED Requirements

### Requirement: Codex 测试检出与共享目标分离

Codex SHALL 保留宿主前缀、8 位编号与 speccode-test 后缀。仅缺省 test_branch 时可走临时路径。配置有效时 MUST 使用最新精确远端目标准备受管检出并验证来源。inspect MUST 保持本地只读。

#### Scenario: 临时联测
- **WHEN** 未设置 test_branch 并主动调用 testing
- **THEN** 从默认主干准备 Codex 自有测试检出，支持空前缀和自定义前缀，不自动推送

#### Scenario: 远端已有团队提交
- **WHEN** staging 有主干未包含的提交，且配置 test_branch 为 staging
- **THEN** 共享检出以最新 staging SHA 为基准，不要求检出本地 staging，不使用过时缓存

#### Scenario: 显式配置异常
- **WHEN** 配置损坏、目标非法、为默认主干、不存在或无法核实
- **THEN** 停止，禁止回退主干、创建远端或修改原检出

### Requirement: Codex 共享推送与清理保护

共享模式 MUST 只向确认的完整目标普通推送受管检出的已验 SHA，MUST NOT 强推、重建或删除共享分支。

#### Scenario: 目标前进或被改写
- **WHEN** 推送前或推送时发现同事推进目标
- **THEN** 仅正常前进可重合原来源、复验并重新确认一次，删除、改写或再次失败停止，保留团队历史

#### Scenario: 检出变化
- **WHEN** 首次推送或重试前发现额外提交、待测来源变化或未提交文件
- **THEN** 中止推送，不能仅凭祖先关系判定安全

#### Scenario: 模式切换与清理
- **WHEN** 目标变更或移除，或执行 reset、--clean、rebuild-test
- **THEN** 无法验证归属、目标、干净状态及独有提交安全性时保留现场，不能按临时模式覆写共享检出

### Requirement: Codex 生成技能的一致性

生成包内 init、archiving、testing 和 reset SHALL 采用一致的 test_branch 语义，保持工作树归属与原子写入约束。

#### Scenario: 二次初始化与归档
- **WHEN** 用户选择保留、修改或移除共享目标并完成归档
- **THEN** 保留其他宿主的 worktree_dir，按最终配置给出下一步，不自动推送

#### Scenario: 共享提测验收
- **WHEN** 用户选择推送后 CI 或人工验收
- **THEN** 报告已验证提交与实际目标，等待对应结果；只重跑不得再次推送

## MODIFIED Requirements

## REMOVED Requirements

## RENAMED Requirements
