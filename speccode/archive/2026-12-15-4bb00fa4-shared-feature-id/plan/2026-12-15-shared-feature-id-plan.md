# Shared Feature-ID Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 支持同一需求跨多个仓库开发时显式复用同一个 8 位小写十六进制 `feature-id`（含引擎 `new-branch-id` 与 Codex 适配器 `create-feature`），并在清单模板、子变更创建与终局 PR 环节提供轻量无状态的多仓协同支持。

**Architecture:** 引擎侧复用既有只读 verb `new-branch-id` 增加可选 `--id`（CLI）/ `id`（MCP），保持向后兼容与 `CONTRACT_VERSION = 4`；Codex 适配器在 `.codex-plugin/lifecycle.mjs` 内部独立实现 `create-feature <type> <slug> [id]` 的格式与同前缀占用校验（不调用引擎编号服务）；命令层通过清单「关联仓库」、依赖列 `<repo>:<sub-slug>` 跨仓提醒与 PR 正文 `Feature-ID` 完成无注册表的多仓闭环。

**Tech Stack:** Node.js ≥ 24 (纯 ESM，仅 `node:` 内置模块，零第三方依赖)，`node:test` + `node:assert/strict`。

## Global Constraints

- Node ≥ 24，零第三方依赖，纯 ESM（`*.mjs`），无 lint / build 步骤；全量测试必须用 `node --test ./tests/*.test.mjs`（不可用裸 `node --test tests/`）。
- `CONTRACT_VERSION` 保持为 `4`（`lib/contract.mjs`：新增可选参数属向后兼容增量，不递增）；引擎终集保持 11 个 verb / 10 个 MCP tool，命令清单保持 23 个。
- 确定性校验逻辑必须下沉到 `lib/` 或 `.codex-plugin/`，绝不写进 skill markdown；显式传入非法或已占用的 `id` 时必须 fail-closed 返回错误，绝不静默回退到随机生成。
- Codex 适配器 MUST NOT 调用 speccode 引擎的编号服务；生成后的 Codex `creating-feature` skill 文本 MUST NOT 含 `numbered`、`<编号>`、`8 位编号`、`new-branch-id`（由 `tests/codex-staging.test.mjs` 守卫）；`finishing-feature` 产物中匹配 `(?:gh pr|glab mr) (?:list|view|create)` 的反引号调用数 MUST 保持 6 处。
- `skills/creating-feature/feature-template.md` MUST 保持五个 `##` 二级标题顺序（`概要`、`约定`、`子变更状态表`、`留给 proposing 的细节`、`变更记录`）与 5 列表头（`| 子变更 | 分支 | 依赖 | 状态 | 说明 |`）。
- 共享 skill 修改 MUST 保留 `.codex-plugin/skill-overlays.mjs` 依赖的全部精确锚点（如 `## 决定类型、标题与分支名`、`首次运行:**先向用户呈现第 5–7 项的三项菜单**`、步骤 3 原文）及 `tests/cli.test.mjs` 既有守卫字串。
- 门面文档（`docs/DESIGN.md` / `docs/DESIGN_CN.md`、`README.md` / `README_CN.md`）中英两版 MUST 保持逐行对齐（所有 `##`/`###` 标题行号一致、总行数相等），不得硬编码版本号或测试数量。
- 测试中起 `git` 子进程时遵守 `tests/git-env.test.mjs` 规则（受覆文件里显式传 `env: GIT_ENV`）。
- 本计划不直接修改 `speccode/spec/` 主规格（主规格在 code review 之后经 `/speccode:syncing` 同步）。

---

### Task 1: 引擎 `new-branch-id` 支持可选显式 `--id`（CLI + MCP）

**Files:**
- Modify: `lib/slug.mjs:9-16`
- Modify: `lib/verbs.mjs:10,64-71,113`
- Modify: `lib/mcp.mjs:35`
- Test: `tests/verbs.test.mjs:210-234`
- Test: `tests/cli.test.mjs:290-315`
- Test: `tests/mcp.test.mjs:180-220`

