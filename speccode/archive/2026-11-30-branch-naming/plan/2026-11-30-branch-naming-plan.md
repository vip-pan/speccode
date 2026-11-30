# branch-naming Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 speccode 铺好编号分支命名的基础设施：规范的分支名形式、解析与校验、编号生成与唯一性，并容忍在飞的旧式分支名。

**Architecture:** 纯增量。`lib/slug.mjs` 新增命名常量、纯函数解析器 `parseBranchName`（按位置切分，不查 git）和注入随机源的编号生成函数；现有的 `validateBranch` 放宽为委托给解析器。`lib/state.mjs` 的类型枚举加上 `worktree`。两个只读 verb `parse-branch` 与 `new-branch-id` 及同名 MCP tool 把这些能力暴露给命令层。不改任何 skill 正文。

**Tech Stack:** Node ≥ 24（纯 ESM、零第三方依赖、无构建步骤），`node:test` + `node:assert/strict`，git。

## Global Constraints

- Node ≥ 24;纯 ESM、零第三方依赖、无构建步骤。
- 全量测试必须用 `node --test ./tests/*.test.mjs`。
- 纯增量:`validateSlug`、`branchToStateName`、`stateNameToBranch`、`TYPES` 原样保留;不改任何 `skills/*/SKILL.md`。
- 编号 MUST 恰为 8 个小写十六进制字符（`[0-9a-f]{8}`）；标题 MUST 匹配 `[a-z0-9]+(-[a-z0-9]+)*`。
- `lib/` 语言中立：错误信息用英文。
- `parse-branch` 与 `new-branch-id` 都是只读 verb，不写任何文件；MCP tool 与 verb 同名同形；`CONTRACT_VERSION` 不变。
- 验证以提交树为准:用 `git grep <pattern> HEAD -- <paths>` 检查,不看工作树。
- 所有命令在 worktree 根目录执行;提交只带本任务涉及的路径,MUST NOT 使用 `git add -A` 或 `git add .`。

---

### Task 1: 命名常量与解析器

**Files:**
- Modify: `lib/slug.mjs`
- Modify: `tests/slug.test.mjs`(import 行;文件末尾追加用例)
- Test: `tests/slug.test.mjs`

**Interfaces:**
- Consumes: 既有的 `TYPES`（`['feature', 'bugfix', 'refactor', 'chore']`）与 `validateSlug(slug)`
- Produces: `FEATURE_TYPES`、`SUB_TYPE`、`BRANCH_TYPES`、`BRANCH_ID_RE`、`TITLE_RE`；`parseBranchName(branch)` → `{ok, kind, ...}`，`kind` 为 `'feature'`（附 `type`、`id`、`title`、`slug`）、`'sub'`（附 `type:'worktree'`、`parentId`、`title`、`slug`）、`'legacy'`（附 `type`、`slug`），无法识别时 `{ok:false, error}`。Task 2、5 依赖这些名字与字段。

- [x] **Step 1: 写失败测试**

`tests/slug.test.mjs` 第 3–5 行的 import 改为:

```js
import {
  TYPES, validateSlug, validateBranch, branchToStateName, stateNameToBranch,
  FEATURE_TYPES, SUB_TYPE, BRANCH_TYPES, BRANCH_ID_RE, TITLE_RE, parseBranchName,
} from '../lib/slug.mjs';
```

文件末尾追加:

