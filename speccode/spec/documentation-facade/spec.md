# documentation-facade Specification

## Purpose

门面文档(README EN/CN、DESIGN EN/CN)的用户门面职责与现行架构一致性约束;开发文档真源为 AGENTS.md。

## Requirements

### Requirement: 四文件文档架构分工

根 README(EN/CN)= marketplace 用户门面 / docs/DESIGN.md(EN/CN)= 插件设计文档 / AGENTS.md = 开发文档真源 / CLAUDE.md = Claude Code 薄壳。「门面速览 + 深链」模式——根 README 只放速览与链接,完整命令表与风险表留设计文档,两处互链,避免双份维护漂移。**门面与现行架构一致性**:README 与 DESIGN 的描述 MUST 与引擎/skills 实际行为一致——config 字段集为标记语义(必填 `version` + `initialized_at`,init 默认写 `pr_tool`/`worktree_dir`,可选 `hooks`;`trunk`/`remote`/`code_intel_tools`/`language` 仅允许以「历史已删除字段」身份出现于退役叙述);代码智能探测已退役(会话可见性咨询);README 的定位句 SHALL 以「纯 prose 插件核 + 可挂载引擎」为新身份(lite 可用性在第一屏可见);Install 段 SHALL 按三段递进组织(安装插件 → lite 即用 → 编排时加引擎,双通道),并含「能力 × 完整引擎 / lite」速览表与指向设计文档 §11 按命令详表的深链(速览表 MUST 如实反映:只有 creating-feature / creating-worktree / finishing-worktree / finishing-feature 四个命令在 lite 下中止,status 与 testing 完整可用);门面文档(根 README ×2、`docs/DESIGN.md` ×2、`CONTRIBUTING.md`、`support/`)MUST 由守卫 `tests/docs-alignment.test.mjs` 钉死——两版结构逐段对齐、命令表恰为 23 个命令、不含退役词汇(state / 记忆 / 对账与已删 verb)与版本号 / 测试数量字面量;Why 段 MUST 含 lite 降级与 MCP 前端两条卖点;对比表 SHOULD 含 lite 与 MCP 能力行;Quickstart 示例输出 MUST 与现行 init 输出一致(不含已删除字段)。双语结构一一对应(段落数同数同序,成对修改),MUST NOT 硬编码版本号与测试数量。

#### Scenario: 守卫与文档联动
- **WHEN** DESIGN 双语改写为标记语义后运行 cli.test 的 DESIGN 守卫
- **THEN** 守卫断言 DESIGN **不含** `code_intel_tools` 字段集描述、**含**「历史已删除字段」短语;knowledge_tools/knowledge-base/知识库工具 禁令保留

#### Scenario: README 叙事结构
- **WHEN** 检查 README 双语的定位句与 Install 段
- **THEN** 定位句含「pure-prose / 纯 prose」与「mountable engine / 可挂载引擎」表述且 lite 在第一屏可见;Install 段呈三段递进(插件安装 → lite 即用 → 编排加引擎);Quickstart 输出无 trunk/remote/code_intel_tools

#### Scenario: 对比表能力行
- **WHEN** 检查 README 双语对比表
- **THEN** 含 lite(无引擎文档流)与 MCP(server 镜像 verb)两行

#### Scenario: 双语成对
- **WHEN** 任一语言版本发生本变更范围内的改动
- **THEN** 另一语言版本在同一提交内成对修改,段落数不变

#### Scenario: 门面守卫与 lite 速览
- **WHEN** 运行 `node --test tests/docs-alignment.test.mjs` 并检查 README 双语的 Install 段
- **THEN** 守卫全绿;Install 段含速览表与指向设计文档 §11 的深链,速览表列出的 lite 中止命令恰为四个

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