**Interfaces:**
- Consumes: `BRANCH_ID_RE` (`lib/slug.mjs:9`), `usedBranchIds(cwd)` (`lib/verbs.mjs:50`), `generateBranchId(opts)` (`lib/slug.mjs:51`).
- Produces:
  - `validateBranchId(id: unknown): boolean` exported from `lib/slug.mjs`
  - `newBranchId(cwd: string, opts?: { id?: unknown, randomBytes?: Function, listTaken?: Function }): { ok: true, id: string } | { ok: false, error: string }` in `lib/verbs.mjs`
  - `VERBS['new-branch-id']({ cwd, id })` accepting optional `--id` (CLI) / `id` (MCP)
  - `TOOL_META['new-branch-id'].inputSchema.properties.id` (`type: 'string'`, optional, `required: []`)

- [x] **Step 1: 写失败测试（`tests/verbs.test.mjs`、`tests/cli.test.mjs`、`tests/mcp.test.mjs`）**

在 `tests/verbs.test.mjs` 末尾追加以下测试用例：

```js
test('new-branch-id accepts an unused explicit 8-char lowercase hex id and rejects taken or invalid ids', () => {
  const repo = makeRepo();
  for (const args of [
    ['branch', 'feature/a1b2c3d4-checkout'],
    ['update-ref', 'refs/remotes/origin/worktree/e5f6a7b8-cart', 'HEAD'],
  ]) {
    const g = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
    assert.equal(g.status, 0, g.stderr);
  }
  assert.deepEqual(runVerb('new-branch-id', { cwd: repo, id: '1234abcd' }), { ok: true, id: '1234abcd' });
  for (const taken of ['a1b2c3d4', 'e5f6a7b8']) {
    const r = runVerb('new-branch-id', { cwd: repo, id: taken });
    assert.equal(r.ok, false, taken);
    assert.match(r.error, /already in use/i);
  }
  for (const bad of ['', true, null, 12345678, 'A1B2C3D4', '1234abc', '1234abcde', '1234abcg', '1234abcd\n']) {
    const r = runVerb('new-branch-id', { cwd: repo, id: bad });
    assert.equal(r.ok, false, String(bad));
    assert.match(r.error, /8-char lowercase hex/i);
  }
  rmSync(repo, { recursive: true, force: true });
});

test('new-branch-id tool schema declares optional id property while keeping required empty', () => {
  assert.deepEqual(TOOL_META['new-branch-id'].inputSchema.required, []);
  assert.equal(TOOL_META['new-branch-id'].inputSchema.properties.id?.type, 'string');
});
```

在 `tests/cli.test.mjs` 的 `new-branch-id` 测试后追加 CLI 端到端用例（遵守 `GIT_ENV` 规则）：

```js
test('new-branch-id CLI supports --id validation and fails closed on collision or missing value', () => {
  const repo = makeRepo();
  try {
    const b = spawnSync('git', ['branch', 'feature/a1b2c3d4-checkout'], { cwd: repo, encoding: 'utf8', env: GIT_ENV });
    assert.equal(b.status, 0, b.stderr);
    const ok = runCli(repo, 'new-branch-id', '--cwd', repo, '--id', 'feedbeef');
    assert.equal(ok.code, 0);
    assert.deepEqual(ok.json, { ok: true, id: 'feedbeef' });
    const clash = runCli(repo, 'new-branch-id', '--cwd', repo, '--id', 'a1b2c3d4');
    assert.equal(clash.code, 1);
    assert.equal(clash.json.ok, false);
    assert.match(clash.json.error, /already in use/i);
    for (const argv of [['--id'], ['--id='], ['--id', 'A1B2C3D4']]) {
      const bad = runCli(repo, 'new-branch-id', '--cwd', repo, ...argv);
      assert.equal(bad.code, 1);
      assert.equal(bad.json.ok, false);
      assert.match(bad.json.error, /8-char lowercase hex/i);
    }
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
```

在 `tests/mcp.test.mjs` 追加 MCP `tools/call new-branch-id` 显式 `id` 成功与 `isError` 映射用例：