```js
test('numbered naming constants', () => {
  assert.deepEqual(FEATURE_TYPES, ['feature', 'bugfix', 'refactor', 'chore']);
  assert.equal(FEATURE_TYPES, TYPES);
  assert.equal(SUB_TYPE, 'worktree');
  assert.deepEqual(BRANCH_TYPES, ['feature', 'bugfix', 'refactor', 'chore', 'worktree']);
  assert.match('a1b2c3d4', BRANCH_ID_RE);
  assert.doesNotMatch('A1B2C3D4', BRANCH_ID_RE);
  assert.doesNotMatch('a1b2c3d', BRANCH_ID_RE);
  for (const good of ['pay-ment-api', 'v2', 'a1b2c3d4']) assert.match(good, TITLE_RE);
  for (const bad of ['-pay', 'pay-', 'pay--ment', 'Pay', '', 'pay_ment']) assert.doesNotMatch(bad, TITLE_RE);
});

test('parseBranchName parses a numbered feature branch', () => {
  assert.deepEqual(parseBranchName('feature/a1b2c3d4-checkout-flow'), {
    ok: true, kind: 'feature', type: 'feature', id: 'a1b2c3d4', title: 'checkout-flow', slug: 'a1b2c3d4-checkout-flow',
  });
  assert.equal(parseBranchName('bugfix/e5f6a7b8-login-crash').kind, 'feature');
});

test('parseBranchName parses a numbered sub-change branch', () => {
  assert.deepEqual(parseBranchName('worktree/a1b2c3d4-cart'), {
    ok: true, kind: 'sub', type: 'worktree', parentId: 'a1b2c3d4', title: 'cart', slug: 'a1b2c3d4-cart',
  });
});

test('parseBranchName splits id and title at the first hyphen', () => {
  const r = parseBranchName('feature/a1b2c3d4-pay-ment-api');
  assert.equal(r.id, 'a1b2c3d4');
  assert.equal(r.title, 'pay-ment-api');
});

test('parseBranchName recognises legacy names', () => {
  assert.deepEqual(parseBranchName('feature/payment-api'), { ok: true, kind: 'legacy', type: 'feature', slug: 'payment-api' });
  assert.equal(parseBranchName('chore/knowledge-distill').kind, 'legacy');
  assert.equal(parseBranchName('feature/checkout').kind, 'legacy');
  // 9 characters before the first "-": not a numbered id, so a legacy slug.
  assert.equal(parseBranchName('refactor/a1b2c3d4x-checkout').kind, 'legacy');
  // Fits the numbered shape everywhere, so it is a numbered name.
  assert.equal(parseBranchName('feature/deadbeef-pay').kind, 'feature');
});

test('parseBranchName rejects what is neither numbered nor legacy', () => {
  const bad = [
    'feature/A1B2C3D-checkout',   // uppercase id is not a legal legacy slug either
    'feature/a1b2c3d4_checkOut',   // underscore and uppercase
    'wip/a1b2c3d4-checkout',       // unknown type
    'feature/a1b2c3d4-check/out',  // two slashes
    'feature',                     // no slash
    '',                            // empty
    'worktree/a1b2c3d4',           // sub-change without a title
    'feature/a1b2c3d4-',           // numbered shape, empty title
    'feature/a1b2c3d4--x',         // numbered shape, title starts with "-"
    'feature/a1b2c3d4-Pay',        // numbered shape, uppercase title
  ];
  for (const name of bad) {
    const r = parseBranchName(name);
    assert.equal(r.ok, false, name);
    assert.equal(typeof r.error, 'string');
  }
  assert.match(parseBranchName('feature/A1B2C3D-checkout').error, /8-char lowercase hex id/);
  assert.match(parseBranchName('wip/a1b2c3d4-checkout').error, /unknown branch type/);
  assert.match(parseBranchName('feature/a1b2c3d4-check/out').error, /exactly one "\/"/);
  assert.match(parseBranchName('feature/a1b2c3d4-').error, /invalid title/);
});

test('worktree/ only accepts the numbered sub-change form', () => {
  assert.equal(parseBranchName('worktree/payment').ok, false);
  assert.match(parseBranchName('worktree/payment').error, /worktree\/<parent id>-<title>/);
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/slug.test.mjs`
Expected: FAIL,报 `SyntaxError: The requested module '../lib/slug.mjs' does not provide an export named 'BRANCH_ID_RE'`（新导出还不存在，整个文件在 import 处失败；Node 只报缺失的导出名中的一个，实测报的是 `BRANCH_ID_RE`）

- [x] **Step 3: 写最小实现**

`lib/slug.mjs`:在 `const SLUG_RE = /^[a-z0-9-]+$/;` 这一行之后加入常量:

```js
export const FEATURE_TYPES = TYPES;
export const SUB_TYPE = 'worktree';
export const BRANCH_TYPES = [...TYPES, SUB_TYPE];
export const BRANCH_ID_RE = /^[0-9a-f]{8}$/;
export const TITLE_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NUMBERED_HEAD_RE = /^[0-9a-f]{8}-/;
```

`lib/slug.mjs`:在 `validateSlug` 函数之后、`validateBranch` 函数之前加入解析器（`validateBranch` 本任务不动）:

```js
// Numbered branch names — a pure function of the name, no git. Returns
// {ok:true, kind:'feature', type, id, title, slug} for <type>/<id>-<title>,
// {ok:true, kind:'sub', type:'worktree', parentId, title, slug} for
// worktree/<parentId>-<title>, {ok:true, kind:'legacy', type, slug} for a
// pre-numbering <type>/<slug>, and {ok:false, error} for anything else.
export function parseBranchName(branch) {
  if (typeof branch !== 'string' || branch.length === 0) return { ok: false, error: 'branch name must be a non-empty string' };
  const parts = branch.split('/');
  if (parts.length !== 2) return { ok: false, error: `branch name must contain exactly one "/": ${branch}` };
  const [type, slug] = parts;
  if (!BRANCH_TYPES.includes(type)) return { ok: false, error: `unknown branch type "${type}" (allowed: ${BRANCH_TYPES.join(', ')})` };
  const cut = slug.indexOf('-');
  const id = cut === -1 ? '' : slug.slice(0, cut);
  const title = cut === -1 ? '' : slug.slice(cut + 1);
  // Anything shaped "<8 lowercase hex>-" is a numbered name; a bad title is
  // an error, never a fallback to legacy (legacy slugs may end with "-").
  if (NUMBERED_HEAD_RE.test(slug)) {
    if (!TITLE_RE.test(title)) return { ok: false, error: `invalid title "${title}" in branch name ${branch}: the title after the 8-char id must match [a-z0-9]+(-[a-z0-9]+)*` };
    return type === SUB_TYPE
      ? { ok: true, kind: 'sub', type, parentId: id, title, slug }
      : { ok: true, kind: 'feature', type, id, title, slug };
  }
  if (type === SUB_TYPE) return { ok: false, error: `sub-change branch name must be worktree/<parent id>-<title> (8-char lowercase hex id, ASCII title [a-z0-9-]): ${branch}` };
  if (validateSlug(slug)) return { ok: true, kind: 'legacy', type, slug };
  return { ok: false, error: `invalid branch name: ${branch} (numbered names are <type>/<8-char lowercase hex id>-<title>; legacy names are <type>/<slug> with slug [a-z0-9-] only)` };
}
```

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/slug.test.mjs`
Expected: PASS（13 个用例：原有 6 个加新增 7 个）

- [x] **Step 5: 提交**

```bash
git add lib/slug.mjs tests/slug.test.mjs
git commit -m "feat(engine): add numbered branch-name constants and parseBranchName"
```

### Task 2: validateBranch 放宽为三种合法形态

**Files:**
- Modify: `lib/slug.mjs`（`validateBranch` 函数体）
- Modify: `tests/slug.test.mjs`（文件末尾追加用例）
- Test: `tests/slug.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `parseBranchName(branch)`
- Produces: `validateBranch(branch)` 对 feature 编号名、`worktree/` 子变更名、旧式名都返回 `true`；`branchToStateName` / `stateNameToBranch` 对编号名同样成立（Task 4 的 state 文件名依赖这一点）

- [x] **Step 1: 写失败测试**

`tests/slug.test.mjs` 文件末尾追加:

```js
test('validateBranch accepts all three legal forms and rejects the rest', () => {
  assert.ok(validateBranch('feature/a1b2c3d4-checkout-flow'));
  assert.ok(validateBranch('worktree/a1b2c3d4-cart'));
  assert.ok(validateBranch('feature/payment'));
  assert.ok(!validateBranch('worktree/payment'));
  assert.ok(!validateBranch('feature/A1B2C3D-checkout'));
  assert.ok(!validateBranch('feature/a1b2c3d4-'));
});

test('branchToStateName and stateNameToBranch work for numbered names', () => {
  assert.equal(branchToStateName('feature/a1b2c3d4-checkout-flow'), 'feature__a1b2c3d4-checkout-flow');
  assert.equal(branchToStateName('worktree/a1b2c3d4-cart'), 'worktree__a1b2c3d4-cart');
  assert.equal(stateNameToBranch('worktree__a1b2c3d4-cart'), 'worktree/a1b2c3d4-cart');
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/slug.test.mjs`
Expected: FAIL，失败在 `assert.ok(validateBranch('worktree/a1b2c3d4-cart'))`（当前的 `validateBranch` 只认 `TYPES` 里的类型，报 "The expression evaluated to a falsy value"）；`branchToStateName` 那个用例此时已通过，属预期

- [x] **Step 3: 写最小实现**

`lib/slug.mjs`:把 `validateBranch` 整个函数替换为:

```js
export function validateBranch(branch) {
  return parseBranchName(branch).ok;
}
```

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/slug.test.mjs`
Expected: PASS（15 个用例）

- [x] **Step 5: 提交**

```bash
git add lib/slug.mjs tests/slug.test.mjs
git commit -m "feat(engine): validateBranch accepts numbered and legacy branch names"
```

### Task 3: 编号生成

**Files:**
- Modify: `lib/slug.mjs`（文件第 1 行加 import；文件末尾追加两个函数）
- Modify: `tests/slug.test.mjs`（import 行；文件末尾追加用例）
- Test: `tests/slug.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `BRANCH_ID_RE`
- Produces: `randomBranchId(randomBytes = crypto.randomBytes)` → 8 位小写十六进制字符串；`generateBranchId({ randomBytes, isTaken, maxAttempts = 20 })` → `{ok:true, id}` 或 `{ok:false, error}`。Task 5 的 `new-branch-id` 依赖 `generateBranchId`。

- [x] **Step 1: 写失败测试**

`tests/slug.test.mjs` 第 3–6 行的 import 里，在 `TITLE_RE, parseBranchName,` 之后加上 `randomBranchId, generateBranchId,`。文件末尾追加:

```js
test('randomBranchId yields 8 lowercase hex chars from 4 bytes', () => {
  assert.equal(randomBranchId(() => Buffer.from([0xa1, 0xb2, 0xc3, 0xd4])), 'a1b2c3d4');
  assert.match(randomBranchId(), BRANCH_ID_RE);
});

test('generateBranchId retries until the id is free', () => {
  const source = [Buffer.from([0, 0, 0, 0]), Buffer.from([0, 0, 0, 1]), Buffer.from([0, 0, 0, 2])];
  const r = generateBranchId({ randomBytes: () => source.shift(), isTaken: (id) => id !== '00000002' });
  assert.deepEqual(r, { ok: true, id: '00000002' });
});

test('generateBranchId gives up after 20 collisions', () => {
  let calls = 0;
  const r = generateBranchId({ randomBytes: () => { calls += 1; return Buffer.from([0, 0, 0, 7]); }, isTaken: () => true });
  assert.equal(r.ok, false);
  assert.match(r.error, /20 attempts/);
  assert.equal(calls, 20);
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/slug.test.mjs`
Expected: FAIL，报 `SyntaxError: The requested module '../lib/slug.mjs' does not provide an export named 'generateBranchId'`（实测 Node 报的是这个导出名）

