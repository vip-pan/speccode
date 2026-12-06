# mcp-frontend Delta

## MODIFIED Requirements

### Requirement: 双前端共享 verb 表

verb 表与仓库根定位(`repoRoot`/`speccodeDirOf`)SHALL 实现于 `lib/verbs.mjs`(导出 `VERBS`、`STDIN_MODE` 与 `runVerb(verb, flags)`),`bin/speccode.mjs` 与 `bin/speccode-mcp.mjs` MUST 均从该模块取 handler,MUST NOT 各自维护 verb 实现。`runVerb` 对未知 verb MUST 返回 `{ok:false, error}`——非字符串的 verb 一律按未知 verb 处理:文案里的名字,字符串原样,对象与数组取 JSON 形式并在序列化抛错时用固定措辞兜底,其余类型取 `String()`、它抛错时同样用固定措辞兜底(与 `lib/mcp.mjs` 的 `callTool` 同一口径);MUST NOT 抛错,MUST NOT 把能强转成合法名字的值(如元素为 verb 名的数组)分派给 handler。对 handler 抛错 MUST 捕获为 `{ok:false, error}`。写 verb 的 payload MUST 由前端注入为 `flags.payload`(CLI:`--json-stdin` 在场时读 stdin 解析;MCP:tool 参数 `payload`),handler MUST NOT 直接读 stdin;哪些 verb 读 stdin 及读法(`payload` / `fragment`)MUST 由 `STDIN_MODE` 声明,CLI 壳 MUST NOT 按 verb 名硬编码。CLI 前端的既有契约(`--json-stdin` 必需、缺失时的错误文本与非零退出、未知 verb 处理、`parseArgs` 导出、仅作为进程入口时才运行 `main` 的守卫)MUST 保持不变;两前端的入口守卫 MUST 以 realpath 比对实现(`realpathSync(process.argv[1])` 等于自身模块路径),使经 npm bin 符号链接(文件名无 `.mjs` 后缀)调用时同样执行。

#### Scenario: CLI 回归不变
- **WHEN** 对下沉后的引擎运行既有 `tests/cli.test.mjs` 全部用例
- **THEN** 全部通过,用例文本零修改

#### Scenario: handler 不读 stdin
- **WHEN** 检查 `lib/verbs.mjs` 源码
- **THEN** 不存在对 fd 0 的读取(`readFileSync(0` 或等效),stdin 读取仅出现于 `bin/speccode.mjs`

#### Scenario: 符号链接调用执行入口
- **WHEN** 对 `bin/speccode.mjs` 建名为 `speccode` 的符号链接并执行 `node <link> contract-version`;对 `bin/speccode-mcp.mjs` 建名为 `speccode-mcp` 的符号链接并经 stdio 发送 `ping`
- **THEN** 前者输出 `contractVersion` JSON 且 exit 0,后者回应 `{jsonrpc:"2.0", id, result:{}}`

#### Scenario: 非字符串 verb 按未知 verb 处理
- **WHEN** 以非字符串调用 `runVerb`——数字、`null`、`undefined`、布尔、BigInt、Symbol、无原型对象、`toString` 会抛错的对象、`toString` 不可调用的对象、循环引用的对象、元素为合法 verb 名的数组、`toString` 返回合法 verb 名的对象、自身 `toString` 抛错的函数、已撤销的可调用 Proxy
- **THEN** 每一种都返回 `{ok:false, error}`,`error` 以 `unknown verb: ` 开头且不含抛出的异常;没有任何一种输入被分派给 handler
