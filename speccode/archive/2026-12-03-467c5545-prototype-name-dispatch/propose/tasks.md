# Tasks: prototype-name-dispatch

> Tier 1:`/speccode:applying` 逐条实现;A1 与 A2 是一组 TDD(先红后绿),同一个提交落盘,保证每个提交的全量测试都是绿的。基线:`main` 全量 263(`49fc2c5`)。

## A. 修复与回归用例(TDD)

- [x] A1 `tests/verbs.test.mjs` / `tests/cli.test.mjs` / `tests/mcp.test.mjs` 各新增原型名用例:`toString` / `constructor` / `__proto__` 等在 `runVerb` 按 `{ ok:false, error:"unknown verb: <名字>" }`、在 CLI 按退出码 1 + 同一错误、在 MCP `tools/call` 按 `-32602 unknown tool: <名字>`;先确认修复前失败。
- [x] A2 `lib/verbs.mjs`(`runVerb`)与 `lib/mcp.mjs`(`callTool`):查表前 `Object.hasOwn`,让 A1 转绿;错误文案、`VERBS` / `TOOL_META` 表结构与 verb 清单不变。(修复前实测:三个入口对 `toString` 分别是「退出码 0 + `"[object Undefined]"`」「继承函数被调用」「`isError:false` 的伪结果」;修复后全量 263 → 266。)
- [x] A3 `lib/mcp.mjs` / `tests/mcp.test.mjs`:`tools/call` 对非字符串 `name`(`123` / `null` / `undefined` / 带不可调用 `toString` 的对象)回 `-32602 unknown tool`,文案拼接不再抛错。(自查发现:守卫把它判为未知,但 `String(name)` 抛 TypeError,被 `handleMessage` 兜成 `-32603`;先红后绿。这一条改了非字符串名字的文案,偏离父清单「不做」里的「不改错误文案」,已按约定在 feature 分支补带标签的变更记录。)
- [x] A4 评审后的修正:`callTool` 对非字符串 `name` 的文案拼接——只有对象 / 数组走 JSON 形式并兜底(`[unserializable name]`),其余类型走 `String()`(评审 M1 / M2:`JSON.stringify` 并非永不抛错,`1e400` 的文案也从 `Infinity` 变成了 `null`);`tests/mcp.test.mjs` 把非字符串名字拆成独立用例(M5),补 `Infinity` / `NaN` / BigInt / Symbol / 循环引用 / `toJSON` 返回 `undefined` 的输入,另加一条真实二进制的端到端用例(建议 4)。先红后绿;全量 266 → 268。

## B. 记录与验证

- [x] B1 `CHANGELOG.md`:新建 `## [Unreleased]`,加一条 Fixed(原因、修法、可见变化)。
- [x] B2 全量 `node --test ./tests/*.test.mjs` 全绿。变异验证(评审前,一次性副本,6 个变异):`runVerb` 还原裸下标 / 换成 `in` 判定 → verbs 与 cli 用例红;`callTool` 还原真值判定 / 去掉 `typeof` 守卫 / 文案改回 `String(name)` → mcp 用例红;`JSON.stringify(name)` 去掉 `?? String(name)` → 全绿——**未被测试杀死,不是等价变异**(Symbol / 函数名字的文案会从 `Symbol(desc)` 变成 `undefined`,当时没有这类用例;评审 M3 指出,评审后补了 Symbol 用例,同一变异现在被杀死)。
- [x] B3 code review(BASE `73d5cdf`..HEAD `ee13bc9`):结论「可合并」(Critical 0 / Important 0 / Minor 6),按 receiving-code-review 逐条核实后处理,见下方「评审处理」。

## 评审处理(code review,2026-12-03)

- **采纳 M1 + M2** → A4:`JSON.stringify` 对 BigInt、循环引用、抛错的 getter / `toJSON`、极深嵌套仍会抛,「JSON 形式永不抛错」是过度断言;`{"name":1e400}` 的文案从 `Infinity` 变成 `null`。修法取审查者建议并自行验证。
- **采纳 M3** → B2 的记录改准,并补 Symbol 用例。
- **采纳 M4** → proposal(可见变化、代码范围、用例数)与 CHANGELOG 那句改准;对父清单「不做」的偏离,按清单约定在 feature 分支补一条带标签的变更记录(待确认条目——落地前须在 feature 分支上确认)。
- **采纳 M5** → A4:非字符串名字拆成独立用例,标题各归各。
- **采纳建议 4**(可选)→ A4:真实二进制的端到端用例。
- **不采纳 M6 / 建议 6**(`runVerb` 收到非字符串 verb 时仍会抛、能强转成合法名字的值仍会被分派):既有行为,相对 BASE 零变化;CLI argv 恒为字符串,MCP 有 `typeof name === 'string'` 守卫,两个前端都到不了;修它要连带改 `runVerb` 的文案拼接,超出本次范围。记为后续观察项。
- **不采纳建议 5**(给 `mcp-frontend`「协议错误码」补原型名场景):既有要求已覆盖,补 delta 会让本变更不再是轻档。
- 变异验证(A4 之后,一次性副本,6 个变异):对象也走 `String()` / 非对象也走 JSON / 去掉兜底 / 去掉 `?? String(name)` / 去掉自有键守卫 → 均被对应用例抓住;去掉对象分支的 `null` 判定 → 全绿(等价变异:`JSON.stringify(null)` 与 `String(null)` 都是 `null`)。真实 stdio 探针:`{"name":1e400}` → `unknown tool: Infinity`。
- 审查者自报的两处偏差(结尾句不能逐字写;4 条只读命令在规定形式前多了一段对主仓检出的 `cd` + `fnm env` + 空操作)已核实:主仓检出的脏文件与发版前的备份逐字节一致,未被触碰。

## 收尾路由(不设勾选)

syncing(无 delta)→ archiving → finishing-worktree(确认门禁:feature 分支上的待确认条目须先确认)→ finishing-feature。