- [x] **Step 3: 写最小实现**

`lib/slug.mjs` 第 1 行（现有的 `export const TYPES` 之前）加入:

```js
import { randomBytes as cryptoRandomBytes } from 'node:crypto';

```

文件末尾追加:

```js
// One fresh 8-char lowercase hex id from the injected byte source (4 bytes).
export function randomBranchId(randomBytes = cryptoRandomBytes) {
  return randomBytes(4).toString('hex');
}

// Draws ids until isTaken says the id is free; gives up after maxAttempts
// draws instead of ever returning a taken id.
export function generateBranchId({ randomBytes = cryptoRandomBytes, isTaken = () => false, maxAttempts = 20 } = {}) {
  for (let i = 0; i < maxAttempts; i += 1) {
    const id = randomBranchId(randomBytes);
    if (!isTaken(id)) return { ok: true, id };
  }
  return { ok: false, error: `no free branch id after ${maxAttempts} attempts` };
}
```

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/slug.test.mjs`
Expected: PASS（18 个用例）

- [x] **Step 5: 提交**

```bash
git add lib/slug.mjs tests/slug.test.mjs
git commit -m "feat(engine): add randomBranchId and generateBranchId"
```

### Task 4: state 类型枚举加上 worktree

**Files:**
- Modify: `lib/state.mjs:4`（import 行）、`lib/state.mjs:42-43`、`lib/state.mjs:77`（三处 `TYPES`）
- Modify: `tests/state.test.mjs`（文件末尾追加用例）
- Test: `tests/state.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `BRANCH_TYPES`；Task 2 的 `branchToStateName` 对 `worktree/…` 成立
- Produces: `validateStateShape` 与 `writeState` 的门禁接受 `type: "worktree"`

- [x] **Step 1: 写失败测试**

`tests/state.test.mjs` 文件末尾追加（文件已 import `validateStateShape`、`lintStateEntries`、`existsSync`、`join`、`rmSync`；若缺 `existsSync` 或 `join`，在对应的 `node:fs` / `node:path` import 里补上）:

```js
test('type "worktree" passes the shape lint and the write gate (sub-change branch state)', () => {
  const dir = tmp();
  const state = { branch: 'worktree/a1b2c3d4-cart', type: 'worktree', worktree: '/wt/cart',
    merge_target: 'feature/a1b2c3d4-checkout-flow', status: 'in_progress',
    created_at: '2026-11-30T00:00:00.000Z', initial_branch: 'feature/a1b2c3d4-checkout-flow' };
  assert.deepEqual(validateStateShape(state), []);
  writeState(dir, 'worktree/a1b2c3d4-cart', state);
  assert.deepEqual(readState(dir, 'worktree/a1b2c3d4-cart'), state);
  assert.ok(existsSync(join(dir, 'state', 'branches', 'worktree__a1b2c3d4-cart.json')));
  assert.deepEqual(lintStateEntries(dir), [{ branch: 'worktree/a1b2c3d4-cart', warnings: [] }]);
  rmSync(dir, { recursive: true, force: true });
});

test('types outside the enum are still rejected by the write gate', () => {
  const dir = tmp();
  assert.throws(
    () => writeState(dir, 'wip/x', { branch: 'wip/x', type: 'wip', status: 'pending', created_at: '2026-11-30T00:00:00.000Z' }),
    /invalid type: wip/,
  );
  rmSync(dir, { recursive: true, force: true });
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/state.test.mjs`
Expected: FAIL，第一个新用例在 `assert.deepEqual(validateStateShape(state), [])` 处失败，实际值为 `['invalid type: worktree (allowed: feature, bugfix, refactor, chore)']`；第二个新用例此时已通过，属预期

- [x] **Step 3: 写最小实现**

`lib/state.mjs` 第 4 行改为:

```js
import { branchToStateName, stateNameToBranch, BRANCH_TYPES } from './slug.mjs';
```

`lib/state.mjs` 里剩下的三处 `TYPES`（两处在 `validateStateShape`，一处在 `fatalStateErrors`）把标识符 `TYPES` 改成 `BRANCH_TYPES`，其余文字不动:

```js
  if (state.type !== undefined && !BRANCH_TYPES.includes(state.type)) {
    warnings.push(`invalid type: ${state.type} (allowed: ${BRANCH_TYPES.join(', ')})`);
  }
```

