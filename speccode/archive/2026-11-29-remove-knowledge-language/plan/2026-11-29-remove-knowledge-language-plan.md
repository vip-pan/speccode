# remove-knowledge-language Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 从 speccode 移除知识集能力与 `config.language`,让引擎、skill、规格、测试和本仓自用文档保持一致。

**Architecture:** 纯删除型变更。引擎侧删除 `lib/knowledge.mjs`、4 个 verb 与同名 MCP tool、语言校验函数,并把契约版本加一。prose 侧用脚本做两类确定性编辑(整段删除「知识库入口」「语言守护」,整行替换锚点段里的两处文字),保证 20 个 skill 的锚点段逐字一致。本仓知识集先存档进 hindsight 再删除。主规格的 delta 合并与空壳目录删除不在本计划内,由随后的 `/speccode:syncing` 完成。

**Tech Stack:** Node ≥ 24(纯 ESM、零第三方依赖、无构建步骤),`node --test`,git,skill Markdown。

## Global Constraints

- Node ≥ 24;纯 ESM、零第三方依赖、无构建步骤。
- 全量测试必须用 `node --test ./tests/*.test.mjs`。
- 锚点段在所有携带它的 skill 之间必须逐字一致(由 `tests/lite.test.mjs` 全量比对钉死)。
- 主规格 `speccode/spec/` 在本计划内 MUST NOT 改动(合并 delta 是 `/speccode:syncing` 的职责)。
- README / DESIGN / demo 在本计划内 MUST NOT 改动(归 `lite-engine-docs`)。
- 验证以提交树为准:删除是否生效用 `git ls-tree -r HEAD --name-only` / `git grep <pattern> HEAD -- <paths>` 检查,不看工作树。
- 删除 tracked 文件必须 stage 删除(`git rm`),只删工作树副本不算完成。
- 退役类改动收尾时全仓扫语义变体,而非仅精确串。
- 所有命令在 worktree 根目录执行;提交只带本任务涉及的路径,MUST NOT 使用 `git add -A` 或 `git add .`。
- 伴生脚本不 import lib;本计划不新增任何 verb。

---

### Task 1: 引擎——退役 config.language 校验并递增契约版本

**Files:**
- Modify: `tests/config.test.mjs`(import 行;`validateConfigShape: clean pass + warning surface` 用例)
- Delete: `tests/config.test.mjs` 中的 `validateLanguage accepts BCP-47 tags and normalizes case` 与 `validateLanguage rejects malformed values` 两个用例
- Modify: `tests/cli.test.mjs`(`write-config rejects invalid language tag without writing` 与 `write-config accepts a valid language tag as-is` 两个用例)
- Modify: `lib/config.mjs`(`validateConfigShape` 的 language 检查;`validateLanguage` 函数)
- Modify: `lib/verbs.mjs`(import 行;`write-config` 的 language 校验)
- Modify: `lib/contract.mjs`(`CONTRACT_VERSION`)

**Interfaces:**
- Consumes: `validateConfigShape(config): string[]`(既有,签名不变)
- Produces: `lib/config.mjs` 不再导出 `validateLanguage`;`CONTRACT_VERSION === 2`;`write-config` 对任何 `language` 值都原样落盘

- [x] **Step 1: 写失败测试(config)**

`tests/config.test.mjs` 第 6 行去掉 `validateLanguage`:

```js
import { configPath, loadConfig, saveConfig, backupConfig, diffFields, validateConfigShape } from '../lib/config.mjs';
```

删除 `validateLanguage accepts BCP-47 tags and normalizes case` 与 `validateLanguage rejects malformed values` 两个用例(连同它们之间和之后的空行,保持文件内用例间恰好一个空行)。

把 `validateConfigShape: clean pass + warning surface` 整个用例替换为:

```js
test('validateConfigShape: clean pass + warning surface', () => {
  assert.deepEqual(
    validateConfigShape({ version: 3, pr_tool: 'gh', worktree_dir: '.wt' }),
    []);
  assert.deepEqual(validateConfigShape(null), []);
  const w = validateConfigShape({
    version: 2, pr_tool: 'baz', worktree_dir: 5,
    host: 'zcode', worktree_prefix: 'wt-', display: {},
    hooks: { onPrOpened: 5 }, language: 7,
  }).join('\n');
  for (const needle of ['pr_tool', 'worktree_dir', 'hooks']) {
    assert.ok(w.includes(needle), `warning should mention ${needle}`);
  }
  // language 已退役:残留键即使携带不当类型也按未知键容忍(零警告语义)。
  for (const retired of ['version', 'host', 'worktree_prefix', 'display', 'language']) {
    assert.ok(!w.includes(retired), `退役键/版本不再产出警告: ${retired}`);
  }
});
```

- [x] **Step 2: 写失败测试(cli)**

`tests/cli.test.mjs` 中删除 `write-config rejects invalid language tag without writing` 与 `write-config accepts a valid language tag as-is` 两个用例,原位放入:

```js
test('write-config passes a legacy language key through untouched (field retired)', () => {
  const repo = makeRepo();
  const cfg = JSON.stringify({
    version: 3, initialized_at: '2026-09-07T00:00:00.000Z', pr_tool: 'none',
    language: 'not a tag!',
  });
  const r = spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { input: cfg, encoding: 'utf8' });
  assert.equal(r.status, 0);
  const saved = JSON.parse(readFileSync(join(repo, '.speccode', 'config.json'), 'utf8'));
  assert.equal(saved.language, 'not a tag!');
  rmSync(repo, { recursive: true, force: true });
});
```

- [x] **Step 3: 运行确认失败**

Run: `node --test tests/config.test.mjs`
Expected: FAIL,失败信息含 `退役键/版本不再产出警告: language`

Run: `node --test --test-name-pattern="legacy language key" tests/cli.test.mjs`
Expected: FAIL,`assert.equal(r.status, 0)` 处失败(现实现返回 1)

- [x] **Step 4: 写最小实现**

`lib/config.mjs`:删除 `validateConfigShape` 里的这三行。

```js
  if (config.language !== undefined && typeof config.language !== 'string') {
    warnings.push('language must be a string (BCP-47 tag)');
  }
```

`lib/config.mjs`:删除文件末尾的整个 `validateLanguage` 函数及其上方三行注释(从 `// BCP-47 language tag:` 到函数的闭合 `}`),文件以 `diffFields` 的闭合 `}` 加一个换行结束。

`lib/verbs.mjs`:import 行去掉 `validateLanguage`。

```js
import { loadConfig, saveConfig, backupConfig, validateConfigShape } from './config.mjs';
```

`lib/verbs.mjs`:删除 `write-config` handler 里的这三行。

```js
    if ('language' in cfg && validateLanguage(cfg.language) === null) {
      return { ok: false, error: `invalid language tag: ${JSON.stringify(cfg.language)}` };
    }
```

`lib/contract.mjs`:

```js
export const CONTRACT_VERSION = 2;
```

- [x] **Step 5: 运行确认通过**

Run: `node --test tests/config.test.mjs`
Expected: PASS(8 个用例)

Run: `node --test --test-name-pattern="legacy language key" tests/cli.test.mjs`
Expected: PASS(1 个用例)

Run: `node bin/speccode.mjs contract-version --cwd .`
Expected: 输出含 `"contractVersion":2`

- [x] **Step 6: 提交**

```bash
git add tests/config.test.mjs tests/cli.test.mjs lib/config.mjs lib/verbs.mjs lib/contract.mjs
git commit -m "refactor(engine): retire config.language validation, bump contract to 2"
```

### Task 2: 引擎——删除知识 verb、MCP tool 与 lib 模块

**Files:**
- Delete: `lib/knowledge.mjs`, `tests/knowledge.test.mjs`
- Modify: `lib/verbs.mjs`(`node:fs` import、`./knowledge.mjs` import、`STDIN_MODE` 两项、4 个知识 verb handler)
- Modify: `lib/mcp.mjs`(`TOOL_META` 的 4 个知识 tool)
- Modify: `tests/verbs.test.mjs`(`STDIN_MODE` 期望表;新增退役守卫)
- Modify: `tests/cli.test.mjs`(删除 21 个知识 verb 用例,新增 1 个守卫)