```js
test('tools/call new-branch-id validates explicit id and maps invalid or taken id to isError', () => {
  const repo = makeRepo();
  try {
    const g = spawnSync('git', ['branch', 'feature/a1b2c3d4-checkout'], { cwd: repo, encoding: 'utf8' });
    assert.equal(g.status, 0, g.stderr);
    const s = createServer({ runVerb, engineVersion: '0.0.0-test', defaultCwd: repo });
    const ok = s.handleMessage(req(10, 'tools/call', { name: 'new-branch-id', arguments: { cwd: repo, id: 'deadbeef' } }));
    assert.equal(ok.result.isError, false);
    assert.deepEqual(ok.result.structuredContent, { ok: true, id: 'deadbeef' });
    const clash = s.handleMessage(req(11, 'tools/call', { name: 'new-branch-id', arguments: { cwd: repo, id: 'a1b2c3d4' } }));
    assert.equal(clash.result.isError, true);
    assert.equal(clash.result.structuredContent.ok, false);
    const bad = s.handleMessage(req(12, 'tools/call', { name: 'new-branch-id', arguments: { cwd: repo, id: 'BAD' } }));
    assert.equal(bad.result.isError, true);
    assert.equal(bad.result.structuredContent.ok, false);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/verbs.test.mjs tests/cli.test.mjs tests/mcp.test.mjs`
Expected: FAIL on the 4 new test cases (explicit `id` is currently ignored and returns a random id; `TOOL_META['new-branch-id'].inputSchema.properties.id` is `undefined`).

- [x] **Step 3: 写最小实现（`lib/slug.mjs`、`lib/verbs.mjs`、`lib/mcp.mjs`）**

1. 在 `lib/slug.mjs` 的 `validateSlug` 之后导出 `validateBranchId`：

```js
export function validateBranchId(id) {
  return typeof id === 'string' && BRANCH_ID_RE.test(id);
}
```

2. 在 `lib/verbs.mjs` 引入 `validateBranchId`，更新 `newBranchId` 与 `VERBS['new-branch-id']`：

```js
import { parseBranchName, generateBranchId, validateBranchId, BRANCH_TYPES } from './slug.mjs';

export function newBranchId(cwd, { id, randomBytes, listTaken = usedBranchIds } = {}) {
  if (id !== undefined) {
    if (!validateBranchId(id)) {
      return { ok: false, error: 'invalid branch id: expected an 8-char lowercase hex string ([0-9a-f]{8})' };
    }
    const taken = listTaken(cwd);
    if (taken.has(id)) {
      return { ok: false, error: `branch id already in use in this repository: ${id}` };
    }
    return { ok: true, id };
  }
  const taken = listTaken(cwd);
  return generateBranchId({ randomBytes, isTaken: (candidate) => taken.has(candidate) });
}
```

并在 `VERBS` 中更新：

```js
  'new-branch-id': ({ cwd, id }) => newBranchId(cwd, { id }),
```

3. 在 `lib/mcp.mjs` 更新 `TOOL_META['new-branch-id']`（保持 `required: []`）：