```js
  if (state.type !== undefined && !BRANCH_TYPES.includes(state.type)) fatal.push(`invalid type: ${state.type}`);
```

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/state.test.mjs tests/memory.test.mjs`
Expected: PASS（`tests/state.test.mjs` 里不再有对 `TYPES` 的引用；`tests/memory.test.mjs` 走 `validateBranch`，确认 Task 2 没有改变它依赖的行为）

- [x] **Step 5: 提交**

```bash
git add lib/state.mjs tests/state.test.mjs
git commit -m "feat(engine): accept type worktree in branch state"
```

### Task 5: verb 与 MCP tool

**Files:**
- Modify: `lib/verbs.mjs`（import；`speccodeDirOf` 之后加一个辅助函数；`'default-branch'` 条目之后加两个 verb）
- Modify: `lib/mcp.mjs`（`BRANCH` 的 description；`'default-branch'` 条目之后加两个 tool）
- Modify: `tests/verbs.test.mjs`（import 行；文件末尾追加用例）
- Modify: `tests/cli.test.mjs`（`a trailing flag with no value never writes (write-memory --branch)` 用例之后追加两个用例）
- Modify: `tests/mcp.test.mjs`（第 9 行 import；文件末尾追加用例）
- Test: `tests/verbs.test.mjs`, `tests/cli.test.mjs`, `tests/mcp.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `parseBranchName`；Task 3 的 `generateBranchId`；`lib/git.mjs` 的 `git(args, { cwd })`（返回 `{code, stdout, stderr}`，失败抛错）
- Produces: verb `parse-branch`（读 `flags.branch`，返回 `parseBranchName` 的结果；缺参返回 `{ok:false, error:'parse-branch requires --branch <name>'}`）；verb `new-branch-id`（读 `flags.cwd`，返回 `generateBranchId` 的结果，`isTaken` 以本地与远端跟踪分支已占用的编号为准）；导出的 `usedBranchIds(cwd)` → `Set<string>`；两个同名 MCP tool

- [x] **Step 1: 写失败测试**

`tests/verbs.test.mjs`：第 9 行改为 `import { VERBS, STDIN_MODE, runVerb, readEngineVersion, usedBranchIds } from '../lib/verbs.mjs';`；在 `import { TOOL_META, EXCLUDED_VERBS } from '../lib/mcp.mjs';` 之后加一行:

```js
import { makeRepo } from './helpers/tmprepo.mjs';
```

文件末尾追加:

```js
test('parse-branch is a pure function of its argument', () => {
  assert.deepEqual(runVerb('parse-branch', { branch: 'worktree/a1b2c3d4-cart' }), {
    ok: true, kind: 'sub', type: 'worktree', parentId: 'a1b2c3d4', title: 'cart', slug: 'a1b2c3d4-cart',
  });
  assert.equal(runVerb('parse-branch', {}).error, 'parse-branch requires --branch <name>');
  assert.equal(runVerb('parse-branch', { branch: true }).error, 'parse-branch requires --branch <name>');
  assert.equal(runVerb('parse-branch', { branch: 'wip/x' }).ok, false);
});

test('new-branch-id avoids ids taken by local and remote-tracking branches', () => {
  const repo = makeRepo();
  for (const args of [
    ['branch', 'feature/0000000a-checkout'],
    ['branch', 'worktree/0000000b-cart'],
    ['branch', 'feature/legacy-name'],
    ['update-ref', 'refs/remotes/origin/feature/0000000c-pay', 'HEAD'],
  ]) {
    const g = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
    assert.equal(g.status, 0, g.stderr);
  }
  const ids = new Set();
  for (let i = 0; i < 40; i += 1) {
    const r = runVerb('new-branch-id', { cwd: repo });
    assert.equal(r.ok, true);
    assert.match(r.id, /^[0-9a-f]{8}$/);
    ids.add(r.id);
  }
  for (const taken of ['0000000a', '0000000b', '0000000c']) assert.ok(!ids.has(taken), taken);
  rmSync(repo, { recursive: true, force: true });
});

// 审查修订补充：上面的抽样用例检验不了「避开已占用编号」(随机编号撞上 3 个值的概率约 3e-8)，
// 下面这条直接断言 usedBranchIds 的返回值，是确定性的。
test('usedBranchIds collects ids from local and remote-tracking branches in both numbered forms', () => {
  const repo = makeRepo();
  for (const args of [
    ['branch', 'feature/0000000a-checkout'],
    ['branch', 'worktree/0000000b-cart'],
    ['branch', 'feature/legacy-name'],          // legacy name: no id
    ['branch', 'feature/0000000e'],            // bare id without a title parses as legacy
    ['update-ref', 'refs/remotes/origin/feature/0000000c-pay', 'HEAD'],
    ['update-ref', 'refs/remotes/upstream/worktree/0000000d-nice', 'HEAD'],
    ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/feature/0000000c-pay'],
  ]) {
    const g = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
    assert.equal(g.status, 0, g.stderr);
  }
  assert.deepEqual(usedBranchIds(repo), new Set(['0000000a', '0000000b', '0000000c', '0000000d']));
  rmSync(repo, { recursive: true, force: true });
});

test('new-branch-id fails closed outside a git repository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'speccode-nogit-'));
  const r = runVerb('new-branch-id', { cwd: dir });
  assert.equal(r.ok, false);
  assert.equal(typeof r.error, 'string');
  rmSync(dir, { recursive: true, force: true });
});

test('parse-branch tool requires branch and new-branch-id tool takes no required argument', () => {
  assert.deepEqual(TOOL_META['parse-branch'].inputSchema.required, ['branch']);
  assert.deepEqual(TOOL_META['new-branch-id'].inputSchema.required, []);
});
```

