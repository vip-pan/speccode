# Design: remove-knowledge-language

## Context

- 知识集由 4 个 verb(及同名 MCP tool)、`lib/knowledge.mjs`(302 行)、2 个 skill、1 份主规格(7 条 requirement)组成;10 个认知型 skill 入口各带一段「知识库入口」,22 个 skill 的锚点段各带一行 `read-knowledge` 降级。
- `config.language` 的实现面很小(`validateLanguage`、`write-config` 一处校验、`validateConfigShape` 一处检查),prose 面很宽:10 个 skill 带「语言守护」段(其中 2 个是随知识集一起删除的 skill),init 多一步询问,reset 多一个字段。
- 本仓的 `speccode/knowledge/` 是这套能力唯一的 dogfood 实例:6 个 development 文件共 284 行,234 行是蒸馏块(可由仍在仓库里的 spec 重新生成),手写内容只有 `pitfalls.md` 里的 2 条踩坑。
- 这是 git-native-flow 的第一个子变更,其后每个子变更都会改同一批 lifecycle skill 的正文。

## Goals

- 能力移除后,引擎、skill、规格、测试与本仓自用文档互相一致,全量测试通过。
- 锚点段在所有携带它的 skill 之间保持逐字一致,守卫测试继续钉死。
- 本仓知识集里不可再生的内容有去处,可再生的内容有留档。

## Non-Goals

- README / DESIGN / demo 的对应改动(归 `lite-engine-docs`)。
- memory、state 的移除,以及 `_knowledge` 保留记忆键的处理(归 `remove-state-memory`)。
- 锚点段其余各行的重画与 lite 边界的最终定稿(归 `lite-engine-docs`)。

## Decisions

1. **先于其他子变更落地。** 知识库入口与语言守护遍布几乎所有 lifecycle skill,先删掉它们,后续子变更合并时的冲突面更小。
2. **knowledge-set 主规格整体退役。** delta 用 `## REMOVED Requirements` 逐条列出 7 个 requirement 名;syncing 把主规格清空后,在同一子变更的 syncing 步骤里删除空壳目录 `speccode/spec/knowledge-set/`。被否的备选:保留空壳——它会让 capability 清单里多一个已死条目。
3. **工件语言用 REMOVED + ADDED,不用 MODIFIED。** 原 requirement 名「工件语言与语言守护」本身包含已删除的行为;改名加改体若用 RENAMED + MODIFIED,在 syncing 里有先后顺序歧义。REMOVED + ADDED 语义无歧义,历史留在 delta 与 archive。
4. **工件语言的优先级**:项目指令文件(AGENTS.md / CLAUDE.md)> 会话中的声明 > 交互语言。命令不再就语言提问。
5. **`CONTRACT_VERSION` 1 → 2。** 删除 verb 与 MCP tool 是 prose 可见的不兼容变更;后续删除 state / memory verb 的子变更各自再递增。
6. **本仓知识迁移分两步(用户已选)。** 6 个文件原样写入 hindsight 留档;唯一不在别处的工程踩坑(macOS 上 git 解析出的路径要先 `realpathSync` 归一,再与 `os.tmpdir()` 比较)补进 AGENTS.md 测试约定。另一条踩坑(`--json-stdin` 是布尔 flag、payload 必须从 stdin 读)AGENTS.md 已有。存档成功后再删除 `speccode/knowledge/`。

   **存档回执**(hindsight 文档 id 的哈希部分,2026-11-29):pitfalls `170baf87bb965d9907775ac41a11faa654b2e070e4e884d99b67a1d4a6e5d247`、architecture `3eace49ad18d2593d2d31d61cbba55c032dd4d782095259700d34fd232dd9263`、standards `c2d3eb85b844db86c921aa85c260b5ee3a2f02524b4ed96938e63c654bffbb60`、environment `cccc72b9ec46854ecaca9c0fdb9e81a195663314f34f01b7348bb4a478773999`、integrations `4995f6f513d8f7c0e32d29a30a8531f2d09344806e5d8efba3b5fcc254753ac8`、security `4444eabbe41d5b55c9256d4546d87af1d76153d181419bb3ce3f8f030d6ca50b`(更正副本,取代早先一份多写了一个转义斜杠的快照)。存档方式是人工逐字重发,不是按文件导入;除已更正的这一处外没有做逐字节比对。`_index.md` 的摘要行与 `business/` 的空文件没有存档(前者是从 spec 蒸馏出的主题标签,可由 `speccode/spec/` 再生)。原文件可从提交 `04d0684` 取回。
