# release-discipline-ci Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** CHANGELOG 的结构(每个版本段的链接引用、最新发布段与 manifest 的关系、打了 tag 的版本段不再被改删)由守卫钉死;两个工作流的 action 升到 Node 24 运行时并取回发布 tag;README 对 CHANGELOG 的描述与发布纪律文本和实际做法对齐。

**Architecture:** 三条守卫都落在 `tests/docs-alignment.test.mjs`,与现有的 CHANGELOG 守卫共用一份模块级解析逻辑(`MANIFESTS` / `manifestVersions()` / `changelogSections()`);已发布段守卫以发布 tag 的快照为参照、缺 tag 时 fail-closed,为此两个工作流的 `actions/checkout` 加 `fetch-tags: true`。每个任务的改动以补丁给出(全部在带发布 tag 的一次性副本里验证过):实现者把补丁逐字落成文件后 `git apply`,再用变异探针确认守卫杀死了它该杀的变异。

**Tech Stack:** Node >= 24(只用 `node:` 内置模块,零第三方依赖),`node --test`;git;GitHub Actions 工作流 YAML。

## Global Constraints

- 本仓零依赖、纯 ESM:不引入任何第三方包,不新增 lint / build 步骤;全量测试命令固定为 `node --test ./tests/*.test.mjs`(裸 `node --test tests/` 在 Node v24 会报 MODULE_NOT_FOUND,不要用)。基线 286 / 286;每个任务结束时全量 MUST 全绿,用例总数只增不减。
- 只动本任务 Files 列出的文件。MUST NOT 改 `skills/`、`lib/`、`bin/`、`hooks/`、`CONTRACT_VERSION`;MUST NOT 改 0.9.2 及更早版本段的任何文字。
- `.github/workflows/npm-publish.yml` 只改 `actions/checkout` 与 `actions/setup-node` 两处(`@v4` → `@v7`;checkout 加 `with:` / `fetch-tags: true` 与它的注释);`node-version`、`registry-url`、`NODE_AUTH_TOKEN` 那一段 MUST 原样保留(npm 的认证方式是另一个变更)。
- 门面文档(README.md、README_CN.md、docs/DESIGN.md、docs/DESIGN_CN.md、CONTRIBUTING.md、support/speccode-workflow/SKILL.md)MUST NOT 出现版本号字面量(`x.y.z`)、`NN/NN` 形态的数字、`N tests` / `N 个测试`、`first publish` / `首次发布` 类短语;README 双语 MUST 同一行号一一对应(本计划只改两版的第 151 行)。
- 每条 shell 命令写成 `cd <worktree 根> && { … }`;向 git 传路径一律 `git -C <worktree 根> …`,提交 MUST 带路径限定(`git commit -m … -- <paths>`),MUST NOT 在主仓检出(`/Users/game-netease/workspaces/plugin/speccode-development`)里提交或改动任何文件。
- 禁止调用 speccode 引擎的任何写 verb(`write-config`、`run-hook` 等),不论经 CLI 还是 MCP、带不带 `--cwd`;运行测试套件是安全的(测试自己在临时仓库里调引擎)。`<主仓根>` 只作为只读的 tag 来源被 `git fetch`。
- 补丁文件由本计划的代码块**逐字**落成(含行首的空格),写到 SDD 工作区 `<workspace>`(不进 git),用 `git -C <worktree 根> apply --check <补丁> && git -C <worktree 根> apply <补丁>` 施加;落成后先 `git -C <worktree 根> apply --check`,不过就停下报告,不要手改补丁去凑。
- 变异验证一律用探针脚本在一次性副本里做(`git archive` 导出 → `git init` → 取回 tag),MUST NOT 在 worktree 里施加变异。
- 一次性副本里没有发布 tag:已发布段守卫(Task 2 起)在缺 tag 的副本里 fail-closed。任何自行建立的副本,跑全量之前先 `git -C <副本> fetch <主仓根> '+refs/tags/*:refs/tags/*'`。
- 提交信息用英文、一行说清做了什么;每个任务恰好一个提交。

---

### Task 1: CHANGELOG 链接引用守卫与最新发布段守卫

**Files:**
- Modify: `tests/docs-alignment.test.mjs`
- Create(不进 git,放在 SDD 工作区): `<workspace>/probe.mjs`、`<workspace>/B-task1.patch`

**Interfaces:**
- Consumes: 无(第一个任务)。`<workspace>` = `node skills/subagent-driven-development/scripts/sdd-workspace.mjs <PLAN_FILE>` 输出的 `dir`;`<主仓根>` = `/Users/game-netease/workspaces/plugin/speccode-development`。
- Produces: 模块级 `MANIFESTS`、`manifestVersions()`(返回 Set)、`changelogSections(md = read('CHANGELOG.md'))`——Task 2 的守卫复用 `changelogSections`;纯函数 `changelogLinkProblems(md, repo)`(返回问题字符串数组,无问题即 `[]`);三条新用例:`every CHANGELOG version heading has one link reference comparing it with the version before it`、`the link-reference guard decides every CHANGELOG state it can meet`、`the newest released CHANGELOG section is the manifests' version`。

- [x] **Step 1: 写出探针脚本**

把下面这段代码逐字写到 `<workspace>/probe.mjs`(它在一次性副本里施加变异并打印每条失败用例;worktree 本身不会被碰):

```js
// probe.mjs — CHANGELOG / manifest mutation probe for the release-discipline-ci plan.
// usage: node probe.mjs <worktree root> <main repo root> <mutation> [<mutation> ...]
// For every mutation: copy the working tree of <worktree root> as it stands — uncommitted edits included, one copy per
// tracked path — into one throwaway copy (git init → git add → commit), fetch the release tags from <main repo root>,
// apply the mutation inside the copy, run the three
// CHANGELOG-reading test files there and print each failing test with its message. <worktree root> is never
// touched; the copy is removed at the end. Mutations 'none' (no change), 'N8' (tag v0.9.1 deleted in the copy) and
// 'NOTAGS' (every tag deleted in the copy) exist for the released-section guard.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const [worktree, mainRepo, ...mutations] = process.argv.slice(2);
if (!worktree || !mainRepo || mutations.length === 0) throw new Error('usage: node probe.mjs <worktree root> <main repo root> <mutation> [...]');
const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const gitOk = (args, cwd) => { const r = run('git', args, cwd); if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${r.stderr}`); return r.stdout; };