`tests/cli.test.mjs`：找到用例 `a trailing flag with no value never writes (write-memory --branch)`，在它之后（`rmSync(repo, { recursive: true, force: true });\n});` 之后）加两个用例:

```js
test('parse-branch prints the parse result and exits 1 on an invalid or missing name', () => {
  const repo = makeRepo();
  const good = runCli(repo, 'parse-branch', '--cwd', repo, '--branch', 'feature/a1b2c3d4-checkout-flow');
  assert.equal(good.code, 0);
  assert.deepEqual(good.json, { ok: true, kind: 'feature', type: 'feature', id: 'a1b2c3d4', title: 'checkout-flow', slug: 'a1b2c3d4-checkout-flow' });
  const bad = runCli(repo, 'parse-branch', '--cwd', repo, '--branch', 'worktree/payment');
  assert.equal(bad.code, 1);
  assert.equal(bad.json.ok, false);
  const missing = runCli(repo, 'parse-branch', '--cwd', repo);
  assert.equal(missing.code, 1);
  assert.equal(missing.json.error, 'parse-branch requires --branch <name>');
  rmSync(repo, { recursive: true, force: true });
});

test('new-branch-id returns an unused 8-hex id and never a taken one', () => {
  const repo = makeRepo();
  for (const args of [
    ['branch', 'feature/0000000a-checkout'],
    ['branch', 'worktree/0000000b-cart'],
    ['update-ref', 'refs/remotes/origin/feature/0000000c-pay', 'HEAD'],
  ]) {
    const g = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
    assert.equal(g.status, 0, g.stderr);
  }
  const ids = new Set();
  for (let i = 0; i < 20; i += 1) {
    const { code, json } = runCli(repo, 'new-branch-id', '--cwd', repo);
    assert.equal(code, 0);
    assert.equal(json.ok, true);
    assert.match(json.id, /^[0-9a-f]{8}$/);
    ids.add(json.id);
  }
  for (const taken of ['0000000a', '0000000b', '0000000c']) assert.ok(!ids.has(taken), `returned a taken id: ${taken}`);
  rmSync(repo, { recursive: true, force: true });
});
```

`tests/mcp.test.mjs`：第 9 行改为 `import { VERBS, STDIN_MODE, runVerb } from '../lib/verbs.mjs';`。文件末尾追加:

```js
test('tools/call exposes parse-branch and new-branch-id with the same results as the verbs', () => {
  const repo = makeRepo();
  const s = createServer({ runVerb, engineVersion: '0.0.0-test', defaultCwd: repo });
  const parsed = s.handleMessage(req(1, 'tools/call', { name: 'parse-branch', arguments: { branch: 'worktree/a1b2c3d4-cart' } }));
  assert.equal(parsed.result.isError, false);
  assert.deepEqual(parsed.result.structuredContent, { ok: true, kind: 'sub', type: 'worktree', parentId: 'a1b2c3d4', title: 'cart', slug: 'a1b2c3d4-cart' });
  const bad = s.handleMessage(req(2, 'tools/call', { name: 'parse-branch', arguments: { branch: 'worktree/payment' } }));
  assert.equal(bad.result.isError, true);
  const id = s.handleMessage(req(3, 'tools/call', { name: 'new-branch-id', arguments: {} }));
  assert.equal(id.result.isError, false);
  assert.match(id.result.structuredContent.id, /^[0-9a-f]{8}$/);
  rmSync(repo, { recursive: true, force: true });
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/verbs.test.mjs`
Expected: FAIL，`parse-branch is a pure function of its argument` 用例在 `deepEqual` 处失败，实际值为 `{ ok: false, error: 'unknown verb: parse-branch' }`。(修订后的测试文件第 9 行 import 了 `usedBranchIds`，所以 RED 阶段整份文件在模块链接期就失败:`SyntaxError: The requested module '../lib/verbs.mjs' does not provide an export named 'usedBranchIds'`，输出 `tests 1 / pass 0 / fail 1`；前面那句「在 `deepEqual` 处失败」是不带该 import 时的失败形态，两种都算预期 RED。)

Run: `node --test --test-name-pattern="parse-branch prints|new-branch-id returns" tests/cli.test.mjs`
Expected: FAIL，2 个用例都在退出码断言处失败（实际退出码 1，`unknown verb`）