**Interfaces:**
- Consumes: `VERBS`、`STDIN_MODE`、`TOOL_META`(Task 1 之后的表)
- Produces: `VERBS` 与 `TOOL_META` 不再含 `read-knowledge` / `read-consumed-archives` / `write-consumed-archives` / `write-knowledge`;未知 verb 统一走 `runVerb` 的 `{ok:false, error:"unknown verb: …"}`

- [x] **Step 1: 写失败测试**

`tests/verbs.test.mjs`:把 `STDIN_MODE declares every stdin-reading verb and nothing else` 的期望对象替换为:

```js
  assert.deepEqual(STDIN_MODE, {
    'write-config': 'payload',
    'write-state': 'payload',
    'write-memory': 'payload',
    'rename-memory': 'payload',
    'run-hook': 'fragment',
  });
```

紧接该用例之后新增:

```js
test('knowledge verbs and tools are retired', () => {
  for (const v of ['read-knowledge', 'read-consumed-archives', 'write-consumed-archives', 'write-knowledge']) {
    assert.equal(VERBS[v], undefined, `${v} must no longer be a verb`);
    assert.equal(TOOL_META[v], undefined, `${v} must no longer be an MCP tool`);
    assert.equal(STDIN_MODE[v], undefined, `${v} must no longer read stdin`);
  }
});
```

`tests/cli.test.mjs`:删除从 `test('read-knowledge --index returns content and exists flag'` 起、到 `test('executing-plans.md documents the tick-task completion step'` 之前(不含)的全部用例(共 21 个),原位放入:

```js
test('knowledge verbs are unknown verbs now (exit 1, ok:false)', () => {
  const repo = makeRepo();
  for (const v of ['read-knowledge', 'write-knowledge', 'read-consumed-archives', 'write-consumed-archives']) {
    const { code, json } = runCli(repo, v, '--cwd', repo);
    assert.equal(code, 1, `${v} must be rejected`);
    assert.equal(json.ok, false);
  }
  rmSync(repo, { recursive: true, force: true });
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/verbs.test.mjs`
Expected: FAIL,失败信息含 `read-knowledge must no longer be a verb`

Run: `node --test --test-name-pattern="knowledge verbs are unknown" tests/cli.test.mjs`
Expected: FAIL,`read-knowledge must be rejected` 处失败(现实现返回 0)

- [x] **Step 3: 写最小实现**

`lib/verbs.mjs`:第 6 行改为只导入 `readFileSync`(`existsSync` 只被知识 handler 使用)。

```js
import { readFileSync } from 'node:fs';
```

`lib/verbs.mjs`:删除整行 `./knowledge.mjs` 的 import(以 `import { assertSafeRel, buildIndex, knowledgeRoot,` 开头)。

`lib/verbs.mjs`:删除 `STDIN_MODE` 里的两行。

```js
  'write-consumed-archives': 'payload',
  'write-knowledge': 'payload',
```

`lib/verbs.mjs`:删除 4 个 handler——从 `  'read-knowledge': ({ cwd, index, topic, blocks }) => {` 这一行起,到 `write-knowledge` handler 的闭合 `  },` 止(含);`write-knowledge` 之后原本还有一个空行再接收尾的 `};`,删除后保留一个空行与 `};`。

`lib/mcp.mjs`:删除 `TOOL_META` 里的 4 个条目——从 `  'read-knowledge': tool('Read the knowledge index,` 起,到 `write-knowledge` 条目的闭合 `  }, ['rel', 'payload']),` 止(含)。

删除文件:

```bash
git rm -q lib/knowledge.mjs tests/knowledge.test.mjs
```

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/verbs.test.mjs tests/mcp.test.mjs`
Expected: PASS

Run: `node --test --test-name-pattern="knowledge verbs are unknown" tests/cli.test.mjs`
Expected: PASS(1 个用例)

Run: `node bin/speccode.mjs read-knowledge --cwd .; echo "exit=$?"`
Expected: `{"ok":false,"error":"unknown verb: read-knowledge"}` 与 `exit=1`

Run: `git status --short lib/knowledge.mjs tests/knowledge.test.mjs`
Expected: 两行都以 `D ` 开头(删除已暂存)

- [x] **Step 5: 提交**

```bash
git add lib/verbs.mjs lib/mcp.mjs tests/verbs.test.mjs tests/cli.test.mjs
git commit -m "refactor(engine): remove the knowledge set verbs, MCP tools and lib module"
```

### Task 3: skill 正文——删除两个知识 skill 与两段退役章节

**Files:**
- Delete: `skills/distilling-knowledge/`(整目录), `skills/recording-knowledge/`(整目录)
- Modify: 10 个 skill 删「## 知识库入口」段——`applying`、`brainstorming`、`executing-plans`、`exploring`、`proposing`、`receiving-code-review`、`requesting-code-review`、`subagent-driven-development`、`systematic-debugging`、`writing-plans`
- Modify: 8 个 skill 删「## 语言守护」段——`applying`、`archiving`、`brainstorming`、`finishing-feature`、`finishing-worktree`、`proposing`、`syncing`、`writing-plans`
- Modify: `skills/init/SKILL.md`(description、工作语言询问步骤、组装 config 步骤、幂等流程两处)
- Modify: `skills/reset/SKILL.md`(字段询问清单)
- Keep: `skills/receiving-code-review/SKILL.md` 的锚点段(「知识库入口」段删掉后,它在 bash 围栏里仍有一个 `speccode run-hook --cwd .` 调用,不是零调用 skill)
- Modify: `tests/lite.test.mjs`(import 行;新增守卫;调用判定 `ENGINE_CALL` 扩展到围栏形态)
- Modify: `tests/cli.test.mjs`(`咨询 prose` 用例的 skill 清单;「skills 宿主中立守卫」用例的 SKILL.md 数量阈值)
- Test: `tests/lite.test.mjs`

**Interfaces:**
- Consumes: 无(纯 Markdown 编辑;锚点段在本任务内不动)
- Produces: `skills/` 下不含 `distilling-knowledge`、`recording-knowledge`;所有 skill 正文不含 Task 3 守卫模式列出的退役措辞(锚点段里的 `read-knowledge` 行留给 Task 4);锚点段在 20 个 skill 之间仍然逐字一致

- [x] **Step 1: 写失败测试**

`tests/lite.test.mjs` 第 3 行加入 `existsSync`:

```js
import { readFileSync, readdirSync, existsSync } from 'node:fs';
```

文件末尾追加:

```js
test('skills carry no retired knowledge-set or language-guard prose (semantic variants included)', () => {
  const RETIRED = /知识库|知识集|distilling-knowledge|recording-knowledge|语言守护|语言核对|工作语言|config\.language|工件语言|BCP-47/;
  for (const name of readdirSync(skillsDir).sort()) {
    const md = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    const hit = md.match(RETIRED);
    assert.equal(hit, null, `skills/${name}/SKILL.md still mentions retired content: ${hit && hit[0]}`);
  }
  for (const gone of ['distilling-knowledge', 'recording-knowledge']) {
    assert.ok(!existsSync(join(skillsDir, gone)), `skills/${gone}/ must be deleted`);
  }
});
```

`tests/cli.test.mjs`:把 `咨询 prose: 4 认知命令保留「代码智能工具」措辞,全 skills 无 code_intel_tools 字段名 / 知识库工具咨询 残留` 用例标题中的 `4 认知命令` 改为 `3 认知命令`,并把其中的 skill 清单改为:

```js
  for (const f of ['exploring', 'proposing', 'brainstorming']) {
```

同一个文件里,把「skills 宿主中立守卫:无宿主专属 token、无 speccode.mjs 调用形态」用例的这一行:

```js
  assert.ok(files.length >= 24, `expected >=24 SKILL.md, found ${files.length}`);
```

改为:

```js
  assert.ok(files.length >= 22, `expected >=22 SKILL.md, found ${files.length}`);
```

`tests/lite.test.mjs`:把文件开头的注释与 `ENGINE_CALL` 定义(以 `// 含引擎调用的判定:` 起、到 `const ENGINE_CALL = …;` 止的四行)整体替换为:

```js
// 含引擎调用的判定(/speccode: 命令名引用不计),两种形态都算:
// ① 反引号内联形态——`` `speccode <verb> …` ``,含 `` `$(speccode <verb> …) `` 命令替换
//    (如 test-driven-development 的 `$(speccode plugin-root --cwd .)/references/...` 兜底);
// ② 围栏代码块里的命令行形态——行首(可带缩进)或管道之后紧跟 `speccode <verb> --cwd`
//    (如 `echo '…' | speccode run-hook --cwd . --event …`);只认带 `--cwd` 的命令行,
//    避免把「speccode worktree」这类散文命中。
const ENGINE_CALL = /`(?:\$\()?speccode [a-z][a-z-]+|(?:^\s*|\|\s*)speccode [a-z][a-z-]+ --cwd/m;
```

第一个用例里的数量阈值保持 `>= 20` 不变。

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/lite.test.mjs`
Expected: FAIL,失败信息形如 `skills/applying/SKILL.md still mentions retired content: 语言守护`

- [x] **Step 3: 写最小实现(删 skill + 删段)**

```bash
git rm -r -q skills/distilling-knowledge skills/recording-knowledge
```

整段删除脚本:从标题行删到下一个二级标题之前;脚本先断言标题行前一行与段末行都是空行,布局不符即报错停下(不猜)。

```bash
node --input-type=module <<'EOF'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
function removeSection(file, heading) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const i = lines.indexOf(heading);
  let j = i + 1;
  while (j < lines.length && !lines[j].startsWith('## ')) j++;
  if (lines[i - 1] !== '' || lines[j - 1] !== '') throw new Error(`${file}: unexpected blank-line layout around "${heading}"`);
  writeFileSync(file, [...lines.slice(0, i), ...lines.slice(j)].join('\n'));
}
let removed = 0;
for (const name of readdirSync('skills').sort()) {
  const file = `skills/${name}/SKILL.md`;
  for (const h of ['## 知识库入口', '## 语言守护']) {
    if (!readFileSync(file, 'utf8').split('\n').includes(h)) continue;
    removeSection(file, h);
    removed += 1;
  }
}
if (removed !== 18) throw new Error(`expected 18 sections removed, got ${removed}`);
console.log(`removed ${removed} sections`);
EOF
```

Expected: 输出 `removed 18 sections`

- [x] **Step 4: 写最小实现(init 与 reset 的文字)**

`skills/init/SKILL.md` 做下面九处替换(每处在文件里都恰好出现一次;左列找到、右列改为):

```text
optional pr_tool / worktree_dir / language / hooks   →   optional pr_tool / worktree_dir / hooks
[删除整行] 以「3. **询问工作语言**(可选):」开头的那一行
4. **询问 hooks(可选)**   →   3. **询问 hooks(可选)**
5. **组装 config v3**   →   4. **组装 config v3**
`hooks` 仅在用户配置时存在;`language` 仅在用户确认登记时存在(BCP-47 tag,非法值被 write-config 拒绝)。   →   `hooks` 仅在用户配置时存在。
6. **squash 探测**   →   5. **squash 探测**
7. 打印 config 摘要   →   6. 打印 config 摘要
(含历史已删除字段,如 `trunk` / `remote` / `host`)   →   (含历史已删除字段,如 `trunk` / `remote` / `host` / `language`)
随后同全新流程第 6 步跑   →   随后同全新流程第 5 步跑
```

`skills/reset/SKILL.md` 做一处替换:

```text
- `pr_tool` / `worktree_dir` / `hooks` / `language`(若存在)。   →   - `pr_tool` / `worktree_dir` / `hooks`(若存在)。
```

- [x] **Step 5: 确认 `receiving-code-review` 保留锚点段**

它的内联引擎调用在被删的「知识库入口」段里,但 bash 围栏里仍有一个 `speccode run-hook --cwd .` 调用(触发 onCodeReviewCompleted 钩子的那段)。按 lite 规格,含引擎调用的 skill 必须携带锚点段,所以它的锚点段原样保留——Step 1 把调用判定扩展到围栏形态后,守卫会检查这一点。

Run: `grep -c "引擎可用性(lite 探测)" skills/receiving-code-review/SKILL.md`
Expected: `1`

- [x] **Step 6: 运行确认通过**

Run: `node --test tests/lite.test.mjs`
Expected: PASS(3 个用例)

Run: `node --test --test-name-pattern="咨询 prose|init.md writes|skills 宿主中立守卫" tests/cli.test.mjs`
Expected: PASS(3 个用例)

Run: `grep -rlE "^## (知识库入口|语言守护)" skills | wc -l`
Expected: `0`

- [x] **Step 7: 提交**

```bash
git add skills/ tests/lite.test.mjs tests/cli.test.mjs
git commit -m "docs(skills): remove the knowledge skills, knowledge-entry and language-guard sections"
```

### Task 4: 锚点段——20 个 skill 整段一致替换

**Files:**
- Modify: 20 个 `skills/*/SKILL.md` 的锚点段(携带 `> **引擎可用性(lite 探测)**` 的全部 skill)
- Modify: `tests/lite.test.mjs`(token 清单;Task 3 守卫的模式)
- Test: `tests/lite.test.mjs`

**Interfaces:**
- Consumes: Task 3 的守卫测试 `skills carry no retired knowledge-set or language-guard prose (semantic variants included)`
- Produces: 锚点段不含 `read-knowledge` 行与「蒸馏」措辞,且在 20 个 skill 之间逐字一致

- [x] **Step 1: 写失败测试**

`tests/lite.test.mjs`:`anchor contains probe, degrade rows, and install guidance` 用例的 token 清单里删掉 `'read-knowledge', `(清单其余项不动)。

`tests/lite.test.mjs`:Task 3 新增的守卫里,`RETIRED` 改为(加入锚点段的两个退役特征:`read-knowledge`、`speccode/knowledge`,以及末行的「蒸馏」措辞——中英文都收):

```js
  const RETIRED = /知识库|知识集|蒸馏|[Dd]istill|read-knowledge|write-knowledge|speccode\/knowledge|distilling-knowledge|recording-knowledge|语言守护|语言核对|工作语言|config\.language|工件语言|BCP-47/;
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/lite.test.mjs`
Expected: FAIL,失败信息形如 `skills/applying/SKILL.md still mentions retired content: read-knowledge`

- [x] **Step 3: 写最小实现**

```bash
node --input-type=module <<'EOF'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const OLD_ROW = '> - `read-knowledge --index` / `--topic <t>` →';
const OLD_TAIL = ' / 知识蒸馏写 → **编排与蒸馏不可用**';
const NEW_TAIL = ' → **编排不可用**';
let touched = 0;
for (const name of readdirSync('skills').sort()) {
  const file = `skills/${name}/SKILL.md`;
  const lines = readFileSync(file, 'utf8').split('\n');
  const rows = lines.filter((l) => l.startsWith(OLD_ROW)).length;
  const tails = lines.filter((l) => l.includes(OLD_TAIL)).length;
  if (rows === 0 && tails === 0) continue;
  if (rows !== 1 || tails !== 1) throw new Error(`${file}: rows=${rows} tails=${tails}`);
  writeFileSync(file, lines.filter((l) => !l.startsWith(OLD_ROW)).map((l) => l.replace(OLD_TAIL, NEW_TAIL)).join('\n'));
  touched += 1;
}
if (touched !== 20) throw new Error(`expected 20 anchored skills, touched ${touched}`);
console.log(`anchor updated in ${touched} skills`);
EOF
```

Expected: 输出 `anchor updated in 20 skills`

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/lite.test.mjs`
Expected: PASS(3 个用例)

Run: `grep -c "read-knowledge" skills/*/SKILL.md | grep -vc ':0$'`
Expected: `0`

- [x] **Step 5: 提交**

```bash
git add skills/ tests/lite.test.mjs
git commit -m "docs(skills): drop the read-knowledge row from the lite anchor"
```

### Task 5: 本仓自用文档——AGENTS.md、support skill、CHANGELOG

**Files:**
- Modify: `AGENTS.md`(lib 模块清单与数量、命令数量;测试约定新增一条)
- Modify: `support/speccode-workflow/SKILL.md`(删「## 知识集维护」段;知识集位置说明)
- Modify: `CHANGELOG.md`(`[Unreleased]` 小节新增三条)

**Interfaces:**
- Consumes: 无
- Produces: 三份文档不再把知识集与 `config.language` 描述为现行能力

- [x] **Step 1: AGENTS.md**

- `16 个经单测的纯逻辑模块(atomic / config / contract / detect / git / hooks / knowledge / mcp / memory / prtool / reconcile / sanitize / slug / state / timestamp / verbs)` 改为 `15 个经单测的纯逻辑模块(atomic / config / contract / detect / git / hooks / mcp / memory / prtool / reconcile / sanitize / slug / state / timestamp / verbs)`
- `24 个 slash 命令的 prose 指令` 改为 `22 个 slash 命令的 prose 指令`
- 「测试约定」小节末尾(以 `- CLI verb 在` 开头的那一条之后、`<!-- codemap:start -->` 之前)新增一条:

```markdown
- 测试中比对 git 解析出的路径时,先用 `realpathSync` 归一:macOS 上 `git rev-parse --show-toplevel` 会把 `/var` 解析为 `/private/var`,而 `os.tmpdir()` 不解析符号链接,两边直接相等断言必挂。
```

- [x] **Step 2: support skill**

`support/speccode-workflow/SKILL.md` 先做一处替换(恰好出现一次):

```text
- 规格主档在 `speccode/spec/`,归档在 `speccode/archive/`,知识集在 `speccode/knowledge/`。   →   - 规格主档在 `speccode/spec/`,归档在 `speccode/archive/`。
```

再整段删除「## 知识集维护」(布局与 Task 3 相同,脚本同法):

```bash
node --input-type=module <<'EOF'
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'support/speccode-workflow/SKILL.md';
const heading = '## 知识集维护';
const lines = readFileSync(file, 'utf8').split('\n');
const i = lines.indexOf(heading);
let j = i + 1;
while (j < lines.length && !lines[j].startsWith('## ')) j++;
if (lines[i - 1] !== '' || lines[j - 1] !== '') throw new Error('unexpected blank-line layout');
writeFileSync(file, [...lines.slice(0, i), ...lines.slice(j)].join('\n'));
console.log(`removed ${j - i} lines`);
EOF
```

Expected: 输出 `removed 9 lines`

- [x] **Step 3: CHANGELOG**

`CHANGELOG.md` 的 `## [Unreleased]` 标题下(与 `[0.8.0]` 小节之间)新增:

```markdown
- Removed: **BREAKING** 知识集能力——`distilling-knowledge` / `recording-knowledge` 两个 skill、`read-knowledge` / `read-consumed-archives` / `write-consumed-archives` / `write-knowledge` 四个 verb 与同名 MCP tool、`lib/knowledge.mjs` 与 `speccode/knowledge/` 知识层整体移除,认知型命令入口不再读知识集。升级路径:项目知识改由外部记忆组件维护,speccode 只保留 `speccode/spec/` 与 `speccode/archive/`。
- Removed: **BREAKING** config 的 `language` 字段——init 不再询问工作语言,产工件命令不再带「语言守护」,`write-config` 不再校验该字段。升级路径:工件语言约定写进 AGENTS.md / CLAUDE.md(优先),或在会话中直接声明,否则跟随交互语言;残留的 `language` 键按未知键容忍与忽略。
- Changed: **BREAKING** 契约版本 1 → 2(`CONTRACT_VERSION`)——知识 verb 与 MCP tool 的删除属 prose 可见的不兼容变更。
```

- [x] **Step 4: 运行确认通过**

Run: `git diff --stat -- AGENTS.md support/speccode-workflow/SKILL.md CHANGELOG.md`
Expected: 恰好这三个文件有改动

Run: `grep -nE "knowledge|知识集|distilling|recording" AGENTS.md support/speccode-workflow/SKILL.md`
Expected: 只剩 AGENTS.md 里 codemap 工具表的一行 `search_knowledge`(与本次无关)

