# Tasks: remove-knowledge-language

> 本清单已由 plan/2026-11-29-remove-knowledge-language-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## A. 测试先行

- A1 `tests/config.test.mjs`:删 `validateLanguage` 两个用例;`validateConfigShape` 用例去掉 `language` 断言,新增「残留 `language` 键不产出警告」用例
- A2 `tests/cli.test.mjs`:删知识 verb 用例与 `write-config` 的两个 language 用例;新增「`write-config` 对残留 `language` 键原样落盘」用例;`contract-version` 相关断言随 `CONTRACT_VERSION` 更新
- A3 `tests/verbs.test.mjs`:`STDIN_MODE` 期望表去掉两个知识写 verb
- A4 `tests/lite.test.mjs`:锚点 token 清单去掉 `read-knowledge`
- A5 新增 skill 正文守卫:任何 skill 不含「知识库入口」「语言守护」「read-knowledge」「distilling-knowledge」「recording-knowledge」

## B. 引擎

- B1 删除 `lib/knowledge.mjs` 与 `tests/knowledge.test.mjs`
- B2 `lib/verbs.mjs`:去掉 knowledge import、`STDIN_MODE` 两项与 4 个 verb;去掉 `write-config` 的 language 校验与 `validateLanguage` import
- B3 `lib/mcp.mjs`:去掉 4 个 tool
- B4 `lib/config.mjs`:删 `validateLanguage` 与 `validateConfigShape` 的 `language` 检查
- B5 `lib/contract.mjs`:`CONTRACT_VERSION` 1 → 2

## C. skill 正文

- C1 删除 `skills/distilling-knowledge/` 与 `skills/recording-knowledge/`
- C2 20 个 skill 的锚点段整段替换(去 `read-knowledge` 行与「蒸馏」措辞),保持逐字一致
- C2a lite 守卫的调用判定扩展到围栏形态(`receiving-code-review` 只剩围栏内的 `speccode run-hook` 调用,保留锚点段);SKILL.md 数量阈值改为 22
- C3 删除 10 个 skill 的「知识库入口」段
- C4 删除 8 个 skill 的「语言守护」段
- C5 `init`:去掉工作语言询问步骤与 description 里的 `language`,步骤重新编号
- C6 `reset`:字段询问清单去掉 `language`

## D. 规格与本仓自用内容

- D1 知识迁移:6 个文件写入 hindsight;AGENTS.md 测试约定补 macOS realpath 踩坑;删除 `speccode/knowledge/`
- D2 AGENTS.md:lib 模块清单与数量、命令数量对齐
- D3 `support/speccode-workflow/SKILL.md`:删除「知识集维护」节与知识集位置说明
- D4 CHANGELOG `[Unreleased]`:补 BREAKING 条目

## E. 验证

- E1 全量测试通过
- E2 对非 archive 路径全仓 grep 复核:无残留引用

## F. 终审修复

- F1 `tests/cli.test.mjs`:尾部缺值 flag 的两个守卫用例改挂到活 verb(`read-memory` / `write-memory`);知识 verb 守卫补断言 `unknown verb` 文本
- F2 `tests/lite.test.mjs`:`ENGINE_CALL` 的表驱动单测;注释措辞与正则实际行为对齐
- F3 补第 8 份 delta(`documentation-facade`);工件语言优先级、`validateConfigShape` 清单、旧知识命令名三处 delta 措辞修正
- F4 CHANGELOG:补「既有 knowledge 目录变为惰性」与工件语言约定的生效方式
- F5 syncing 合并后复核:`plugin-packaging`「skill frontmatter 契约」的 description 纪律条款去掉 `config.language` 重置提醒(补 MODIFIED delta)
