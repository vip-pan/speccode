# feature/467c5545-prototype-name-dispatch — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:`runVerb`(`lib/verbs.mjs`)与 `callTool`(`lib/mcp.mjs`)只认分派表自身的键。两处现在都是裸下标查表(`VERBS[verb]`、`TOOL_META[name]`),`toString` / `constructor` / `__proto__` 这类 `Object.prototype` 上的名字会命中继承成员并被当成 verb / tool 执行;改为 `Object.hasOwn` 判定后,原型名按未知 verb / 未知 tool 处理。
- **动机**:0.9.0 发版评审后清单的候选之一(「`runVerb` / `callTool` 原型名」)。实测(2026-12-03,main `49fc2c5`):`speccode toString --cwd /tmp` 以退出码 0 打印 `"[object Undefined]"`;`speccode constructor --cwd /tmp` 把参数对象 `{"cwd":"/tmp"}` 当结果打印;`speccode __proto__ --cwd /tmp` 报 `handler is not a function`。MCP `tools/call` 同样:`name` 为 `toString` / `constructor` 时返回 `isError:false` 的伪结果(`constructor` 把服务进程的 cwd 带出去),`__proto__` 返回 `ok:false` 的工具结果而不是 `-32602 unknown tool`。规格已有要求——`mcp-frontend` 规定「未知 verb MUST 返回 `{ok:false, error}`」、CLI 的「未知 verb 处理」契约保持不变、「`tools/call` 指向不存在 tool」回 `-32602`——原型名不是已知 verb / tool,只是没被这样处理。
- **范围**:`lib/verbs.mjs` 的 `runVerb` 与 `lib/mcp.mjs` 的 `callTool` 各一处查表;`tests/verbs.test.mjs` / `tests/mcp.test.mjs` / `tests/cli.test.mjs` 的回归用例(原型名在三个入口都按未知处理);`CHANGELOG.md` 的 `[Unreleased]` 加一条 Fixed。规格无 delta。子变更:`prototype-name-dispatch`(单子变更沿用父标题)。
- **不做**:不改 `VERBS` / `TOOL_META` 的表结构(不换成无原型的对象、不加冻结);不改未知 verb / tool 的错误文案;不动 `bin/speccode.mjs` 的 stdin 注入处(它已有 `hasOwnProperty` 守卫);`HOOK_EVENTS` 是数组 `includes`,无此问题,不动。其它候选(文档措辞、发布纪律等)另开变更。

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| 467c5545-prototype-name-dispatch | worktree/467c5545-prototype-name-dispatch | — | in_progress | runVerb / callTool 只认分派表自身的键:原型名按未知 verb / 未知 tool 处理(lib/verbs.mjs、lib/mcp.mjs)+ 回归用例 + CHANGELOG |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

- 定层建议:轻档 Tier 1(proposal + tasks,specs 为空),`applying` 按 TDD 实现(先写原型名的失败用例,再改两处查表),完成后经 requesting-code-review。
- 候选方案(实现时择一,记进 proposal):① 查表前 `Object.hasOwn(VERBS, verb)` / `Object.hasOwn(TOOL_META, name)`——最小改动,表不动,`callTool` 里 `STDIN_MODE[name]` 的查表顺带落到守卫之后;② 把两张表建成无原型的对象——所有下标查表一并免疫,但改变导出表的形态,范围更大。倾向①。
- 复现用的原型名(三个入口都试):`toString`、`constructor`、`__proto__`、`valueOf`、`hasOwnProperty`;MCP 侧期望是 `-32602 unknown tool: <名字>`,CLI / `runVerb` 侧期望是 `{ok:false, error:"unknown verb: <名字>"}` 且 CLI 退出码 1。

## 变更记录

- 2026-12-03 建立需求。
- [ ] (467c5545-prototype-name-dispatch) 2026-12-03 范围修订:子变更改了「不做」里声明不动的东西——非字符串 tool 名字的 `unknown tool` 文案(对象 / 数组从 `String()` 形式改为 JSON 形式;会抛错的输入从 `-32603 internal error` 变成 `-32602`;字符串名字的文案与合法调用的行为不变)。原因:与原型名修复同一行代码上的真实缺陷,`{"name":{"toString":1}}` 是 JSON 可表达、经 stdio 可达的输入;评审 M1 / M2 之后收窄为「只有对象 / 数组走 JSON 形式并对 JSON 表示不了的值兜底,其余类型仍用 `String()`」。确认:把本条改为 `- [x]`;驳回:改为 `- [x]` 并以「已驳回:」开头。