const copy = mkdtempSync(join(tmpdir(), 'speccode-probe-'));
try {
  // the working tree as it stands: every tracked path is copied as it is on disk (the probe is called before the
  // task's commit, so `git archive HEAD` would show the tree without the task's edits)
  const tracked = gitOk(['ls-files', '-z'], worktree).split('\0').filter(Boolean);
  for (const rel of tracked) {
    mkdirSync(dirname(join(copy, rel)), { recursive: true });
    copyFileSync(join(worktree, rel), join(copy, rel));
  }
  gitOk(['init', '-q'], copy);
  gitOk(['add', '-A'], copy);
  gitOk(['-c', 'user.name=probe', '-c', 'user.email=probe@example.com', 'commit', '-q', '-m', 'probe base'], copy);
  const fetchTags = () => gitOk(['fetch', '-q', mainRepo, '+refs/tags/*:refs/tags/*'], copy);
  fetchTags();

  const CL = 'CHANGELOG.md';
  const MANIFESTS = ['package.json', '.claude-plugin/plugin.json', '.zcode-plugin/plugin.json'];
  for (const rel of [CL, ...MANIFESTS]) copyFileSync(join(copy, rel), join(copy, `${rel}.pristine`));
  const restore = () => {
    for (const rel of [CL, ...MANIFESTS]) copyFileSync(join(copy, `${rel}.pristine`), join(copy, rel));
    for (const t of gitOk(['tag', '--list'], copy).split('\n').filter(Boolean)) gitOk(['tag', '-d', t], copy);
    fetchTags();
  };
  const text = () => readFileSync(join(copy, CL), 'utf8');
  const put = (t) => writeFileSync(join(copy, CL), t);
  const replaceOnce = (t, from, to) => {
    if (!t.includes(from)) throw new Error(`mutation: 「${from.slice(0, 60)}」 not found`);
    return t.replace(from, to);
  };
  const setVersions = (v) => {
    for (const m of MANIFESTS) { const j = JSON.parse(readFileSync(join(copy, m), 'utf8')); j.version = v; writeFileSync(join(copy, m), `${JSON.stringify(j, null, 2)}\n`); }
  };
  const section = (t, v) => { const s = t.split(/^## /m).slice(1).find((x) => x.startsWith(`[${v}]`)); if (s === undefined) throw new Error(`no section ${v}`); return s; };
  const MUTATIONS = {
    none: () => {},
    // link references
    L1: () => put(replaceOnce(text(), '[0.9.2]: https://github.com/vip-pan/speccode/compare/v0.9.1...v0.9.2', '[0.9.2]: https://github.com/vip-pan/speccode/compare/v0.9.0...v0.9.2')),
    L2: () => put(replaceOnce(text(), '[0.7.1]: https://github.com/vip-pan/speccode/compare/v0.7.0...v0.7.1\n', '')),
    L3: () => put(`${text()}[9.9.9]: https://github.com/vip-pan/speccode/compare/v0.9.2...v9.9.9\n`),
    L4: () => put(replaceOnce(text(), '[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.2...HEAD', '[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.1...HEAD')),
    L5: () => put(replaceOnce(text(), '## [0.9.2] - 2026-12-04', '## [0.9.2]')),
    L6: () => put(replaceOnce(text(), '[0.1.0]: https://github.com/vip-pan/speccode/commit/99797ad', '[0.1.0]: https://github.com/vip-pan/speccode/compare/v0.0.9...v0.1.0')),
    L7: () => put(replaceOnce(text(), 'compare/99797ad...v0.2.0', 'compare/v0.1.0...v0.2.0')),
    L8: () => put(`${text()}[0.9.2]: https://github.com/vip-pan/speccode/compare/v0.9.1...v0.9.2\n`),
    L9: () => put(replaceOnce(text(), '## [0.9.2] - 2026-12-04', '## [0.9.3] - 2026-12-05')),
    L10: () => put(replaceOnce(text(), '[0.9.2]: https://github.com/vip-pan/speccode/compare/v0.9.1...v0.9.2', '[0.9.2]: https://github.com/vip-pan/speccode/compare/v0.9.1...v0.9.3')),
    L11: () => put(replaceOnce(text(), '[0.9.2]: https://github.com/vip-pan/speccode/compare/v0.9.1...v0.9.2', '[0.9.2]: https://github.com/vip-pan/other-repo/compare/v0.9.1...v0.9.2')),
    L12: () => put(`## [Unreleased]\n\n- Fixed: 一条新条目。\n\n${replaceOnce(text(), '[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.2...HEAD\n', '')}`),
    // newest released section == manifests
    S1: () => put(`## [Unreleased]\n\n- Fixed: 正常开发状态下的一条新条目。\n\n${text()}`),
    S3: () => setVersions('0.9.1'),
    S4b: () => put(`## [0.9.3] - 2026-12-05\n\n> EN: next release.\n\n- Fixed: 新条目。\n\n${replaceOnce(replaceOnce(text(), '[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.2...HEAD', '[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.3...HEAD'), '[0.9.2]: https://github.com/vip-pan/speccode/compare/v0.9.1...v0.9.2', '[0.9.3]: https://github.com/vip-pan/speccode/compare/v0.9.2...v0.9.3\n[0.9.2]: https://github.com/vip-pan/speccode/compare/v0.9.1...v0.9.2')}`),
    S6: () => { setVersions('0.9.2'); writeFileSync(join(copy, '.zcode-plugin/plugin.json'), `${JSON.stringify({ ...JSON.parse(readFileSync(join(copy, '.zcode-plugin/plugin.json'), 'utf8')), version: '0.9.1' }, null, 2)}\n`); },
    // released sections after their tag
    N1: () => { const s = section(text(), '0.9.1'); put(replaceOnce(text(), s, s.split('\n').filter((l) => !l.startsWith('- Changed: `finishing-feature` 新增「PR 阶段的修正')).join('\n'))); },
    N2: () => { const s = section(text(), '0.9.2'); put(replaceOnce(text(), s, s.replace(/^(\[0\.9\.2\][^\n]*\n\n)> EN:[^\n]*\n\n/, '$1'))); },
    N3: () => put(replaceOnce(text(), '## [0.9.2] - 2026-12-04', '## [0.9.2] - 2026-12-05')),
    N4: () => { const s = section(text(), '0.8.0'); put(replaceOnce(text(), `## ${s}`, '')); },
    N5: () => { const s = section(text(), '0.2.4'); put(replaceOnce(text(), s, s.replace(/^- \*\*plan 进度勾选\*\*[^\n]*\n/m, ''))); },
    N6: () => { const s = section(text(), '0.2.4'); put(replaceOnce(text(), s, s.replace(/^(\[0\.2\.4\][^\n]*\n\n)> EN:[^\n]*\n/, '$1> EN: 被改写的摘要。\n'))); },
    N7: () => put(replaceOnce(text(), '[0.5.0]: https://github.com/vip-pan/speccode/compare/v0.4.0...v0.5.0\n', '')),
    N8: () => { for (const t of gitOk(['tag', '--list'], copy).split('\n').filter(Boolean)) gitOk(['tag', '-d', t], copy); fetchTags(); gitOk(['tag', '-d', 'v0.9.1'], copy); },
    NOTAGS: () => { for (const t of gitOk(['tag', '--list'], copy).split('\n').filter(Boolean)) gitOk(['tag', '-d', t], copy); },
  };

  const NOISE = /^\s+at |generatedMessage|^\s+(code|name|operator|actual|expected|stack):|^\s*[\[\]{}]+\s*$|^\s*[+-]\s*[\[\]]\s*$|^\s*$/;
  for (const mutation of mutations) {
    if (!(mutation in MUTATIONS)) throw new Error(`unknown mutation ${mutation}`);
    restore();
    MUTATIONS[mutation]();
    const r = run('node', ['--test', 'tests/docs-alignment.test.mjs', 'tests/zcode-adapter.test.mjs'], copy);
    const out = r.stdout;
    const pass = [...out.matchAll(/^✔ /gm)].length;
    const blocks = out.slice(out.indexOf('✖ failing tests:')).split(/^test at /m).slice(1);
    console.log(`[${mutation}] pass ${pass}, fail ${blocks.length}`);
    for (const b of blocks) {
      const lines = b.split('\n');
      console.log(`    ✖ ${lines[0]}`);
      console.log(`        ${(lines[1] ?? '').replace(/^✖ /, '').replace(/ \(\d+(\.\d+)?ms\)$/, '')}`);
      const detail = lines.slice(2).filter((l) => !NOISE.test(l)).map((l) => l.trim().replace(/^AssertionError \[ERR_ASSERTION\]: /, '')).filter(Boolean);
      for (const l of detail.slice(0, 6)) console.log(`          ${l.slice(0, 300)}`);
    }
  }
} finally {
  rmSync(copy, { recursive: true, force: true });
  console.log(`copy removed: ${copy}`);
}
```

- [x] **Step 2: 确认缺口存在**

Run: `node <workspace>/probe.mjs <worktree 根> <主仓根> none L1 L4 S3 N1`
Expected: 五行全是 `pass 21, fail 0`——现有测试对「链接基线写错」「`[Unreleased]` 基线停留在上一版」「三处 manifest 同时落后」「已发布段被删一条条目」全部放行(N1 留给 Task 2),最后是 `copy removed: …`。

- [x] **Step 3: 写出补丁并施加**

把下面的补丁逐字写到 `<workspace>/B-task1.patch`,然后 `git -C <worktree 根> apply --check <workspace>/B-task1.patch && git -C <worktree 根> apply <workspace>/B-task1.patch`:

```diff
diff --git a/tests/docs-alignment.test.mjs b/tests/docs-alignment.test.mjs
index 1367d69..6480ab0 100644
--- a/tests/docs-alignment.test.mjs
+++ b/tests/docs-alignment.test.mjs
@@ -131,10 +131,17 @@ test('the facade documents carry no retired vocabulary outside the listed retire
   }
 });
 
