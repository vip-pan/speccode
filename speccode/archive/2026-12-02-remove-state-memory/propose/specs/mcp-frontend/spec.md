# mcp-frontend Delta: remove-state-memory

## MODIFIED Requirements

### Requirement: tools 与 verb 一一对应

MCP tool 面 SHALL 与引擎 verb 表一一对应:每个 verb(排除清单 `plugin-root` 除外)对应一个同名 tool,带非空 `description` 与 JSON Schema `inputSchema`(`type: "object"`;所有 tool 接受可选 `cwd` 字串,缺省为 server 进程 cwd;写类 tool 以 `payload` object 参数承载 CLI 下经 stdin 传递的 JSON;`run-hook` 以可选 `fragment` object 参数承载 CLI 下的 stdin 片段)。tool 元数据表与 verb 表 MUST 双向一致:存在无元数据的 verb(非排除项)或指向不存在 verb 的元数据 MUST 被守卫测试拒绝。`tools/call` MUST 以 CLI 同一 handler 执行,返回 `result.content[0]` 为 `{type:"text", text:<verb 结果 JSON 字串>}` 且 `result.structuredContent` 为同一结果对象;verb 结果 `ok:false` 或 handler 抛错 MUST 映射为 `result.isError: true`(而非 JSON-RPC 错误),抛错时结果形状为 `{ok:false, error}`。

#### Scenario: 列表与 verb 对齐
- **WHEN** 调用 `tools/list`
- **THEN** 返回的 tool 名集合等于 verb 表键集合减去 `plugin-root`,每个 tool 的 `inputSchema.type` 为 `object` 且 `description` 非空

#### Scenario: 写类 tool 经 payload 落盘
- **WHEN** 对已 init 的仓库调用 `tools/call` `write-config`,`arguments` 为 `{cwd, payload:{...合法 config}}`
- **THEN** `.speccode/config.json` 经原子写落盘,内容与 payload 一致,随后 `tools/call read-config` 返回同一 config

#### Scenario: verb 失败映射 isError
- **WHEN** 调用 `tools/call` `query-pr` 且 `arguments.number` 缺失
- **THEN** 回应为 JSON-RPC 成功结果,`result.isError` 为 `true`,`result.structuredContent.ok` 为 `false` 且含 `error`

#### Scenario: 同 verb 双前端输出一致
- **WHEN** 对同一仓库分别以 `node bin/speccode.mjs read-config --cwd <repo>` 与 `tools/call read-config {cwd:<repo>}` 读取
- **THEN** CLI 输出的 JSON 与 tool 结果的 `structuredContent` 深度相等

### Requirement: 契约版本自报

引擎 SHALL 在 `lib/contract.mjs` 导出整数常量 `CONTRACT_VERSION`,其覆盖范围(config v3 形状、verb 与 tool 清单、verb 输出形状)MUST 以注释写明;任何 prose 可见的不兼容形状变更 MUST 递增该值。引擎 SHALL 提供 `contract-version` verb 与同名 tool,返回 `{ok:true, contractVersion, engineVersion, protocolVersions}`(`engineVersion` 读自 `package.json`,`protocolVersions` 为 MCP 支持清单);MCP `initialize` 结果的 `instructions` MUST 含契约版本数字。

#### Scenario: verb 与 tool 同值
- **WHEN** 分别经 CLI `contract-version` 与 `tools/call contract-version` 查询
- **THEN** 二者 `contractVersion` 相等且为正整数,`engineVersion` 等于 `package.json` 的 `version`

#### Scenario: initialize 携带契约
- **WHEN** 客户端完成 `initialize`
- **THEN** `result.instructions` 字串包含 `CONTRACT_VERSION` 的十进制表示
