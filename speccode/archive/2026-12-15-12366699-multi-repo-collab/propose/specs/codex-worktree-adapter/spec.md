# Delta: codex-worktree-adapter

## MODIFIED Requirements

### Requirement: Codex 附属流程隔离

状态 SHALL 只读。`inspect` 返回的受管 feature 条目 SHALL 附带从分支名与已校验 slug 精确派生的只读 8 位标识 `branchId`(旧式无标识布局为 `null`),不改动既有所有权标记 schema;Codex 版 `status` SHALL 支持在显式传入多个仓库路径与可选 8 位标识时,逐仓运行只读 `inspect` 并按 `branchId` 聚合报告(单仓不可访问或非受管时仅报告该仓、不阻断其余仓库,不读写任何全局注册表)。测试 SHALL 使用与其他宿主分离的自有测试检出，采用真实合并；reset SHALL 阻止在飞受管工作树并保留非受管检出与其他宿主配置。共享技能和非 Codex adapter MUST NOT 改变。

#### Scenario: 文档到测试的连续性

- **WHEN** 在 Codex 拓扑中的子变更运行文档链、测试或重置
- **THEN** 文档链以注册的子变更 slug 为准，测试只操作当前仓库自有测试检出，重置绝不以 Codex 根或 speccode worktree_dir 批量删除

#### Scenario: inspect 派生 branchId 与跨仓只读聚合

- **WHEN** 在配置任意原生前缀（含非 `/` 前缀）的仓库中对已创建的 Codex feature 运行 `inspect`，或在 Codex `status` 中显式传入多个仓库路径与 8 位标识
- **THEN** `inspect` 返回的 `features[]` 条目 MUST 含精确派生的 8 位 `branchId`；跨仓 `status` MUST 逐仓只读 `inspect` 按 `branchId` 汇总且不写任何全局注册表
