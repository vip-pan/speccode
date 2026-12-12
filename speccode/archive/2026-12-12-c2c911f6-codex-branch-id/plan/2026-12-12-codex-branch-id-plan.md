# Codex 分支命名加入 8 位十六进制标识 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Codex 专用分支命名加入适配器自生成的 8 位小写十六进制标识——feature `<prefix><id>-<slug>-<type>`、子变更复用父标识 `<prefix><父id>-<slug>-dev`、测试分支 `<prefix><创建时生成的id>-speccode-test`;同形分支拒绝创建,标识撞名有界重试。

**Architecture:** 命名生成下沉为 `.codex-plugin/worktree.mjs` 的两个纯函数(`newBranchId` / `buildBranchName`),`resolveWorktreeNames` 增必填 `id` 参数;`.codex-plugin/lifecycle.mjs` 的 `create()` 统一走新命名(有父则继承父分支的 id 段,无父则随机),新增同形守卫。归属仍靠 marker + 清单分支列,零注册表。测试与文档同 PR 同步。

**Tech Stack:** Node ≥24 ESM、node: 内置模块(`node:crypto`)、node:test;无第三方依赖、无构建步骤。

## Global Constraints
- 适配器自包含:`.codex-plugin/*.mjs` 只准 import `node:*` 内置模块、`../lib/config.mjs`、`../lib/detect.mjs` 与彼此(`./worktree.mjs`)。
- 分支标识 = 恰 8 位小写十六进制(`/^[0-9a-f]{8}$(?![\s\S])/`,沿用仓库的防 /m 习语);置于原生前缀与 slug 之间,类型后缀收尾。
- 子变更分支 MUST 复用父 feature 的标识(父子关系由分支名表达);测试分支标识在创建时独立生成(测试检出是 trunk 基的全仓单例,rebuild 不改名,绑 feature 会陈化)。
- 同形守卫:创建前对本地与远端跟踪分支做「`^<escapedPrefix>(?:[0-9a-f]{8}-)?<tail>$`」全名匹配(tail = `slug + '-' + type` 或 `speccode-test`),命中即拒——随机标识不得绕过。
- 标识撞名(全名已存在)时有界重试:重新生成 id 至多 5 次尝试;继承 id 不可重试,冲突即抛。重试耗尽不落任何工作树。
- 测试里自起 git 进程必须带 `GIT_ENV`(tests/helpers/tmprepo.mjs);全量测试用 `node --test ./tests/*.test.mjs`(勿用裸 `tests/`)。
- 适配器代码注释与报错文案用英文(与现文件一致);错误消息风格延续现状(小写短句)。
- CHANGELOG 已发布段([0.9.4] 及更早)不可改;新条目进 `## [Unreleased]`,顶部一行 `> EN:` 英文摘要,文末链接引用区补 `[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.4...HEAD`(置于 [0.9.4] 之前)。
- 门面文档(README×2/DESIGN×2)本次不动;codex.md 是中文宿主映射文档,单独改。
- 每个 Task 收尾跑一次相关测试文件;最后一个 Task 跑全量。

---

### Task 1: worktree.mjs 命名纯函数与 CLI 输出

**Files:**
- Modify: `.codex-plugin/worktree.mjs:1-5`(import)、`:32-35`(resolveWorktreeNames 尾部)、`:140-149`(main)
- Test: `tests/codex-worktree.test.mjs:10`(import 行)、`:124-140`(两个命名断言用例)、文件末尾新增纯函数用例

**Interfaces:**
- Consumes: 现有 `checkArgs(type, slug)`、`checkBranch(branch)`(均在本文件)。
- Produces(供 Task 2 使用):
  - `newBranchId(bytes = randomBytes(4)): string` — 返回恰 8 位小写十六进制;非 8 hex 输入抛 `invalid branch id source`。
  - `buildBranchName(branchPrefix: string, id: string, slug: string, type: string): string` — 返回 `branchPrefix + id + '-' + slug + '-' + type`;id 非法抛 `invalid branch id`;slug/type 非法沿用 `checkArgs` 的 `usage: ...`;最终过 `checkBranch`。
  - `resolveWorktreeNames({ codexHome, desktop, slug, type, id })` — `id` 为必填第 5 键,分支改由 `buildBranchName` 生成;返回形状不变 `{ worktreeRoot, branchPrefix, branch }`。
  - CLI `node worktree.mjs <type> <slug>` 的 ok 输出新增 `id` 键(随机生成),键序 `{ ok, id, worktreeRoot, branchPrefix, branch }`。