Run: `node --test ./tests/*.test.mjs 2>&1 | tail -8`
Expected: `fail 0`

- [x] **Step 5: 提交**

```bash
git add AGENTS.md support/speccode-workflow/SKILL.md CHANGELOG.md
git commit -m "docs: align AGENTS.md, workflow skill and CHANGELOG with the knowledge/language removal"
```

### Task 6: 本仓知识迁移——存档后删除 speccode/knowledge/

**Files:**
- Delete: `speccode/knowledge/`(整目录,含 `_index.md`、`_distilled.meta.json`、`development/` 六个文件、`business/` 三个空文件)

**Interfaces:**
- Consumes: 控制器在派发本任务前已完成 hindsight 存档,并把 6 个文档 id 写进派发提示(存档必须使用 hindsight MCP 工具,子代理不执行这一步)
- Produces: 提交树里不再有 `speccode/knowledge/`

- [x] **Step 1: 核对存档凭据**

阅读派发提示里的「存档凭据」一节:其中列出的 hindsight 文档 id 必须恰好是 6 个(对应 `development/` 下的 6 个文件)。不是 6 个、或该节缺失,立即停下报告,不做 Step 2。

- [x] **Step 2: 删除目录**

```bash
git rm -r -q speccode/knowledge
```

- [x] **Step 3: 运行确认通过**