7. **README / DESIGN 暂不动。** 它们在 `lite-engine-docs` 里按完整模式与 lite 的最终边界统一重写;`tests/cli.test.mjs` 里没有依赖这两处知识或语言措辞的守卫,推迟不会让测试变红。
8. **MODIFIED 条目整块复制。** 8 份 delta 里的 MODIFIED requirement 由主规格原块定点替换生成,未提及的内容逐字保留,符合 syncing「delta 未提及的既有内容 MUST 保留」。
9. **lite 守卫的调用判定扩展到围栏形态。** `receiving-code-review` 的内联引擎调用在被删的「知识库入口」段里,但它在 bash 围栏里仍有一个 `speccode run-hook --cwd .` 调用。旧判定 `ENGINE_CALL` 只认反引号内联形态,会把它误判成零调用 skill;据此删掉锚点段,会让 lite 模式失去 `run-hook` 的降级指引。所以它保留锚点段(携带锚点段的 skill 仍是 20 个),判定正则增加「行首(可带缩进)或管道之后带 `--cwd` 的命令行」这一支——只认带 `--cwd` 的命令行,避免命中「speccode worktree」这类散文。被否的备选:保留无锚点现状、在围栏旁补一句 lite 兜底——那会留下一个调用引擎却不带锚点段的 skill,并把守卫的盲区写进注释。(执行 Task 3 时审查发现,已回写计划与 proposal。)
10. **工件语言优先级不写进 skill description。** 三级优先级(项目指令文件 > 会话声明 > 交互语言)只落在 spec 与 CHANGELOG:第 ① 级本来就经宿主把 AGENTS.md / CLAUDE.md 载入会话上下文而生效,speccode 自身没有、也不需要读取或登记机制——这正是去掉 `config.language` 的理由。skill description 既有的「无法判断时向用户提问」是一般纪律,与「不新增专门的语言询问步骤」不冲突。被否的备选:给 22 个 skill 的 description 各加一句优先级说明——那句话没有测试钉住,改 22 处 frontmatter 的风险大于收益。(终审发现,已回写 spec delta 与 CHANGELOG。)
11. **补第 8 份 delta。** `documentation-facade` 主规格把 `language` 列为可选字段;提案最初的 Capabilities 清单漏了它(计划 Task 7 的复核 grep 也看不到裸的 `language`),终审发现后补上 MODIFIED delta。同一次修复还把两个"尾部缺值 flag"守卫测试改挂到活 verb 上——被删的知识 verb 测试是全仓库唯一钉住这个通用行为的用例。(终审发现。)
12. **syncing 后的复核补一处 delta。** 合并后按终审建议把裸 `language` 也纳入扫描,发现 `plugin-packaging` 主规格「skill frontmatter 契约」的 description 纪律条款仍要求「用户确认语言变更后提醒其经 init 重置 config.language」——22 个 skill 的 description 实际都不含这句,`config.language` 也已不存在。按 syncing 的规则不直改主规格,补一条 MODIFIED delta 只改这一句。(提案最初的 Capabilities 清单同样漏了它。)

## Risks

- **锚点段逐字一致被破坏** → 用同一段文本对所有携带锚点段的 skill 做整段替换;`tests/lite.test.mjs` 全量比对兜底。
- **skill 正文删段时误伤相邻内容** → 每个文件只删「段标题到下一个 `##` 之前」的区间;全量测试与新增的 skill 正文守卫验证。
- **hindsight 不可用时知识丢失** → 先存档成功、再删目录;存档失败则停下报告,不删。
- **其他 harness 的 adapter 仍引用被删 skill** → 已核对 `.codex-plugin/`、`.kimi-plugin/`、`.zcode-plugin/`、`.opencode/`、`.pi/`、`references/host-mapping/` 与 `package.json`,均不逐名列出这两个 skill;`tests/host-mapping.test.mjs` 与 frontmatter 守卫继续覆盖。
- **主规格清空后仍有引用 knowledge-set 的文字** → 本子变更用 MODIFIED 修正 config、lite、session-memory、命令清单四处引用;syncing 后对非 archive 路径全仓 grep 复核。

## Open Questions

无。