- [x] **Step 1: 写失败测试**

在 `tests/codex-worktree.test.mjs` 顶部(import 区之后、`const cli = ...` 之前)加:

```js
import { buildBranchName, newBranchId } from '../.codex-plugin/worktree.mjs';
```

把 `tests/codex-worktree.test.mjs:124-132` 用例替换为:

```js
test('CLI uses the initialized Codex home and defaults, and stops app-server', (t) => {
  const { run, codexHome, pidFile } = fixture(t);
  const result = run();
  assert.equal(result.status, 0);
  const { answer } = result;
  assert.deepEqual(Object.keys(answer).sort(), ['branch', 'branchPrefix', 'id', 'ok', 'worktreeRoot']);
  assert.equal(answer.ok, true);
  assert.match(answer.id, /^[0-9a-f]{8}$/);
  assert.equal(answer.worktreeRoot, join(codexHome, 'worktrees'));
  assert.equal(answer.branchPrefix, 'codex/');
  assert.equal(answer.branch, 'codex/' + answer.id + '-payment-api-bugfix');
  assertStopped(pidFile);
});
```

把 `tests/codex-worktree.test.mjs:134-140` 用例替换为:

```js
test('CLI uses an absolute root and nested native prefix from config/read', (t) => {
  const root = join(tmpdir(), 'team worktrees');
  const { run } = fixture(t, { 'git-worktree-root': root, 'git-branch-prefix': 'team/codex/' });
  const answer = run(['dev', 'payment-api']).answer;
  assert.match(answer.id, /^[0-9a-f]{8}$/);
  assert.deepEqual({ ...answer, id: '<id>' }, {
    ok: true, id: '<id>', worktreeRoot: root, branchPrefix: 'team/codex/', branch: 'team/codex/' + answer.id + '-payment-api-dev',
  });
});
```

在文件末尾追加纯函数用例:

```js
test('branch id helpers are deterministic on injected bytes and validated', () => {
  assert.equal(newBranchId(Buffer.from('c3d4e5f6', 'hex')), 'c3d4e5f6');
  assert.match(newBranchId(), /^[0-9a-f]{8}$/);
  assert.equal(buildBranchName('team/', 'c3d4e5f6', 'payment-api', 'bugfix'), 'team/c3d4e5f6-payment-api-bugfix');
  assert.equal(buildBranchName('', 'feedface', 'speccode-test', 'dev'), 'feedface-speccode-test-dev');
  for (const id of ['C3D4E5F6', 'c3d4e5f', 'c3d4e5f66', '', null, undefined]) {
    assert.throws(() => buildBranchName('team/', id, 'payment-api', 'bugfix'), /branch id/i);
  }
  assert.throws(() => newBranchId(Buffer.alloc(8)), /branch id source/i);
  assert.throws(() => buildBranchName('team/', 'c3d4e5f6', 'Bad Slug', 'bugfix'), /usage/i);
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/codex-worktree.test.mjs`
Expected: 新旧命名用例 FAIL(`answer.id` 为 undefined / branch 无 id 段;纯函数用例报 buildBranchName is not a function)。

- [x] **Step 3: 写最小实现**

`.codex-plugin/worktree.mjs` 顶部 import 区(`:1-5`)加一行:

```js
import { randomBytes } from 'node:crypto';
```

在 `checkArgs`(`:15` 之后)与 `resolveWorktreeNames` 之间新增:

```js
const BRANCH_ID = /^[0-9a-f]{8}$(?![\s\S])/;

export function newBranchId(bytes = randomBytes(4)) {
  const id = bytes.toString('hex');
  if (!BRANCH_ID.test(id)) throw new Error('invalid branch id source');
  return id;
}

export function buildBranchName(branchPrefix, id, slug, type) {
  if (!BRANCH_ID.test(id)) throw new Error('invalid branch id');
  const branch = branchPrefix + id + '-' + slug + '-' + type;
  checkArgs(type, slug);
  checkBranch(branch);
  return branch;
}
```

`resolveWorktreeNames` 签名(`:17`)改为 `{ codexHome, desktop, slug, type, id }`,`:33-34` 两行:

```js
  const branch = branchPrefix + slug + '-' + type;
  checkBranch(branch);
```

替换为:

```js
  const branch = buildBranchName(branchPrefix, id, slug, type);
```

`main`(`:145`)的输出行改为(先生成 id,同名传两处):

```js
    const id = newBranchId();
    console.log(JSON.stringify({ ok: true, id, ...resolveWorktreeNames({ ...settings, slug, type, id }) }));
```

- [x] **Step 4: 运行确认通过**

Run: `node --test tests/codex-worktree.test.mjs`
Expected: PASS(全部用例,含原有超时/中断/前缀失败用例——它们的失败路径在 `buildBranchName` 之前或之中,报错文案不变;注意 `invalid Git branch names` 用例仍断言 /branch name/i,`buildBranchName` 的 `checkBranch` 保留原文案)。

> 勘误(执行期控制器裁决):全量套件门禁归 Task 5;本 Task 提交时 `tests/codex-lifecycle.test.mjs` 的 10 个用例按计划时序为预设红(Task 2 的 RED 起点),聚焦文件全绿即可提交。第二个 CLI 用例的期望 branch 由真实 id 拼接(`'team/codex/' + answer.id + '-payment-api-dev'`),与兄弟用例同习语——掩掉真实 branch 反而会删掉该用例唯一的 branch 断言。

- [x] **Step 5: 提交**

```bash
git add .codex-plugin/worktree.mjs tests/codex-worktree.test.mjs
git commit -m "feat(codex): branch ids in Codex worktree naming helpers"
```

### Task 2: lifecycle.mjs 命名接入与标识继承

**Files:**
- Modify: `.codex-plugin/lifecycle.mjs:7`(import)、`:243-249`(create 头部)
- Test: `tests/codex-lifecycle.test.mjs`(`idOf` helper 加在 `:31` 之后;`:99`、`:154`、`:339`、`:341`、`:486-489` 断言更新)

**Interfaces:**
- Consumes: Task 1 的 `buildBranchName(branchPrefix, id, slug, type)` 与 `newBranchId()`。
- Produces(供 Task 3 使用): `create(repo, kind, slug, type, base, parent)` 签名与返回不变;`owner.branch` 落新命名;marker schema 不变(`branch` 字段自然携带新名)。

- [x] **Step 1: 写失败测试**

`tests/codex-lifecycle.test.mjs` `:31`(`const worktrees = ...` 之后)加 helper:

```js
const idOf = (prefix, branch) => {
  const segment = branch.slice(prefix.length, prefix.length + 8);
  assert.match(segment, /^[0-9a-f]{8}$/, 'branch carries no speccode id segment: ' + branch);
  return segment;
};
```

`addFeature` 内 `:99` 改为:

```js
    assertWorktree(worktree, 'feature', prefix + idOf(prefix, worktree.branch) + '-' + slug + '-' + type, slug, nativeRoot);
```

`:154` 改为(同时就是「子复用父标识」断言):

```js
  assertWorktree(child, 'child', prefix + idOf(prefix, feature.branch) + '-payments-dev', 'payments', nativeRoot);
```

`:339` 改为:

```js
  assert.match(feature.branch, /^[0-9a-f]{8}-local-feature$/);
```

`:341` 改为:

```js
  assert.match(owned.branch, /^[0-9a-f]{8}-speccode-test$/);
  assertWorktree(owned, 'test', owned.branch, 'speccode-test', nativeRoot);
```

`:486-488`(bookkeeping 恢复用例)改为:

```js
  const childBranch = 'team/codex.+/' + idOf('team/codex.+/', feature.branch) + '-fix-dev';
```

Run: `node --test tests/codex-lifecycle.test.mjs`
Expected: FAIL——feature/child/test 分支名无 id 段,`idOf` 断言红。

- [x] **Step 2: 写最小实现**

`lifecycle.mjs:7` import 行改为:

```js
import { branchIdOf, buildBranchName, checkBranch, newBranchId, readCodexSettings, resolveWorktreeNames } from './worktree.mjs';
```

(即 Task 3 还要在 worktree.mjs 加 `branchIdOf`;本 Task 一起加——见下,`branchIdOf` 放 worktree.mjs 与其他纯函数同处。)

在 `.codex-plugin/worktree.mjs` 的 `buildBranchName` 之后补:

```js
export function branchIdOf(branch, branchPrefix) {
  if (typeof branch !== 'string' || !branch.startsWith(branchPrefix)) return null;
  const segment = branch.slice(branchPrefix.length, branchPrefix.length + 8);
  return BRANCH_ID.test(segment) ? segment : null; // Legacy id-less layout has no segment to inherit.
}
```

`lifecycle.mjs` `create` 头部(`:243-249`):

```js
async function create(repo, kind, slug, type, base, parent) {
  demand(typeof slug === 'string' && SLUG.test(slug), 'invalid worktree slug');
  const settings = await readCodexSettings();
  const names = resolveWorktreeNames({ ...settings, slug, type, id: newBranchId() });
  const inherited = parent ? branchIdOf(parent.branch, names.branchPrefix) : null;
  let branch;
  for (let attempt = 0; ; attempt++) {
    const id = inherited ?? newBranchId();
    branch = kind === 'test' ? names.branchPrefix + id + '-' + TEST_SLUG : buildBranchName(names.branchPrefix, id, slug, type);
    try {
      checkBranch(branch);
      branchFree(repo.repoRoot, branch);
      break;
    } catch (error) {
      if (inherited != null || attempt >= 4) throw error; // Inherited ids cannot be regenerated.
    }
  }
```

(`:250` 起的 `if (parent) { stable... }` 到 `return worktree;` 全部保持原样;`branchIdOf` 已在 `:7` import。)

Run: `node --test tests/codex-lifecycle.test.mjs`
Expected: 除 1 个已知红外全部 PASS——lookalikes 用例的 `reject(main, 'create-test')`(原 `:322`,Task 2 插入 helper 后约 `:327`)在本步后短暂变红:create-test 现生成新 id 不再与 legacy-impostor 名相撞;Task 3 的 `demandShapeFree` 守卫是它唯一的修复者,届时不要改这条断言。全量门禁顺延到 Task 5。

- [x] **Step 3: 提交**

```bash
git add .codex-plugin/worktree.mjs .codex-plugin/lifecycle.mjs tests/codex-lifecycle.test.mjs
git commit -m "feat(codex): generate and inherit branch ids in worktree creation"
```

### Task 3: 同形守卫(防平行 feature 与测试重影)

**Files:**
- Modify: `.codex-plugin/lifecycle.mjs`(`branchFree` `:236` 之后加 `demandShapeFree`;`create` 的 settings 行之后接线)
- Test: `tests/codex-lifecycle.test.mjs` 末尾新增守卫用例

**Interfaces:**
- Consumes: Task 2 的 `create()` 与 `git(cwd, args)` helper。
- Produces: `demandShapeFree(repo, branchPrefix, tail)` — 对 `refs/heads/`(`%(refname:short)`)与 `refs/remotes/`(`%(refname:strip=3)`,同 `branchFree` 口径)做 `^<escape(prefix)>(?:[0-9a-f]{8}-)?<escape(tail)>$` 全名匹配,命中抛 `same-shape branch already exists: <name>`。

- [x] **Step 1: 写失败测试**

`tests/codex-lifecycle.test.mjs` 末尾追加:

```js
test('same-shape branches refuse creation regardless of the random id', (t) => {
  const main = repo(t);
  const prefix = 'team/codex.+/';
  const { call, reject } = fixture(t);
  const legacy = prefix + 'manual-bugfix';
  git(main, 'branch', legacy);
  assert.match(reject(main, 'create-feature', 'bugfix', 'manual').error, /same-shape/);
  git(main, 'branch', '-d', legacy);
  const shaped = prefix + '12345678-manual-bugfix';
  git(main, 'branch', shaped);
  assert.match(reject(main, 'create-feature', 'bugfix', 'manual').error, /same-shape/);
  git(main, 'branch', '-d', shaped);
  const remoteShape = 'refs/remotes/origin/' + prefix + '09abcdef-manual-bugfix';
  git(main, 'update-ref', remoteShape, tip(main));
  assert.match(reject(main, 'create-feature', 'bugfix', 'manual').error, /same-shape/);
  git(main, 'update-ref', '-d', remoteShape);
  const { worktree: fresh } = call(main, 'create-feature', 'bugfix', 'manual');
  assert.ok(fresh.branch.startsWith(prefix) && /^[0-9a-f]{8}-manual-bugfix$/.test(fresh.branch.slice(prefix.length)));
  git(main, 'branch', prefix + 'speccode-test');
  assert.match(reject(main, 'create-test').error, /same-shape/);
  git(main, 'branch', '-d', prefix + 'speccode-test');
  git(main, 'branch', prefix + 'feedface-speccode-test');
  assert.match(reject(main, 'create-test').error, /same-shape/);
  git(main, 'branch', '-d', prefix + 'feedface-speccode-test');
  const { worktree: test } = call(main, 'create-test');
  assert.match(test.branch, /(?:^|\/)[0-9a-f]{8}-speccode-test$/);
});
```

