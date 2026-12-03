---
tier: 1
---

# Proposal: prototype-name-dispatch

> 缺陷修复。轻档:没有 capability 语义变更——`mcp-frontend` 的既有要求已经规定「未知 verb MUST 返回 `{ok:false, error}`」「`tools/call` 指向不存在 tool 回 `-32602`」,原型名只是没有被当成未知;`specs/` 为空、省略 design.md;Tier 1,由 `/speccode:applying` 按 TDD 实现。

## Why

`runVerb`(`lib/verbs.mjs`)用 `VERBS[verb]` 取 handler,`callTool`(`lib/mcp.mjs`)用 `TOOL_META[name]` 取元数据——两张表都是普通对象字面量,裸下标会命中 `Object.prototype` 上的继承成员。实测(2026-12-03,main `49fc2c5`):`speccode toString --cwd /tmp` 以退出码 0 打印 `"[object Undefined]"`(继承来的 `toString` 被当成 handler 调用);`speccode constructor --cwd /tmp` 打印 `{"cwd":"/tmp"}`(`Object(flags)` 把参数对象原样返回);`speccode __proto__ --cwd /tmp` 报 `handler is not a function`。MCP `tools/call`:`name` 为 `toString` / `constructor` 时返回 `isError:false` 的伪结果(`constructor` 的结果里带着服务进程的 cwd),`__proto__` 返回 `isError:true` 的工具结果而不是协议错误。三个入口都没有把原型名当成「未知」。

## What Changes

- `lib/verbs.mjs` 的 `runVerb`:查表前 `Object.hasOwn(VERBS, verb)`,不是自身的键就按未知 verb 返回 `{ ok:false, error:"unknown verb: <名字>" }`。
- `lib/mcp.mjs` 的 `callTool`:`Object.hasOwn(TOOL_META, name)`(保留 `typeof name === 'string'` 的前置判定),不是自身的键就回 `-32602 unknown tool: <名字>`;`STDIN_MODE[name]` 的查表随之只在通过守卫之后执行。非字符串 `name`:对象 / 数组用 JSON 形式拼文案,JSON 表示不了的值(循环引用、抛错的 getter / `toJSON`、BigInt、极深嵌套)用固定文案 `[unserializable name]`,其余类型用 `String()`——此前 `String()` 遇到 `toString` 不可调用的对象会抛错,被 `handleMessage` 兜成 `-32603 internal error`。
- 测试:`tests/verbs.test.mjs` / `tests/cli.test.mjs` / `tests/mcp.test.mjs` 各补一个原型名用例;`tests/mcp.test.mjs` 另补非字符串 `name` 的用例与一条真实二进制的端到端用例。
- `CHANGELOG.md`:新建 `[Unreleased]`,一条 Fixed。
- 可见变化:只影响传入原型名或非字符串名字的调用。原型名:CLI 从「退出码 0 + 乱输出」或误导性报错变成「退出码 1 + unknown verb」,MCP 从伪结果或工具结果变成 `-32602`。非字符串 `name`:会抛错的对象从 `-32603` 变成 `-32602`,对象 / 数组的文案从 `String()` 形式变为 JSON 形式(如 `[object Object]` → `{}`、`1,2` → `[1,2]`),数字 / 布尔 / `null` / `undefined` 的文案不变。合法 verb / tool 的行为、错误文案、契约版本都不变。

## Capabilities

无语义变更。`mcp-frontend` 的既有要求(未知 verb → `{ok:false, error}`;不存在的 tool → `-32602`;tool 元数据表与 verb 表双向一致)不变,回归用例把「原型名属于未知」钉住。

## Impact

- 代码:`lib/verbs.mjs` 一处判定;`lib/mcp.mjs` 一处判定与非字符串名字的文案拼接;`VERBS` / `TOOL_META` 的表结构、verb 清单、契约版本都不动。
- 测试:三个测试文件各新增 1 个原型名用例,`tests/mcp.test.mjs` 另增非字符串 `name` 用例与端到端用例各 1 个(全量 263 → 268)。
- 风险:无——`Object.hasOwn` 只对表自身的键为真,合法调用的路径不变。`bin/speccode.mjs` 的 stdin 注入处已有 `hasOwnProperty` 守卫,不受影响;`HOOK_EVENTS` 是数组 `includes`,无此问题。
- 被否的备选:把两张表建成无原型的对象(`Object.assign(Object.create(null), …)`)——所有下标查表一并免疫,但改变导出表的形态(测试里的 `deepEqual` 与将来的维护者都要知道这一点),为两行判定扩大范围不值得;`name in VERBS`——`in` 同样命中继承成员,不解决问题。