+// The version the three manifests carry, and the CHANGELOG as one entry per version heading, newest first
+// ([Unreleased] included while it has a heading of its own) — read the same way by the no-version guard below and
+// by the CHANGELOG guards further down
+const MANIFESTS = ['package.json', '.claude-plugin/plugin.json', '.zcode-plugin/plugin.json'];
+const manifestVersions = () => new Set(MANIFESTS.map((rel) => JSON.parse(read(rel)).version));
+const changelogSections = (md = read('CHANGELOG.md')) => md.split(/^## /m).slice(1).filter((s) => s.startsWith('['));
+
 test('the facade documents hardcode no version and no test count', () => {
   // every x.y.z literal is a version of something: the only one allowed is the third-party methodology port
   const THIRD_PARTY = ['6.2.0'];
-  const versions = new Set(['package.json', '.claude-plugin/plugin.json', '.zcode-plugin/plugin.json'].map((rel) => JSON.parse(read(rel)).version));
+  const versions = manifestVersions();
   // not `{ ...README, ...DESIGN }`: both maps have the keys en/cn and the spread would drop the READMEs
   for (const [name, text] of [['README.md', README.en], ['README_CN.md', README.cn], ['docs/DESIGN.md', DESIGN.en], ['docs/DESIGN_CN.md', DESIGN.cn], ['CONTRIBUTING.md', read('CONTRIBUTING.md')], ['support/speccode-workflow/SKILL.md', read('support/speccode-workflow/SKILL.md')]]) {
     for (const v of versions) assert.ok(!text.includes(v), `${name} does not hardcode the plugin version ${v}`);
@@ -142,8 +149,7 @@ test('the facade documents hardcode no version and no test count', () => {
     for (const m of text.matchAll(/\b\d{2,}\/\d{2,}\b/g)) assert.fail(`${name} looks like a test count: ${m[0]}`);
     for (const m of text.matchAll(/\b\d+\s*(passing\s+|failing\s+)?(tests?|test cases)\b|\d+\s*个\s*(测试(用例)?|用例)/g)) assert.fail(`${name} looks like a test count: ${m[0]}`);
   }
-  // One entry per version heading, newest first
-  const sections = read('CHANGELOG.md').split(/^## /m).slice(1).filter((s) => s.startsWith('['));
+  const sections = changelogSections();
   // the release discipline the spec states: a version bump never lands without its CHANGELOG section
   for (const v of versions) assert.ok(sections.some((s) => s.startsWith(`[${v}]`)), `the CHANGELOG carries the section of version ${v}`);
   // the one version statement the design document makes is derived, not typed (contractUpgradeProblems below)
@@ -235,6 +241,122 @@ test('the contract-upgrade guard decides every CHANGELOG state it can meet', ()
   assert.deepEqual(run([unreleased(Array.from({ length: 11 }, (_, i) => [4 + i, 5 + i])), three], saidOnce(4, 15), 15), ['the count words cover the number of bumps']);
 });
 
+// CHANGELOG link references — what no guard read before. The "carries the section" assertion above is satisfied by a
+// section of the manifests' version wherever it sits; which comparison each version links, whether [Unreleased]
+// still starts at the newest release, and whether a heading carries its date suffix were checked by reading the file
+// at every release (the 0.9.1 and 0.9.2 release chores both recorded a wrong or stale link as a probe that stayed
+// green). One reference per version heading, comparing it with the version before it. The first release has no tag
+// before it: it links the commit it was published from, and the release above it compares from that commit.
+// [Unreleased] is referenced with no heading of its own right after a release — allowed — but it must compare the
+// newest release with HEAD. Pure: the real-file test and the state table below both call it.
+const REPO_URL = JSON.parse(read('package.json')).repository.url.replace(/^git\+/, '').replace(/\.git$/, '');
+const RELEASED_HEADING = /^## \[(\d+\.\d+\.\d+)\] - \d{4}-\d{2}-\d{2}$/;
+const LINK_REFERENCE = /^\[([^\]\n]+)\]: (\S+)$/;
+const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
+
+function changelogLinkProblems(md, repo) {
+  const problems = [];
+  const lines = md.split('\n');
+  for (const h of lines.filter((l) => l.startsWith('## [') && l !== '## [Unreleased]' && !RELEASED_HEADING.test(l))) {
+    problems.push(`not a release heading (## [x.y.z] - YYYY-MM-DD): ${h}`);
+  }
+  const released = lines.flatMap((l) => RELEASED_HEADING.exec(l)?.slice(1) ?? []);
+  const refs = new Map();
+  for (const line of lines) {
+    const m = LINK_REFERENCE.exec(line);
+    if (!m) continue;
+    if (refs.has(m[1])) problems.push(`[${m[1]}] has two link references`);
+    refs.set(m[1], m[2]);
+  }
+  const linkOf = (name) => {
+    const url = refs.get(name);
+    if (url === undefined) return null;
+    const c = new RegExp(`^${escapeRegExp(repo)}/compare/(\\S+)\\.\\.\\.(\\S+)$`).exec(url);
+    if (c) return { from: c[1], to: c[2] };
+    const k = new RegExp(`^${escapeRegExp(repo)}/commit/([0-9a-f]{7,40})$`).exec(url);
+    return k ? { commit: k[1] } : {};
+  };
+  const [newest] = released;
+  const first = released.at(-1);
+  const firstLink = first === undefined ? null : linkOf(first);
+  released.forEach((v, i) => {
+    const link = linkOf(v);
+    if (link === null) { problems.push(`[${v}] has no link reference`); return; }
+    if (v === first) {
+      // the first release: no tag before it — it links the commit it was published from (or compares up to itself
+      // when an earlier tag exists)
+      if (link.commit === undefined && link.to !== `v${v}`) problems.push(`[${v}] is the first release: link the commit it was published from, or compare up to v${v}`);
+      return;
+    }
+    const older = released[i + 1];
+    if (link.to === undefined) { problems.push(`[${v}] does not link a comparison: ${refs.get(v)}`); return; }
+    const from = older === first && firstLink?.commit !== undefined ? firstLink.commit : `v${older}`;
+    if (link.to !== `v${v}`) problems.push(`[${v}] compares up to ${link.to}, not v${v}`);
+    if (link.from !== from) problems.push(`[${v}] compares from ${link.from}, not ${from}`);
+  });
+  const unreleased = linkOf('Unreleased');
+  const unreleasedHeading = lines.includes('## [Unreleased]');
+  if (unreleased === null && unreleasedHeading) problems.push('[Unreleased] has no link reference');
+  if (unreleased !== null && newest !== undefined && (unreleased.from !== `v${newest}` || unreleased.to !== 'HEAD')) {
+    problems.push(`[Unreleased] compares v${newest}...HEAD, not ${refs.get('Unreleased')}`);
+  }
+  for (const name of refs.keys()) if (name !== 'Unreleased' && !released.includes(name)) problems.push(`[${name}] is referenced but has no heading`);
+  return problems;
+}
+
+test('every CHANGELOG version heading has one link reference comparing it with the version before it', () => {
+  assert.deepEqual(changelogLinkProblems(read('CHANGELOG.md'), REPO_URL), []);
+});
+
+test('the link-reference guard decides every CHANGELOG state it can meet', () => {
+  const R = 'https://github.com/o/r';
+  // one synthetic section per heading, then the link references at the end of the file
+  const log = (headings, ...refs) => [...headings.map((h) => (h === 'Unreleased' ? `## [Unreleased]` : `## [${h}] - 2026-12-05`) + '\n\nbody\n'), ...refs].join('\n');
+  const compare = (name, from, to) => `[${name}]: ${R}/compare/${from}...${to}`;
+  const run = (md) => changelogLinkProblems(md, R);
+  const first = `[0.1.0]: ${R}/commit/abc1234`;
+  const headings = ['Unreleased', '2.0.0', '1.0.0', '0.1.0'];
+  // today's shape: the first release links its commit, the release above it compares from that commit
+  assert.deepEqual(run(log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first)), []);
+  // the first release compared from an earlier tag: the release above it compares from v of the first release
+  assert.deepEqual(run(log(['2.0.0', '1.0.0', '0.1.0'], compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'v0.1.0', 'v1.0.0'), compare('0.1.0', 'v0.0.9', 'v0.1.0'))), []);
+  // the chain: a baseline that is not the version below, an endpoint that is not the section's own version, and the
+  // release above the first one no longer comparing from the commit the first release links
+  const rest = [compare('Unreleased', 'v2.0.0', 'HEAD'), compare('1.0.0', 'abc1234', 'v1.0.0'), first];
+  assert.deepEqual(run(log(headings, compare('2.0.0', 'v0.1.0', 'v2.0.0'), ...rest)), ['[2.0.0] compares from v0.1.0, not v1.0.0']);
+  assert.deepEqual(run(log(headings, compare('2.0.0', 'v1.0.0', 'v2.0.1'), ...rest)), ['[2.0.0] compares up to v2.0.1, not v2.0.0']);
+  assert.deepEqual(run(log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), compare('0.1.0', 'v0.0.9', 'v0.1.0'))), ['[1.0.0] compares from abc1234, not v0.1.0']);
+  // [Unreleased] follows the newest heading
+  assert.deepEqual(run(log(headings, compare('Unreleased', 'v1.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first)),
+    ['[Unreleased] compares v2.0.0...HEAD, not https://github.com/o/r/compare/v1.0.0...HEAD']);
+  // a heading without its reference, and a reference without its heading
+  assert.deepEqual(run(log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), first)), ['[1.0.0] has no link reference']);
+  assert.deepEqual(run(log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first, compare('9.9.9', 'v2.0.0', 'v9.9.9'))),
+    ['[9.9.9] is referenced but has no heading']);
+  // a reference into another repository, and two references for one version
+  assert.deepEqual(run(log(['2.0.0', '1.0.0', '0.1.0'], '[2.0.0]: https://github.com/other/other/compare/v1.0.0...v2.0.0', compare('1.0.0', 'abc1234', 'v1.0.0'), first)),
+    ['[2.0.0] does not link a comparison: https://github.com/other/other/compare/v1.0.0...v2.0.0']);
+  assert.deepEqual(run(log(['2.0.0'], compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('2.0.0', 'v1.0.0', 'v2.0.0'))), ['[2.0.0] has two link references']);
+  // a heading without its date suffix leaves the chain: its reference is an orphan and [Unreleased] has nothing to
+  // compare from
+  const dated = log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first);
+  assert.deepEqual(run(dated.replace('## [2.0.0] - 2026-12-05', '## [2.0.0]')),
+    ['not a release heading (## [x.y.z] - YYYY-MM-DD): ## [2.0.0]', '[Unreleased] compares v1.0.0...HEAD, not https://github.com/o/r/compare/v2.0.0...HEAD', '[2.0.0] is referenced but has no heading']);
+  // a [Unreleased] heading needs its reference; the reference alone is the state right after a release
+  assert.deepEqual(run(log(headings, compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first)), ['[Unreleased] has no link reference']);
+  assert.deepEqual(run(log(['2.0.0', '1.0.0', '0.1.0'], compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first)), []);
+});
+
+// The "carries the section" assertion above lets two states through: three manifests left behind by a release while
+// the heading above already names the next version (recorded as a surviving probe by the 0.9.1 and the 0.9.2
+// release chores), and a CHANGELOG finalized ahead of the manifests. The first section that is not [Unreleased]
+// is exactly the manifests' version — while [Unreleased] collects entries between releases, that is still the
+// version the manifests carry
+test('the newest released CHANGELOG section is the manifests\' version', () => {
+  const newestReleased = changelogSections().find((s) => !s.startsWith('[Unreleased]')) ?? '';
+  assert.deepEqual([...manifestVersions()], [/^\[([^\]]+)\]/.exec(newestReleased)?.[1]], 'the first section that is not [Unreleased] is the version the three manifests carry');
+});
+
 // the release discipline prose is where a release chore starts from. The pin reads the checklist subsection only:
 // the rules paragraph above it has always mentioned the tag and the GitHub Release, so a whole-section search
 // stayed green when either step was deleted