```js
  'new-branch-id': tool('Generate a fresh 8-char lowercase hex branch id that no existing local or remote-tracking numbered branch uses, or validate an explicit id for multi-repository reuse.', {
    id: { type: 'string', description: 'Optional 8-char lowercase hex branch id ([0-9a-f]{8}) to reuse across repositories; rejected if invalid or already used in this repository.' },
  }),
```

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/verbs.test.mjs tests/cli.test.mjs tests/mcp.test.mjs tests/git-env.test.mjs`
Expected: PASS（全部用例绿，无 `git-env` 告警）。

- [x] **Step 5: 提交**

```bash
git add lib/slug.mjs lib/verbs.mjs lib/mcp.mjs tests/verbs.test.mjs tests/cli.test.mjs tests/mcp.test.mjs
git commit -m "feat(engine): allow explicit --id reuse in new-branch-id"
```

---

### Task 2: Codex 适配器 `create-feature <type> <slug> [id]` 与 Overlay 同步

**Files:**
- Modify: `.codex-plugin/lifecycle.mjs:238-271,502-520`
- Modify: `.codex-plugin/skill-overlays.mjs:39-79`
- Modify: `references/host-mapping/codex.md:21-24`
- Test: `tests/codex-lifecycle.test.mjs:530-560`
- Test: `tests/codex-staging.test.mjs:85-95`

**Interfaces:**
- Consumes: `branchIdOf(branch, branchPrefix)`, `buildBranchName`, `checkBranch`, `newBranchId` (`.codex-plugin/worktree.mjs`).
- Produces:
  - `node "$LIFECYCLE" create-feature "<type>" "<slug>" ["<id>"]` returning `{ ok: true, worktree, manifestPath, branchId }`
  - `demandIdFree(repo, branchPrefix, id)` internal check against local `refs/heads/` and remote-tracking `refs/remotes/` branches under `branchPrefix`
  - Updated `createFeature` & `createChild` overlays in `.codex-plugin/skill-overlays.mjs` (compliant with `tests/codex-staging.test.mjs` banned-word guards)

- [x] **Step 1: 写失败测试（`tests/codex-lifecycle.test.mjs`、`tests/codex-staging.test.mjs`）**

在 `tests/codex-lifecycle.test.mjs` 末尾追加以下测试用例：

```js
test('create-feature accepts an explicit 8-hex id, inherits it in children, and rejects invalid, taken, or same-shape ids', (t) => {
  const main = repo(t);
  const prefix = 'team/codex.+/';
  const { call, reject } = fixture(t);
  const shared = 'a1b2c3d4';
  const created = call(main, 'create-feature', 'feature', 'order-api', shared);
  assert.equal(created.branchId, shared);
  assert.equal(created.worktree.branch, prefix + shared + '-order-api-feature');
  const manifest = join(created.worktree.path, created.manifestPath);
  mkdirSync(dirname(manifest), { recursive: true });
  writeFileSync(manifest, checklist('# ' + created.worktree.branch, ['| schema | — | — | planned | db schema |']));
  git(created.worktree.path, 'add', '--', created.manifestPath);
  git(created.worktree.path, 'commit', '-m', 'docs: checklist', '--', created.manifestPath);
  const { worktree: child } = call(created.worktree.path, 'create-child', 'schema');
  assert.equal(child.branch, prefix + shared + '-schema-dev');
  assert.match(reject(main, 'create-feature', 'feature', 'other-api', shared).error, /branch id already in use/i);
  const remoteRef = 'refs/remotes/origin/' + prefix + 'cafebabe-remote-feature';
  git(main, 'update-ref', remoteRef, tip(main));
  assert.match(reject(main, 'create-feature', 'feature', 'another-api', 'cafebabe').error, /branch id already in use/i);
  assert.match(reject(main, 'create-feature', 'feature', 'order-api', 'deadbeef').error, /same-shape/);
  for (const bad of ['', 'A1B2C3D4', 'a1b2c3d', 'a1b2c3d45', 'a1b2c3dg']) {
    assert.match(reject(main, 'create-feature', 'feature', 'fresh-api', bad).error, /invalid branch id/i);
  }
  assert.match(reject(main, 'create-feature', 'feature', 'fresh-api', 'deadbeef', 'extra').error, /invalid Codex lifecycle command or arguments/);
});
```

在 `tests/codex-staging.test.mjs` 的 `assert.doesNotMatch(skillText('creating-feature'), ...)` 后追加 overlay 守卫断言：

```js
  assert.match(skillText('creating-feature'), /create-feature "<type>" "<slug>"\s+\["<id>"\]|create-feature "<type>" "<slug>" "<id>"/);
  assert.match(skillText('creating-feature'), /Feature-ID/);
  assert.match(skillText('creating-worktree'), /跨仓依赖/);
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/codex-lifecycle.test.mjs tests/codex-staging.test.mjs`
Expected: FAIL (`create-feature` currently rejects 3 arguments with `invalid Codex lifecycle command or arguments`; `creating-feature` / `creating-worktree` overlays lack the new guidance).

- [x] **Step 3: 写最小实现（`.codex-plugin/lifecycle.mjs`、`.codex-plugin/skill-overlays.mjs`、`references/host-mapping/codex.md`）**

1. 在 `.codex-plugin/lifecycle.mjs`：
   - 在常量区定义 `const BRANCH_ID = /^[0-9a-f]{8}$(?![\s\S])/;`
   - 新增 `demandIdFree(repo, branchPrefix, id)`：

```js
function demandIdFree(repo, branchPrefix, id) {
  const names = git(repo.repoRoot, ['for-each-ref', '--format=%(refname:short)', 'refs/heads/']).stdout.split('\n')
    .concat(git(repo.repoRoot, ['for-each-ref', '--format=%(refname:strip=3)', 'refs/remotes/']).stdout.split('\n'));
  const clash = names.find((name) => branchIdOf(name, branchPrefix) === id);
  demand(!clash, 'branch id already in use in this repository: ' + id + ' (' + clash + ')');
}
```

   - 更新 `create(repo, kind, slug, type, base, parent, explicitId)`：

```js
async function create(repo, kind, slug, type, base, parent, explicitId) {
  demand(typeof slug === 'string' && SLUG.test(slug), 'invalid worktree slug');
  if (explicitId !== undefined) {
    demand(kind === 'feature', 'explicit branch id is only supported for feature creation');
    demand(typeof explicitId === 'string' && BRANCH_ID.test(explicitId), 'invalid branch id: expected 8-char lowercase hex ([0-9a-f]{8})');
  }
  const settings = await readCodexSettings();
  const names = resolveWorktreeNames({ ...settings, slug, type, id: explicitId ?? newBranchId() });
  demandShapeFree(repo, names.branchPrefix, kind === 'test' ? TEST_SLUG : slug + '-' + type);
  const inherited = parent ? branchIdOf(parent.branch, names.branchPrefix) : null;
  const fixedId = explicitId ?? inherited;
  if (explicitId !== undefined) demandIdFree(repo, names.branchPrefix, explicitId);
  let branch;
  let chosenId;
  for (let attempt = 0; ; attempt++) {
    const id = fixedId ?? newBranchId();
    branch = kind === 'test' ? names.branchPrefix + id + '-' + TEST_SLUG : buildBranchName(names.branchPrefix, id, slug, type);
    try {
      checkBranch(branch);
      branchFree(repo.repoRoot, branch);
      chosenId = id;
      break;
    } catch (error) {
      if (fixedId != null || attempt >= 4) throw error;
    }
  }
```

   （在 `create()` 返回 `worktree` 的同时可在 `create-feature` 分支经 `branchIdOf(worktree.branch, ...)` 或让内部返回 `{ worktree, branchId: chosenId }` 输出 `branchId`；`counts['create-feature']` 改为 `[2, 3]`）：

```js
  const counts = { inspect: 0, context: 0, 'create-feature': [2, 3], 'create-child': 1, 'create-test': 0,
    'rebuild-test': 1, land: 1, 'mark-done': 2, 'feature-gate': 1, 'delivery-target': 0, remove: 3 };
  const allowed = counts[command];
  demand(Object.hasOwn(counts, command) && (Array.isArray(allowed) ? allowed.includes(args.length) : args.length === allowed),
    'invalid Codex lifecycle command or arguments');
```

   并在 `create-feature` 分支：

```js
  if (command === 'create-feature') {
    const explicitId = args.length === 3 ? args[2] : undefined;
    demand(FEATURE_TYPES.includes(arg), 'invalid feature type');
    demand(!repo.worktrees.some((entry) => entry.kind === 'feature' && entry.slug === slugOrPurpose),
      'feature checklist slug already in use: ' + slugOrPurpose);
    const base = localTip(repo.repoRoot, defaultBranch(repo));
    demand(base, 'cannot find local default branch');
    const { worktree, branchId } = await createWithId(repo, 'feature', slugOrPurpose, arg, base, undefined, explicitId);
    return { worktree, manifestPath: manifestFor(worktree.slug), branchId };
  }
```

2. 在 `.codex-plugin/skill-overlays.mjs`：
   - `createFeature` 的「决定类型、标题」与「创建」段补充：支持可选已有 8 位小写十六进制标识（多仓需求复用），调用 `node "$LIFECYCLE" create-feature "<type>" "<slug>"` 或 `node "$LIFECYCLE" create-feature "<type>" "<slug>" "<id>"`；创建完成后显式打印 `Feature-ID: <branchId>` 与兄弟仓接力提示（注意绝不出现 `numbered`、`<编号>`、`8 位编号`、`new-branch-id`）；模板「关联仓库」条目按探索结论填写。
   - `createChild` 在第 1 步选定清单行后补充：若该行 `row.dependency` 含 `:`（跨仓依赖 `<repo>:<sub-slug>`），在创建前提醒用户确认对应仓库该子变更或契约已就绪（不访问外部目录）。

3. 在 `references/host-mapping/codex.md` 的「工作树配置与命名」段末尾补充：多仓同一需求可在 `create-feature <type> <slug> [id]` 传入已有 8 位小写十六进制标识复用（适配器内部做格式与本仓同前缀占用校验，不调用引擎编号服务；子变更自动继承）。

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/codex-worktree.test.mjs tests/codex-lifecycle.test.mjs tests/codex-staging.test.mjs`
Expected: PASS（全部 Codex 单测、生命周期测试与 staging 守卫全绿）。

- [x] **Step 5: 提交**

```bash
git add .codex-plugin/lifecycle.mjs .codex-plugin/skill-overlays.mjs references/host-mapping/codex.md tests/codex-lifecycle.test.mjs tests/codex-staging.test.mjs
git commit -m "feat(codex): support explicit feature-id reuse in create-feature"
```

---

### Task 3: 命令交互层与清单模板的多仓协同（`skills/` + 守卫测试）

**Files:**
- Modify: `skills/creating-feature/feature-template.md:5-20`
- Modify: `skills/creating-feature/SKILL.md:25-60`
- Modify: `skills/creating-worktree/SKILL.md:32-50`
- Modify: `skills/finishing-feature/SKILL.md:70-84`
- Test: `tests/cli.test.mjs:589-630,1270-1315`

**Interfaces:**
- Consumes: `speccode new-branch-id --cwd . --id <id>` (Task 1); `.codex-plugin/skill-overlays.mjs` anchors (Task 2).
- Produces:
  - `feature-template.md` 概要新增 `- **关联仓库**:`；约定补充跨仓依赖 `<repo>:<sub-slug>` 与跨仓变更记录同步说明（五段顺序与 5 列表头不变）
  - `creating-feature/SKILL.md` 支持 `--id <8位小写十六进制>` 参数直给与多仓询问复用、创建后打印 `Feature-ID: <id>` 与兄弟仓接力提示
  - `creating-worktree/SKILL.md` 编号路径遇含 `:` 的跨仓依赖时切出前提醒确认
  - `finishing-feature/SKILL.md` 建 PR 正文写入 `Feature-ID: <父编号>` 及关联仓库，并在多仓清单下于三项菜单前提示对齐 PR 与合并顺序

- [x] **Step 1: 写失败测试（`tests/cli.test.mjs`）**

在 `tests/cli.test.mjs` 新增多仓共享 `feature-id` 契约守卫用例：

```js
test('multi-repo shared feature-id guidance is wired across template, creating-feature, creating-worktree and finishing-feature', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const tpl = readFileSync(join(skillsDir, 'creating-feature', 'feature-template.md'), 'utf8');
  const cf = proseOf(readFileSync(join(skillsDir, 'creating-feature', 'SKILL.md'), 'utf8'));
  const cw = proseOf(readFileSync(join(skillsDir, 'creating-worktree', 'SKILL.md'), 'utf8'));
  const ff = readFileSync(join(skillsDir, 'finishing-feature', 'SKILL.md'), 'utf8');

  assert.ok(tpl.includes('- **关联仓库**:'), 'feature-template must carry optional 关联仓库 bullet');
  assert.ok(tpl.includes('<repo>:<sub-slug>'), 'feature-template must document cross-repo dependency notation');
  assert.ok(tpl.includes('来自 <repo>'), 'feature-template must document cross-repo change log sync');

  for (const kept of ['--id', 'speccode new-branch-id --cwd . --id <id>', 'Feature-ID:', 'MUST NOT 静默替换']) {
    assert.ok(cf.includes(kept), `creating-feature must say: ${kept}`);
  }
  for (const kept of ['<repo>:<sub-slug>', '跨仓依赖', 'MUST NOT 访问外部仓库']) {
    assert.ok(cw.includes(kept), `creating-worktree must say: ${kept}`);
  }
  for (const kept of ['Feature-ID: <父编号>', '关联仓库', 'PR + 不等待']) {
    assert.ok(ff.includes(kept), `finishing-feature must say: ${kept}`);
  }
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test --test-name-pattern="multi-repo shared feature-id" tests/cli.test.mjs`
Expected: FAIL (`feature-template must carry optional 关联仓库 bullet`).

- [x] **Step 3: 写最小实现（4 个 skill/模板文件）**

1. `skills/creating-feature/feature-template.md`：
   - 在「概要」段 `- **不做**:` 之后增加 `- **关联仓库**:`（保持前面 4 条与五个二级标题原样不变）。
   - 在「约定」段补充：
     - `- **跨仓依赖**:子变更状态表的「依赖」列无依赖写 `—`,仓内依赖写 `<子 slug>`,跨仓依赖写 `<repo>:<sub-slug>`(带 `:` 与仓内依赖区分)。`
     - 在「变更记录」条目末尾补充：`多仓场景下,影响兄弟仓库契约或实现的变更记录 SHOULD 注明受影响仓库(如 `影响: <repo>`),并在受影响兄弟仓的清单补一条无括号标签的 feature 级待确认条目(如 `- [ ] <YYYY-MM-DD> 来自 <repo>: <内容>`),复用既有 `finishing-feature` 待确认门禁。`（保留原有守卫句逐字不变）。

2. `skills/creating-feature/SKILL.md`：
   - 在「决定类型、标题与分支名」段：
     - 第 1–2 步说明同时接受可选 `--id <8位小写十六进制>` 参数（多仓需求复用已有编号）；未传且场景涉及多仓（或在询问类型/标题时）可询问是否复用已有编号，默认自动生成新编号。
     - 第 3 步：未指定 `--id` 时运行 `speccode new-branch-id --cwd .` 取 `id` 字段；指定了 `--id <id>` 时运行 `speccode new-branch-id --cwd . --id <id>` 校验格式与本仓占用；`ok:false` → 原样报告 error 并退出，MUST NOT 静默替换或回退随机生成。
   - 在「创建」段：
     - 第 2 步填入概要段时补充「关联仓库」（多仓需求填入兄弟仓、主仓/契约锚点及建议合并顺序，单仓留空或写「无」）；预填子变更状态表时若探索结论给出了依赖（含 `<repo>:<sub-slug>`），一并填入「依赖」列（无依赖仍写 `—`，保留原 `追加一行 `| <编号>-<子标题> | — | — | planned |` ` 字面字串）。
     - 第 4 步输出增加 `Feature-ID: <id>` 与兄弟仓接力命令提示（如 `/speccode:creating-feature <type> <title> --id <id>`）。
   - 护栏增加一条：`显式传入的 --id 非法或在本仓冲突时 MUST 原样转述引擎的 error 并退出,MUST NOT 静默替换为随机编号。`

3. `skills/creating-worktree/SKILL.md`：
   - 在「编号路径」第 3 步确定标题后、第 4 步拼分支名前，新增检查说明：读取该行（若清单中已有对应行）或参数传入的「依赖」列——若包含带 `:` 的跨仓依赖（`<repo>:<sub-slug>`），在切出前向用户提示「检测到跨仓依赖 `<依赖值>`，请确认对应仓库的该子变更或契约已就绪」，经用户确认后继续；只做只读提示，MUST NOT 访问外部仓库目录。

4. `skills/finishing-feature/SKILL.md`：
   - **严守 `.codex-plugin/skill-overlays.mjs` 的锚点**：保留第 72 行 `首次运行:**先向用户呈现第 5–7 项的三项菜单**...` 与第 76 行 `3. `git -C <主仓根> push -u origin <feature 分支>`;pr_tool 建 PR(base=`<default-branch>`, head=`<feature 分支>`);`pr_tool=none` → 打印等效命令并中止。` 原文逐字不变！
   - 在第 72 行之后、步骤 1 之前加一条说明段落：
     - **多仓提醒（呈现菜单前）**：读取已归档清单「概要」的「关联仓库」条目；若非空且非「无」，在呈现第 5–7 项菜单前打印提示「本需求涉及关联仓库（`<值>`），建议各仓先选「PR + 不等待」对齐 PR、CI 与互挂链接，再按清单约定顺序合并，合并后逐仓重跑 `--resume` 收尾」（只提示不阻断）。
     - **PR 正文元数据（步骤 3 建 PR 时）**：编号 feature 建 PR 时，正文 SHALL 包含 `Feature-ID: <父编号>`（旧式无编号集成分支省略）；若归档清单「关联仓库」非空且非「无」，正文 SHALL 一并附上该关联仓库信息，便于平台按编号全局检索同一需求的全部 PR。

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/cli.test.mjs tests/codex-staging.test.mjs`
Expected: PASS（新增多仓守卫与全部既有 `cli.test.mjs` + `codex-staging.test.mjs` 锚点守卫全绿）。

- [x] **Step 5: 提交**

```bash
git add skills/creating-feature/feature-template.md skills/creating-feature/SKILL.md skills/creating-worktree/SKILL.md skills/finishing-feature/SKILL.md tests/cli.test.mjs
git commit -m "feat(skills): wire multi-repo shared feature-id across checklist and lifecycle"
```

---

### Task 4: 双语设计文档、开发文档同步与全量验证

**Files:**
- Modify: `docs/DESIGN.md:46,107,117,128`
- Modify: `docs/DESIGN_CN.md:46,107,117,128`
- Modify: `AGENTS.md`（命名规则段补充 `new-branch-id --id` 与多仓共享编号说明）
- Test: `tests/docs-alignment.test.mjs` + 全量 `node --test ./tests/*.test.mjs`

**Interfaces:**
- Consumes: Tasks 1–3 已提交的全部引擎、Codex 适配器与 skill 改动。
- Produces: 中英逐行对齐的 `docs/DESIGN.md` / `docs/DESIGN_CN.md`、更新后的 `AGENTS.md`、全量测试绿灯。

- [x] **Step 1: 同步更新 `docs/DESIGN.md`、`docs/DESIGN_CN.md` 与 `AGENTS.md`**

1. 在 `docs/DESIGN.md` 与 `docs/DESIGN_CN.md` 的同一对应行号（行 46 命令速查表 `creating-feature`、行 107 feature 分支要点、行 117/128 开发流程）做等行数精简增补：
   - `creating-feature` 说明支持可选 `--id <8-hex>` 跨仓库复用同一编号（Codex 适配器同步支持），并在清单记录可选关联仓库；
   - `finishing-feature` 说明编号 feature 建 PR 正文携带 `Feature-ID`，多仓需求提示先对齐 PR 再按序合并。
   - 注意不增删任何 `##`/`###` 标题行号，保持 `DESIGN.md` 与 `DESIGN_CN.md` 总行数与全部标题行号严格一致，且不写版本号或测试数量字面量。
2. 在 `AGENTS.md`「命名规则」段补充：`new-branch-id`（CLI `--id` / MCP `id`）与 Codex `create-feature <type> <slug> [id]` 支持跨仓显式复用 8 位小写十六进制编号（校验格式与本仓本地+远端占用，冲突 fail-closed）。

- [x] **Step 2: 运行文档对齐守卫与全量测试**

Run: `node --test tests/docs-alignment.test.mjs && node --test ./tests/*.test.mjs`
Expected: PASS（`docs-alignment`、`codex-staging`、`codex-lifecycle`、`cli`、`verbs`、`mcp`、`git-env` 等全部测试文件 100% 通过）。

- [x] **Step 3: 提交**

```bash
git add docs/DESIGN.md docs/DESIGN_CN.md AGENTS.md
git commit -m "docs: document multi-repo shared feature-id workflow"
```

---

## 后续收尾流程（执行完 Tasks 1–4 之后）

1. `/speccode:requesting-code-review`（全面代码与契约审查）
2. `/speccode:syncing`（将 `propose/specs/` 4 份 delta 合并入 `speccode/spec/` 主规格）
3. `/speccode:archiving`（归档 `speccode/changes/4bb00fa4-shared-feature-id/`）
4. `/speccode:finishing-worktree`（测试门禁 + 本地 squash 到 `feature/4bb00fa4-shared-feature-id` + 复测 + 清单行翻 `done` + 清理子变更 worktree）