Run: `node --test --test-name-pattern="exposes parse-branch and new-branch-id" tests/mcp.test.mjs`
Expected: FAIL，报 `TypeError: Cannot read properties of undefined (reading 'isError')`（未知 tool 走 JSON-RPC 错误响应、没有 `result`，所以用例在读 `result.isError` 时抛错；服务端返回的错误是 `-32602 unknown tool: parse-branch`）

- [x] **Step 3: 写最小实现**

`lib/verbs.mjs`：在 `import { git } from './git.mjs';` 之后加一行:

```js
import { parseBranchName, generateBranchId } from './slug.mjs';
```

在 `speccodeDirOf` 函数之后加入辅助函数:

```js
// Ids already taken by numbered branches, local and remote-tracking alike
// (refs/remotes/origin/feature/<id>-<title> is listed as origin/feature/...).
export function usedBranchIds(cwd) {
  const out = git(['for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes'], { cwd }).stdout;
  const ids = new Set();
  for (const name of out.split('\n')) {
    const m = name.match(/(?:^|\/)((?:feature|bugfix|refactor|chore|worktree)\/[^/]+)$/);
    if (!m) continue;
    const parsed = parseBranchName(m[1]);
    if (parsed.ok && (parsed.kind === 'feature' || parsed.kind === 'sub')) {
      ids.add(parsed.kind === 'feature' ? parsed.id : parsed.parentId);
    }
  }
  return ids;
}
```

在 `VERBS` 表里 `'default-branch'` 条目的闭合 `}),` 之后加入两个 verb:

```js
  'parse-branch': ({ branch }) => {
    if (!branch || branch === true) return { ok: false, error: 'parse-branch requires --branch <name>' };
    return parseBranchName(branch);
  },

  'new-branch-id': ({ cwd }) => {
    const taken = usedBranchIds(cwd);
    return generateBranchId({ isTaken: (id) => taken.has(id) });
  },
```

`lib/mcp.mjs`：把 `BRANCH` 常量的 `description` 改为:

```js
const BRANCH = { type: 'string', description: 'Branch key: <type>/<8-char id>-<title> (type: feature|bugfix|refactor|chore), worktree/<parentId>-<title>, or a legacy <type>/<slug>.' };
```

在 `TOOL_META` 里 `'default-branch'` 条目（单行，以 `returns {branch, source}.'),` 结尾）之后加入两个 tool:

```js
  'parse-branch': tool('Parse a branch name into kind feature / sub / legacy. Numbered forms: <type>/<8-char id>-<title> and worktree/<parentId>-<title>; a legacy <type>/<slug> is still accepted. Pure function, no git.', {
    branch: BRANCH,
  }, ['branch']),
  'new-branch-id': tool('Generate a fresh 8-char lowercase hex branch id that no existing local or remote-tracking numbered branch uses.'),
```

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/verbs.test.mjs tests/mcp.test.mjs`
Expected: PASS（`tests/verbs.test.mjs` 共 18 个用例：原有 13 个加新增 5 个，含既有的「`TOOL_META` 与 `VERBS` 一一对应」和「tools/list 映射 verb 表」两个守卫）

Run: `node --test --test-name-pattern="parse-branch prints|new-branch-id returns" tests/cli.test.mjs`
Expected: PASS（2 个用例）

- [x] **Step 5: 提交**

```bash
git add lib/verbs.mjs lib/mcp.mjs tests/verbs.test.mjs tests/cli.test.mjs tests/mcp.test.mjs
git commit -m "feat(engine): add parse-branch and new-branch-id verbs and MCP tools"
```

### Task 6: 文档与收尾验证

**Files:**
- Modify: `AGENTS.md`（「命名规则」那一行）
- Modify: `CHANGELOG.md`（`[Unreleased]` 小节末尾加一条）
- Test: 无新增用例；跑全量

**Interfaces:**
- Consumes: Task 1–5 的全部产出
- Produces: 开发文档与变更日志反映新命名；一份验证结论（全量测试结果 + 三条复核命令的实际输出），写进任务完成注记

- [x] **Step 1: AGENTS.md**

把以 `- **命名规则**:功能分支 \`<type>/<slug>\`` 开头的整行（恰好一行）替换为:

```markdown
- **命名规则**:speccode 管理的分支用编号命名——feature 分支 `<type>/<8 位编号>-<标题>`(`type ∈ {feature,bugfix,refactor,chore}`),子变更分支 `worktree/<父编号>-<标题>`;编号是 8 位小写十六进制,标题只含 `[a-z0-9-]`;父子关系只由分支名里的编号表达。不带编号的 `<type>/<slug>` 是过渡期的旧式命名,解析为 `kind:"legacy"` 并继续被接受,直到在飞的旧分支收尾。state 文件名用 `<type>__<slug>.json`(双下划线分隔;slug = 分支名 `/` 之后的部分)。解析与生成在 `slug.mjs`(`parseBranchName` / `generateBranchId`),经只读 verb `parse-branch` 与 `new-branch-id`(及同名 MCP tool)暴露;创建与收尾命令接线到新命名是后续子变更的事,在此之前二者仍创建旧式名字。
```

