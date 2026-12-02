# host-adapters Delta: lite-engine-docs

## MODIFIED Requirements

### Requirement: 宿主映射文档

`references/host-mapping/` SHALL 为五个非 Claude Code 宿主各提供一份文档(`<host>.md`:codex、kimi-code、zcode、opencode、pi),每份 SHALL 含四段:安装方式、MCP 注册(标准 stdio 形态与宿主配置,见 mcp-frontend「宿主注册指引」)、工具映射(提问/子代理/任务清单等语义到宿主工具的绑定)、宿主特有注意(如 Codex 的 multi_agent 子代理机制);skill 正文 MUST NOT 引用这些文档(host-neutral-prose 契约——由 adapter 与宿主上的 agent 按需读取)。

#### Scenario: 五份映射文档结构齐备
- **WHEN** 检查 `references/host-mapping/`
- **THEN** 存在 codex.md、kimi-code.md、zcode.md、opencode.md、pi.md,各含安装 / MCP 注册 / 工具映射 / 宿主注意四段

#### Scenario: skills 不内联宿主细节
- **WHEN** 检索 `skills/*/SKILL.md`
- **THEN** 无对 `references/host-mapping/` 的引用(宿主绑定经 manifest skillInstructions 或宿主 agent 按需读取映射文档)