Run: `node --test --test-name-pattern="same-shape" tests/codex-lifecycle.test.mjs`
Expected: FAIL(守卫未实现,create-feature/manual 成功)。

- [x] **Step 2: 写最小实现**

`lifecycle.mjs` `branchFree`(`:236`)之后加:

```js
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function demandShapeFree(repo, branchPrefix, tail) {
  const shape = new RegExp('^' + escapeRe(branchPrefix) + '(?:[0-9a-f]{8}-)?' + escapeRe(tail) + '$');
  const names = git(repo.repoRoot, ['for-each-ref', '--format=%(refname:short)', 'refs/heads/']).stdout.split('\n')
    .concat(git(repo.repoRoot, ['for-each-ref', '--format=%(refname:strip=3)', 'refs/remotes/']).stdout.split('\n'))
    .filter((name) => shape.test(name));
  demand(!names.length, 'same-shape branch already exists: ' + names[0]);
}
```

`create` 内 settings 行之后、`inherited` 行之前插一行:

```js
  demandShapeFree(repo, names.branchPrefix, kind === 'test' ? TEST_SLUG : slug + '-' + type);
```

Run: `node --test --test-name-pattern="same-shape" tests/codex-lifecycle.test.mjs`
Expected: PASS。

- [x] **Step 3: 回归两个 codex 测试文件**

Run: `node --test tests/codex-lifecycle.test.mjs tests/codex-worktree.test.mjs`
Expected: PASS(fixture 前缀 `team/codex.+/` 的正则元字符经 `escapeRe` 处理;impostor 用例 `:322` 的 `reject(main, 'create-test')` 由本步守卫转绿——旧布局 `speccode-test` 命中可选 id 组 `(?:[0-9a-f]{8}-)?`,create-test 恢复拒绝;勘误:初稿误写「仍红」)。

- [x] **Step 4: 提交**

```bash
git add .codex-plugin/lifecycle.mjs tests/codex-lifecycle.test.mjs
git commit -m "feat(codex): refuse same-shape branches before id generation"
```

### Task 4: 文档同步与提案回写

**Files:**
- Modify: `.codex-plugin/skill-overlays.mjs:45`、`references/host-mapping/codex.md:23`、`CHANGELOG.md:1`(顶部插入 [Unreleased] 段)与文末链接引用区(`:367` 附近)、`speccode/changes/c2c911f6-codex-branch-id/propose/design.md`(决策②④)、`speccode/changes/c2c911f6-codex-branch-id/propose/specs/codex-worktree-adapter/spec.md`(测试标识句)、`speccode/changes/c2c911f6-codex-branch-id/propose/tasks.md`(降级)

**Interfaces:**
- Consumes: Task 1-3 的最终命名形态(本文 Goal 一行)。
- Produces: 门面/映射文档与新行为一致;提案文档与实现零矛盾;tasks.md 降级为动作列表。

- [x] **Step 1: skill-overlays 文案**

`.codex-plugin/skill-overlays.mjs:45` 中

```
分支名由 helper 按 Codex 原生前缀与类型返回,不自行拼接或生成编号。
```

改为:

```
分支名由 helper 按 Codex 原生前缀、自动生成的 8 位十六进制标识与类型返回(标识置于标题前、类型收尾),不自行拼接或生成编号;子变更复用父分支标识,测试检出标识在创建时生成。
```

- [x] **Step 2: host-mapping/codex.md 命名段**

`references/host-mapping/codex.md:23` 中「例如前缀 `team/`、标题 `payment-api`、类型 `bugfix` 生成 `team/payment-api-bugfix`;同标题子变更为 `team/payment-api-dev`。同名冲突直接停止,不自动加编号。」改为:

```markdown
分支名携带 speccode 自生成的 8 位小写十六进制标识:例如前缀 `team/`、标题 `payment-api`、类型 `bugfix` 生成 `team/<标识>-payment-api-bugfix`(标识置于标题前、类型收尾);同标题子变更为 `team/<同一标识>-payment-api-dev`,复用父标识;测试检出为 `team/<创建时生成的标识>-speccode-test`。同形冲突(同前缀下同标题同类型、或同名测试尾段的既有分支,含远端跟踪分支)直接停止,不自动加编号;随机标识与既有分支重名时在限界内换标识重试。
```

- [x] **Step 3: CHANGELOG [Unreleased]**

在 `CHANGELOG.md:1`(`## [0.9.4] - 2026-12-10` 之前)插入:

```markdown
## [Unreleased]

> EN: Codex-owned branches now carry an adapter-generated 8-hex id between the native prefix and the title slug; children reuse the parent id, the test checkout gets its own id at creation, same-shape branches are refused and id collisions retry within bounds. Ownership still settles on worktree markers, so in-flight id-less branches keep working and nothing breaks.

- Changed: Codex 分支命名加入适配器自生成的 8 位小写十六进制标识——feature 为 `<prefix><id>-<slug>-<type>`,子变更复用父标识为 `<prefix><id>-<slug>-dev`,测试检出为 `<prefix><创建时生成的id>-speccode-test`(trunk 基单例,重建不改名);标识由 `node:crypto` 随机生成,与既有分支重名时有界重试(至多 5 次尝试);创建前按「前缀 + 标题 + '-' + 类型」及测试尾段对本地与远端跟踪分支做同形检查,命中即拒绝,防失败重跑借新标识静默造出平行 feature。归属仍由工作树 marker 与父清单分支列决定,旧的无标识在飞分支继续识别与收尾,无 BREAKING。
```

并在文末链接引用区 `[0.9.4]: ...` 行之前插入:

```markdown
[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.4...HEAD
```

- [x] **Step 4: 提案回写(消除计划期发现的矛盾)**

`propose/design.md` 决策②的「子/测试复用父标识」改为「子复用父标识;测试分支标识创建时独立生成」——理由补一句:测试检出是 trunk 基的全仓单例(`create-test` 无 feature 上下文、rebuild 保留原名),绑 feature 标识会随重建陈化。决策④同步为「测试分支带自己的标识(用户裁决)」。`propose/specs/codex-worktree-adapter/spec.md` 的「同一 feature 的父、子与测试分支 MUST 使用同一标识」改为「父、子分支 MUST 使用同一标识;测试分支携带创建时独立生成的标识」,测试分支场景行同步。`propose/tasks.md` 降级:去掉全部 `- [ ] ``- [x] ` 前缀,标题下加「> 本清单已由 plan/2026-12-12-codex-branch-id-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。」

- [x] **Step 5: 验证与提交**

Run: `node --test ./tests/*.test.mjs`
Expected: 全量 PASS(docs-alignment / changelog 守卫含 [Unreleased] 段与链接引用)。

```bash
git add .codex-plugin/skill-overlays.mjs references/host-mapping/codex.md CHANGELOG.md speccode/changes/c2c911f6-codex-branch-id/
git commit -m "docs(speccode): plan c2c911f6-codex-branch-id"
```

### Task 5: 全量收尾

- [x] **Step 1:** Run: `node --test ./tests/*.test.mjs` — Expected: 全 PASS、0 fail。
- [x] **Step 2:** `git status --porcelain` 为空(所有产物已随各 Task 提交);如有遗留一并补提交。

## 计划自查

1. **规格覆盖**:delta 两条 MODIFIED requirement——分支名规则(id 位置/复用/重试/校验)→ Task 1+2;归属和创建(同形守卫场景)→ Task 3;门面文档与 CHANGELOG → Task 4。无缺口。
2. **占位符**:所有代码块为真实可粘贴实现;`<id>` 仅出现在测试的 deepEqual 字面量占位(显式且有断言兜底)。
3. **类型一致**:`buildBranchName(branchPrefix, id, slug, type)`、`newBranchId(bytes?)`、`branchIdOf(branch, branchPrefix)`、`demandShapeFree(repo, branchPrefix, tail)` 四个签名在 Tasks 1-3 间一致;TEST_SLUG/SLUG/BRANCH_ID 常量名与现文件一致。