```

- [x] **Step 4: 运行确认通过**

Run: `cd <worktree 根> && { node --test tests/docs-alignment.test.mjs tests/zcode-adapter.test.mjs; }`
Expected: 24 / 24(21 + 3 条新用例)。

Run: `node <workspace>/probe.mjs <worktree 根> <主仓根> none S1 N1 L1 L2 L3 L4 L5 L6 L7 L8 L9 L10 L11 L12 S3 S4b S6`
Expected(每行 `[变异] pass N, fail M`):

| 变异 | pass / fail | 失败消息(节选) |
|---|---|---|
| `none`、`S1`(正常开发:`[Unreleased]` 带一条新条目)、`N1`(留给 Task 2) | 24 / 0 | — |
| `L1` | 23 / 1 | `[0.9.2] compares from v0.9.0, not v0.9.1` |
| `L2` | 23 / 1 | `[0.7.1] has no link reference` |
| `L3` | 23 / 1 | `[9.9.9] is referenced but has no heading` |
| `L4` | 23 / 1 | `[Unreleased] compares v0.9.2...HEAD, not …v0.9.1...HEAD` |
| `L5` | 23 / 1 | `not a release heading (## [x.y.z] - YYYY-MM-DD): ## [0.9.2]`(同一用例另报两条) |
| `L6` | 23 / 1 | `[0.2.0] compares from 99797ad, not v0.1.0` |
| `L7` | 23 / 1 | `[0.2.0] compares from v0.1.0, not 99797ad` |
| `L8` | 23 / 1 | `[0.9.2] has two link references` |
| `L9` | 21 / 3 | 链接引用守卫 3 条消息;最新发布段守卫 `actual 0.9.2 / expected 0.9.3`;原有的版本段守卫 |
| `L10` | 23 / 1 | `[0.9.2] compares up to v0.9.3, not v0.9.2` |
| `L11` | 23 / 1 | `[0.9.2] does not link a comparison: …other-repo/compare/v0.9.1...v0.9.2` |
| `L12` | 23 / 1 | `[Unreleased] has no link reference` |
| `S3` | 23 / 1 | `the first section that is not [Unreleased] is the version the three manifests carry`(actual `0.9.1` / expected `0.9.2`) |
| `S4b` | 23 / 1 | 同上(actual `0.9.2` / expected `0.9.3`) |
| `S6` | 21 / 3 | 最新发布段守卫 + `tests/zcode-adapter.test.mjs` 的两条同步守卫 |

- [x] **Step 5: 全量**

Run: `cd <worktree 根> && { node --test ./tests/*.test.mjs; }`
Expected: 289 / 289。

- [x] **Step 6: 提交**

```bash
git -C <worktree 根> add tests/docs-alignment.test.mjs && git -C <worktree 根> commit -m "test(docs): guard the CHANGELOG link references and the newest released section" -- tests/docs-alignment.test.mjs
```

---

### Task 2: 已发布段守卫(以 tag 快照为参照,缺 tag 时 fail-closed)

**Files:**
- Modify: `tests/docs-alignment.test.mjs`
- Create(不进 git): `<workspace>/B-task2.patch`

**Interfaces:**
- Consumes: Task 1 的 `changelogSections`、`MANIFESTS`。
- Produces: 纯函数 `releasedSectionProblems({ sections, tags, commitLinked, summaryBackfilled })`(返回问题字符串数组)、`taggedChangelogs(root = ROOT)`(版本 → tag 上的 CHANGELOG 全文)、`sectionBody(section)`;常量 `COMMIT_LINKED`、`SUMMARY_BACKFILLED`;两条新用例:`no released CHANGELOG section lost entries after its tag`、`the released-section guard decides every CHANGELOG state it can meet`。

- [x] **Step 1: 写出补丁并施加**

把下面的补丁逐字写到 `<workspace>/B-task2.patch`,然后 `git -C <worktree 根> apply --check <workspace>/B-task2.patch && git -C <worktree 根> apply <workspace>/B-task2.patch`(它接在 Task 1 的结果之后,单独施加会失败):

```diff
diff --git a/tests/docs-alignment.test.mjs b/tests/docs-alignment.test.mjs
index 6480ab0..ff39b61 100644
--- a/tests/docs-alignment.test.mjs
+++ b/tests/docs-alignment.test.mjs
@@ -3,6 +3,7 @@
 // Before lite-engine-docs these documents were guarded by nothing and had drifted behind every unreleased change.
 import { test } from 'node:test';
 import assert from 'node:assert/strict';
+import { spawnSync } from 'node:child_process';
 import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
 import { join, dirname, basename } from 'node:path';
 import { fileURLToPath } from 'node:url';
@@ -357,6 +358,113 @@ test('the newest released CHANGELOG section is the manifests\' version', () => {
   assert.deepEqual([...manifestVersions()], [/^\[([^\]]+)\]/.exec(newestReleased)?.[1]], 'the first section that is not [Unreleased] is the version the three manifests carry');
 });
 
+// A released section is history: once its tag exists nothing may edit or drop its entries — the 0.9.1 release chore
+// recorded a deleted entry as a probe that stayed green, the 0.9.2 one a deleted summary line. The reference is the
+// tag itself (git show v<version>:CHANGELOG.md), so no table is kept by hand. What is compared is the body of the
+// section: not the heading (its date is a convention of the release chore, not part of the entries) and not the link
+// references that trail the last section of the file (the parser hands them to that section, and they change at
+// every release). Three releases gained their English summary line after their tag (7b72560, first shipped in
+// v0.2.6): for them the entries are compared without it. That list does not grow — the summary line is written by
+// the release chore that finalizes the section, before the tag.
+//
+// Fails closed on a missing tag: the default CI checkout fetches one commit and no tags, an archive copy has none,
+// and an empty comparison would read exactly like "unchanged". Two releases legitimately have no tag — the newest
+// one (merged, tag not pushed yet) and the first one: the CHANGELOG says so itself by linking the commit it was
+// published from instead of a comparison. Every other missing tag is reported. The remedy is to fetch the tags:
+// `fetch-tags: true` (or `fetch-depth: 0`) on actions/checkout in CI, `git fetch <source> '+refs/tags/*:refs/tags/*'`
+// in a copy.
+const COMMIT_LINKED = /^\[(\d+\.\d+\.\d+)\]: \S+\/commit\/[0-9a-f]{7,40}$/m;
+// the body of a section: everything but its heading line, without the link references trailing the last section
+const sectionBody = (section) => section.replace(/^[^\n]*\n/, '').replace(/(?:\n\[[^\]\n]+\]: \S+)+\s*$/, '').trim();
+const SUMMARY_BACKFILLED = new Set(['0.2.3', '0.2.4', '0.2.5']);
+const withoutSummary = (body) => body.replace(/^> EN:[^\n]*\n+/, '');
+
+// the CHANGELOG as it was at tag v<version>, for every release tag the checkout has (the tags of this repository:
+// a copy or a shallow clone without them makes the guard fail closed)
+const taggedChangelogs = (root = ROOT) => {
+  const git = (...args) => {
+    const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
+    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.error || r.stderr.trim()}`);
+    return r.stdout;
+  };
+  const out = {};
+  for (const name of git('tag', '--list', 'v*').split('\n').filter((n) => /^v\d+\.\d+\.\d+$/.test(n))) out[name.slice(1)] = git('show', `${name}:CHANGELOG.md`);
+  return out;
+};
+
+function releasedSectionProblems({ sections, tags, commitLinked = [], summaryBackfilled = SUMMARY_BACKFILLED }) {
+  const problems = [];
+  const inTree = sections.flatMap((s) => /^\[(\d+\.\d+\.\d+)\]/.exec(s)?.slice(1) ?? []);
+  const [newest] = inTree;
+  for (const v of [...new Set([...inTree, ...Object.keys(tags)])]) {
+    if (commitLinked.includes(v)) continue;
+    const now = sections.find((s) => s.startsWith(`[${v}]`));
+    const atTag = tags[v];
+    if (atTag === undefined) {
+      // the newest release may not be tagged yet (merged, tag not pushed); every other missing tag fails closed
+      if (v !== newest) problems.push(`tag v${v} is missing: this guard reads every released section from its tag (in CI: fetch-tags: true or fetch-depth: 0)`);
+      continue;
+    }
+    const then = changelogSections(atTag).find((s) => s.startsWith(`[${v}]`));
+    if (then === undefined) { problems.push(`tag v${v} carries no [${v}] section`); continue; }
+    if (now === undefined) { problems.push(`the [${v}] section is gone: tag v${v} carries it`); continue; }
+    const [nowBody, thenBody] = [sectionBody(now), sectionBody(then)];
+    const same = summaryBackfilled.has(v) ? withoutSummary(nowBody) === thenBody : nowBody === thenBody;
+    if (!same) problems.push(`the [${v}] section differs from tag v${v}: its entries were edited or removed after the release`);
+  }
+  return problems;
+}
+
+test('no released CHANGELOG section lost entries after its tag', () => {
+  const md = read('CHANGELOG.md');
+  const commitLinked = [...md.matchAll(new RegExp(COMMIT_LINKED.source, 'gm'))].map((m) => m[1]);
+  assert.deepEqual(releasedSectionProblems({ sections: changelogSections(md), tags: taggedChangelogs(), commitLinked }), []);
+});
+
+test('the released-section guard decides every CHANGELOG state it can meet', () => {
+  const R = 'https://github.com/o/r';
+  // one released section: a dated heading, its summary line, one entry
+  const body = (v, text) => `## [${v}] - 2026-12-04\n\n> EN: ${v}\n\n- Fixed: ${text}\n`;
+  const refs = (top) => `[Unreleased]: ${R}/compare/v${top}...HEAD\n[${top}]: ${R}/compare/v1.0.0...v${top}\n`;
+  // newest first: 2.0.0 is not tagged yet, 1.0.0 is, 0.1.0 is the first release — it links its commit and has no tag
+  const now = `${body('2.0.0', 'two')}\n${body('1.0.0', 'one')}\n${body('0.1.0', 'first')}\n${refs('2.0.0')}[0.1.0]: ${R}/commit/abc1234\n`;
+  const at = { '1.0.0': `${body('1.0.0', 'one')}\n${body('0.1.0', 'first')}\n${refs('1.0.0')}[0.1.0]: ${R}/commit/abc1234\n` };
+  const run = (sections, tags, summaryBackfilled) => releasedSectionProblems({ sections, tags, commitLinked: ['0.1.0'], summaryBackfilled });
+  const MISSING = 'tag v1.0.0 is missing: this guard reads every released section from its tag (in CI: fetch-tags: true or fetch-depth: 0)';
+  const EDITED = 'the [1.0.0] section differs from tag v1.0.0: its entries were edited or removed after the release';
+  // unchanged: the newest release has no tag yet, the first release never has one
+  assert.deepEqual(run(changelogSections(now), at), []);
+  // an entry removed after the release, the summary line removed, the whole section gone
+  assert.deepEqual(run(changelogSections(now.replace('- Fixed: one\n', '')), at), [EDITED]);
+  assert.deepEqual(run(changelogSections(now.replace('> EN: 1.0.0\n\n', '')), at), [EDITED]);
+  assert.deepEqual(run(changelogSections(now).filter((s) => !s.startsWith('[1.0.0]')), at), ['the [1.0.0] section is gone: tag v1.0.0 carries it']);
+  // a missing tag fails closed for every release but the newest
+  assert.deepEqual(run(changelogSections(now), {}), [MISSING]);
+  // the newest release is compared as soon as its tag exists
+  const allTagged = { ...at, '2.0.0': `${body('2.0.0', 'two')}\n${body('1.0.0', 'one')}\n${body('0.1.0', 'first')}\n` };
+  assert.deepEqual(run(changelogSections(now), allTagged), []);
+  assert.deepEqual(run(changelogSections(now.replace('- Fixed: two\n', '')), allTagged), ['the [2.0.0] section differs from tag v2.0.0: its entries were edited or removed after the release']);
+  // a tag whose snapshot does not carry the section of its own version
+  assert.deepEqual(run(changelogSections(now), { '1.0.0': `${body('0.1.0', 'first')}\n` }), ['tag v1.0.0 carries no [1.0.0] section']);
+  // another date in the heading is not a change of the entries
+  assert.deepEqual(run(changelogSections(now.replace('[1.0.0] - 2026-12-04', '[1.0.0] - 2027-01-01')), at), []);
+  // the link references that trail the last section of the file are not part of its entries
+  const lastNow = `${body('2.0.0', 'two')}\n${body('1.0.0', 'one')}\n${refs('2.0.0')}`;
+  const lastAt = { '1.0.0': `${body('1.0.0', 'one')}\n${refs('1.0.0')}` };
+  assert.deepEqual(releasedSectionProblems({ sections: changelogSections(lastNow), tags: lastAt }), []);
+  assert.deepEqual(releasedSectionProblems({ sections: changelogSections(lastNow.replace('- Fixed: one\n', '')), tags: lastAt }),
+    ['the [1.0.0] section differs from tag v1.0.0: its entries were edited or removed after the release']);
+  // a release whose summary line was backfilled after its tag: the entries are compared without it
+  const backfilledNow = `${body('2.0.0', 'two')}\n${body('1.0.0', 'one')}\n${refs('2.0.0')}`;
+  const backfilledAt = { '1.0.0': `## [1.0.0] - 2026-12-04\n\n- Fixed: one\n` };
+  assert.deepEqual(run(changelogSections(backfilledNow), backfilledAt, new Set(['1.0.0'])), []);
+  assert.deepEqual(run(changelogSections(backfilledNow.replace('- Fixed: one\n', '')), backfilledAt, new Set(['1.0.0'])), [EDITED]);
+  assert.deepEqual(run(changelogSections(backfilledNow), backfilledAt, new Set()), [EDITED]);
+  // the default list names the three releases that really gained their line after the tag
+  assert.deepEqual(run(changelogSections(backfilledNow.replaceAll('1.0.0', '0.2.4')), { '0.2.4': `## [0.2.4] - 2026-12-04\n\n- Fixed: one\n` }), []);
+  assert.deepEqual(run(changelogSections(backfilledNow.replaceAll('1.0.0', '0.2.6')), { '0.2.6': `## [0.2.6] - 2026-12-04\n\n- Fixed: one\n` }), [EDITED.replaceAll('1.0.0', '0.2.6')]);
+});
+
 // the release discipline prose is where a release chore starts from. The pin reads the checklist subsection only:
 // the rules paragraph above it has always mentioned the tag and the GitHub Release, so a whole-section search
 // stayed green when either step was deleted
