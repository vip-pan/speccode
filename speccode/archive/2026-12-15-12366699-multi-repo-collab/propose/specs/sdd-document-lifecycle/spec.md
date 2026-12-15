# Delta: sdd-document-lifecycle

## MODIFIED Requirements

### Requirement: proposing 文档生成

`/speccode:proposing` SHALL 在开发分支(`<type>/<slug>`、非 trunk)运行,基于 exploring 结论在 `speccode/changes/<slug>/propose/` 生成文档:标准档生成 `proposal.md`、`design.md`、`specs/<capability>/spec.md`、`tasks.md` 四类;轻档(delta 为空,见 development-flow-tiering)允许省略 design.md 且 specs/ 为空,proposal.md 与 tasks.md MUST 照常生成。生成完成后 MUST 输出定层建议并经用户三岔确认(Tier 1 / Tier 2 / Tier 3,AskUserQuestion 呈现,用户可改),确认结果 MUST 写入 proposal.md frontmatter `tier:` 字段(单写者;tier 只路由门禁,不豁免质量契约);Tier 2/3 建议 MUST 校验 specs/ 非空 delta。同一 feature 同一时刻 MUST 只允许一个活跃 `changes/<slug>/`:proposing 检测到该目录已存在且未归档时 MUST 询问用户(续写补充 / 先 archiving 再重建 / 取消),防止并行 worktree 写同一目录。**多仓文档分工(按需激活)**:当父 feature 清单「概要 → 关联仓库」非空且非「无」(或会话上下文明确为多仓需求)时,proposing SHALL 询问并确认本仓角色为「主仓(契约源)」或「兄弟仓(消费/协同仓)」(单仓需求跳过):主仓在 `proposal.md` 标明共享 `Feature-ID` 与受影响兄弟仓,在 `design.md` 承载完整跨仓契约/Schema/兼容性边界与上线顺序;兄弟仓在 `proposal.md` 标明共享 `Feature-ID` 与主仓契约锚点,在 `design.md` 引用主仓契约结论而不重复抄写跨仓协议、只写本仓适配设计与本地决策(`Decisions` 不得为空壳;轻档仍可省略 `design.md`),在 `tasks.md` 标注跨仓前置 `<repo>:<sub-slug>`;若提案期间调整跨仓契约,SHALL 提示用户在受影响兄弟仓的 `feature.md`「变更记录」补写 feature 级 `- [ ]` 待确认条目。proposing MUST NOT 跨目录读写外部仓库文件,MUST NOT 改变 `speccode/changes/<slug>/propose/` 与归档目录结构。

#### Scenario: 标准档四类文档落位
- **WHEN** 用户在开发分支执行 `/speccode:proposing` 且本次变更含 capability 语义变更
- **THEN** `speccode/changes/<slug>/propose/` 下 MUST 生成 proposal.md、design.md、tasks.md 与 specs/ 目录下的 capability delta spec

#### Scenario: 轻档落位
- **WHEN** 本次变更无任何 capability 语义变更(如版本发布类 chore)
- **THEN** propose/ 下 MUST 生成 proposal.md 与 tasks.md,design.md 可省略、specs/ 允许为空,tier MUST 定为 1

#### Scenario: 定层三岔经确认落笔
- **WHEN** proposing 完成文档生成
- **THEN** MUST 呈现 Tier 1/2/3 定层建议并经用户确认,确认结果 MUST 写入 proposal.md frontmatter `tier:` 字段

#### Scenario: 已存在未归档目录时询问
- **WHEN** `speccode/changes/<slug>/` 已存在且未归档(如上轮 proposing 后未走 syncing/archiving)
- **THEN** proposing MUST 询问用户选择「续写补充 / 先 archiving 再重建 / 取消」,MUST NOT 静默覆盖

#### Scenario: 多仓需求的兄弟仓文档分工
- **WHEN** 父 feature 清单「关联仓库」登记了多仓协同,且用户在兄弟仓执行 `/speccode:proposing` 确认本仓为「兄弟仓(消费/协同仓)」
- **THEN** `proposal.md` MUST 标注共享 `Feature-ID` 与主仓契约锚点,`design.md` MUST 引用主仓契约结论而非重复抄写完整协议且聚焦本仓适配决策,`tasks.md` 对跨仓前置标注 `<repo>:<sub-slug>`;全过程 MUST NOT 读写外部仓库目录