Run: `git status --short speccode/knowledge | wc -l`
Expected: `11`(十一个文件的删除均已暂存)

Run: `test ! -e speccode/knowledge && echo removed`
Expected: `removed`

- [x] **Step 4: 提交**

```bash
git commit -m "chore(speccode): remove the dogfood knowledge set"
```

- [x] **Step 5: 提交树复核**

Run: `git ls-tree -r HEAD --name-only -- speccode/knowledge | wc -l`
Expected: `0`

### Task 7: 全量验证与提交树复核

**Files:**
- 无代码改动;只读验证

**Interfaces:**
- Consumes: Task 1–6 的全部提交
- Produces: 一份验证结论(全量测试结果 + 两条 grep 的实际输出),写进任务完成注记

- [x] **Step 1: 全量测试**

Run: `node --test ./tests/*.test.mjs 2>&1 | tail -9`
Expected: `fail 0`;`tests` 合计预计 272(以实际输出为准,不符须逐条解释差异)

- [x] **Step 2: 提交树精确串复核**

Run: `GIT_OPTIONAL_LOCKS=0 git grep -nE "read-knowledge|write-knowledge|consumed-archives|knowledge\.mjs|distilling-knowledge|recording-knowledge|speccode/knowledge|知识库入口|语言守护|validateLanguage|config\.language" HEAD -- . ':!speccode/archive' ':!speccode/changes' ':!speccode/features' ':!speccode/spec' ':!CHANGELOG.md' ':!README.md' ':!README_CN.md' ':!docs' ':!tests'`
Expected: 无输出