```

- [x] **Step 2: 运行确认通过**

Run: `cd <worktree 根> && { node --test tests/docs-alignment.test.mjs tests/zcode-adapter.test.mjs; }`
Expected: 26 / 26。

Run: `node <workspace>/probe.mjs <worktree 根> <主仓根> none N1 N2 N3 N4 N5 N6 N7 N8 NOTAGS`
Expected:

| 变异 | pass / fail | 说明 |
|---|---|---|
| `none` | 26 / 0 | 基线 |
| `N1`(删掉 `[0.9.1]` 的一条条目) | 25 / 1 | `the [0.9.1] section differs from tag v0.9.1: its entries were edited or removed after the release` |
| `N2`(删掉 `[0.9.2]` 的英文摘要行) | 25 / 1 | `the [0.9.2] section differs from tag v0.9.2: …` |
| `N3`(只把 `[0.9.2]` 的标题日期改成 12-05) | 26 / 0 | **按设计不红**:标题日期不参与比较(0.9.2 的日期保持定稿当天) |
| `N4`(整段删掉 `[0.8.0]`) | 24 / 2 | 本守卫 `the [0.8.0] section is gone: tag v0.8.0 carries it`;Task 1 的链接引用守卫同时报 2 条 |
| `N5`(删掉回填版本 `[0.2.4]` 的一条条目) | 25 / 1 | `the [0.2.4] section differs from tag v0.2.4: …` |
| `N6`(改写 `[0.2.4]` 的英文摘要行) | 26 / 0 | **已知不覆盖**:回填过摘要行的三个版本只比条目 |
| `N7`(只删文末的一条链接引用) | 25 / 1 | 本守卫不红(尾随引用已剥离);链接引用守卫 `[0.5.0] has no link reference` |
| `N8`(副本里删掉 tag v0.9.1) | 25 / 1 | `tag v0.9.1 is missing: this guard reads every released section from its tag (in CI: fetch-tags: true or fetch-depth: 0)` |
| `NOTAGS`(副本里删掉全部 tag) | 25 / 1 | 同一条用例,一次报 19 条「tag v<版本> is missing」(最新的 0.9.2 与首发的 0.1.0 除外) |

- [x] **Step 3: 全量**

Run: `cd <worktree 根> && { node --test ./tests/*.test.mjs; }`
Expected: 291 / 291(286 + 5)。

- [x] **Step 4: 提交**

```bash
git -C <worktree 根> add tests/docs-alignment.test.mjs && git -C <worktree 根> commit -m "test(docs): no released CHANGELOG section loses entries after its tag" -- tests/docs-alignment.test.mjs
```

---

### Task 3: 两个工作流——action 升到 Node 24 运行时并取回 tag

**Files:**
- Modify: `.github/workflows/test.yml`、`.github/workflows/npm-publish.yml`
- Create(不进 git): `<workspace>/B-task3.patch`

**Interfaces:**
- Consumes: Task 2 的守卫需要检出里有发布 tag。
- Produces: 两个工作流的 `actions/checkout@v7` + `fetch-tags: true`,`actions/setup-node@v7`;其余输入不变。

- [x] **Step 1: 写出补丁并施加**

把下面的补丁逐字写到 `<workspace>/B-task3.patch`,然后 `git -C <worktree 根> apply --check <workspace>/B-task3.patch && git -C <worktree 根> apply <workspace>/B-task3.patch`:

```diff
diff --git a/.github/workflows/npm-publish.yml b/.github/workflows/npm-publish.yml
index 34f5958..10963af 100644
--- a/.github/workflows/npm-publish.yml
+++ b/.github/workflows/npm-publish.yml
@@ -15,8 +15,12 @@ jobs:
   publish:
     runs-on: ubuntu-latest
     steps:
-      - uses: actions/checkout@v4
-      - uses: actions/setup-node@v4
+      - uses: actions/checkout@v7
+        with:
+          # the released-section guard of tests/docs-alignment.test.mjs reads every released CHANGELOG section
+          # from its tag: without the tags it fails closed
+          fetch-tags: true
+      - uses: actions/setup-node@v7
         with:
           node-version: 24
           registry-url: https://registry.npmjs.org
diff --git a/.github/workflows/test.yml b/.github/workflows/test.yml
index 980b3c9..91b5e1c 100644
--- a/.github/workflows/test.yml
+++ b/.github/workflows/test.yml
@@ -9,8 +9,12 @@ jobs:
   test:
     runs-on: ubuntu-latest
     steps:
-      - uses: actions/checkout@v4
-      - uses: actions/setup-node@v4
+      - uses: actions/checkout@v7
+        with:
+          # the released-section guard of tests/docs-alignment.test.mjs reads every released CHANGELOG section
+          # from its tag: without the tags it fails closed
+          fetch-tags: true
+      - uses: actions/setup-node@v7
         with:
           node-version: '24'
       - name: Run engine tests
```

- [x] **Step 2: 核对**

Run: `cd <worktree 根> && { git diff --stat && grep -n -E 'actions/checkout@|actions/setup-node@|fetch-tags|NODE_AUTH_TOKEN|registry-url|node-version' .github/workflows/test.yml .github/workflows/npm-publish.yml; }`
Expected: `git diff --stat` 只有这两个文件、各 8 行;grep 里两个文件各有 `actions/checkout@v7`、`fetch-tags: true`、`actions/setup-node@v7`;`npm-publish.yml` 里 `node-version: 24`、`registry-url: https://registry.npmjs.org`、`NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` 原样还在;`test.yml` 里 `node-version: '24'` 原样。

- [x] **Step 3: 全量**

Run: `cd <worktree 根> && { node --test ./tests/*.test.mjs; }`
Expected: 291 / 291(没有任何测试读工作流文件;工作流本身只能在 PR 的 CI 与下次推 tag 时验证——这是已知的验证不对称,不要试图在本地运行 Actions)。

- [x] **Step 4: 提交**

```bash
git -C <worktree 根> add .github/workflows/test.yml .github/workflows/npm-publish.yml && git -C <worktree 根> commit -m "ci: run checkout and setup-node on the Node 24 runtime and fetch the release tags" -- .github/workflows/test.yml .github/workflows/npm-publish.yml
```

---

### Task 4: README 的描述、发布纪律文本与守卫钉子

**Files:**
- Modify: `README.md`、`README_CN.md`(各第 151 行)、`support/speccode-workflow/SKILL.md`(第 39、41 行)、`tests/docs-alignment.test.mjs`(四步清单守卫追加四条钉子)
- Create(不进 git): `<workspace>/B-task4.patch`

**Interfaces:**
- Consumes: 无。
- Produces: 四步清单守卫里新增的局部变量 `intro`(清单引言行);`tests/remove-state-memory.test.mjs` 等读 `support/speccode-workflow/SKILL.md` 的既有钉子不受影响。

- [x] **Step 1: 写出补丁,先只施加测试文件的那一部分**

把下面的补丁逐字写到 `<workspace>/B-task4.patch`,然后 `git -C <worktree 根> apply --check --include='tests/docs-alignment.test.mjs' <workspace>/B-task4.patch && git -C <worktree 根> apply --include='tests/docs-alignment.test.mjs' <workspace>/B-task4.patch`:

```diff
diff --git a/README.md b/README.md
index 097a66a..f84a91e 100644
--- a/README.md
+++ b/README.md
@@ -148,7 +148,7 @@ Test-driven · systematic over improvisation · reduce complexity · evidence ov
 | Document | Contents |
 |---|---|
 | [Design Doc](./docs/DESIGN.md) | Full command reference, two-layer topology, checklist bookkeeping, full-engine vs lite mode, risks, installation & updates (plugin design document) |
-| [CHANGELOG](./CHANGELOG.md) | Release history (Keep a Changelog, all in Chinese) |
+| [CHANGELOG](./CHANGELOG.md) | Release history (Keep a Changelog): Chinese entries, each release topped by a one-line English summary (the earliest releases excepted) |
 | [Host mapping](./references/host-mapping/README.md) | Per-host install entries, tool mapping and verification status for the six supported coding agents |
 | [AGENTS.md](./AGENTS.md) | Development documentation (source of truth; `CLAUDE.md` is a thin Claude Code shell): three-layer architecture, testing conventions, speccode workflow |
 | `support/` | Dev-workflow skill (true source) and helper scripts — `speccode-workflow` installed to `.claude/skills/` via `support/install-skills.sh` for Claude Code lazy-loading |
diff --git a/README_CN.md b/README_CN.md
index c971c75..ea5b3d0 100644
--- a/README_CN.md
+++ b/README_CN.md
@@ -148,7 +148,7 @@ origin/<trunk> ── feature/<id>-checkout ──┬── worktree/<id>-cart
 | 文档 | 内容 |
 |---|---|
 | [设计文档](./docs/DESIGN_CN.md) | 全套命令详表、双层拓扑、清单簿记、完整引擎与 lite 模式、风险、安装与更新(插件设计文档) |
-| [CHANGELOG](./CHANGELOG.md) | 版本发布记录(Keep a Changelog,全中文) |
+| [CHANGELOG](./CHANGELOG.md) | 版本发布记录(Keep a Changelog):中文条目,每个版本段顶部有一行英文摘要(最早的几个版本除外) |
 | [宿主映射](./references/host-mapping/README.md) | 六个受支持 coding agent 的安装入口、工具映射与验证状态 |
 | [AGENTS.md](./AGENTS.md) | 开发文档真源(`CLAUDE.md` 为 Claude Code 薄壳):三层架构、测试约定、speccode 工作流 |
 | `support/` | 开发工作流 skill(真源)与辅助脚本——`speccode-workflow` 经 `support/install-skills.sh` 安装到 `.claude/skills/`,供 Claude Code 懒加载 |
diff --git a/support/speccode-workflow/SKILL.md b/support/speccode-workflow/SKILL.md
index 216ada1..1226d2d 100644
--- a/support/speccode-workflow/SKILL.md
+++ b/support/speccode-workflow/SKILL.md
@@ -36,9 +36,9 @@ release bump 类 chore 与其它变更走同一链路(creating-feature → creat
 
 ### 发版 chore 的任务清单
 
-release chore 的 `tasks.md` 至少含下面四步(每步都在变更内可勾选;可按当次发版追加):
+release chore 的 `tasks.md` 至少含下面四步(第 1 步在变更内可勾选;第 2–4 步只能合并后执行,记为不设勾选的「合并后动作」;可按当次发版追加):
 
-1. **版本与 CHANGELOG 定稿**:三处版本号(`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`)与 `CHANGELOG.md` 该版本段(标题带日期后缀 `## [<版本>] - <YYYY-MM-DD>`;英文 highlights 行、分组条目、比较链接)在同一个提交里定稿——门面守卫钉着「每个 manifest 版本在 CHANGELOG 有对应版本段」。
+1. **版本与 CHANGELOG 定稿**:三处版本号(`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`)与 `CHANGELOG.md` 该版本段(标题带日期后缀 `## [<版本>] - <YYYY-MM-DD>`,日期取定稿当天——合并或打 tag 若跨到次日,不回改;英文 highlights 行、分组条目、比较链接)在同一个提交里定稿——门面守卫钉着「每个 manifest 版本在 CHANGELOG 有对应版本段」。
 2. **tag**:PR 合并后,在主干的合并提交上打 `v<version>` tag 并推送——它触发 npm 发布 workflow。
 3. **GitHub Release**:建同名 Release,notes 摘自 `CHANGELOG.md` 该版本段(体例照上一版:`> EN:` highlights 行 + 浓缩分组 + 链接)。
 4. **核实 npm**:`npm view speccode@<version>` 能查到该版本且 `latest` 指向它;发布失败只影响 npm(`gh run rerun <id> --failed` 可重跑),tag 与 Release 不必重做。
diff --git a/tests/docs-alignment.test.mjs b/tests/docs-alignment.test.mjs
index ff39b61..378cac8 100644
--- a/tests/docs-alignment.test.mjs
+++ b/tests/docs-alignment.test.mjs
@@ -478,6 +478,15 @@ test('the workflow skill hands a release chore its checklist: tag, GitHub Releas
   assert.match(steps[1], /v<version>.*tag/, 'step 2 tags the merge commit');
   assert.match(steps[2], /GitHub Release.*CHANGELOG/, 'step 3 opens the GitHub Release from the CHANGELOG section');
   assert.match(steps[3], /npm view speccode@<version>.*latest/, 'step 4 verifies the version on npm and the latest tag');
+  // The shape of the list and the date of the heading, pinned after two release chores recorded both by hand: only
+  // step 1 is checked inside the change (applying reads every `- [ ]` as to-do; the tag, the GitHub Release and the
+  // npm verification can only follow the merge), and the heading carries the day the section was finalized — a merge
+  // or a tag on the next day does not rewrite it
+  const intro = discipline.slice(at).split('\n').find((l) => l.startsWith('release chore')) ?? '';
+  assert.match(intro, /第 1 步在变更内可勾选.*第 2–4 步.*合并后动作/, 'the checklist says that only step 1 is checked inside the change and steps 2–4 are post-merge actions');
+  assert.ok(!discipline.includes('每步都在变更内可勾选'), 'the checklist no longer claims that every step can be checked inside the change');
+  assert.match(steps[0], /YYYY-MM-DD.*定稿当天/, 'step 1 dates the section with the day it is finalized');
+  assert.match(steps[0], /跨到次日,不回改/, 'step 1 keeps that date when the merge or the tag falls on the next day');
 });
 
 test('README installs the lite boundary honestly: a summary table in Install and a deep link into DESIGN §11', () => {
```

- [x] **Step 2: 运行确认失败(只有钉子、文本未改)**

Run: `cd <worktree 根> && { node --test tests/docs-alignment.test.mjs; }`
Expected: 1 条失败,用例 `the workflow skill hands a release chore its checklist: tag, GitHub Release and the npm verification`,消息 `the checklist says that only step 1 is checked inside the change and steps 2–4 are post-merge actions`(四条新钉子里最先落空的一条)。

- [x] **Step 3: 施加其余部分(文档文本),运行确认通过**

Run: `git -C <worktree 根> apply --check --exclude='tests/docs-alignment.test.mjs' <workspace>/B-task4.patch && git -C <worktree 根> apply --exclude='tests/docs-alignment.test.mjs' <workspace>/B-task4.patch && cd <worktree 根> && { node --test tests/docs-alignment.test.mjs tests/zcode-adapter.test.mjs; }`
Expected: 26 / 26。

- [x] **Step 4: 全量**

Run: `cd <worktree 根> && { node --test ./tests/*.test.mjs; }`
Expected: 291 / 291。

- [x] **Step 5: 提交**

```bash
git -C <worktree 根> add README.md README_CN.md support/speccode-workflow/SKILL.md tests/docs-alignment.test.mjs && git -C <worktree 根> commit -m "docs: the release checklist checks only its first step inside the change; README stops calling the CHANGELOG all-Chinese" -- README.md README_CN.md support/speccode-workflow/SKILL.md tests/docs-alignment.test.mjs
```

---

### Task 5: AGENTS.md 与 CHANGELOG 条目

**Files:**
- Modify: `AGENTS.md`(「这个仓库是什么」里门面守卫那一句;「测试约定」新增一条)、`CHANGELOG.md`(顶部新开 `[Unreleased]` 段)
- Create(不进 git): `<workspace>/B-task5.patch`

**Interfaces:**
- Consumes: Task 1–4 的全部(CHANGELOG 条目描述它们)。
- Produces: 无后续任务依赖。合并后主仓检出要重跑 `bash support/install-skills.sh`(Task 4 改了 `support/speccode-workflow/SKILL.md`;`.claude/` 不进 git)——那是控制器的收尾动作,不属于本任务。

- [x] **Step 1: 写出补丁并施加**

把下面的补丁逐字写到 `<workspace>/B-task5.patch`,然后 `git -C <worktree 根> apply --check <workspace>/B-task5.patch && git -C <worktree 根> apply <workspace>/B-task5.patch`:

```diff
diff --git a/AGENTS.md b/AGENTS.md
index 5c77a1f..0f7cc04 100644
--- a/AGENTS.md
+++ b/AGENTS.md
@@ -6,7 +6,7 @@ This file provides guidance to coding agents (Claude Code, Codex, and other CLI
 
 speccode 是一个 **Claude Code 流程编排插件**,用一组 `/speccode:*` slash 命令固化「多需求并行开发 + spec 文档托管 + PR/MR 流程标准化 + SDD 方法论(探索/文档/计划/子代理执行/评审)+ hooks」工作流。它管理**双层分支拓扑**:每个需求一个 feature 分支(git worktree,只放清单文档,不再占用主仓检出的 HEAD),实现全部在从 feature 分支切出的子变更 worktree;spec 文档(`speccode/`)在所有分支 tracked,随 PR 链路上 trunk。SDD 方法论命令自包含移植自 superpowers(v6.2.0),目标项目零外部依赖。
 
-完整设计文档见 `docs/DESIGN.md`(定位、命令快速参考表、双层分支拓扑图、清单即簿记、完整引擎与 lite 模式、风险 R1-R15)。门面文档(README ×2、DESIGN ×2、CONTRIBUTING、`support/`)由 `tests/docs-alignment.test.mjs` 守卫:README / DESIGN 两版逐段对齐、四份命令表恰为 23 个命令、六处均不含退役词汇与版本号 / 测试数量字面量、四份门面文档每条链接可解析、hooks 表与各 skill 的调用点一致。规格主档在 `speccode/spec/`(capability 目录以该目录现状为准),归档在 `speccode/archive/`。
+完整设计文档见 `docs/DESIGN.md`(定位、命令快速参考表、双层分支拓扑图、清单即簿记、完整引擎与 lite 模式、风险 R1-R15)。门面文档(README ×2、DESIGN ×2、CONTRIBUTING、`support/`)由 `tests/docs-alignment.test.mjs` 守卫:README / DESIGN 两版逐段对齐、四份命令表恰为 23 个命令、六处均不含退役词汇与版本号 / 测试数量字面量、四份门面文档每条链接可解析、hooks 表与各 skill 的调用点一致、CHANGELOG 的三条(每个版本段的链接引用、最新发布段等于 manifest 版本、已发布段与它的 tag 快照一致)。规格主档在 `speccode/spec/`(capability 目录以该目录现状为准),归档在 `speccode/archive/`。
 
 文档分工:根 `README.md`(英文)/ `README_CN.md`(中文)是 marketplace 用户门面,`docs/DESIGN.md`(英文)/ `docs/DESIGN_CN.md`(中文)是插件设计文档,本文件(AGENTS.md)是开发文档(不翻译)。本仓库是**单仓三合一**:仓库根即插件根,同时是 marketplace 仓(`.claude-plugin/` 内 `plugin.json` 与 `marketplace.json` 并存,`marketplace.json` 的 `plugins[0].source` 为 `"./"`)。仓库根另有五个多宿主 adapter 目录(`.codex-plugin/`、`.kimi-plugin/`、`.zcode-plugin/`、`.opencode/`、`.pi/`,分发配置而非自用工具,惰性不进打包声明;adapter 职责 = 注册 skills;MCP server 为宿主侧用户配置,接线指引在 `references/host-mapping/` 各文档「MCP 注册」节)与 `scripts/install-shim.sh`(非 CC 宿主的 PATH shim 安装器);宿主映射文档在 `references/host-mapping/`(总览见该目录 README)。
 
@@ -90,6 +90,7 @@ speccode 编排的分支拓扑是**双层**:feature 分支(每个需求一个,`c
 ## 测试约定
 
 - 全量测试(用例数量以 `tests/` 目录为准,对应关系可由 `ls tests/` 直接看到)。涉及 git 的测试用 `tests/helpers/tmprepo.mjs` 的 `makeRepo()` / `commitFile()` 建**真实临时 git 仓库**,用完清理。
+- `tests/docs-alignment.test.mjs` 的「已发布段」守卫从发布 tag 读 CHANGELOG 的快照:在 `git archive` 导出的副本、或不带 tag 的浅克隆里跑全量之前,先取回 tag(`git fetch <源> '+refs/tags/*:refs/tags/*'`;两个 CI 工作流的 checkout 已配 `fetch-tags: true`),否则它对每个缺 tag 的已发布版本各报一条问题,不跳过。
 - PR/等待类逻辑(`prtool`)与 hook 执行(`hooks`)通过**依赖注入**(`prtool` 注入 `run`,`hooks` 注入 `spawn`)做单测,不依赖真实 `gh`/`glab`、真实 hook 进程或真实等待。
 - CLI verb 在 `tests/cli.test.mjs` 用 `spawnSync('node', [BIN, ...])` 端到端测(写 verb 用 `input` 传 stdin),`BIN` 已用 `import.meta.url` 定位,与 cwd 无关。
 - 测试中比对 git 解析出的路径时,先用 `realpathSync` 归一:macOS 上 `git rev-parse --show-toplevel` 会把 `/var` 解析为 `/private/var`,而 `os.tmpdir()` 不解析符号链接,两边直接相等断言必挂。
diff --git a/CHANGELOG.md b/CHANGELOG.md
index 244893a..0a835b9 100644
--- a/CHANGELOG.md
+++ b/CHANGELOG.md
@@ -1,3 +1,9 @@
+## [Unreleased]
+
+> EN: the release discipline gets guards and a current CI — three CHANGELOG guards in `tests/docs-alignment.test.mjs` (one link reference per version heading, comparing it with the version before; the first section that is not [Unreleased] is the manifests' version; released sections are compared with their tag and fail closed where the tags are missing), the release checklist checks only its first step inside the change and dates a finalized section with the day it was finalized, the README no longer calls the CHANGELOG all-Chinese, and both workflows run `actions/checkout` and `actions/setup-node` on the Node 24 runtime with the tags fetched; no contract bump (still 4), no BREAKING change.
+
+- Changed: 发版纪律与 CI——`tests/docs-alignment.test.mjs` 新增三条 CHANGELOG 守卫。其一,链接引用:每个版本标题(格式 `## [<版本>] - <YYYY-MM-DD>`)恰有一条指向上一个版本的比较链接引用,首发版本链接它的发布提交、其上一个版本以该提交为基线,`[Unreleased]` 的引用以最新发布版本为基线,除 `[Unreleased]` 外不允许有引用而无标题。其二,第一个不是 `[Unreleased]` 的版本段恰为三处 manifest 所载的版本——补上「三处 manifest 同时落后」「CHANGELOG 先于 manifest 定稿」两个此前存活的缺口。其三,已发布版本段的正文与它的 tag 快照(`git show v<版本>:CHANGELOG.md`)逐字节相同,标题日期与文末的链接引用不参与;0.2.3 / 0.2.4 / 0.2.5 三段在 tag 之后补过英文摘要行,只比条目;缺 tag 时变红而不跳过(最新发布版本在 tag 推送之前、以及首发版本除外),消息里给出补救。这些地方此前靠发版时人工核对(0.9.1 与 0.9.2 的发版清单都记下过存活的探针)。`support/speccode-workflow`「发版 chore 的任务清单」改为「第 1 步在变更内可勾选;第 2–4 步只能合并后执行,记为不设勾选的合并后动作」,并新增约定:版本段标题日期取定稿当天,合并或打 tag 若跨到次日不回改;守卫钉住这两点。README 双语对 CHANGELOG 的描述不再写「全中文」,改为「中文条目,每个版本段顶部有一行英文摘要(最早的几个版本除外)」。两个工作流的 `actions/checkout` 与 `actions/setup-node` 升到运行在 Node 24 上的主版本(不再触发「Node.js 20 is deprecated」告警;`actions/setup-node` v6 起不再向 `.npmrc` 写 `always-auth`),`actions/checkout` 加 `fetch-tags: true`——已发布段守卫在 CI 里需要 tag;其余输入不变。规格 `plugin-packaging`「版本发布纪律」与「持续集成测试」同步。
+
 ## [0.9.2] - 2026-12-04
 
 > EN: the refused sync pull gets a next step — when `git pull --no-rebase --no-autostash origin <default-branch>` exits non-zero with no `MERGE_HEAD` (a user with `pull.twohead=octopus` hits this whenever trunk and the feature branch touched the same file), the PR-stage fix path of `finishing-feature` no longer reads it as synced: it probes `pull.twohead`, reruns once with the named strategy (`git -c pull.twohead=recursive pull …`, the user's config untouched) under octopus, and otherwise reports the pull's output and `git status --porcelain` and stops; the main spec carries the same clause and scenario; no contract bump (still 4), no BREAKING change.
```

- [x] **Step 2: 核对**

Run: `cd <worktree 根> && { head -1 CHANGELOG.md && grep -n '^\[Unreleased\]:' CHANGELOG.md && git diff --stat; }`
Expected: 第一行是 `## [Unreleased]`;文末的引用是 `[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.2...HEAD`;`git diff --stat` 是 `AGENTS.md | 3`、`CHANGELOG.md | 6`。

Run: `node <workspace>/probe.mjs <worktree 根> <主仓根> none`
Expected: `[none] pass 26, fail 0`。

- [x] **Step 3: 全量**

Run: `cd <worktree 根> && { node --test ./tests/*.test.mjs; }`
Expected: 291 / 291。

- [x] **Step 4: 提交**

```bash
git -C <worktree 根> add AGENTS.md CHANGELOG.md && git -C <worktree 根> commit -m "docs(speccode): record the CHANGELOG guards in AGENTS.md and the CHANGELOG" -- AGENTS.md CHANGELOG.md
```