- [x] **Step 2: CHANGELOG**

`CHANGELOG.md` 里以 `- Changed: **BREAKING** 契约版本 1 → 2` 开头的那一条之后加一行（与上一条之间不空行）:

```markdown
- Added: 编号分支命名——feature 分支 `<type>/<8 位编号>-<标题>`、子变更分支 `worktree/<父编号>-<标题>`(编号为小写十六进制,标题仅 ASCII);新增只读 verb 与同名 MCP tool `parse-branch`(解析 feature / sub / legacy 三种形态)与 `new-branch-id`(生成不与现有本地、远端分支撞号的编号)。不带编号的旧式 `<type>/<slug>` 分支名继续被识别并接受(非破坏性);state 类型枚举增加 `worktree`。创建与收尾命令接线到新命名随后续变更落地。
```

- [x] **Step 3: 运行确认通过**

Run: `node --test ./tests/*.test.mjs 2>&1 | tail -9`
Expected: `fail 0`;`tests` 合计预计 297（以实际输出为准,不符须逐条解释差异）

- [x] **Step 4: 提交**

```bash
git add AGENTS.md CHANGELOG.md
git commit -m "docs: describe numbered branch naming in AGENTS.md and CHANGELOG"
```

- [x] **Step 5: 提交树复核**

Run: `GIT_OPTIONAL_LOCKS=0 git grep -nw "TYPES" HEAD -- lib bin`
Expected: 只命中 `lib/slug.mjs` 里的三行（`export const TYPES`、`export const FEATURE_TYPES = TYPES;`、`export const BRANCH_TYPES = [...TYPES, SUB_TYPE];`），`lib/state.mjs` 不出现

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only d168f15..HEAD -- skills`
Expected: 无输出（本子变更不改 skill 正文）

Run: `node bin/speccode.mjs contract-version --cwd .`
Expected: 输出含 `"contractVersion":2`

把 Step 3–5 的实际输出写入任务完成注记;任一项不符预期即停下报告,不自行扩大改动范围。

## 终审修复波(计划完成之后)

终审(`d168f15..1124a37`)结论为 With fixes:实现与三份 delta 一致,但有三条规则没有被测试确定性钉住(55 个变异体里 15 个存活)。计划正文保持完成时的原样(各步的用例数与全量预期 294 → 297 是当时的数),本节记录计划之外落地的改动;全量用例数最终为 **302**。

- **I1 `new-branch-id` 的查重接线**(3a42b76):verb 体抽成可注入的 `newBranchId(cwd, { randomBytes, listTaken })`,verb 只做转发——Task 5 Step 3 里 `'new-branch-id'` 的内联写法已被取代。`tests/verbs.test.mjs` 新增确定性用例:注入的随机源先给出已占用编号再给出新编号时返回新编号;连续 20 次撞号返回 `{ok:false, error}`,error 含 `20 attempts`(补上了 delta 场景「随机源退化」的 verb 层后半句)。
- **I2 `usedBranchIds` 的正则**(ae9eda2):改为由 `BRANCH_TYPES` 构造的模块级 `NUMBERED_REF_RE`,不再手写类型清单。Task 5 的 `usedBranchIds` 用例补了 `bugfix` / `refactor` / `chore` 三种本地分支,期望集合共 7 个编号。
- **I3 与延后项 (a)(b)(c)(e)、M5、M6、M8**(9929052):`tests/slug.test.mjs` +4 段——非字符串与空入参的守卫;编号头 + 非法标题(尾连字符、双连字符、下划线、空格、非 ASCII)报错且带字符集提示,不退回旧式;编号必须是 8 位**小写**十六进制且位于 slug 开头(大写编号报错;裸 8 位十六进制 slug 与 `<8hex>-` 不在开头的名字按旧式解析),类型报错列出全部五种类型;`generateBranchId()` 全默认路径。`tests/verbs.test.mjs` 补 `--branch ''` 走缺参文案的断言。`tests/state.test.mjs` 补编号 feature 分支的 state 文件。`tests/cli.test.mjs` 的 `new-branch-id` 用例改名为 `new-branch-id returns a well-formed id via the CLI` 并降到 2 次抽样(Task 5 Step 1 里的旧用例名已不存在)。
- **M7 文案**(794b942):Task 6 Step 1 / Step 2 的两行按终审意见收紧——标题模式写全为 `[a-z0-9]+(-[a-z0-9]+)*`、补「子变更分支 state 的 `type` 为 `worktree`」、「二者」改为明确的创建命令、CHANGELOG 写明「8 位小写十六进制 + `-`」开头且标题不合法的旧式名字现在报错这一例外、「远端分支」改为「远端跟踪分支」。以上述提交里的文本为准。
- **裁定延后**:(d) 注入随机源的产出校验——默认源恒为 8 位小写十六进制,注入只为测试,没有生产路径,属过度设计;(g) `lib/memory.mjs` 第 16、24 行注释仍说校验只认 `<type>/<slug>`——纯注释,随 remove-state-memory 重做。