说明:主规格 `speccode/spec/` 要到随后的 `/speccode:syncing` 合并 delta 时才更新,本任务不扫它(合并后的复核由控制器在 syncing 之后执行);`tests/` 下三个守卫文件里的退役名单是断言本身,单独核对数量:

Run: `GIT_OPTIONAL_LOCKS=0 git grep -nE "read-knowledge|write-knowledge|consumed-archives|knowledge\.mjs|distilling-knowledge|recording-knowledge|speccode/knowledge|知识库入口|语言守护|validateLanguage|config\.language" HEAD -- tests | wc -l`
Expected: `4`(`tests/cli.test.mjs` 1 行、`tests/lite.test.mjs` 2 行、`tests/verbs.test.mjs` 1 行)

- [x] **Step 3: 提交树语义变体复核**

Run: `GIT_OPTIONAL_LOCKS=0 git grep -nE "知识库|知识集|蒸馏|工件语言|工作语言|语言核对|BCP-47" HEAD -- skills lib bin tests support AGENTS.md hooks references ':!tests'`
Expected: 无输出

Run: `GIT_OPTIONAL_LOCKS=0 git grep -cE "知识库|知识集|蒸馏|工件语言|工作语言|语言核对|BCP-47" HEAD -- tests`
Expected: 恰好两行——`HEAD:tests/cli.test.mjs:5` 与 `HEAD:tests/lite.test.mjs:1`(断言「不得残留 知识库工具咨询 / 知识库工具 措辞」的禁令本身,以及守卫里的 `RETIRED` 正则;都是合法命中)

- [x] **Step 4: 记录结论**

把 Step 1–3 的实际输出写入任务完成注记;任一项不符预期即停下报告,不自行扩大改动范围。
