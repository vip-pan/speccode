import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync, realpathSync, writeFileSync, readFileSync, mkdtempSync, existsSync, readdirSync, symlinkSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { makeRepo, commitFile, GIT_ENV } from './helpers/tmprepo.mjs';
import { writeJsonAtomic } from '../lib/atomic.mjs';
import { validateConfigShape } from '../lib/config.mjs';
import { parseArgs } from '../bin/speccode.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BIN = join(__dirname, '..', 'bin', 'speccode.mjs');

function runCli(cwd, ...args) {
  const r = spawnSync('node', [BIN, ...args], { cwd, encoding: 'utf8' });
  return { code: r.status, json: JSON.parse(r.stdout.trim()) };
}

test('read-config resolves the main repo root from inside a linked worktree', (t) => {
  const repo = realpathSync(makeRepo());
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const w = spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 3, initialized_at: '2026-01-01T00:00:00.000Z', worktree_dir: '.wt' }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  const wtPath = join(repo, '.wt', 'probe');
  mkdirSync(join(repo, '.wt'), { recursive: true });
  const add = spawnSync('git', ['worktree', 'add', wtPath, '-b', 'worktree-probe', 'HEAD'], { cwd: repo, encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);
  const { code, json } = runCli(wtPath, 'read-config', '--cwd', wtPath);
  assert.equal(code, 0);
  assert.ok(json.config, 'the main repo config is found from a linked worktree (root = dirname of --git-common-dir)');
  assert.equal(json.config.worktree_dir, '.wt', 'the config of the main repository is found from a linked worktree (root = dirname of --git-common-dir)');
});

test('parseArgs handles --k v, --k=v, and bool flags', () => {
  const { verb, flags } = parseArgs(['query-pr', '--cwd', '/x', '--json=1', '--force']);
  assert.equal(verb, 'query-pr');
  assert.equal(flags.cwd, '/x');
  assert.equal(flags.json, '1');
  assert.equal(flags.force, true);
});

test('unknown verb returns ok:false and exit 1', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'bogus-verb', '--cwd', repo);
  assert.equal(code, 1);
  assert.equal(json.ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('write-config reads stdin and persists atomically', () => {
  const repo = makeRepo();
  const cfg = JSON.stringify({ version: 1, trunk: 'master' });
  const w = spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: cfg, encoding: 'utf8' });
  assert.equal(w.status, 0);
  assert.ok(JSON.parse(w.stdout.trim()).ok);
  const r = runCli(repo, 'read-config', '--cwd', repo);
  assert.equal(r.json.config.trunk, 'master');
  rmSync(repo, { recursive: true, force: true });
});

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

test('query-pr requires --number', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'query-pr', '--cwd', repo);
  assert.equal(code, 1);
  assert.equal(json.ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('query-pr returns ok:false when config missing', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'query-pr', '--cwd', repo, '--number', '42');
  assert.equal(code, 1);
  assert.equal(json.ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('query-pr returns ok:false when pr_tool is none', () => {
  const repo = makeRepo();
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 1, pr_tool: 'none' }), encoding: 'utf8' });
  const { code, json } = runCli(repo, 'query-pr', '--cwd', repo, '--number', '42');
  assert.equal(code, 1);
  assert.equal(json.ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('write-config without --json-stdin returns ok:false and exit 1', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'write-config', '--cwd', repo],
    { cwd: repo, input: JSON.stringify({ version: 1 }), encoding: 'utf8' });
  assert.equal(r.status, 1);
  const json = JSON.parse(r.stdout.trim());
  assert.equal(json.ok, false);
  assert.ok(json.error.includes('--json-stdin'));
  rmSync(repo, { recursive: true, force: true });
});

test('SDD verbs no longer exist (moved to companion scripts)', () => {
  const repo = makeRepo();
  for (const verb of ['sdd-workspace', 'task-brief', 'review-package', 'tick-task']) {
    const { code, json } = runCli(repo, verb, '--cwd', repo);
    assert.equal(code, 1);
    assert.equal(json.ok, false);
    assert.match(json.error, /unknown verb/);
  }
  rmSync(repo, { recursive: true, force: true });
});

test('run-hook without config no-ops and exits 0', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'run-hook', '--cwd', repo, '--event', 'onSynced'],
    { cwd: repo, input: '{"command":"syncing"}', encoding: 'utf8' });
  assert.equal(r.status, 0);
  const json = JSON.parse(r.stdout.trim());
  assert.equal(json.ok, true);
  assert.equal(json.hook.ran, false);
  assert.equal(json.hook.ok, true);
  rmSync(repo, { recursive: true, force: true });
});

test('run-hook warns on unknown event and exits 0', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'run-hook', '--cwd', repo, '--event', 'onX'],
    { cwd: repo, input: '', encoding: 'utf8' });
  assert.equal(r.status, 0);
  const json = JSON.parse(r.stdout.trim());
  assert.equal(json.ok, true);
  assert.ok(json.hook.warning.includes('onX'));
  rmSync(repo, { recursive: true, force: true });
});

test('run-hook executes configured hook with envelope payload', () => {
  const repo = makeRepo();
  const log = join(repo, 'hook.log');
  const cfg = JSON.stringify({ version: 2, hooks: { onSynced: `cat >> ${log}` } });
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: cfg, encoding: 'utf8' });
  const r = spawnSync('node', [BIN, 'run-hook', '--cwd', repo, '--event', 'onSynced'],
    { cwd: repo, input: '{"command":"syncing","feature_branch":"feature/x"}', encoding: 'utf8' });
  assert.equal(r.status, 0);
  const json = JSON.parse(r.stdout.trim());
  assert.deepEqual(json.hook, { ran: true, ok: true });
  const line = JSON.parse(readFileSync(log, 'utf8').trim());
  assert.equal(line.event, 'onSynced');
  assert.equal(line.command, 'syncing');
  assert.equal(line.feature_branch, 'feature/x');
  assert.equal(line.repo_root, realpathSync(repo));
  assert.ok(!Number.isNaN(Date.parse(line.timestamp)));
  assert.ok(!Object.hasOwn(line, 'feature_id'));
  const again = spawnSync('node', [BIN, 'run-hook', '--cwd', repo, '--event', 'onSynced'], {cwd:repo, input:JSON.stringify({command:'syncing', worktree_branch:'worktree/abcdef12-db'}), encoding:'utf8'});
  assert.equal(again.status, 0);
  assert.equal(JSON.parse(readFileSync(log, 'utf8').trim().split('\n').at(-1)).feature_id, 'abcdef12');
  rmSync(repo, { recursive: true, force: true });
});

test('run-hook reports hook failure in JSON and still exits 0', () => {
  const repo = makeRepo();
  const cfg = JSON.stringify({ version: 2, hooks: { onArchived: 'exit 3' } });
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: cfg, encoding: 'utf8' });
  const r = spawnSync('node', [BIN, 'run-hook', '--cwd', repo, '--event', 'onArchived'],
    { cwd: repo, input: '{}', encoding: 'utf8' });
  assert.equal(r.status, 0);
  const json = JSON.parse(r.stdout.trim());
  assert.equal(json.ok, true);
  assert.equal(json.hook.ran, true);
  assert.equal(json.hook.ok, false);
  assert.equal(json.hook.exitCode, 3);
  rmSync(repo, { recursive: true, force: true });
});

// spawn with stdin written only after a delay: spawnSync cannot express this.
function runCliDelayedStdin(cwd, args, input, delayMs) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn('node', [BIN, ...args], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', reject);
    child.on('close', (code) => resolvePromise({ code, stdout, stderr }));
    setTimeout(() => {
      child.stdin.write(input);
      child.stdin.end();
    }, delayMs);
  });
}

test('run-hook survives a delayed stdin producer (no EAGAIN race)', async () => {
  const repo = makeRepo();
  const log = join(repo, 'hook.log');
  const cfg = JSON.stringify({ version: 2, hooks: { onSynced: `cat >> ${log}` } });
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: cfg, encoding: 'utf8' });
  // The producer needs ~300ms to start writing; merely touching process.stdin
  // in the CLI would flip fd 0 to non-blocking and readFileSync(0) would throw
  // EAGAIN before the fragment arrives, silently dropping it.
  const r = await runCliDelayedStdin(repo,
    ['run-hook', '--cwd', repo, '--event', 'onSynced'],
    '{"command":"syncing"}', 300);
  assert.equal(r.code, 0, r.stderr);
  const json = JSON.parse(r.stdout.trim());
  assert.equal(json.ok, true);
  assert.deepEqual(json.hook, { ran: true, ok: true });
  const line = JSON.parse(readFileSync(log, 'utf8').trim());
  assert.equal(line.command, 'syncing');
  rmSync(repo, { recursive: true, force: true });
});

test('run-hook from a subdirectory runs the hook at the main repo root', () => {
  const repo = realpathSync(makeRepo());
  const subdir = join(repo, 'sub', 'dir');
  mkdirSync(subdir, { recursive: true });
  const log = join(repo, 'hook.log');
  const cfg = JSON.stringify({ version: 2, hooks: { onSynced: `pwd >> ${log}` } });
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: cfg, encoding: 'utf8' });
  const r = spawnSync('node', [BIN, 'run-hook', '--cwd', '.', '--event', 'onSynced'],
    { cwd: subdir, input: '{}', encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const json = JSON.parse(r.stdout.trim());
  assert.deepEqual(json.hook, { ran: true, ok: true });
  const logged = readFileSync(log, 'utf8').trim();
  assert.equal(realpathSync(logged), realpathSync(repo));
  rmSync(repo, { recursive: true, force: true });
});

test('run-hook with invalid JSON stdin still exits 0 and surfaces a warning', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'run-hook', '--cwd', repo, '--event', 'onSynced'],
    { cwd: repo, input: '{not json', encoding: 'utf8' });
  assert.equal(r.status, 0);
  const json = JSON.parse(r.stdout.trim());
  assert.equal(json.ok, true);
  assert.equal(json.hook.ran, false);
  assert.equal(json.hook.ok, true);
  assert.ok(json.hook.warning.includes('stdin fragment ignored'));
  rmSync(repo, { recursive: true, force: true });
});

test('knowledge verbs are unknown verbs now (exit 1, ok:false, "unknown verb" error)', () => {
  const repo = makeRepo();
  for (const v of ['read-knowledge', 'write-knowledge', 'read-consumed-archives', 'write-consumed-archives']) {
    const { code, json } = runCli(repo, v, '--cwd', repo);
    assert.equal(code, 1, `${v} must be rejected`);
    assert.equal(json.ok, false);
    assert.equal(json.error, `unknown verb: ${v}`);
  }
  rmSync(repo, { recursive: true, force: true });
});

test('names inherited from Object.prototype are unknown verbs too (exit 1, ok:false)', () => {
  const repo = makeRepo();
  for (const v of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
    const { code, json } = runCli(repo, v, '--cwd', repo);
    assert.equal(code, 1, `${v} must be rejected`);
    assert.deepEqual(json, { ok: false, error: `unknown verb: ${v}` });
  }
  rmSync(repo, { recursive: true, force: true });
});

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

test('new-branch-id returns a well-formed id via the CLI', () => {
  const repo = makeRepo();
  for (const args of [
    ['branch', 'feature/0000000a-checkout'],
    ['branch', 'worktree/0000000b-cart'],
    ['update-ref', 'refs/remotes/origin/feature/0000000c-pay', 'HEAD'],
  ]) {
    const g = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: GIT_ENV });
    assert.equal(g.status, 0, g.stderr);
  }
  const ids = new Set();
  // Sampling cannot verify the skip-taken-ids logic; that is pinned deterministically in tests/verbs.test.mjs.
  for (let i = 0; i < 2; i += 1) {
    const { code, json } = runCli(repo, 'new-branch-id', '--cwd', repo);
    assert.equal(code, 0);
    assert.equal(json.ok, true);
    assert.match(json.id, /^[0-9a-f]{8}$/);
    ids.add(json.id);
  }
  for (const taken of ['0000000a', '0000000b', '0000000c']) assert.ok(!ids.has(taken), `returned a taken id: ${taken}`);
  rmSync(repo, { recursive: true, force: true });
});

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

function runCliStdin(repo, ...args) {
  const input = args.pop();
  const r = spawnSync('node', [BIN, ...args], { cwd: repo, encoding: 'utf8', input });
  return { code: r.status, json: JSON.parse(r.stdout.trim()) };
}

test('executing-plans.md documents the tick-task completion step', () => {
  const md = readFileSync(join(__dirname, '..', 'skills', 'executing-plans', 'SKILL.md'), 'utf8');
  assert.ok(md.includes('tick-task'), 'executing-plans must reference tick-task verb');
  assert.ok(md.includes('docs(speccode): tick task'), 'executing-plans must commit the tick');
  // 幂等路径:ticked 为空时不能硬跑 git commit(nothing to commit → exit 1)
  assert.ok(/`ticked`[^\n]*为空[\s\S]{0,120}跳过 commit/.test(md), 'must skip the commit when ticked is empty');
});

test('subagent-driven-development.md documents the tick-task completion step', () => {
  const md = readFileSync(join(__dirname, '..', 'skills', 'subagent-driven-development', 'SKILL.md'), 'utf8');
  assert.ok(md.includes('tick-task'), 'subagent-driven-development must reference tick-task');
  assert.ok(md.includes('docs(speccode): tick task'), 'must commit the tick');
  // 时序约束:勾选须在审查通过后,不进 review-package diff
  assert.ok(/审查通过后|不.*review-package|review.*之外/.test(md), 'must state tick is post-review / outside review-package diff');
  // 幂等路径:ticked 为空时不能硬跑 git commit(nothing to commit → exit 1)
  assert.ok(/`ticked`[^\n]*为空[\s\S]{0,120}跳过 commit/.test(md), 'must skip the commit when ticked is empty');
});

test('init.md writes the minimal config shape (no code-intel, no trunk/remote)', () => {
  const md = readFileSync(join(__dirname, '..', 'skills', 'init', 'SKILL.md'), 'utf8');
  for (const token of ['code_intel_tools', 'detect-code-intel-tools', 'config.trunk', 'config.remote']) {
    assert.ok(!md.includes(token), `init.md must not reference ${token}`);
  }
  for (const token of ['pr_tool', 'worktree_dir', 'initialized_at']) {
    assert.ok(md.includes(token), `init.md must reference ${token}`);
  }
});

test('no skill references retired config fields or the retired detection verb', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  for (const name of readdirSync(skillsDir).sort()) {
    const md = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    for (const token of ['config.trunk', 'config.remote', 'config.code_intel_tools', 'detect-code-intel-tools']) {
      assert.ok(!md.includes(token), `skills/${name}/SKILL.md must not reference ${token}`);
    }
  }
});

test('咨询 prose: 3 认知命令保留「代码智能工具」措辞,全 skills 无 code_intel_tools 字段名 / 知识库工具咨询 残留', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  for (const name of readdirSync(skillsDir).sort()) {
    const md = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    assert.ok(!md.includes('code_intel_tools'), `skills/${name}/SKILL.md 不再引用已退役的 code_intel_tools 字段`);
    assert.ok(!md.includes('知识库工具咨询'), `skills/${name}/SKILL.md 不得残留"知识库工具咨询"措辞`);
  }
  for (const f of ['exploring', 'proposing', 'brainstorming']) {
    const md = readFileSync(join(skillsDir, f, 'SKILL.md'), 'utf8');
    assert.ok(md.includes('代码智能工具'), `${f} 必须含"代码智能工具"措辞`);
  }
});

test('docs/DESIGN.md / DESIGN_CN.md 为标记语义描述,旧字段仅以历史已删除身份出现', () => {
  for (const f of ['DESIGN.md', 'DESIGN_CN.md']) {
    const md = readFileSync(join(__dirname, '..', 'docs', f), 'utf8');
    assert.ok(!md.includes('code_intel_tools'), `${f} 不得再含 code_intel_tools(探测已退役,守卫随 docs-i18n 翻转)`);
    assert.ok(md.includes('历史已删除') || md.includes('historical deleted') || md.includes('retired'), `${f} 必须含历史字段退役叙述`);
    assert.ok(!md.includes('knowledge_tools'), `${f} 不得残留 knowledge_tools 字段名`);
    assert.ok(!md.includes('knowledge-base'), `${f} 不得残留 "knowledge-base" 措辞`);
    assert.ok(!md.includes('知识库工具'), `${f} 不得残留"知识库工具"措辞`);
  }
});

test('根 README.md / README_CN.md 用 code intelligence / 代码智能工具 措辞,不残留 knowledge-base / 知识库工具', () => {
  const repoRoot = join(__dirname, '..');
  const en = readFileSync(join(repoRoot, 'README.md'), 'utf8');
  assert.ok(en.includes('code intelligence'), '根 README.md 必须含 "code intelligence" 措辞');
  assert.ok(!en.includes('knowledge-base'), '根 README.md 不得残留 "knowledge-base" 措辞');
  assert.ok(!en.includes('knowledge_tools'), '根 README.md 不得残留 knowledge_tools 字段名');

  const cn = readFileSync(join(repoRoot, 'README_CN.md'), 'utf8');
  assert.ok(cn.includes('代码智能工具'), '根 README_CN.md 必须含"代码智能工具"措辞');
  assert.ok(!cn.includes('知识库工具'), '根 README_CN.md 不得残留"知识库工具"措辞');
  assert.ok(!cn.includes('knowledge_tools'), '根 README_CN.md 不得残留 knowledge_tools 字段名');
});

test('syncing.md documents capability RENAME handling via rename-from metadata', () => {
  const md = readFileSync(join(__dirname, '..', 'skills', 'syncing', 'SKILL.md'), 'utf8');
  assert.ok(md.includes('capability RENAME'), 'syncing.md must document capability RENAME handling');
  assert.ok(md.includes('rename-from'), 'syncing.md must document the rename-from delta metadata convention');
  // 具体动作与幂等语义:必须给出 git mv 与重复 syncing 的幂等保证
  assert.ok(md.includes('git mv'), 'syncing.md must spell out the git mv rename action');
  assert.ok(/幂等/.test(md), 'syncing.md must state the RENAME/merge idempotency guarantee');
  // 「顶部」范围必须收敛到首个非空行,避免扫全文误命中正文引用
  assert.ok(md.includes('首个非空行'), 'syncing.md must scope "顶部" to the first non-empty line');
  // 冲突护栏:新旧名 delta 目录并存 MUST 报错,不猜测处理顺序
  assert.ok(/MUST NOT 同时存在[\s\S]{0,400}报错/.test(md),
    'syncing.md must forbid old+new capability delta dirs coexisting and error out');
  // 旧目录不存在的两个分支必须写明
  assert.ok(md.includes('新目录已存在'), 'syncing.md must cover the "new dir already exists → skip mv" branch');
  assert.ok(md.includes('都不存在'), 'syncing.md must cover the "neither dir exists → new main spec" branch');
  // 改名后交叉引用另出 delta
  assert.ok(/grep 旧 capability 名/.test(md), 'syncing.md must require a repo-wide grep for the old capability name');
});

test('migrate-state verb no longer exists', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'migrate-state', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: '{}', encoding: 'utf8' });
  assert.equal(r.status, 1, '未知 verb → exit 1');
  assert.equal(JSON.parse(r.stdout.trim()).ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('skills 宿主中立守卫:无宿主专属 token、无 speccode.mjs 调用形态', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const files = readdirSync(skillsDir, { recursive: true })
    .map((f) => String(f))
    .filter((f) => f.endsWith('SKILL.md'));
  assert.ok(files.length >= 22, `expected >=22 SKILL.md, found ${files.length}`);
  // every markdown file a skill ships is scanned too (templates such as feature-template.md), not only SKILL.md
  const skillMd = readdirSync(skillsDir, { recursive: true })
    .map((f) => String(f))
    .filter((f) => f.endsWith('.md'));
  const refDir = join(__dirname, '..', 'references');
  const refFiles = readdirSync(refDir).filter((f) => f.endsWith('.md'));
  for (const rel of [...skillMd.map((f) => `skills/${f}`), ...refFiles.map((f) => `references/${f}`)]) {
    const md = readFileSync(join(__dirname, '..', rel), 'utf8');
    for (const token of ['AskUserQuestion', 'CLAUDE_PLUGIN_ROOT', 'general-purpose', 'subagent_type', 'TodoWrite']) {
      assert.ok(!md.includes(token), `${rel} 不得残留宿主专属 token: ${token}`);
    }
    assert.ok(!/speccode\.mjs\s+[a-z]/.test(md), `${rel} 不得残留 speccode.mjs 调用形态(应为 speccode <verb>)`);
  }
});

test('skills 交互语言守卫:无「全程中文交互」硬指令', () => {
  const skillsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills');
  // every markdown file a skill ships (templates included), not only SKILL.md
  const files = readdirSync(skillsDir, { recursive: true }).map(String).filter((f) => f.endsWith('.md'));
  for (const rel of files) {
    const md = readFileSync(join(skillsDir, rel), 'utf8');
    assert.ok(!/全程用?中文/.test(md), `skills/${rel} 不得残留钉死交互语言的硬指令(含变体措辞)`);
  }
});

test('bin/speccode wrapper 可执行且与 node 直调输出一致', () => {
  const repo = makeRepo();
  const wrapper = join(__dirname, '..', 'bin', 'speccode');
  const viaWrapper = spawnSync(wrapper, ['read-config', '--cwd', repo], { encoding: 'utf8' });
  const viaNode = spawnSync('node', [BIN, 'read-config', '--cwd', repo], { encoding: 'utf8' });
  assert.equal(viaWrapper.status, 0, `wrapper exit ${viaWrapper.status}: ${viaWrapper.stderr}`);
  assert.equal(viaWrapper.stdout.trim(), viaNode.stdout.trim(), 'wrapper 与 node 直调输出必须一致');

  // 符号链接 shim:非 CC 宿主的 PATH shim 可以 symlink 到本 wrapper,$0 必须解析到真实位置
  const shimDir = mkdtempSync(join(tmpdir(), 'speccode-shim-'));
  symlinkSync(wrapper, join(shimDir, 'speccode'));
  const viaShim = spawnSync(join(shimDir, 'speccode'), ['read-config', '--cwd', repo], { encoding: 'utf8' });
  assert.equal(viaShim.status, 0, `symlink shim exit ${viaShim.status}: ${viaShim.stderr}`);
  assert.equal(viaShim.stdout.trim(), viaNode.stdout.trim(), 'symlink shim 与 node 直调输出必须一致');

  // stdin 管道写法:写 verb 经 wrapper 必须正确接收管道输入
  const viaWrite = spawnSync(wrapper, ['write-config', '--cwd', repo, '--json-stdin'],
    { input: JSON.stringify({ version: 2, worktree_dir: 'wts' }), encoding: 'utf8' });
  assert.equal(viaWrite.status, 0, `write via wrapper exit ${viaWrite.status}: ${viaWrite.stderr}`);
  assert.ok(JSON.parse(viaWrite.stdout.trim()).ok, 'write-config via wrapper must return ok');

  rmSync(shimDir, { recursive: true, force: true });
  rmSync(repo, { recursive: true, force: true });
});

test('plugin-root verb 输出有效插件根', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'plugin-root', '--cwd', repo);
  assert.equal(code, 0);
  assert.ok(json.ok);
  assert.ok(existsSync(join(json.root, 'bin', 'speccode.mjs')), '插件根下必须存在 bin/speccode.mjs');
  rmSync(repo, { recursive: true, force: true });
});

test('detect-host: verb 已随 host-neutral-engine 移除,按未知 verb 拒绝', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'detect-host', '--cwd', repo);
  assert.equal(code, 1);
  assert.equal(json.ok, false);
  assert.equal(json.error, 'unknown verb: detect-host');
  rmSync(repo, { recursive: true, force: true });
});

test('含未知键的 config 不报错且被忽略', () => {
  const repo = makeRepo();
  mkdirSync(join(repo, '.speccode'), { recursive: true });
  writeFileSync(join(repo, '.speccode', 'config.json'),
    JSON.stringify({ version: 3, initialized_at: '2026-10-14T00:00:00.000Z', trunk: 'main', host: 'zcode' }));
  const rc = runCli(repo, 'read-config', '--cwd', repo);
  assert.equal(rc.code, 0, 'read-config 对遗留 host 字段 MUST NOT 报错');
  rmSync(repo, { recursive: true, force: true });
});

test('install-shim.sh: --dest installs a working symlink shim', () => {
  const repo = realpathSync(makeRepo());
  const dest = mkdtempSync(join(tmpdir(), 'speccode-shimdest-'));
  const r = spawnSync('bash', [join(__dirname, '..', 'scripts', 'install-shim.sh'), '--dest', dest], { encoding: 'utf8' });
  assert.equal(r.status, 0, `shim install exit ${r.status}: ${r.stderr || r.stdout}`);
  // spec 场景:以该目录在 PATH 中调用(把 dest 前置进 PATH,而非绝对路径直调)
  const out = spawnSync(join(dest, 'speccode'), ['plugin-root', '--cwd', repo],
    { encoding: 'utf8', env: { ...process.env, PATH: `${dest}:${process.env.PATH}` } });
  assert.equal(out.status, 0, `shim call exit ${out.status}: ${out.stderr}`);
  const viaNode = spawnSync('node', [BIN, 'plugin-root', '--cwd', repo], { encoding: 'utf8' });
  assert.equal(out.stdout.trim(), viaNode.stdout.trim(), 'shim 与 node 直调输出必须一致');
  rmSync(dest, { recursive: true, force: true });
  rmSync(repo, { recursive: true, force: true });
});

test('install-shim.sh: unwritable dest fails loudly with manual command', () => {
  // 父路径是一个已存在的文件 → mkdir -p 必然失败,与平台/权限无关的确定性拒绝
  const blocker = mkdtempSync(join(tmpdir(), 'speccode-shimblock-'));
  const filePath = join(blocker, 'file');
  writeFileSync(filePath, 'x');
  const r = spawnSync('bash', [join(__dirname, '..', 'scripts', 'install-shim.sh'), '--dest', join(filePath, 'x')], { encoding: 'utf8' });
  assert.notEqual(r.status, 0, '不可写场景必须非零退出');
  const output = `${r.stdout}${r.stderr}`;
  assert.ok(output.includes('ln -sfn'), '必须打印等效手动命令');
  rmSync(blocker, { recursive: true, force: true });
});

test('host-adapters: manifests parse, skills point at shared dir', () => {
  for (const f of ['.codex-plugin/plugin.json', '.kimi-plugin/plugin.json', '.zcode-plugin/plugin.json']) {
    const m = JSON.parse(readFileSync(join(__dirname, '..', f), 'utf8'));
    assert.equal(m.name, 'speccode', `${f} name 必须为 speccode`);
  }
  // codex/kimi 沿用 ./skills/ 写法;ZCode 按官方插件形态用目录名(深度契约见 tests/zcode-adapter.test.mjs)
  for (const f of ['.codex-plugin/plugin.json', '.kimi-plugin/plugin.json']) {
    const m = JSON.parse(readFileSync(join(__dirname, '..', f), 'utf8'));
    assert.match(String(m.skills), /^\.\/skills\/?$/, `${f} skills 必须精确指向 ./skills/`);
  }
  // spec 场景「六宿主入口齐备」:五个非 CC 入口都必须在仓库根存在
  assert.ok(existsSync(join(__dirname, '..', '.opencode', 'INSTALL.md')), '.opencode/INSTALL.md 必须存在');
  assert.ok(existsSync(join(__dirname, '..', '.pi', 'extensions', 'speccode.ts')), '.pi/extensions/speccode.ts 必须存在');
});

test('host-mapping docs: five hosts with three sections each, not referenced by skills', () => {
  for (const h of ['codex', 'kimi-code', 'zcode', 'opencode', 'pi']) {
    const md = readFileSync(join(__dirname, '..', 'references', 'host-mapping', `${h}.md`), 'utf8');
    assert.ok(md.includes('## 安装'), `${h}.md 必须含「安装」段`);
    assert.ok(md.includes('## 工具映射'), `${h}.md 必须含「工具映射」段`);
    assert.ok(md.includes('## 宿主注意'), `${h}.md 必须含「宿主注意」段`);
  }
  const skillsDir = join(__dirname, '..', 'skills');
  const files = readdirSync(skillsDir, { recursive: true }).map(String).filter((f) => f.endsWith('SKILL.md'));
  for (const rel of files) {
    const md = readFileSync(join(skillsDir, rel), 'utf8');
    assert.ok(!md.includes('host-mapping'), `${rel} 不得引用宿主映射文档(host-neutral-prose)`);
  }
});

test('detect-code-intel-tools verb no longer exists; retired config keys read clean', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'detect-code-intel-tools', '--cwd', repo);
  assert.equal(code, 1);
  assert.match(json.error, /unknown verb/);
  const rc = runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({
    version: 3, initialized_at: '2026-01-01T00:00:00Z', trunk: 'main', remote: 'origin', code_intel_tools: [],
  }));
  assert.equal(rc.code, 0);
  const cfg = runCli(repo, 'read-config', '--cwd', repo).json.config;
  assert.deepEqual(validateConfigShape(cfg), []);
  rmSync(repo, { recursive: true, force: true });
});

// Prose guard helper: drop the frontmatter, the lite anchor block and the guardrail lines that
// only PROHIBIT something, so a "MUST NOT do X" guardrail does not count as an instruction to
// do X. A line counts as a guardrail when a prohibition opens it (optionally after a list
// marker, bold marks or a short lead-in such as "创建时"); a sentence that merely contains
// "MUST NOT" further on is kept. The drop is by WHOLE LINE: a retired instruction appended to a
// line that opens with a prohibition phrase is invisible to every gone-list (a known limit).
// "不要" also matches "不要求" (no skill line is affected today).
function proseOf(md) {
  return md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '')
    .split('\n').filter((l) => !/^(\s*[-*\d.]+\s*)?(\*\*)?[^，。;；(]{0,6}(\*\*)?\s*(MUST NOT|不调用|不写记忆|不要)/.test(l)).join('\n');
}

test('creating-feature ships the checklist template with its five sections', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const tpl = readFileSync(join(skillsDir, 'creating-feature', 'feature-template.md'), 'utf8');
  const h2 = tpl.split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3));
  assert.deepEqual(h2, ['概要', '约定', '子变更状态表', '留给 proposing 的细节', '变更记录']);
  for (const key of ['**目标**', '**动机**', '**范围**', '**不做**']) assert.ok(tpl.includes(`- ${key}:`), `template must carry the summary bullet ${key}`);
  assert.ok(tpl.includes('| 子变更 | 分支 | 依赖 | 状态 | 说明 |'), 'template must carry the sub-change table header');
  // assert on the vocabulary line itself, so a word cannot vanish from it while surviving elsewhere
  const vocab = tpl.split('\n').find((l) => l.startsWith('状态取值:'));
  assert.ok(vocab, 'template must carry the 状态取值: line');
  for (const s of ['planned', 'in_progress', 'testing', 'done', 'cancelled']) assert.ok(vocab.includes(s), `the 状态取值 line must define the status word ${s}`);
});

test('creating-feature no longer checks out, pushes or adopts memory; it uses the numbered-name verbs', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const md = readFileSync(join(skillsDir, 'creating-feature', 'SKILL.md'), 'utf8');
  const prose = proseOf(md);
  for (const gone of ['git checkout -b', 'git push', 'rename-memory', 'list-memory', 'write-memory', '`_exploring/']) {
    assert.ok(!prose.includes(gone), `creating-feature must not instruct retired behaviour: ${gone}`);
  }
  for (const kept of ['speccode new-branch-id --cwd .', 'speccode parse-branch --cwd . --branch', 'speccode default-branch --cwd .', '`<worktree_dir>` = config 的 `worktree_dir` 字段(缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)',
    'git -C <主仓根> worktree add', '否则取 `<主仓根>/<worktree_dir>/<分支名>`', '**预填子变更状态表**', '| — | — | planned |',
    'feature-template.md', 'speccode/features/', 'onFeatureCreated', '不要求当前检出在']) {
    assert.ok(prose.includes(kept), `creating-feature must say: ${kept}`);
  }
});

test('creating-worktree routes numbered features to worktree/<id>-<title> and keeps the legacy parent path', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const md = readFileSync(join(skillsDir, 'creating-worktree', 'SKILL.md'), 'utf8');
  const prose = proseOf(md);
  for (const kept of ['## 判定路径', '## 编号路径', '## 旧式路径', '`kind` 为 `feature`', '`kind` 必须为 `sub`', '`kind:"legacy"`',
    '单子变更的 feature 这一行即父标题', 'MUST NOT 询问', 'MUST NOT 自行挑一个', 'MUST NOT 静默取 `<父标题>`', '子变更状态表', 'in_progress', 
    'git -C <主仓根> worktree add', 'git -C <feature worktree 根> add', 'git -C <主仓根> add',
    '或先 `/speccode:creating-feature`', 'MUST NOT 从 trunk 直接切出', 'MUST NOT 走旧式路径、MUST NOT 创建任何分支', '清单只在 feature worktree 里修改;从子变更 worktree 运行本命令一律报错退出']) {
    assert.ok(prose.includes(kept), `creating-worktree must say: ${kept}`);
  }
  const numbered = prose.slice(prose.indexOf('## 编号路径'), prose.indexOf('## 旧式路径'));
  assert.ok(!numbered.includes('rename-memory'), 'the numbered path must not adopt memory');
  assert.ok(!numbered.includes('list-memory'), 'the numbered path must not list memory topics');
});

test('exploring hands conclusions to the checklist and routes every shape to creating-feature', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const md = readFileSync(join(skillsDir, 'exploring', 'SKILL.md'), 'utf8');
  const body = proseOf(md);
  for (const gone of ['write-memory', 'list-memory', '_exploring/']) {
    assert.ok(!body.includes(gone), `exploring body must not mention memory writing any more: ${gone}`);
  }
  for (const kept of ['三种形态一律引导 `/speccode:creating-feature`', '整理结论交给清单', '目标**:', '动机**:', '范围**:', '不做**:', '代码智能工具',
    'speccode run-hook --cwd . --event onExplored', '先交给用户确认', '且首尾为字母或数字']) {
    assert.ok(body.includes(kept), `exploring must say: ${kept}`);
  }
  assert.ok(!body.includes('单普通需求**(引导 `/speccode:creating-worktree`)'), 'the single-change shape must not skip creating-feature');
});

// Per-site anchoring guard. The kept lists above only ask whether a phrase occurs somewhere, so
// a single command site can regress while the phrase survives elsewhere (e.g. in the sentence
// that explains the rule). This test counts the worktree-add sites and pins whole command lines.
test('creation commands anchor every git call that takes a path', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const cf = readFileSync(join(skillsDir, 'creating-feature', 'SKILL.md'), 'utf8');
  const cw = readFileSync(join(skillsDir, 'creating-worktree', 'SKILL.md'), 'utf8');
  const count = (md, s) => md.split(s).length - 1;
  // creating-feature: one explanatory sentence + one command site; creating-worktree: one explanatory sentence + two command sites
  assert.equal(count(cf, '`git -C <主仓根> worktree add'), 2, 'creating-feature: a command site lost `git -C <主仓根>`');
  assert.equal(count(cw, '`git -C <主仓根> worktree add'), 3, 'creating-worktree: a command site lost `git -C <主仓根>`');
  for (const [name, md, line] of [
    // creating-feature: checklist write-back, both lines path-limited
    ['creating-feature', cf, 'git -C <worktree 路径> add speccode/features/<分支名 / 之后的部分>/feature.md'],
    ['creating-feature', cf, 'git -C <worktree 路径> commit -m "docs(speccode): feature <分支名 / 之后的部分> - checklist" -- speccode/features/<分支名 / 之后的部分>/feature.md'],
    ['creating-feature', cf, '追加一行 `| <编号>-<子标题> | — | — | planned |'],
    ['creating-feature', cf, '子标题只含 `[a-z0-9-]` 且首尾为字母或数字,不合法的先请用户改'],
    ['creating-feature', cf, '只有一个子变更时照旧写这一行,标题取本需求的标题(单子变更复制父标题)'],
    ['creating-feature', cf, '素材里没有列出任何子变更时不预填,表保持为空'],
    ['creating-feature', cf, '`kind` 必须为 `feature`'],
    ['creating-feature', cf, '<type>/<id>-<标题>'],
    // creating-worktree, numbered path: the checklist is located and read before the title is decided
    ['creating-worktree', cw, '`<feature worktree 根>` = `$(git rev-parse --show-toplevel)`'],
    ['creating-worktree', cw, '清单文件是 `<feature worktree 根>/speccode/features/<父编号>-<父标题>/feature.md`;文件不存在 → 报错'],
    ['creating-worktree', cw, '恰有一个 `planned` 行(不论是否还有已开工的行)'],
    ['creating-worktree', cw, '一个也没有但表非空(计划内的子变更都已开工,再加的是计划外的)'],
    ['creating-worktree', cw, '→ 向用户询问新子变更的标题(给出选项与推荐项),MUST NOT 静默取 `<父标题>`'],
    ['creating-worktree', cw, '有两个及以上 `planned` 行 → 向用户提问列出这些行供选'],
    ['creating-worktree', cw, '行以「子变更」列定位:子变更列等于 `<父编号>-<标题>` 的行即本子变更的行'],
    ['creating-worktree', cw, '已有(它是 `planned` 行)→ 把状态改成 `in_progress`、把分支列填上 `<分支名>`'],
    ['creating-worktree', cw, 'git -C <feature worktree 根> add speccode/features/<父编号>-<父标题>/feature.md'],
    ['creating-worktree', cw, 'git -C <feature worktree 根> commit -m "docs(speccode): checklist <父编号>-<父标题> - start <父编号>-<标题>" -- speccode/features/<父编号>-<父标题>/feature.md'],
    ['creating-worktree', cw, '编辑步骤 2 的清单文件的「子变更状态表」'],
    // creating-worktree, legacy path: checkout verified first, write-back path-limited
    ['creating-worktree', cw, '`<主仓根>` 的检出在 `<父 feature 分支>` 上'],
    ['creating-worktree', cw, 'git -C <主仓根> add speccode/features/<父 slug>/feature.md'],
    ['creating-worktree', cw, 'git -C <主仓根> commit -m "docs(speccode): checklist <父 slug> - start <slug>" -- speccode/features/<父 slug>/feature.md'],
  ]) assert.ok(md.includes(line), `${name} must carry: ${line}`);
});

// End-to-end rehearsals against a real temporary repository and the real engine. They verify
// what results when the skills' steps are carried out (worktrees, checklist rows): the verb calls are real; the git commands are the rehearsals' own (absolute
// worktree_dir, plain add), not read from the skill text — the anchoring rule (-C <主仓根>) is
// rehearsed separately by the two "relative worktree_dir" cases at the end. Every git process sh() starts runs with the
// system and the global git config switched off (GIT_ENV from the helpers).
function sh(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
  assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
}

// sh() starts git the way the shared helpers do (GIT_ENV in helpers/tmprepo.mjs): with the system and the global git
// config switched off. The hostile global file below is handed to this process the way a developer's ~/.gitconfig is; a
// repository sh() starts must not follow it
test('the rehearsal helper sh() starts git with the system and the global git config switched off', (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'speccode-gitenv-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const hostile = join(dir, 'gitconfig');
  writeFileSync(hostile, '[init]\n\tdefaultBranch = gitenv-probe\n');
  const saved = { nosystem: process.env.GIT_CONFIG_NOSYSTEM, global: process.env.GIT_CONFIG_GLOBAL };
  process.env.GIT_CONFIG_NOSYSTEM = '1';
  process.env.GIT_CONFIG_GLOBAL = hostile;
  try {
    // control: an ordinary process of this test process does follow the hostile file, so the check below is not vacuous
    const plain = join(dir, 'plain');
    const init = spawnSync('git', ['init', '-q', plain], { encoding: 'utf8' });
    assert.equal(init.status, 0, init.stderr);
    const branch = spawnSync('git', ['symbolic-ref', '--short', 'HEAD'], { cwd: plain, encoding: 'utf8' });
    assert.equal(branch.stdout, 'gitenv-probe\n', 'control: without GIT_ENV a new repository follows the hostile global file');
    // through sh(): a new repository gets git's own default branch name, not the probe
    const via = join(dir, 'via-sh');
    mkdirSync(via);
    sh(via, 'init', '-q');
    assert.notEqual(sh(via, 'symbolic-ref', '--short', 'HEAD'), 'gitenv-probe', 'sh() starts git with the system and global git config switched off');
  } finally {
    if (saved.nosystem === undefined) delete process.env.GIT_CONFIG_NOSYSTEM; else process.env.GIT_CONFIG_NOSYSTEM = saved.nosystem;
    if (saved.global === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = saved.global;
  }
});

test('the numbered site of creating-worktree keeps the sub-change inside the managed directory from a subdirectory of the feature worktree', () => {
  // Regression guard for creating-worktree's own anchoring. Without -C <主仓根>, run from inside
  // the feature worktree with a relative worktree_dir, the sub-change worktree is nested INSIDE
  // the feature worktree — outside worktree_dir — and nothing turns red.
  const repo = realpathSync(makeRepo());
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  assert.equal(runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({
    version: 3, initialized_at: '2026-11-30T00:00:00.000Z', pr_tool: 'none', worktree_dir: '.speccode/worktrees',
  })).code, 0);
  const mainRoot = dirname(sh(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
  const feature = 'feature/a1b2c3d4-checkout-flow';
  sh(repo, '-C', mainRoot, 'worktree', 'add', '.speccode/worktrees/feature/a1b2c3d4-checkout-flow', '-b', feature, trunk);
  const featureWt = join(repo, '.speccode', 'worktrees', feature);
  const sub = 'worktree/a1b2c3d4-cart';
  // creating-worktree's step 5, run from a SUBDIRECTORY of the feature worktree
  const cwd = join(featureWt, 'deeper');
  mkdirSync(cwd);
  sh(cwd, '-C', mainRoot, 'worktree', 'add', '.speccode/worktrees/worktree/a1b2c3d4-cart', '-b', sub, feature);
  const listed = sh(repo, 'worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice('worktree '.length));
  const subPath = listed.find((x) => realpathSync(x).includes(`${sep}.speccode${sep}worktrees${sep}worktree${sep}`));
  assert.ok(subPath, 'the sub-change worktree is listed');
  assert.ok(realpathSync(subPath).startsWith(join(repo, '.speccode', 'worktrees', 'worktree') + sep), 'it lives under <main root>/<worktree_dir>/worktree');
  assert.ok(!realpathSync(subPath).startsWith(realpathSync(featureWt) + sep), 'it is NOT nested inside the feature worktree');
  assert.ok(!existsSync(join(featureWt, '.speccode')), 'nothing was created inside the feature worktree');
  for (const w of [subPath, featureWt]) sh(repo, 'worktree', 'remove', '--force', w);
  rmSync(repo, { recursive: true, force: true });
});

// Prose guards for the landing commands: presence of the load-bearing sentences, and per-site
// counts where a single command site regressing must not stay green.
function landingSkill(name) {
  return readFileSync(join(__dirname, '..', 'skills', name, 'SKILL.md'), 'utf8');
}
const countIn = (md, s) => md.split(s).length - 1;

test('finishing-worktree squashes onto the feature branch with a Speccode-Sub trailer and derives progress from git', () => {
  const md = landingSkill('finishing-worktree');
  for (const kept of [
    'Speccode-Sub: <当前分支>',                                   // the trailer line, verbatim
    "git -C <落点> log --grep='^Speccode-Sub: <当前分支>$' --format=%h", // landed = trailer on the target; ^…$ anchored (fixed-strings would still be a substring match)
    '无挂起状态字段。',                  // stateless resume
    '`--resume` 与不带参数的运行 MUST 走同一张表',
    'MUST NOT 在主仓检出上 `git checkout` 编号 feature 分支',
    '状态改成 `done`',                                            // checklist write-back
    '-- speccode/features/<父 slug>/feature.md',                  // path-limited write-back commit
    'MUST NOT 在用户不知情的情况下 stash',
    'git -C <主仓根> worktree add --detach <临时目录> <目标分支>',  // fallback B, anchored
    'merge --ff-only --autostash <落地提交>',
  ]) assert.ok(md.includes(kept), `finishing-worktree must say: ${kept}`);
  // every worktree removal goes through the main repo root
  assert.equal(countIn(md, 'git -C <主仓根> worktree remove'), 2, 'both worktree removals (sub-change, temp checkout) are anchored at the main repo root');
  assert.ok(!md.includes('`git worktree remove') && !md.includes('`worktree remove'), 'no un-anchored worktree remove');
  assert.equal(countIn(md, 'git -C <主仓根> worktree add'), 2, 'both worktree additions (rebuild hint, temp checkout) are anchored at the main repo root');
  assert.ok(!md.includes('`git worktree add'), 'no un-anchored worktree add');
  assert.equal(countIn(md, 'git -C <落点> merge --squash <当前分支>'), 1, 'the squash is run in the landing checkout');
  // every --grep sits inside one inline code span, and every such command is the anchored form without
  // --fixed-strings (that flag only turns the regex off; the match is still a substring match)
  const sites = [...md.matchAll(/`([^`\n]*--grep[^`\n]*)`/g)].map((m) => m[1]);
  assert.equal(sites.length, md.split('--grep').length - 1, 'every --grep occurrence sits inside one inline code span');
  for (const site of sites) {
    assert.ok(!site.includes('--fixed-strings'), `no detection command uses --fixed-strings (substring match), got: ${site}`);
    const args = site.match(/--grep='[^']*'/g) || [];
    assert.equal(args.length, site.split('--grep').length - 1, `every --grep takes a quoted pattern, got: ${site}`);
    for (const arg of args) {
      assert.ok(/^--grep='\^Speccode-Sub: [^`'$]+\$'$/.test(arg), `every detection site is the anchored form, got: ${arg}`);
    }
  }
  // presence alone let a single site regress: pin the trailer as a WHOLE LINE in the commit template,
  // and count every site that must carry the no-stash prohibition
  assert.ok(/\nSpeccode-Sub: <当前分支>\n/.test(md), 'the commit template ends with the bare trailer line (no quotes, no period)');
  assert.ok(!/Speccode-Sub: "<当前分支>"/.test(md), 'the trailer is never quoted');
  assert.ok(!/Speccode-Sub: <当前分支>\./.test(md), 'the trailer never ends with a period');
  assert.equal(countIn(md, 'MUST NOT 在用户不知情的情况下 stash'), 2, 'the no-stash prohibition appears in the fallback paragraph and in the guardrails');
  // Task 2 review (all plan defects, fixed in the plan): the shell must LEAVE the sub-change worktree
  // before it is removed (git -C moves git's cwd, not the shell's); the temp checkout is a defined,
  // state-derivable location; the dirty predicate covers staged and untracked paths; the derivation
  // rows keep the checklist condition. The trunk target is gone (a sub-change only reaches trunk through
  // its feature's PR): no PR menu, no PR wait and no pr_number in the hook payload remain here
  const cdIdx = md.indexOf('MUST 先 `cd <主仓根>`'), firstRemove = md.indexOf('git -C <主仓根> worktree remove');
  assert.ok(cdIdx !== -1 && cdIdx < firstRemove, 'the shell leaves the sub-change worktree before the first worktree remove');
  assert.ok(!md.includes('cwd 已在子变更 worktree 之外'), 'the false "cwd is already outside the worktree" assertion must not come back');
  assert.ok(!/state 置 `completed`|purge-memory|write-state/.test(md), 'no state write and no memory purge survives in the cleanup');
  for (const kept of [
    '`<临时目录>` 为绝对路径:`<worktree_dir>` 相对时是 `<主仓根>/<worktree_dir>/landing-tmp-<子 slug>`,绝对时是 `<worktree_dir>/landing-tmp-<子 slug>`',
    'worktree remove --force <临时目录>`(不在 `git worktree list` 里则跳过',
    'MUST NOT 按前缀批删',
    '不做「跳过 squash 直接快进」的捷径',
    '或旧式的 `<子 slug>`',
    '`--resume` 只认**落点上**的 trailer',
    '`git -C <落点> diff --name-only --cached`',
    '`git -C <落点> ls-files --others --exclude-standard`',
    '复测一律重做',
    '清单行未翻成 `done` 之前 MUST NOT 进入「清理」',
    '只在落点检出上补回写',
    '推导 `<目标分支>`(不读任何注册表)',
    '里名字以 `feature/`、`bugfix/`、`refactor/`、`chore/` 之一接 `<父编号>-` 开头的本地分支(不是 `worktree/`):恰一个 → 它就是 `<目标分支>`',
    '清单「子变更状态表」分支列等于 `<当前分支>` 的那一个',
    '本命令不建 PR',
    '→ 文件不存在 → 报错「目标分支 `<目标分支>` 上没有清单 speccode/features/<父 slug>/feature.md」并退出(旧式路径靠清单行定位目标;',
    '`ok:false`(如 trunk)或其他 `kind` → 同样报错并退出',
    '`kind` 为 `legacy` 而当前分支上带清单(`speccode/features/<slug>/feature.md` 存在',
    '「清理」(不落地、不建 PR)',
    // final review: the two main-spec behaviours the rewrite had dropped, and the commit form
    '建议先执行 /speccode:syncing 与 /speccode:archiving',
    '没有 `done`/`cancelled` 之外的行时建议下一步 `/speccode:finishing-feature`',
    '本节凡 `git -C <落点>` 一律是 `git -C <临时目录>`',
    '存在且 `speccode/changes/<slug>/` 不存在 → 通过',
    '存在(不论归档目录是否也在)',
    '清单里没有本子变更的行',
    '并列出每个子变更的状态',
    '落地提交 MUST NOT 带路径限定',
    '`git -C <落点> commit -m "<第一行>" -m "<来源句>" -m "Speccode-Sub: <当前分支>"`',
    '第 1 步保留了 worktree(来源不满足)→ 跳过本步',
    '兜底时在 `<临时目录>`)上复跑',
    '冲突 → 停止并解决',
  ]) assert.ok(md.includes(kept), `finishing-worktree must say: ${kept}`);
  assert.ok(!md.includes('跳过 squash 直接快进。'), 'no reuse shortcut for a leftover temp checkout (it would skip the re-test and could fast-forward a stale commit)');
  // no trunk target: nothing here pushes, creates a PR, queries one or carries a pr_number (the lite anchor, stripped
  // here, still lists query-pr for every skill); onWorktreeFinished is the only hook this command fires
  const prose = md.replace(/^>.*\n/gm, '');
  for (const gone of ['trunk 路径', '目标为 trunk', 'query-pr', 'pr_tool', 'pr_number', 'default-branch --cwd', 'onPrOpened']) assert.ok(!prose.includes(gone), `finishing-worktree no longer says: ${gone}`);
  assert.ok(prose.includes('"command":"finishing-worktree","feature_branch":"<目标分支>","worktree_branch":"<当前分支>"}\' | speccode run-hook --cwd . --event onWorktreeFinished'), 'onWorktreeFinished fires without pr_number');
  assert.ok(prose.includes('## 清理\n') && prose.includes('## 收尾\n') && !prose.includes('两条路径共用'), 'cleanup and wrap-up are no longer shared between two paths');
});

test('the archive step of finishing-feature carries the checklist into the commit under both entry states; its three checks tell the incomplete states apart and its remedy never rewrites a commit; its resume rules rest on rehearsed git behaviour (real repositories)', (t) => {
  // the commands of「归档清单」with the placeholders bound: git add of the new path; the path-limited commit with
  // both paths; then three checks — feature.md is in the commit at the new location (an existence check: ls-tree
  // prints something), the old location is not in the commit (ls-tree prints nothing), nothing is left under the
  // two paths (status prints nothing). What is asserted lives in the commit (HEAD), not only in the working
  // tree. The remedy is the skill's: rerun the add; the old location still in HEAD → rerun the commit with both
  // paths, otherwise the same commit with the new path only — never an amend. Every repository is removed when
  // the test ends, also when an assertion fails.
  const old = 'speccode/features/x';
  const arc = 'speccode/archive/2026-11-30-x-feature';
  const subject = 'docs(speccode): archive feature x';
  const git = (repo, ...args) => { const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: GIT_ENV }); return { status: r.status, out: r.stdout.trim(), err: r.stderr.trim() }; };
  const tree = (repo, path) => sh(repo, 'ls-tree', '-r', '--name-only', 'HEAD', '--', path).split('\n').filter(Boolean).map((p) => p.slice(path.length + 1)).sort();
  const checks = (repo) => [sh(repo, 'ls-tree', 'HEAD', `${arc}/feature.md`), sh(repo, 'ls-tree', 'HEAD', old), sh(repo, 'status', '--porcelain', '--untracked-files=all', '--', old, arc).trim()];
  const passes = (repo) => { const [atNew, atOld, left] = checks(repo); return atNew.includes(`${arc}/feature.md`) && atOld === '' && left === ''; };
  const commit = (repo, ...paths) => sh(repo, 'commit', '-m', subject, '--', ...paths);
  const remedy = (repo) => { sh(repo, 'add', arc); if (sh(repo, 'ls-tree', 'HEAD', old) !== '') commit(repo, old, arc); else commit(repo, arc); };
  const copyInto = (repo) => { const r = spawnSync('cp', ['-R', `${old}/.`, `${arc}/`], { cwd: repo, encoding: 'utf8' }); assert.equal(r.status, 0, `cp -R failed: ${r.stderr}`); };
  const withChecklist = (text) => {
    const repo = makeRepo();
    // registered as soon as the repository exists: a helper that throws while the site is being built must not leave it behind
    t.after(() => done(repo));
    commitFile(repo, `${old}/feature.md`, text, 'checklist');
    commitFile(repo, `${old}/notes.md`, 'notes\n', 'notes');
    mkdirSync(join(repo, 'speccode', 'archive'));
    return repo;
  };
  const withEarlierArchive = (repo) => { commitFile(repo, `${arc}/older.md`, 'an earlier archive\n', 'earlier'); copyInto(repo); sh(repo, 'rm', '-r', '-q', old); };
  const hooks = (repo) => join(repo, '.git', 'hooks');
  // core.hooksPath is pinned to this repository's hooks directory, so a global hooksPath cannot switch the
  // rejecting hook off
  const rejectCommits = (repo, on) => { sh(repo, 'config', 'core.hooksPath', hooks(repo)); const hook = join(hooks(repo), 'pre-commit'); if (on) writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o755 }); else rmSync(hook, { force: true }); };
  const done = (repo) => rmSync(repo, { recursive: true, force: true });
  const start = (text) => withChecklist(text);
  let repo;

  // 1. the target is absent: git mv; add <new>; commit -- <old> <new>; the three checks pass
  repo = start('# checklist\n');
  sh(repo, 'mv', old, arc);
  sh(repo, 'add', arc);
  commit(repo, old, arc);
  assert.deepEqual(tree(repo, old), [], 'the commit no longer has the old location');
  assert.deepEqual(tree(repo, arc), ['feature.md', 'notes.md'], 'and has the checklist at the new one');
  assert.ok(passes(repo), 'the three checks pass');

  // 2. the target exists (an earlier archive lives there): cp -R <old>/. <new>/; rm -r -q; add <new>; commit
  repo = start('# checklist, second round\n');
  withEarlierArchive(repo);
  sh(repo, 'add', arc);
  commit(repo, old, arc);
  assert.deepEqual(tree(repo, old), []);
  assert.deepEqual(tree(repo, arc), ['feature.md', 'notes.md', 'older.md'], 'the copied files are in the commit next to the earlier archive');
  assert.equal(sh(repo, 'show', `HEAD:${arc}/feature.md`).trim(), '# checklist, second round');
  assert.ok(passes(repo));

  // 3. the same with the add skipped: git does not refuse the commit (the pathspec matches the earlier archive).
  //    The first check fails — no checklist at the new location — and the third shows ?? there. The remedy's
  //    branch for that: the old location is gone from HEAD, so the commit is rerun with the new path only; with
  //    both paths git refuses it (the old path is in neither the index nor HEAD)
  repo = start('# checklist, third round\n');
  withEarlierArchive(repo);
  commit(repo, old, arc);
  assert.deepEqual(tree(repo, arc), ['older.md'], 'without the add the commit has the deletion but not the copied files');
  assert.deepEqual(checks(repo).slice(0, 2), ['', '']);
  assert.match(checks(repo)[2], /^\?\? speccode\/archive\//m, 'and the third check says so');
  sh(repo, 'add', arc);
  assert.match(git(repo, 'commit', '-m', subject, '--', old, arc).err, /did not match any file\(s\) known to git/, 'the other branch of the remedy is refused here');
  remedy(repo);
  assert.ok(passes(repo), 'the remedy is a new commit with the copied files');
  assert.deepEqual(tree(repo, arc), ['feature.md', 'notes.md', 'older.md']);

  // 4. the same under status.showUntrackedFiles=no: without the flag the third check would print nothing (the
  //    missing files are untracked); the skill's command names --untracked-files=all and still reports them
  repo = start('# checklist, fourth round\n');
  sh(repo, 'config', 'status.showUntrackedFiles', 'no');
  withEarlierArchive(repo);
  commit(repo, old, arc);
  assert.equal(sh(repo, 'status', '--porcelain', '--', old, arc), '', 'without the flag this state would pass');
  assert.match(checks(repo)[2], /^\?\? speccode\/archive\//m, 'with the flag it is reported');
  remedy(repo);
  assert.ok(passes(repo));

  // 5. a half-rename (git mv, then the commit with the new path only): the second check fails. The remedy's
  //    branch for that reruns the commit with both paths as a NEW commit — the first one is not rewritten; the
  //    other branch (the new path only) has nothing to commit and leaves the state wrong
  repo = start('# checklist, fifth round\n');
  sh(repo, 'mv', old, arc);
  commit(repo, arc);
  const half = sh(repo, 'rev-parse', 'HEAD');
  assert.deepEqual(tree(repo, old), ['feature.md', 'notes.md'], 'the old location is still in the commit');
  sh(repo, 'add', arc);
  assert.notEqual(git(repo, 'commit', '-m', subject, '--', arc).status, 0, 'the other branch of the remedy has nothing to commit');
  assert.ok(!passes(repo));
  remedy(repo);
  assert.ok(passes(repo), 'the remedy is a new commit on top of the half one');
  assert.equal(sh(repo, 'rev-parse', 'HEAD~1'), half, 'the first commit was not rewritten');

  // 6. the commit never landed (a rejecting pre-commit hook): HEAD is still the previous commit and the move is
  //    staged. The first check fails, the second still lists the old location. The remedy reruns the commit with
  //    both paths — nothing is amended, so the previous commit stays as it is (on a legacy integration branch it
  //    is the user's own commit, possibly pushed)
  repo = start('# checklist, sixth round\n');
  const before = sh(repo, 'rev-parse', 'HEAD');
  rejectCommits(repo, true);
  sh(repo, 'mv', old, arc);
  sh(repo, 'add', arc);
  assert.notEqual(git(repo, 'commit', '-m', subject, '--', old, arc).status, 0, 'the commit was refused');
  assert.equal(sh(repo, 'rev-parse', 'HEAD'), before);
  assert.ok(!passes(repo));
  rejectCommits(repo, false);
  remedy(repo);
  assert.ok(passes(repo), 'the remedy lands the archive as a new commit');
  assert.equal(sh(repo, 'rev-parse', 'HEAD~1'), before, 'the previous commit was not rewritten');
  assert.equal(sh(repo, 'log', '-1', '--format=%s'), subject);

  // 7. the target exists and the commit never landed: the copies are staged (the add ran before the refused
  //    commit); the remedy reruns the commit
  repo = start('# checklist, seventh round\n');
  withEarlierArchive(repo);
  const earlier = sh(repo, 'rev-parse', 'HEAD');
  rejectCommits(repo, true);
  sh(repo, 'add', arc);
  assert.notEqual(git(repo, 'commit', '-m', subject, '--', old, arc).status, 0);
  assert.ok(!passes(repo));
  rejectCommits(repo, false);
  remedy(repo);
  assert.ok(passes(repo));
  assert.deepEqual(tree(repo, arc), ['feature.md', 'notes.md', 'older.md']);
  assert.equal(sh(repo, 'rev-parse', 'HEAD~1'), earlier, 'the earlier commit was not rewritten');

  // 8. a plain mv instead of git mv, the add skipped: the commit is refused (the new path is unknown to git);
  //    the remedy adds and reruns the commit with both paths
  repo = start('# checklist, eighth round\n');
  renameSync(join(repo, old), join(repo, arc));
  assert.match(git(repo, 'commit', '-m', subject, '--', old, arc).err, /did not match any file\(s\) known to git/);
  assert.ok(!passes(repo));
  remedy(repo);
  assert.ok(passes(repo));

  // 9. git mv into an empty target directory nests the archive (…-feature/x/feature.md): the commit is complete
  //    as a commit, and only the first check sees it — feature.md is not where it must be. The remedy cannot fix
  //    this (nothing to commit) and the state stays wrong: "still wrong → stop and report" is the outcome the
  //    skill names
  repo = start('# checklist, ninth round\n');
  mkdirSync(join(repo, arc));
  sh(repo, 'mv', old, arc);
  sh(repo, 'add', arc);
  commit(repo, old, arc);
  assert.equal(sh(repo, 'ls-tree', '-r', '--name-only', 'HEAD', '--', arc).trim(), `${arc}/x/feature.md\n${arc}/x/notes.md`, 'the archive nested');
  assert.deepEqual(tree(repo, old), []);
  assert.ok(!passes(repo), 'only the first check sees it');
  sh(repo, 'add', arc);
  assert.notEqual(git(repo, 'commit', '-m', subject, '--', arc).status, 0, 'nothing to commit: the remedy does not apply');
  assert.ok(!passes(repo), 'still wrong — stop and report');

  // 10. a legacy integration branch's dirty checkout: an unrelated staged change and a dirty sibling checklist
  //     reach neither the remedy's commit nor the third check (it names two paths, not speccode/features)
  repo = start('# checklist, tenth round\n');
  commitFile(repo, 'speccode/features/y/feature.md', '# sibling\n', 'sibling');
  sh(repo, 'mv', old, arc);
  commit(repo, arc);
  writeFileSync(join(repo, 'other.txt'), 'staged\n');
  sh(repo, 'add', 'other.txt');
  writeFileSync(join(repo, 'speccode/features/y/feature.md'), '# sibling, edited\n');
  const left = checks(repo)[2];
  assert.match(left, /^D  speccode\/features\/x\//m, 'the third check reports the half-rename');
  assert.ok(!left.includes('features/y'), 'and not the dirty sibling checklist');
  remedy(repo);
  assert.ok(passes(repo));
  assert.equal(sh(repo, 'ls-tree', '-r', '--name-only', 'HEAD', '--', 'other.txt'), '', 'the unrelated staged change stayed out of the commit');
  assert.equal(sh(repo, 'status', '--porcelain', '--', 'other.txt'), 'A  other.txt', 'and is still staged');

  // 11. the commit with the old path only records the deletion: the first check fails (nothing at the new
  //     location), the second passes, the third shows the staged additions. The old location is gone from HEAD,
  //     so the remedy reruns the commit with the new path only
  repo = start('# checklist, eleventh round\n');
  sh(repo, 'mv', old, arc);
  commit(repo, old);
  assert.deepEqual(tree(repo, arc), []);
  assert.match(checks(repo)[2], /^A  speccode\/archive\//m, 'the staged additions are what is left');
  assert.ok(!passes(repo));
  remedy(repo);
  assert.ok(passes(repo));

  // 12. a merge is open (a legacy integration branch): git refuses every path-limited commit, so the archive
  //     commit and the remedy's are both refused and the state stays wrong (→ stop and report). The user's way
  //     out is clean: ending the merge carries the rename and the three checks pass
  repo = start('# checklist, twelfth round\n');
  sh(repo, 'checkout', '-q', '-b', 'integ');
  commitFile(repo, 'integ.txt', 'integ\n', 'integ');
  sh(repo, 'checkout', '-q', 'master');
  commitFile(repo, 'trunk.txt', 'trunk\n', 'trunk');
  sh(repo, 'checkout', '-q', 'integ');
  sh(repo, 'merge', '--no-commit', '--no-ff', 'master');
  assert.ok(existsSync(join(repo, '.git', 'MERGE_HEAD')), 'the merge is open');
  sh(repo, 'mv', old, arc);
  sh(repo, 'add', arc);
  assert.match(git(repo, 'commit', '-m', subject, '--', old, arc).err, /partial commit during a merge/, 'the archive commit is refused');
  assert.ok(!passes(repo));
  assert.match(git(repo, 'commit', '-m', subject, '--', old, arc).err, /partial commit during a merge/, 'the remedy cannot land either');
  sh(repo, 'commit', '--no-edit');
  assert.ok(passes(repo), 'ending the merge carries the rename');

  // 13. the other way out of 12: a merge abort reverts the move — the old location is back, the new one is gone,
  //     nothing is left (a rerun then takes the rows of an unarchived checklist)
  repo = start('# checklist, thirteenth round\n');
  sh(repo, 'checkout', '-q', '-b', 'integ');
  commitFile(repo, 'integ.txt', 'integ\n', 'integ');
  sh(repo, 'checkout', '-q', 'master');
  commitFile(repo, 'trunk.txt', 'trunk\n', 'trunk');
  sh(repo, 'checkout', '-q', 'integ');
  sh(repo, 'merge', '--no-commit', '--no-ff', 'master');
  sh(repo, 'mv', old, arc);
  sh(repo, 'merge', '--abort');
  assert.ok(existsSync(join(repo, old, 'feature.md')) && !existsSync(join(repo, arc)) && sh(repo, 'status', '--porcelain').trim() === '', 'the abort reverts the move');

  // 14. the archive is complete and an unrelated untracked file appears under the archive directory afterwards
  //     (the resume case): only the third check fails. The add would sweep that file into a commit — the reason
  //     the resume rule reports such paths instead of remedying
  repo = start('# checklist, fourteenth round\n');
  sh(repo, 'mv', old, arc);
  sh(repo, 'add', arc);
  commit(repo, old, arc);
  writeFileSync(join(repo, arc, 'user-scratch.md'), 'scratch\n');
  const after = checks(repo);
  assert.ok(after[0].includes(`${arc}/feature.md`) && after[1] === '' && after[2] === `?? ${arc}/user-scratch.md`, 'only the third check fails');
  sh(repo, 'add', arc);
  commit(repo, arc);
  assert.equal(sh(repo, 'diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD').trim(), `${arc}/user-scratch.md`, 'the remedy as written would commit the unrelated file');

  // 15. the target holds a tracked feature.md from an earlier round and the add was skipped: the path-limited
  //     commit takes the overwritten feature.md from the working tree, notes.md (never added) is left — this
  //     incomplete state shows in the third check only as well; the remedy lands notes.md
  repo = start('# checklist, fifteenth round\n');
  commitFile(repo, `${arc}/feature.md`, 'stale\n', 'stale');
  commitFile(repo, `${arc}/older.md`, 'older\n', 'older');
  copyInto(repo);
  sh(repo, 'rm', '-r', '-q', old);
  commit(repo, old, arc);
  const stale = checks(repo);
  assert.ok(stale[0] !== '' && stale[1] === '' && stale[2] === `?? ${arc}/notes.md`, 'only the third check fails here too');
  assert.equal(sh(repo, 'show', `HEAD:${arc}/feature.md`).trim(), '# checklist, fifteenth round', 'the path-limited commit took the overwritten file from the working tree');
  remedy(repo);
  assert.ok(passes(repo));

  // 16. the target-exists branch stopped between cp -R and git rm: both directories exist. The remedy as written
  //     lands a commit that adds without deleting and the state stays wrong (a second run has nothing to commit)
  //     — which is why the resume rule sends this state back through the archive step, whose target-exists
  //     branch completes it. The gate guardrail of a numbered feature (the whole worktree) is not clean here;
  //     the one of a legacy integration branch (the checklist directory) is
  repo = start('# checklist, sixteenth round\n');
  mkdirSync(join(repo, arc));
  copyInto(repo);
  assert.notEqual(sh(repo, 'status', '--porcelain').trim(), '', 'the gate guardrail of a numbered feature is not clean');
  assert.equal(sh(repo, 'status', '--porcelain', '--', old).trim(), '', 'the gate guardrail of a legacy integration branch is clean');
  const sixteenth = sh(repo, 'rev-parse', 'HEAD');
  remedy(repo);
  assert.ok(!passes(repo), 'the remedy as written leaves the state wrong');
  assert.deepEqual(tree(repo, old), ['feature.md', 'notes.md'], 'the old location is still in the commit');
  assert.notEqual(git(repo, 'commit', '-m', subject, '--', old, arc).status, 0, 'a second remedy has nothing to commit');
  copyInto(repo);
  sh(repo, 'rm', '-r', '-q', old);
  sh(repo, 'add', arc);
  commit(repo, old, arc);
  assert.ok(passes(repo), 'the archive step completes it (the useless commit stays in history)');
  assert.equal(sh(repo, 'rev-parse', 'HEAD~2'), sixteenth, 'no earlier commit was rewritten');

  // 17. the date in the commands is the archive directory's own: with another date the first check prints
  //     nothing and the add fails, although the archive is complete
  repo = start('# checklist, seventeenth round\n');
  sh(repo, 'mv', old, arc);
  sh(repo, 'add', arc);
  commit(repo, old, arc);
  const other = 'speccode/archive/2026-12-04-x-feature';
  assert.equal(sh(repo, 'ls-tree', 'HEAD', `${other}/feature.md`), '', 'another date: the first check prints nothing');
  assert.notEqual(git(repo, 'add', other).status, 0, 'and the add fails');
  assert.ok(passes(repo), "the directory's own date: the three checks pass");

  // 18. git mv into a target that holds a tracked feature.md from an earlier round: the archive nests and all
  //     three checks pass — the first is an existence check (a known non-coverage, stated in the proposal)
  repo = start('# checklist, eighteenth round\n');
  commitFile(repo, `${arc}/feature.md`, 'stale\n', 'stale');
  sh(repo, 'mv', old, arc);
  sh(repo, 'add', arc);
  commit(repo, old, arc);
  assert.equal(sh(repo, 'show', `HEAD:${arc}/feature.md`).trim(), 'stale', 'the archive nested; feature.md at the expected path is the stale one');
  assert.ok(passes(repo), 'the three checks do not see it');
});

test('finishing-feature gates on the checklist plus trailers, archives the checklist, and resumes by head', () => {
  const md = landingSkill('finishing-feature');
  for (const kept of [
    '每行状态 MUST ∈ {`done`, `cancelled`}',
    "git -C <feature worktree 根> log --grep='^Speccode-Sub: <该行分支列的分支名>$' --format=%h",
    '先经 `/speccode:finishing-worktree --resume` 补齐',
    'speccode/archive/<YYYY-MM-DD>-<父 slug>-feature',
    '**绝不叠加第二个日期**',
    'git -C <feature worktree 根> commit -m "docs(speccode): archive feature <父 slug>" -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature',
    'git -C <feature worktree 根> add speccode/archive/<YYYY-MM-DD>-<父 slug>-feature\n',
    'git -C <feature worktree 根> ls-tree HEAD speccode/archive/<YYYY-MM-DD>-<父 slug>-feature/feature.md\n',
    'git -C <feature worktree 根> ls-tree HEAD speccode/features/<父 slug>\n',
    'git -C <feature worktree 根> status --porcelain --untracked-files=all -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature\n',
    '`git add` 只带新路径:旧路径的删除已由 `git mv` / `git rm` 暂存,再 `git add` 它会 fatal(`pathspec … did not match any files`);目标已存在时,`cp -R` 拷进来的新文件只靠这一步暂存。',
    '提交 MUST 带上新旧两个路径:少了旧路径,旧位置的清单仍留在提交里;少了新路径,新位置的清单不进提交。',
    '后三条命令是核对,依次 MUST:有输出(`feature.md` 在提交里的新位置——存在性核对,不是内容核对)、没有输出(旧位置不在提交里)、没有输出(两个路径下没有落下的改动;`--untracked-files=all` 不让用户的 `status.showUntrackedFiles` 配置把 `??` 报警关掉)。',
    '任一条不符 = 归档没有完成,不继续建 PR:先重跑 `git add`,再看 `ls-tree HEAD speccode/features/<父 slug>` 的输出——仍有输出(旧位置还在提交里:提交命令没有成功,或只提交了新路径)→ 重跑 `commit`(两个路径都带),没有输出(新位置的文件没进提交;此时再带旧路径会被 git 拒绝)→ 同一条 `commit` 只带新路径;然后重跑后三条核对,仍不符合 → 停下报告用户。',
    '补救一律是新提交,MUST NOT `commit --amend`——提交命令失败时 HEAD 还是上一个提交(旧式集成分支上那是用户自己的提交,可能已经推送),续跑时归档提交可能已经推送。',
    '否则 `git -C <feature worktree 根> mv speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature`。提交(带路径限定),再核对:',
    '再 `git -C <feature worktree 根> rm -r -q speccode/features/<父 slug>`,不报错',
    '目标已存在 → `cp -R <feature worktree 根>/speccode/features/<父 slug>/. <feature worktree 根>/speccode/archive/<YYYY-MM-DD>-<父 slug>-feature/`',
    '归档目录存在的各行(清单目录已不存在),继续之前先重跑「归档清单」的后三条核对命令(`<YYYY-MM-DD>` 取归档目录名里的日期,同「PR 阶段的修正」第 1 步):都符合 → 按该行的去向继续;任一条不符 → 先按下面处理,不进菜单、不建 PR。',
    '- PR 已合并 → 归档没有完成而 PR 已经进了 trunk:报告(附三条核对的输出),请用户决定后续(补归档的后续 PR 或手工归档),MUST NOT 自动补救,MUST NOT 进「收尾」。',
    '- PR 未合并(开着 / 被关闭或冲突 / 查不到)→ 第一或第二条不符 = 上次的归档没有完成(提交命令失败、提交不完整,或崩在两条命令之间):先按那一节的补救处理,再重跑核对。',
    '只有第三条不符(新位置在提交里、旧位置不在)= 多半归档早已完成、落下的是之后出现的无关文件,目标目录里原有同名清单时的缺文件残局也是这个样子,两者在核对上分不开:列出落下的路径报告用户,由用户决定,MUST NOT `git add` 它们。',
    '补救落下了新提交 → 它们还没推送:PR 开着 → 呈给用户过目后 `git -C <主仓根> push origin <feature 分支>`,再回轮询(用户不要推送 → 停下报告);其余去向(报错退出、三选一)→ 在提示里写明这些提交尚未推送。',
    '清单目录与归档目录同时存在 → 上次的归档停在目标已存在分支的中途(`cp -R` 之后、`git rm` 之前):归档没有完成,按清单目录存在的行处理(回门禁 → 归档清单;那条分支的命令重跑是安全的),不按归档目录存在的行处理。',
    '「门禁」的护栏若因归档目录下上次拷贝留下的未跟踪文件停下 → 报告用户,由用户处理,MUST NOT 自行删除或提交它们。',
    '先做表下的归档核对,再跳过门禁、归档与第 1–7 项,直接进「收尾」',
    '先做表下的归档核对,再跳过门禁、归档与第 1–4 项,直接从第 5 项的轮询继续',
    '先做表下的归档核对,再报错退出,提示处理(',
    '先做表下的归档核对,再提示用户三选一,',
    '无挂起状态字段:',
    "speccode query-pr --cwd . --number <feature 分支>",
    'MUST NOT 创建 `-complete` 分支',
    'HEAD MUST 已在 trunk',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
  // the five commands of the archive block, in their order: add the new path; the path-limited commit with both
  // paths; then the three checks (the new location, the old location, what is left)
  const archiveBlock = md.slice(md.indexOf('## 归档清单'), md.indexOf('## 单 PR 流程'));
  assert.ok(!/\badd\b[^`\n]*speccode\/features/.test(archiveBlock), 'the archive step never adds the old path (after git mv / git rm it is no longer in the index, and git add would fail)');
  assert.ok(!/\badd\b[^`\n]*\s-(?:A|u|all|update)\b/.test(archiveBlock) && !/\badd \./.test(archiveBlock), 'the archive step adds one path, never everything (-A / -u / .)');
  const archiveAt = ['add speccode/archive/<YYYY-MM-DD>-<父 slug>-feature', 'commit -m "docs(speccode): archive feature <父 slug>"', 'ls-tree HEAD speccode/archive/<YYYY-MM-DD>-<父 slug>-feature/feature.md', 'ls-tree HEAD speccode/features/<父 slug>', 'status --porcelain --untracked-files=all -- speccode/features/<父 slug>'].map((m) => archiveBlock.indexOf(m));
  assert.ok(archiveAt.every((i) => i !== -1), 'the archive block names the add, the commit and the three checks');
  assert.deepEqual(archiveAt, [...archiveAt].sort((a, b) => a - b), 'the archive block adds the new path, commits with both paths, then checks the new location, the old location and what is left');
  // the code block of the archive step is exactly these five commands, in this order: nothing added, nothing
  // dropped (a second add line — the old path, -A, a parent directory — never runs)
  const fenceAt = md.indexOf('```bash', md.indexOf('## 归档清单'));
  const archiveLines = md.slice(fenceAt + '```bash'.length, md.indexOf('```', fenceAt + 3)).split('\n').slice(1, -1);
  assert.deepEqual(archiveLines, [
    'git -C <feature worktree 根> add speccode/archive/<YYYY-MM-DD>-<父 slug>-feature',
    'git -C <feature worktree 根> commit -m "docs(speccode): archive feature <父 slug>" -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature',
    'git -C <feature worktree 根> ls-tree HEAD speccode/archive/<YYYY-MM-DD>-<父 slug>-feature/feature.md',
    'git -C <feature worktree 根> ls-tree HEAD speccode/features/<父 slug>',
    'git -C <feature worktree 根> status --porcelain --untracked-files=all -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature',
  ], 'the code block of the archive step is exactly the add, the commit and the three checks, in this order');
  // the recheck sits after the progress table and before the gates, and the four rows that continue past the
  // archive point at it; the eight rows keep their order (rows elsewhere and the fix path refer to them by number)
  const recheckAt = md.indexOf('归档目录存在的各行(清单目录已不存在)');
  assert.ok(md.indexOf('| 清单目录与归档目录都不存在') < recheckAt && recheckAt < md.indexOf('## 门禁(清单为准)'), 'the recheck sits after the progress table and before the gates');
  assert.equal(countIn(md, '先做表下的归档核对,再'), 4, 'the four rows that continue past the archive start with the recheck');
  const tableAt = md.indexOf('| 观察到 |');
  const tableRows = md.slice(tableAt, md.indexOf('\n\n', tableAt)).split('\n');
  const rowAt = ['| 清单目录 `speccode/features/<父 slug>/` 不存在,归档目录(', '| 归档目录存在,PR 开着', '| 归档目录存在,PR 被关闭或冲突', '| 归档目录存在,按 head 查不到 PR', '| 清单目录存在(未归档),且按 head 查不到 PR', '| 清单目录存在(未归档),按 head 查到 PR 开着或冲突(', '| 清单目录存在(未归档),按 head 查到 PR 已合并(', '| 清单目录与归档目录都不存在'].map((m) => tableRows.findIndex((row) => row.startsWith(m)));
  assert.deepEqual(tableRows.length, 10, 'the progress table has a header, a separator and eight rows');
  assert.deepEqual(rowAt, [2, 3, 4, 5, 6, 7, 8, 9], 'the eight rows keep their order');
  // three rules contrary to the recheck, appended to it (the second review's own surviving mutants): the date is
  // never "today", both directories existing never takes the rows of the archive directory, a remedy commit is
  // never said to need no push
  const progressSection = md.slice(md.indexOf('## 推导进度'), md.indexOf('## 门禁(清单为准)'));
  assert.ok(!/取(的是)?(当|今)[天日]/.test(progressSection), 'the date of the recheck is the archive directory\'s, never "today"');
  assert.ok(!/(?<!不)按归档目录存在的行/.test(progressSection), 'both directories existing never takes the rows of the archive directory');
  assert.ok(!/不必推送/.test(md), 'a remedy commit is never said to need no push');
  assert.equal(countIn(md, 'git -C <主仓根> worktree remove'), 1, 'the feature worktree removal is anchored at the main repo root');
  // every --grep sits inside one inline code span, and every such command is the anchored form without
  // --fixed-strings (that flag only turns the regex off; the match is still a substring match)
  const sites = [...md.matchAll(/`([^`\n]*--grep[^`\n]*)`/g)].map((m) => m[1]);
  assert.equal(sites.length, md.split('--grep').length - 1, 'every --grep occurrence sits inside one inline code span');
  for (const site of sites) {
    assert.ok(!site.includes('--fixed-strings'), `no detection command uses --fixed-strings (substring match), got: ${site}`);
    const args = site.match(/--grep='[^']*'/g) || [];
    assert.equal(args.length, site.split('--grep').length - 1, `every --grep takes a quoted pattern, got: ${site}`);
    for (const arg of args) {
      assert.ok(/^--grep='\^Speccode-Sub: [^`'$]+\$'$/.test(arg), `every detection site is the anchored form, got: ${arg}`);
    }
  }
  assert.ok(!md.includes('`git checkout <default-branch>`'), 'no bare checkout of the default branch (the legacy form is written as git -C <主仓根> checkout <default-branch>)');
  assert.equal(countIn(md, 'git -C <主仓根> worktree add'), 0, 'finishing-feature never adds a worktree');
  // pin the sentences a MUST→SHOULD or a dropped suffix would weaken, not just their keywords
  assert.ok(md.includes('每个 `done` 行 MUST 能在 feature 分支上找到对应 trailer'), 'the trailer check for done rows is a MUST');
  assert.ok(md.includes('目标目录 `speccode/archive/<YYYY-MM-DD>-<父 slug>-feature`'), 'the archive target directory is defined with the -feature suffix');
  assert.ok(md.includes('每行状态 MUST ∈ {`done`, `cancelled`};'), 'the row-state set is closed (no in_progress)');
  // controller pre-check against the Task 2 review findings (same author, same blind spots): the shell
  // must LEAVE the feature worktree before it is removed and every --cwd . step must precede the
  // removal; resume enters at the poll by head; the reverse trailer check has an executable command;
  // <default-branch> is bound before use; the legacy switch-back and the trunk sync are anchored
  const firstRemove = md.indexOf('git -C <主仓根> worktree remove');
  const cdIdx = md.indexOf('MUST 先 `cd <主仓根>`');
  assert.ok(cdIdx !== -1 && cdIdx < firstRemove, 'the shell leaves the feature worktree before it is removed');
  for (const step of ['onFeatureFinished']) {
    assert.ok(md.indexOf(step) !== -1 && md.indexOf(step) < firstRemove, `${step} runs while the feature worktree (and its cwd) still exist`);
  }
  for (const kept of [
    '跳过门禁、归档与第 1–4 项,直接从第 5 项的轮询继续',
    "git -C <feature worktree 根> log --format='%(trailers:key=Speccode-Sub,valueonly)'",
    '运行 `speccode default-branch --cwd .` 取 `branch` 字段,记作 `<default-branch>`',
    '续跑时经 pr_tool 按 head 查号',
    '`gh pr list --head <feature 分支> --state all`',
    'git -C <主仓根> checkout <default-branch>',
    'MUST NOT 自动再建一个',
    '(失败仅警告,不阻断)',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
  // Task 3 review (all plan defects): merged-on-resume goes to 收尾, not "report and exit"; the reverse
  // trailer check is scoped to THIS feature (git log without a range walks into trunk's history); legacy
  // switches back to trunk before branch -D; derive BEFORE the gates (the checklist is gone after the
  // archive); UNKNOWN row; dirty guard scoped per path; menu before push/PR; pre-trailer rows backfilled
  // only on explicit confirmation; the small executable gaps (mkdir/cp anchor, onPrOpened command, child
  // state lookup, HEAD not on trunk, half-done cleanup, not-landed hint)
  assert.ok(!md.includes('报告「feature 已交付」并退出'), 'a merged PR on resume must run 收尾, not report and exit');
  for (const kept of [
    '直接进「收尾」(从第 0 步 `cd <主仓根>` 开始',
    '只核对以 `worktree/<父编号>-` 开头的分支名',
    "log origin/<default-branch>..HEAD --format='%(trailers:key=Speccode-Sub,valueonly)'",
    '`branch -D` 之前 MUST 先按第 3 步切回 `<default-branch>`',
    '本节在「推导进度」表落在「清单目录存在(未归档)」且去向为「门禁 → 归档 → 建 PR」的那一行时全部执行',
    '按 head 查不到 PR(`state` 为 `UNKNOWN` 或 `ok:false`)',
    '仅当 `git -C <主仓根> status --porcelain -- speccode/features/<父 slug>` 非空时停止',
    'commit --allow-empty -m "chore: record landed sub-change (<分支名>)"',
    '先向用户呈现第 5–7 项的三项菜单',
    'mkdir -p <feature worktree 根>/speccode/archive',
    'cp -R <feature worktree 根>/speccode/features/<父 slug>/. ',
    '| speccode run-hook --cwd . --event onPrOpened',
    '省略时连同前面的逗号一起去掉',
    
    'MUST NOT 改变既有检出的 HEAD',
    
    '提示先经 `/speccode:finishing-worktree` 完成该子变更',
    '清单为空(没有数据行)且 feature 分支上没有本 feature 的 trailer → 放行',
    // re-review: no menu bypass after 保留 worktree; pathspec on the backfill commit; the half-done
    // rerun; the no-checklist legacy feature; origin ref fallback; archive overwrite rule
    '尚未建 PR → 回到「单 PR 流程」开头(重新呈现三项菜单',
    '-m "Speccode-Sub: <分支名>" -- speccode/features/<父 slug>`',
    
    '或查到的 PR 已关闭未合并(`CLOSED`)',
    '清单未归档却有开着的 PR(异常)',
    '清单未归档却有已合并的 PR(异常)',
    'MUST NOT 归档或再建',
    'MUST NOT 自动归档或再建',
    '旧式集成分支无 worktree,跳过 worktree remove;否则',
    
    '清单目录与归档目录都不存在(清单机制之前创建的旧式集成分支)',
    '`MERGED` → 同第 1 行进「收尾」',
    '查不到 → 同第 4 行的三选一',
    
    '补记前 `git -C <feature worktree 根> status --porcelain -- speccode/features/<父 slug>` 非空',
    '不存在时先 `git -C <主仓根> fetch origin <default-branch>`',
    '同名文件以现清单为准',
    '已在第 3 步切回的只做 `fetch` + `pull`',
    '清单目录不存在(无清单的旧式集成分支)→ 跳过归档',
    // remove-state-memory: finishing-worktree no longer builds a PR, so these clauses are the only carriers of the PR deltas
    '同步 base:`git -C <主仓根> push origin <default-branch>`;non-fast-forward → 中止提示处理分叉',
    '`speccode repo-merge-config --cwd .`;`squashOnly:false` → 打印警告「建议在仓库设置启用 squash-only 合并」+ 指路,不阻断;',
    '`pr_tool=none` → 打印等效命令并中止。',
    '每 30s `speccode query-pr --cwd . --number <PR 号>`,超时 30min',
    '"feature_branch":"<feature 分支>","pr_number":<PR 号>}' + "'" + ' | speccode run-hook --cwd . --event onPrOpened',
    '"feature_branch":"<feature 分支>","pr_number":<PR 号>}' + "'" + ' | speccode run-hook --cwd . --event onFeatureFinished',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
  assert.ok(md.indexOf('## 推导进度') < md.indexOf('## 门禁'), 'progress is derived before the gates run (the checklist no longer exists after the archive)');
  assert.ok(md.indexOf('先向用户呈现第 5–7 项的三项菜单') < md.indexOf('同步 base'), 'the menu is presented before the sync/push/PR steps');
});

test('finishing-feature never instructs a pending_operation write, a state write or a -complete branch', () => {
  const md = landingSkill('finishing-feature');
  for (const retired of ['pending_operation', 'write-state', 'delete-state', 'purge-memory', 'reconcile', 'lint-state', 'feature-progress']) {
    assert.ok(!md.includes(retired), `finishing-feature never mentions ${retired} again`);
    assert.ok(!landingSkill('finishing-worktree').includes(retired), `finishing-worktree never mentions ${retired} again`);
  }
  // the two retired operations are named as prohibitions, never as instructions
  assert.ok(md.includes('MUST NOT 创建 `-complete` 分支'), 'no -complete branch is ever created');
  assert.ok(md.includes('MUST NOT 执行 `git rm --cached` 类文档剥离'), 'no document stripping');
  for (const line of proseOf(md).split('\n').filter((l) => l.includes('-complete') || l.includes('git rm --cached'))) {
    assert.ok(/MUST NOT/.test(line), `every mention of -complete / git rm --cached must be a prohibition, got: ${line.slice(0, 80)}`);
  }
});

// #77 went red after its checklist was archived: the old text had no path for a fix between the archive and
// the merge, and the checklist convention only offers a new sub-change — which needs the checklist back. The
// section below is that path. Its first review showed what "presence" pins let through: a prohibition written
// in a step and again in the guardrails, with one copy turned around, still passed — and whole load-bearing
// sentences (the review threshold, the record step, the table row) could be dropped with the suite green. Its
// second review found seven more load-bearing clauses unpinned. So every normative sentence of the section is
// pinned whole, a prohibition written twice is counted, and each pointer elsewhere is pinned with its verb.
// #85's review then showed what whole-sentence pins let through: a sentence appended to the end of a step, a paragraph after
// step 7, a sentence moved out of its step — each passed with every pinned sentence still present. So the section is also
// rebuilt block by block from its pins: a block must equal its pins joined in reading order, with nothing between or after them.
test('finishing-feature carries the PR-stage fix path; the checklist convention, the docs and the repo rules point at it', () => {
  const md = landingSkill('finishing-feature');
  const start = md.indexOf('## PR 阶段的修正(归档之后、合并之前)');
  const NEXT = '\n## 收尾(PR MERGED 后)\n';   // the whole heading line: a later section whose title opens with these words is not this section's end
  assert.equal(md.split(NEXT).length, 2, 'the next section has its heading exactly once (the end anchor of this section): a second line with it would end this section early, a missing one leaves the end unanchored');
  const end = md.indexOf(NEXT, start) + 1;
  assert.ok(md.indexOf('## 单 PR 流程') < start && start < end, 'the section sits between the single-PR flow and the clean-up');
  const section = md.slice(start, end);
  const says = (where, text, kept) => assert.ok(text.includes(kept), `${where} must say: ${kept}`);
  // a block of the section is exactly its pins joined in reading order, with the separators the text has between them and
  // the newline that ends it: nothing is added between or after them
  const rebuilt = (where, from, upTo, pins, glue = '', tail = '\n') => {
    const block = section.slice(section.indexOf(from), upTo === undefined ? section.length : section.indexOf(upTo));
    assert.equal(block, pins.join(glue) + tail, `${where} is exactly its pinned sentences, in order, nothing else`);
  };

  // a user's request is not an observed state: it is handled before the table is consulted, and no row carries it
  const REQUEST = '用户在这次调用里明确要求修正(CI 变红 / 评审意见 / 与 trunk 冲突)→ 归档目录存在就不查下表,直接按「PR 阶段的修正」处理;归档目录不存在则告知用户修正路径不适用(清单未归档 → 归档之前的修正走子变更流程;没有清单 → 直接提交到该分支),照常查表。没有用户要求时,命令 MUST NOT 自行进入那条路径。';
  for (const kept of [
    REQUEST,
    '(与 trunk 冲突 → 可要求按「PR 阶段的修正」把 trunk 合进来后重跑;其余 → 处理后重开 PR),MUST NOT 自动再建一个',
    '(没有归档清单,「PR 阶段的修正」不适用——修正直接提交到该分支,没有记录位置)`MERGED` → 同第 1 行进「收尾」;PR 开着 → 第 5 项的轮询;被关闭或冲突 → 同第 3 行报错退出;',
  ]) says('the progress derivation', md, kept);
  assert.ok(md.indexOf('## 推导进度') < md.indexOf(REQUEST) && md.indexOf(REQUEST) < md.indexOf('先按 head 查 PR'), 'the user request is handled before the PR is queried');
  const rows = md.slice(md.indexOf('## 推导进度'), md.indexOf('## 门禁')).split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('|---'));
  assert.equal(rows.length, 9, 'the progress table: a header and eight rows — no row for a user request');
  for (const row of rows.slice(1)) assert.ok(!row.includes('用户要求修正'), `a table row describes an observed state, not a user's request: ${row.slice(0, 40)}`);
  says('the skill description', md, '; PR-stage fixes between the archive and the merge go straight onto the feature branch (完成 feature)');

  // the boundary: three conditions, conjunctive, each pinned word for word; beyond it, the command stops and the user picks an exit
  const boundary = section.slice(section.indexOf('### 界限'), section.indexOf('### 步骤'));
  const BOUNDARY_CONDITIONS = [
    '1. 修的是已交付内容自身的缺陷(测试竞态、断言写错、文档笔误、CI 环境差异),或只是与 trunk 同步。',
    '2. 不新增行为、能力、命令、verb 或 tool,不改契约版本,不扩大归档提案写的范围。',
    '3. 改动范围一个提交信息说得清,不需要重新走一遍「实现 + 评审」的循环(第 5 步的评审要求不因这一条豁免)。',
  ];
  assert.deepEqual(boundary.split('\n').filter((l) => /^\d\. /.test(l)), BOUNDARY_CONDITIONS, 'the three conditions of the boundary, word for word');
  // the rest of the boundary line by line: the two exits are adjacent lines, the other paragraphs are separated by blank lines
  const BOUNDARY_REST_PINS = [
    '一看就知道「超出」的信号:需要改提案、规格或主规格;需要新增依赖、hook 事件或 config 字段;一轮评审之后仍要大改。',
    '任一条不满足 → MUST NOT 在本 PR 里修:停下,向用户说明超出在哪,请用户决定走哪条出路:',
    '- **先合并,再另开 feature**:PR 能合并时可用——已交付的内容随 PR 合入,超出的部分另开 feature。',
    '- **暂缓本 PR,按正常子变更流程处理**:撤销归档是用户的手工路径(用户要求时代理可以代跑这些 git 命令),「PR 阶段的修正」MUST NOT 代做——关闭 PR → `mkdir -p <feature worktree 根>/speccode/features` 与 `git -C <feature worktree 根> mv speccode/archive/<归档日期>-<父 slug>-feature speccode/features/<父 slug>`(路径限定提交,如 `docs(speccode): unarchive feature <父 slug>`)→ 此后与归档之前相同:creating-worktree … finishing-worktree 做新的子变更 → 重跑本命令(重新门禁、归档、建 PR)。',
    '停下时本次修正已有提交(合并提交或修正提交)而用户决定不要它们 → 先 `git -C <feature worktree 根> log --oneline --first-parent <BASE>..HEAD` 让用户看到将退掉的是哪些提交(`<BASE>` 是第 1 步记下的 HEAD;`--first-parent` 不列合并带进来的 trunk 提交),再核对这些提交都还没推送(本轮的提交到第 7 步才推送):`git -C <feature worktree 根> rev-parse --verify --quiet origin/<feature 分支>` 只看退出码——非 0 = 分支从没推过,没有已推送的提交;0 → `git -C <feature worktree 根> log --oneline <BASE>..origin/<feature 分支>` 列出其中已在远端的提交,非空 → MUST NOT 退(那是改写已推送的历史),只能追加提交。核对通过再 `git -C <feature worktree 根> reset --keep <BASE>`:退掉的就是列出的提交,工作区里未提交的无关改动保留在工作区——已暂存的会变成未暂存,内容不丢;MUST NOT `reset --hard`——它会连带丢掉用户其它已跟踪文件的未提交改动。被 git 拒绝(`Entry … not uptodate` / `would be overwritten by merge`,什么都不改)= 工作区里有改动了这些提交也改过的文件的未提交改动——先分清是谁的:本次修正自己的半成品 → 按路径另存之后丢弃,或直接丢弃(另存同第 2 步 abort 前的做法;丢弃:编号 feature 的 worktree 里可以 `git -C <feature worktree 根> restore --staged --worktree .`,旧式集成分支只 `git -C <主仓根> restore --staged --worktree -- <那些路径>`,MUST NOT 不带路径地 restore 整个检出;从未 `git add` 的新文件 restore 碰不到,丢弃时一并删掉或另存),用户的改动 → 停下问用户;处理完重跑 `reset --keep <BASE>`。停下时本次修正的改动还在工作区(未提交)→ 同样问用户留还是丢。',
    'MUST NOT 借修正扩大范围。',
  ];
  for (const kept of ['### 界限(三条都满足才是小修正)', ...BOUNDARY_REST_PINS]) says('the boundary', boundary, kept);

  // the fifteen pinned sentences of step 2, in reading order; the step must equal its concatenation (rebuilt below, like every other block)
  const STEP2_PINS = [
    '2. **修正**:在 feature worktree 里改。与 trunk 同步时做合并,发起前先探测:`git -C <feature worktree 根> config --get pull.twohead` 输出 `octopus` = 用户配置了 octopus 策略:它不做文件级合并,trunk 与本分支改到同一个文件时(改的是不同行、本可干净合并时也一样)`pull` 直接退出(输出形如 `Merge with strategy octopus failed`),不会退回去换策略;被拒的 octopus 合并在 `submodule.recurse=true` 时还会静默还原子模块工作区的未提交改动(`git-merge-octopus` 内部递归进子模块 reset,不留 stash、无提示);该配置未设置时留下脏条目 ` M sub`,子模块的改动幸存。配置是 `octopus` 时第一次 pull 就用点名策略的形式:`git -C <feature worktree 根> -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`(只对这一条命令生效,MUST NOT 改用户的配置;MUST NOT 先裸 pull 再重跑——重跑发生在被拒合并的损害之后,救不回子模块);配置不是 `octopus` 时用不带点名的同一条命令:`git -C <feature worktree 根> pull --no-rebase --no-autostash origin <default-branch>`(显式 `--no-autostash`:用户配置了 autostash 时,合并会先把未提交的改动挪走,与合并重叠时留下带冲突标记的文件和一条 stash)。',
    '`pull` 以非零退出而 `MERGE_HEAD` 不在(`git -C <feature worktree 根> rev-parse --verify --quiet MERGE_HEAD` 退出码非 0)= 这次 pull 没有正常结束(冲突停下时 `MERGE_HEAD` 在、退出码 1;快进与干净合并退出码 0),MUST NOT 当作已同步继续到第 3 步;检出未必原样(例如检出过程中过滤器(如 LFS)失败时会留下半途的改动,重跑还可能再改),以 `git -C <feature worktree 根> status --porcelain` 为准。',
    '两种形态的 `pull` 按同一套判断继续:退出 0 = 已同步;`MERGE_HEAD` 在 = 合并停下,按下文处理;以非零退出而 `MERGE_HEAD` 不在 → 原样报告最后一次 `pull` 的输出与 `git -C <feature worktree 根> status --porcelain`,停下请用户处理(远端连不上、工作区有与 trunk 重叠的未提交改动时,也都是这样退出)。',
    '`pull` 之后 `MERGE_HEAD` 还在(出现了冲突,或合并是用 `--no-commit` 做的、停在提交之前)时合并没有结束,git 在合并期间拒绝一切路径限定提交。',
    '合并停下时先取三份清单(之后的 `git add` 会改掉第三份、清空第二份):A = `git -C <feature worktree 根> diff --name-only --no-renames HEAD AUTO_MERGE`(命令失败 = 读不到)、U = `git -C <feature worktree 根> diff --name-only --diff-filter=U`(未合并的路径)、I = `git -C <feature worktree 根> diff --cached --name-only --no-renames`(索引此刻与 HEAD 不同的路径)。',
    'A 读得到、且 A 加 U 与 I 一致 → 合并结果 = A 加 U:`AUTO_MERGE` 由 ort 策略(默认)在合并停下时写下(合并写进工作区的内容对应的树),trunk 带进来的改动、重命名与目录搬动、带冲突标记的文件都在 A 里,之后的 `git add` 不改变它,合并结束或 abort 之后它才消失;`--no-renames` 让改名的旧、新路径都列出(不带它时配对成功的改名只列新路径,修正再动那个文件、配对断开后旧路径会像「多出来」的一样);U 补的是树里留着 feature 版本的冲突文件——trunk 删除、feature 修改的 modify/delete,二进制文件的 add/add——它们与 HEAD 相同,不在 A 里。A 读不到(用户配置了非 ort 的合并策略),或与 I 不一致(`AUTO_MERGE` 是此前一次被拒的合并留下的——ort 的下一次冲突合并会重写它,非 ort 的不会)→ 合并结果 = I,即合并停下那一刻记下的那一份。U 没来得及取的:`$(git -C <feature worktree 根> rev-parse --path-format=absolute --git-path MERGE_MSG)` 末尾 `# Conflicts:` 下的注释行列着冲突文件,解决之后仍在。三点 diff(`HEAD...MERGE_HEAD`)不能当合并结果用:trunk 重命名文件时它漏掉旧路径。',
    '冲突在本 worktree 里解决,`CHANGELOG.md` 的 `[Unreleased]` 条目冲突时双方条目都保留。',
    '解决冲突只 `git add` 要保留的冲突文件与修正涉及的路径(解决冲突时有意新增的路径也算修正涉及的路径)(MUST NOT `add -A` / `add .` / `add -u` / 按目录批量 add——合并进行中加进索引的无关文件会原样进合并提交)。',
    '提交前取 `git -C <feature worktree 根> diff --cached --name-only --no-renames` 与合并结果比对:多出来的只应是修正涉及的路径,少了的只应是解决冲突时有意处理的路径(删掉,或内容变得与 HEAD 相同);多出来的其余路径都是无关文件 → 先 `git -C <feature worktree 根> restore --staged -- <那些路径>` 把它们移出索引(改动留在工作区)再提交;少了的出现其余路径 = 有合并结果被移出了索引 → 停下,把它放回索引(工作区里还是合并内容的 `git add -- <路径>`,合并删掉的文件 `git rm --cached -- <路径>`)后重新比对;',
    'MUST NOT 对合并结果里的路径 `restore --staged`(那会在合并提交里悄悄退回 trunk 的改动),MUST NOT 用 `merge --abort` 清索引——它丢弃合并期间加进索引的一切(新加的文件被删、改动被还原)。',
    'I 没来得及取的(已经 `git add` 过了):以 `git -C <feature worktree 根> diff --name-only --no-renames HEAD...MERGE_HEAD` 加冲突文件(U 没取到的看 `MERGE_MSG` 末尾 `# Conflicts:` 的注释行)加索引里删除(D)、改名(R)的路径保守近似,拿不准的路径按合并结果处理(不移出),结束合并后用 `git -C <feature worktree 根> show --cc --name-only HEAD` 复核——列表里只应有冲突文件、两侧都改过而自动合并的文件与修正涉及的路径,出现其余路径 = 合并提交卷进了无关文件 → 停下报告用户(合并提交未推送,可按界限段「停下时本次修正已有提交」处置)。',
    '然后不带路径限定地结束合并:`git -C <feature worktree 根> commit --no-edit`(MUST NOT 带 `-a`——核对在提交之前,`-a` 会在提交那一刻把工作区的改动卷进来)。',
    '合并开着时停下(冲突解决不了 / 超出界限)→ 先按上面的命令核对索引、无关文件同样先移出,再 `git -C <feature worktree 根> merge --abort`,MUST NOT 在 `MERGE_HEAD` 状态下离开;abort 被拒(`Entry … not uptodate`,什么都不改)= 这些文件上还有没 `git add` 的改动:要留的先用下面的命令另存、再 `git restore` 掉,不要的直接 `git restore` 掉,再 abort;abort 会连同解决冲突与修正的已暂存改动一起丢弃(从未 `git add` 的新文件会留在检出里),要留作新子变更起点的,abort 前先另存(新增的文件先 `git add`,否则不进补丁):`git -C <feature worktree 根> diff --binary HEAD -- <修正涉及的路径> > "$(mktemp -d)"/pr-stage-fix.patch`(补丁放在 worktree 之外的一次性目录里,路径告诉用户)。',
    'MUST NOT rebase 或以任何方式改写已推送的历史,一律追加提交。',
  ];

  // the lead-in and the seven steps, every load-bearing clause whole and in reading order. Each block's pins are one array:
  // spread into the includes list (the readable failure — which sentence is missing) and rebuilt below (the strict one —
  // nothing between or after them). The pins carry what the sentences alone did not: the dashes and the colon between two
  // sentences, and the fence lines of step 6
  const INTRO_PINS = [
    '清单归档之后、PR 合并之前,CI 变红、评审要求修改或与 trunk 冲突时,按本节处理。',
    '它由用户发起(「CI 红了,修一下」「合一下 main」);命令自己 MUST NOT 因为 PR 开着就进入本节——轮询只管等合并。',
    '本节始终在 feature 的检出里运行。',
  ];
  const STEP1_PINS = [
    '1. **前提**:本节在「前置」之后运行(`<主仓根>`、`<feature 分支>`、`<父 slug>`、`<default-branch>` 已绑定)。',
    '`<feature worktree 根>` = `$(git rev-parse --show-toplevel)`;',
    '归档目录 `speccode/archive/<归档日期>-<父 slug>-feature/` 存在(`<归档日期>` = 归档目录名里的日期,即归档那天,按「以 `-<父 slug>-feature` 结尾」找到它,不预设是哪一天),并重跑「归档清单」的后三条核对命令(`<YYYY-MM-DD>` 即 `<归档日期>`):任一条不符 → 归档没有完成,报告并停止,MUST NOT 在没完成的归档上做修正。',
    '按 head 查 PR(`speccode query-pr --cwd . --number <feature 分支>`):`MERGED` → 不进入本节(已交付以 trunk 为准,修正另开 feature),按「推导进度」表继续;开着 / 冲突 / 已关闭 → 进入;查不到 → 同「推导进度」表第 4 行问用户,不自行假定——已合并 → 不进入本节;仍开(用户给出 PR 号 → `<PR 号>` 取它)或尚未建 PR → 进入(后者第 7 步不推送)。',
    '`<PR 号>` 取号同「收尾」第 1 步(`gh pr list --head <feature 分支> --state all` / `glab mr list --source-branch <feature 分支> --all`),取不到则省略。',
    '动手前记下 `<BASE>`(评审与放弃时的起点):`git -C <feature worktree 根> rev-parse HEAD`。',
    '检出有未提交改动 → 报告并停止:编号 feature 查整个 worktree(`git -C <feature worktree 根> status --porcelain` 非空);旧式集成分支查归档目录(`git -C <主仓根> status --porcelain -- speccode/archive/<归档日期>-<父 slug>-feature` 非空——归档之后清单不在 `speccode/features/` 下,「门禁」一节的护栏对它是空检查)。',
  ];
  const STEP3_PINS = [
    '3. **测试**:全量——',
    '测试命令先读归档清单「约定」段里 `/speccode:testing` 确认写回的「测试命令」与「测试来源」,没有再按标记文件探测(探测表见 `/speccode:testing`,与 finishing-worktree 的测试门禁同一张表;均无 → 询问用户或明确跳过)。',
    '本机全量失败 → 继续修(测试通过后修正按第 4 步提交),或按界限停下;不推送。',
    '与本机平台相关的失败(例如只在 Linux CI 上出现的竞态)本机绿不算数:能在目标平台复现 → 在那里复跑确认;复现不了 → 推送后以 CI 为准,CI 仍红 → 用户再发起,重走本节。',
  ];
  const STEP4_PINS = [
    '4. **提交**:不写记录的纯同步第 4 步没有要做的提交(合并提交已在第 2 步结束合并时落地),直接到第 5 步。其余与记录同一次提交——先按第 6 步在归档清单里写好记录,再用第 6 步的提交命令(修正涉及的路径 + 归档清单)提交,MUST NOT 先单独提交修正再补记录;结束合并的提交(`commit --no-edit`,见第 2 步)除外。',
    '提交信息写明是 PR 阶段的修正与原因;',
    'MUST NOT 带 `Speccode-Sub` trailer——trailer 的含义是「一个子变更经 finishing-worktree 落地」,清单里没有对应的行。',
  ];
  const STEP5_PINS = [
    '5. **评审**:修正动了引擎代码(`lib/`、`bin/`)、命令正文(`skills/`、`references/`)、hook 配置(`hooks/`)或任何用户可见行为 → 推送前 MUST 经 `/speccode:requesting-code-review`(范围 = 修正的提交,BASE 用第 1 步记下的那个;',
    '有合并提交时范围用 `git log --first-parent <BASE>..HEAD` 列出,并让审查者用 `git show --cc <合并提交>` 只看解决冲突的部分——合进来的 trunk 提交不在范围内);',
    '删除、跳过或放宽测试的修正视同改变用户可见行为(改的是 CI 接受什么);其余只动测试与文档 → 不强制,由用户在 PR 里审。',
    '评审要求修补 → 修补再提交一次(同第 6 步的提交命令),记录在那个提交里改准。',
  ];
  // step 6 runs over five lines: its paragraph, the fenced commit command (the fence lines included), and the closing line
  const STEP6_PINS = [
    '6. **记录(与修正的提交一起落盘,路径限定;合并提交除外)**:第 4 步已随修正提交落盘的记录不重复写;只有修正是合并提交、没有别的修正、且它改动了本 feature 交付的内容时,才在这里单独成一个只改清单的提交(路径限定)。修正改动了本 feature 交付的内容 → 在归档清单的「变更记录」追加一条已确认条目——',
    '`- [x] (<子 slug>) <YYYY-MM-DD> PR 阶段的修正:<改了什么、为什么、影响谁>(PR #<号>)`(`<YYYY-MM-DD>` 是写记录的当天;`<PR 号>` 未知时省略括号,提交信息里连同 `for #<PR 号>`),修的是某个子变更交付的内容就带该子变更的标签,否则不带标签(feature 级);',
    '条目直接写 `- [x]`——它表示修正由用户发起,不是逐条确认。',
    '只与 trunk 同步、没有改本 feature 交付的内容(包括只解决冲突)时不写。',
    '修正不止一个提交时记录随最后一个落盘;修正是合并提交时(同步 trunk 出现冲突)合并提交本身不带记录,记录落在它之后的最后一个修正提交里。',
    '`CHANGELOG.md` 里本 feature 的条目若因修正变得不准确,在同一个提交里改准。',
    '提交命令(新增的文件先 `git -C <feature worktree 根> add <新文件>`——路径限定提交不收未跟踪文件,会报 `pathspec … did not match any file(s) known to git`):',
    '\n   ```bash\n   ',
    'git -C <feature worktree 根> commit -m "<fix|refactor|docs|test|chore>: <一句话>(PR-stage fix for #<PR 号>)" -- <修正涉及的路径> speccode/archive/<归档日期>-<父 slug>-feature/feature.md',
    '\n   ```\n   ',
    '只写记录(没有别的修正)时 `<修正涉及的路径>` 留空。',
  ];
  const STEP7_PINS = [
    '7. **推送与回到等待**:推送前把修正的提交(范围)与记录条目呈给用户过目——用户发起的是「修一下」,不是「推这个」。',
    '`git -C <主仓根> push origin <feature 分支>`(PR 尚未建 → 不推送,推不推由「单 PR 流程」的菜单决定);PR 正文需要时补充说明;然后重跑本命令(`--resume` 同):',
    'PR 仍开 → 按 head 查 PR 时推送后 GitHub 的 mergeability 要隔几秒才重算,`CONFLICTING` 时隔几秒重查 2–3 次再判定,回到「单 PR 流程」第 5 项的轮询;',
    'PR 已关闭 → 推送后提示用户重开 PR(或另建)再重跑,免得用户以为修正失败了;',
    'PR 尚未建 → 由「单 PR 流程」的菜单接手。',
  ];
  for (const kept of [
    ...INTRO_PINS,
    ...STEP1_PINS,
    ...STEP2_PINS,
    ...STEP3_PINS,
    ...STEP4_PINS,
    ...STEP5_PINS,
    ...STEP6_PINS,
    ...STEP7_PINS,
  ]) says('the fix path', section, kept);
  assert.equal(section.split('\n').filter((l) => /^\d\. \*\*/.test(l)).length, 7, 'the fix path has seven steps');
  // step 2 in order: conflicts are resolved in the worktree, the merge result is defined (AUTO_MERGE, --no-renames),
  // the fix's paths are added, the index is listed again and compared before the commit, unrelated files taken out,
  // the merge concluded — and the abort comes last, after the same check. The merge is concluded before the tests
  // run, so a test failure never reaches the abort.
  const step2 = section.split('\n').find((l) => l.startsWith('2. **修正**'));
  const marks = ['合并停下时先取三份清单', 'diff --name-only --no-renames HEAD AUTO_MERGE`', '冲突在本 worktree 里解决', '解决冲突只 `git add`', '提交前取 `git -C <feature worktree 根> diff --cached --name-only --no-renames`', 'restore --staged -- <那些路径>', 'commit --no-edit`', '先按上面的命令核对索引', 'git -C <feature worktree 根> merge --abort`'];
  const at = marks.map((m) => step2.indexOf(m));
  assert.ok(at.every((i) => i !== -1), 'step 2 takes the three listings before it resolves conflicts, names the merge result, the adds, the listing before the commit, restore --staged, commit --no-edit, the check before the abort, and the abort');
  for (const m of marks) assert.equal(step2.split(m).length - 1, 1, `exactly once in step 2: ${m}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b), 'step 2 defines the merge result before it compares the index, takes unrelated files out before it concludes the merge, and checks again before it aborts');
  assert.ok(!step2.includes('测试失败'), 'test failures come after the merge was concluded, so step 2 never aborts for them');
  // step 2, the first block rebuilt (#85): it is exactly its fifteen pinned sentences, in this order, with nothing added
  // between or after them — not even a continuation line or a paragraph under the step. A sentence that is added, dropped or
  // reworded — a config write in any spelling, a rebase, a retry loop, "treat it as synced" — turns the suite red. (The first
  // review round found that two negative assertions let a config write through in another spelling or at the end of the step,
  // and that whole-sentence pins alone let a contrary sentence stand next to the one it contradicts.)
  const step2Block = section.slice(section.indexOf('2. **修正**'), section.indexOf('3. **测试**'));
  assert.equal(step2Block, STEP2_PINS.join('') + '\n', 'step 2 is exactly its pinned sentences, in order, nothing else');
  // every other block the same way: the lead-in, the three conditions and the four blocks of the boundary, steps 1 and
  // 3–7. Step 7 runs to the end of the section, so a paragraph after it is seen. The three heading lines belong to
  // the blocks that end at them, and the section has to open with its own heading and the lead-in — nothing can be
  // slipped under a heading or appended to it either
  assert.ok(section.startsWith('## PR 阶段的修正(归档之后、合并之前)\n\n清单归档之后'), 'the section opens with its heading and the lead-in, nothing else');
  rebuilt('the lead-in of the section', '清单归档之后', '1. 修的是已交付内容', INTRO_PINS, '', '\n\n### 界限(三条都满足才是小修正)\n\n');
  rebuilt('the three conditions of the boundary', '1. 修的是已交付内容', '\n\n一看就知道', BOUNDARY_CONDITIONS, '\n', '');
  rebuilt('the signals and the stop of the boundary', '一看就知道', '- **先合并', BOUNDARY_REST_PINS.slice(0, 2), '\n\n', '\n\n');
  rebuilt('the two exits of the boundary', '- **先合并', '停下时本次修正已有提交', BOUNDARY_REST_PINS.slice(2, 4), '\n', '\n\n');
  rebuilt('the way back of the boundary', '停下时本次修正已有提交', 'MUST NOT 借修正扩大范围。', BOUNDARY_REST_PINS.slice(4, 5), '', '\n\n');
  rebuilt('the closing prohibition of the boundary', 'MUST NOT 借修正扩大范围。', '1. **前提**', BOUNDARY_REST_PINS.slice(5, 6), '', '\n\n### 步骤\n\n');
  rebuilt('step 1', '1. **前提**', '2. **修正**', STEP1_PINS);
  rebuilt('step 3', '3. **测试**', '4. **提交**', STEP3_PINS);
  rebuilt('step 4', '4. **提交**', '5. **评审**', STEP4_PINS);
  rebuilt('step 5', '5. **评审**', '6. **记录', STEP5_PINS);
  rebuilt('step 6', '6. **记录', '7. **推送', STEP6_PINS);
  rebuilt('step 7 to the end of the section', '7. **推送', undefined, STEP7_PINS, '', '\n\n');
  // the exits of the sync pull in reading order: the probe and the two forms of the pull (the named one first —
  // a rerun would come after the damage — then the bare one with its --no-autostash note); the refused pull
  // (non-zero exit and no MERGE_HEAD — not synced) with its judgement and the fallback that reports and stops;
  // only then the stopped merge (MERGE_HEAD still there). The rebuild of step 2 holds the same order: its pins
  // are in reading order
  const exits = ['config --get pull.twohead` 输出 `octopus`', '-c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`', 'MUST NOT 改用户的配置', '(显式 `--no-autostash`', '`pull` 以非零退出而 `MERGE_HEAD` 不在(', 'rev-parse --verify --quiet MERGE_HEAD` 退出码非 0', '停下请用户处理(', '`pull` 之后 `MERGE_HEAD` 还在('].map((m) => step2.indexOf(m));
  assert.ok(exits.every((i) => i !== -1), 'step 2 probes the config and names the strategy for the first pull, before the refused pull, the fallback and the stopped merge');
  assert.deepEqual(exits, [...exits].sort((a, b) => a - b), 'in reading order: the probe, the named pull, the bare pull, the refused pull (judgement, fallback), then the stopped merge');
  // pull.twohead appears in the skill only as the probe (a read) and the one-command override — never a config write. The
  // rebuilds cover the fix-path section; this whitelist covers the whole file: the guardrails and the other sections are
  // pinned by whole sentences, which would let a sentence appended to them through
  const twohead = [...md.matchAll(/pull\.twohead[^`]*`/g)].map((m) => m[0]);
  assert.deepEqual(twohead, ['pull.twohead`', 'pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`'], 'pull.twohead is read and overridden for one command, never written — anywhere in the skill');
  assert.equal(countIn(section, 'merge --abort'), 2, 'merge --abort is named once as the prohibition against aborting to clean the index and once as the exit for an open merge that cannot be concluded — never as a way out of a test failure elsewhere');

  // three prohibitions are written in the section and again in the guardrails: both copies must stay (the section's copy is
  // one of the rebuilt pins, so a contrary copy cannot be added beside it)
  for (const twice of ['MUST NOT 带 `Speccode-Sub` trailer', 'MUST NOT rebase 或以任何方式改写已推送的历史', 'MUST NOT 借修正扩大范围']) {
    assert.equal(countIn(section, twice), 1, `one copy in the section: ${twice}`);
    assert.equal(countIn(md, twice), 2, `written in the section and again in the guardrails: ${twice}`);
  }
  for (const kept of [
    '- 「PR 阶段的修正」只收小修正:MUST NOT 借修正扩大范围、新增行为或改动契约版本;超出界限即停下问用户,由用户选出路(先合并再另开 feature,或撤销归档后按正常子变更流程处理)。',
    '- 修正提交 MUST NOT 带 `Speccode-Sub` trailer;MUST NOT rebase 或以任何方式改写已推送的历史。',
    '- 修正改动了本 feature 交付的内容 → 记录 MUST 写进归档清单的「变更记录」(只与 trunk 同步时不写);MUST NOT 改状态表,MUST NOT 在修正路径里把归档的清单移回 `speccode/features/`(撤销归档只是「界限」里用户的手工路径)。',
  ]) says('the guardrails', md, kept);

  // the checklist convention keeps its wording and gains the pointer and the new entry type
  const tpl = readFileSync(join(__dirname, '..', 'skills/creating-feature/feature-template.md'), 'utf8');
  for (const kept of [
    '**已落地的子变更**不能改删,只能新增一个子变更去修正',
    '清单归档后(PR 合并前)的小修正按 `finishing-feature`「PR 阶段的修正」处理',
    '清单归档后(PR 合并前)的修正条目直接写 `- [x]`、以「PR 阶段的修正:」开头(`finishing-feature`):它表示修正由用户发起,不是逐条确认。',
  ]) says('the checklist template', tpl, kept);
  says('support/speccode-workflow/SKILL.md', readFileSync(join(__dirname, '..', 'support/speccode-workflow/SKILL.md'), 'utf8'),
    '按 `finishing-feature`「PR 阶段的修正」处理:直接追加提交到 feature 分支,改动了已交付内容就记入归档清单的「变更记录」(只同步 trunk 不记),不另开子变更;超出界限(新增行为、扩大范围)就停下问用户,由用户选择先合并再另开 feature,或手工撤销归档后走新的子变更。');
  says('AGENTS.md', readFileSync(join(__dirname, '..', 'AGENTS.md'), 'utf8'),
    '按 finishing-feature「PR 阶段的修正」处理:追加提交到 feature 分支(不带 `Speccode-Sub` trailer、不改写已推送的历史),改动了已交付内容才把记录写进归档清单的「变更记录」(只同步 trunk 不记),不另开子变更;超出界限(新增行为、扩大范围)停下问用户,由用户选择先合并再另开 feature,或手工撤销归档后走新的子变更。');

  // after syncing, the main specs carry the same rules as the command prose: the sync command, the merge result
  // (the index at the stop, cross-checked against AUTO_MERGE plus the unmerged paths), both exceptions, the abort
  // remedy, the way back with its refused branch, the refused sync pull (its judgement with the one
  // named-strategy rerun, and the fallback that reports and stops), and every scenario the change
  // added, by title
  const gwl = readFileSync(join(__dirname, '..', 'speccode/spec/git-workflow-lifecycle/spec.md'), 'utf8');
  // the clause of the refused sync pull and its scenario: pinned sentence by sentence, and (below) contiguous —
  // includes-pins alone let a sentence appended to a pinned sentence through
  const syncPullClause = [
    '与 trunk 同步 MUST 用合并,且 MUST 在发起前查 `git config --get pull.twohead`:配置为 `octopus` 时 MUST 直接以点名策略的形式发起第一次同步(`git -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`,显式 `--no-autostash` 以免用户配置的 autostash 挪走未提交的改动,只对这一条命令生效,MUST NOT 改用户的配置;octopus 不做文件级合并,trunk 与 feature 分支改到同一个文件时 `pull` 直接退出,而被拒的 octopus 合并在 `submodule.recurse=true` 时会静默还原子模块工作区的未提交改动(未设置该配置时留下脏条目 ` M sub`),故 MUST NOT 先裸 pull 再重跑),之后按同一套判断处理;配置不是 `octopus` 时 MUST 用不带点名的同一条命令(`pull --no-rebase --no-autostash origin <default-branch>`)。',
    '该 `pull` 以非零退出而 `MERGE_HEAD` 不在(这次 pull 没有正常结束;检出未必原样,以 `git status --porcelain` 为准)时命令 MUST NOT 当作已同步继续:MUST 原样报告最后一次 `pull` 的输出与 `git status --porcelain` 并停下,请用户处理,',
  ];
  const syncPullScenario = [
    '#### Scenario: octopus 配置下第一次同步就点名策略',
    '- **WHEN** 用户要求把 trunk 合进来,而 `git config --get pull.twohead` 输出 `octopus`(octopus 不做文件级合并,trunk 与 feature 分支改到同一个文件时 `pull` 直接退出;被拒的 octopus 合并在 `submodule.recurse=true` 时还会静默还原子模块工作区的未提交改动)',
    '- **THEN** 命令 MUST 直接以 `git -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>` 发起第一次同步(MUST NOT 先裸 pull 再重跑),MUST NOT 改用户的配置;合并停下就按「归档后与 trunk 冲突」处理,以非零退出而 `MERGE_HEAD` 不在则 MUST 报告该次 pull 的输出与 `git status --porcelain` 并停下,请用户处理',
  ];
  for (const kept of [
    '清单归档之后、PR 合并之前,命令 SHALL 提供「PR 阶段的修正」路径,由用户发起(CI 变红、评审要求修改、与 trunk 冲突),命令 MUST NOT 自行进入。',
    '任一条不满足 → 命令 MUST 停下并说明超出在哪,请用户决定走哪条出路(先合并再另开 feature,或撤销归档后按正常子变更流程处理',
    '显式 `--no-autostash` 以免用户配置的 autostash 挪走未提交的改动',
    ...syncPullClause,
    '合并停下时(`MERGE_HEAD` 还在——出现冲突,或合并是用 `--no-commit` 做的)MUST 不带路径限定地结束合并(git 在合并期间拒绝路径限定提交;MUST NOT 带 `-a`,索引核对在提交之前),',
    '合并结果即合并停下那一刻索引与 HEAD 不同的路径:ort 策略(默认)在合并停下时写下 `AUTO_MERGE`,`git diff --name-only --no-renames HEAD AUTO_MERGE` 列出的路径加上未合并的路径(`git diff --name-only --diff-filter=U`)与那一刻的索引清单(`git diff --cached --name-only --no-renames`)逐项相同(重命名、目录搬动与带冲突标记的文件都在其中;`--no-renames` 让改名的旧、新路径都列出;「trunk 删除、feature 修改」这类冲突的文件与 HEAD 相同、不在 `AUTO_MERGE` 里),两者不一致或 `AUTO_MERGE` 读不到(非 ort 策略,或它是此前一次被拒的合并留下的)时用那一刻取的索引清单',
    '提交前与 `git diff --cached --name-only --no-renames` 比对,多出来的只应是修正涉及的路径(解决冲突时有意新增的路径也算),少了的只应是解决冲突时有意处理的路径,MUST NOT 对合并结果里的路径 `restore --staged`(会悄悄退回 trunk 的改动);',
    '索引里进了无关文件 MUST 先 `git restore --staged` 移出,再结束合并或再 abort,MUST NOT 用 `merge --abort` 清索引(它丢弃合并期间加进索引的一切);',
    '修正已有提交而要整体放弃未推送的修正 MUST 用 `git reset --keep <BASE>`(`<BASE>` = 修正开始前的 HEAD;被 git 拒绝时先按路径另存之后丢弃、或直接丢弃本次修正的半成品再重跑,用户的改动要先问用户;MUST NOT `reset --hard`);',
    '修正改动了已交付内容时 MUST 与记录同一次提交落盘',
    '修正是合并提交时合并提交 MUST NOT 带记录,记录 MUST 落在合并之后修正的最后一个提交里(没有别的修正则单独成一个只改清单的提交);',
    '只与 trunk 同步、没有改已交付内容时不写记录;',
    '- **THEN** 命令 MUST 先 `git restore --staged -- <路径>` 把它们移出索引,再结束合并或 abort,MUST NOT 用 `merge --abort` 清索引(它会把合并期间加进索引的文件从工作区删掉),MUST NOT 对合并结果里的路径这么做',
    '- **THEN** 命令 MUST 不写变更记录(评审阈值不变',
    '被 git 拒绝(工作区里有改动了这些提交也改过的文件的未提交改动)时 MUST 先按路径另存之后丢弃、或直接丢弃本次修正的半成品再重跑,用户的改动 MUST 先问用户',
    '#### Scenario: 归档后的小修正',
    '#### Scenario: 修正超出界限',
    '#### Scenario: 归档后与 trunk 冲突',
    '#### Scenario: 只同步 trunk',
    '#### Scenario: 放弃未推送的修正',
    '#### Scenario: 合并索引里进了无关文件',
    '#### Scenario: 修正需要评审',
    ...syncPullScenario,
  ]) says('speccode/spec/git-workflow-lifecycle/spec.md', gwl, kept);
  // contiguous: nothing between the clause's two sentences and the merge-stopped sentence that follows them, and
  // the scenario is exactly its title, WHEN and THEN, followed by the next requirement
  assert.ok(gwl.includes(syncPullClause.join('') + '合并停下时(`MERGE_HEAD` 还在'), 'the clause of the refused sync pull is contiguous with the merge-stopped sentence');
  assert.ok(gwl.includes(syncPullScenario.join('\n') + '\n\n### Requirement:'), 'the scenario of the refused sync pull is exactly its three lines');
  const fc = readFileSync(join(__dirname, '..', 'speccode/spec/feature-checklist/spec.md'), 'utf8');
  for (const kept of [
    'PR 阶段的修正:<改了什么、为什么、影响谁>(PR #<号>)`——修的是某个子变更交付的内容就带该子变更的标签,否则不带标签(feature 级);PR 号未知时省略括号;',
    '条目与修正 MUST 在同一个提交里写全——先写条目,再与修正涉及的路径一起提交(修正是合并提交时:合并提交不带条目,条目写在合并之后修正的最后一个提交里,没有别的修正则单独成一个只改清单的提交)',
    '只与 trunk 同步、没有改本 feature 交付的内容(包括只解决冲突)时,不写条目。',
    '#### Scenario: 归档后的修正记入变更记录',
    '#### Scenario: 修正是合并提交时条目紧随其后',
  ]) says('speccode/spec/feature-checklist/spec.md', fc, kept);

  // both design documents: the whole §8 bullet, on the same line, under §8 of each; the command table and step 13 point at it
  const bulletLine = (file, bullet, heading) => {
    const lines = readFileSync(join(__dirname, '..', file), 'utf8').split('\n');
    const at = lines.indexOf(bullet);
    assert.ok(at !== -1, `${file} carries the §8 bullet word for word`);
    assert.equal(lines.slice(0, at).filter((l) => l.startsWith('## ')).at(-1), heading, `${file}: the bullet sits under ${heading}`);
    return at;
  };
  assert.equal(bulletLine('docs/DESIGN.md', '- **Fixes after the archive (the PR stage)**: between the archive and the merge, a small fix — a defect in what a landed sub-change delivered (a flaky test, a wrong assertion, a typo), or just syncing with trunk — goes straight onto the feature branch as an extra commit: no history rewrite, no `Speccode-Sub` trailer, trunk merged in rather than rebased (a conflicted merge is concluded without a path limit, and the record follows after it), a review only when engine code, command prose or behaviour changes (dropping, skipping or loosening a test counts as behaviour), and — when delivered content changed — one confirmed change record written into the archived checklist in the same commit (a pure sync writes none). Anything larger is not fixed in that PR: the command stops and leaves the choice to the user — merge first and open a new feature, or undo the archive by hand and go through a new sub-change.', '## 8. Checklist as the Bookkeeping'),
    bulletLine('docs/DESIGN_CN.md', '- **归档后的修正(PR 阶段)**:归档与合并之间的小修正——已落地子变更交付的内容自身的缺陷(测试竞态、断言写错、笔误),或只是与 trunk 同步——直接作为追加提交落到 feature 分支:不改写历史、不带 `Speccode-Sub` trailer、同步 trunk 用合并而不是 rebase(出现冲突时合并不带路径限定地结束,记录写在它之后的提交里)、只有动了引擎代码、命令正文或行为才需要评审(删除、跳过或放宽测试视同改行为),改动了已交付内容时在同一次提交里向归档清单写一条已确认的变更记录(只同步 trunk 不写)。更大的修正不在那个 PR 里做:命令停下,交给用户选择——先合并再另开 feature,或手工撤销归档后走新的子变更。', '## 8. 清单即簿记'), 'both design documents carry the bullet on the same line');
  for (const [file, kept] of [
    ['docs/DESIGN.md', 'small fixes after the archive go straight onto the feature branch (§8)'],
    ['docs/DESIGN.md', 'Small fixes between the archive and the merge are committed straight onto the feature branch (§8).'],
    ['docs/DESIGN_CN.md', '归档后的小修正直接追加提交到 feature 分支(§8)'],
    ['docs/DESIGN_CN.md', '归档与合并之间的小修正直接追加提交到 feature 分支(§8)。'],
  ]) says(file, readFileSync(join(__dirname, '..', file), 'utf8'), kept);
});

// End-to-end rehearsals of the landing commands' git facts in a real temporary repository:
// squash with a trailer inside the feature worktree, exact trailer detection, the checklist
// write-back, the "already landed" derivation, the finishing-feature gate and the archive move.
// They run their own git commands (the anchored forms the skills prescribe) against real repos.
  // The sync pull of「PR 阶段的修正」step 2 probes the config before it pulls: under octopus the first pull already
  // carries the named strategy — a bare pull would be refused, and with a submodule the refusal resets the submodule's
  // working tree (or leaves a dangling sub/.git when it was never initialized), which no rerun can undo. Without
  // octopus it is the plain pull. The commands are taken from the section itself — the probe and the two forms from
  // the prelude sentence, the refused-pull judgement and its fallback from the refused sentences — with the
  // placeholders bound and run through sh, so the rehearsal executes what the skill says. Every site is removed when
  // the test ends, also when an assertion fails.
test('the sync pull of the PR-stage fix path: the probe picks the named-strategy pull as the first pull under octopus — with a submodule, the refusal it avoids damages what no rerun brings back (real repositories)', async (t) => {
  const section = landingSkill('finishing-feature').split('## PR 阶段的修正(归档之后、合并之前)')[1].split('## 收尾')[0];
  assert.ok(!section.includes('只重跑这一次'), 'the retry path is gone — the named form is the first pull');
  const prelude = section.slice(section.indexOf('与 trunk 同步时做合并'), section.indexOf('`pull` 以非零退出而'));
  const [CONFIG, NAMED, BARE] = [...prelude.matchAll(/`(git -C <feature worktree 根>[^`]+)`/g)].map((m) => m[1]);
  assert.deepEqual([CONFIG, NAMED, BARE], [
    'git -C <feature worktree 根> config --get pull.twohead',
    'git -C <feature worktree 根> -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>',
    'git -C <feature worktree 根> pull --no-rebase --no-autostash origin <default-branch>',
  ], 'the probe and the two forms of the sync pull, as the prelude lists them');
  const refused = section.slice(section.indexOf('`pull` 以非零退出而'), section.indexOf('`pull` 之后 `MERGE_HEAD` 还在('));
  const [PROBE, , STATUS] = [...refused.matchAll(/`(git -C <feature worktree 根>[^`]+)`/g)].map((m) => m[1]);
  assert.deepEqual([PROBE, STATUS], [
    'git -C <feature worktree 根> rev-parse --verify --quiet MERGE_HEAD',
    'git -C <feature worktree 根> status --porcelain',
  ], 'the refused-pull judgement and its fallback command, as the refused sentences list them');
  // how the skill runs the pull: probe first — named under octopus, bare otherwise
  const pull = (repo, env = {}) => (text(repo, CONFIG, env).out === 'octopus\n' ? text(repo, NAMED, env) : text(repo, BARE, env));
  // every git process of this rehearsal runs with the system and global git config switched off (GIT_ENV from the shared
  // helpers), unless a scenario brings its own global file: what a scenario is about must not depend on the developer's
  // own pull.twohead, pull.rebase or init.defaultBranch
  // a command of the section with its placeholders bound: exit status and output (stdout and stderr, not trimmed)
  const text = (repo, cmd, env = {}) => {
    const bound = cmd.replaceAll('<feature worktree 根>', repo).replaceAll('<default-branch>', 'main');
    const r = spawnSync('sh', ['-c', bound], { cwd: repo, encoding: 'utf8', env: { ...GIT_ENV, ...env } });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const status = (repo, ...args) => { const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: GIT_ENV }); assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`); return r.stdout.trim(); };
  const raw = (repo, ...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: GIT_ENV }).stdout;
  const parents = (repo) => status(repo, 'rev-list', '--parents', '-1', 'HEAD').split(' ').length - 1;
  const head = (repo) => status(repo, 'rev-parse', 'HEAD');
  // a bare remote, a server clone on main, a working clone made before trunk moved (the remote is initialised with
  // -b main, so nothing depends on init.defaultBranch); trunk then replaces line 1 of a.txt. With `filter`, a
  // tracked big.bin goes through a required filter whose smudge command fails (the LFS shape when the objects
  // cannot be fetched), and trunk changes big.bin as well.
  const site = (octopus, { filter = false } = {}) => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'speccode-octopus-')));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const remote = join(root, 'rem.git'), srv = join(root, 'srv'), c = join(root, 'c');
    status(root, 'init', '-q', '--bare', '-b', 'main', remote);
    mkdirSync(srv); status(srv, 'init', '-q', '-b', 'main'); status(srv, 'config', 'user.email', 'test@local'); status(srv, 'config', 'user.name', 'test');
    writeFileSync(join(srv, 'a.txt'), file('line 1', 'line 10')); writeFileSync(join(srv, 'b.txt'), 'base\n'); status(srv, 'add', 'a.txt', 'b.txt'); status(srv, 'commit', '-q', '-m', 'base');
    if (filter) { writeFileSync(join(srv, 'big.bin'), 'big\n'); writeFileSync(join(srv, '.gitattributes'), '*.bin filter=fls\n'); status(srv, 'add', 'big.bin', '.gitattributes'); status(srv, 'commit', '-q', '-m', 'bin'); }
    status(srv, 'remote', 'add', 'origin', remote); status(srv, 'push', '-q', 'origin', 'main');
    status(root, 'clone', '-q', remote, c); status(c, 'config', 'user.email', 'test@local'); status(c, 'config', 'user.name', 'test');
    if (filter) for (const [k, v] of [['clean', 'cat'], ['smudge', 'false'], ['required', 'true']]) status(c, 'config', `filter.fls.${k}`, v);
    if (octopus) status(c, 'config', 'pull.twohead', 'octopus');
    writeFileSync(join(srv, 'a.txt'), file('trunk 1', 'line 10')); if (filter) writeFileSync(join(srv, 'big.bin'), 'big two\n'); status(srv, 'commit', '-q', '-am', 'trunk'); status(srv, 'push', '-q', 'origin', 'main');
    return { root, c };
  };
  // a site whose clone carries a submodule (sub, a clone of the same remote): `init` populates it and leaves an
  // uncommitted change inside it, `recurse` sets submodule.recurse=true; the feature branch adds the submodule pointer
  // on top of a clean-merge a.txt change, so a merge (of any strategy) is actually required
  const subSite = (octopus, { init = false, recurse = false } = {}) => {
    const s = site(octopus); const c = s.c;
    feat(c, 'line 1', 'feat 10');
    // the local path is a file transport: allowed for these setup commands alone (git >= 2.38.1 blocks it by default)
    status(c, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', join(s.root, 'rem.git'), 'sub');
    status(c, 'commit', '-q', '-am', 'sub');
    if (init) {
      status(c, '-c', 'protocol.file.allow=always', 'submodule', 'update', '--init', '--quiet', 'sub');
      writeFileSync(join(c, 'sub', 'b.txt'), 'dirty inside the submodule\n');
    }
    if (recurse) status(c, 'config', 'submodule.recurse', 'true');
    return { ...s, c, sub: join(c, 'sub') };
  };
  // a.txt with ten lines: its first and last lines are given, the eight lines between are "line n"
  function file(first, last) { return [first, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `line ${n}`), last].join('\n') + '\n'; }
  // a feat branch in the working clone whose a.txt has the given first and last lines
  const feat = (c, first, last) => { status(c, 'fetch', '-q', 'origin'); status(c, 'checkout', '-q', '-b', 'feat'); writeFileSync(join(c, 'a.txt'), file(first, last)); status(c, 'commit', '-q', '-am', 'feat'); };
  let s, c, r;

  // 1. the same line on both sides (a real conflict): the probe names octopus, the first pull already carries the
  //    named strategy and stops on the conflict — the bare pull is never issued
  s = site(true); c = s.c; feat(c, 'feat 1', 'line 10');
  assert.equal(text(c, CONFIG).out, 'octopus\n', 'the config probe names the strategy');
  r = pull(c);
  assert.equal(r.status, 1, 'the named first pull stops on the conflict');
  assert.equal(text(c, PROBE).status, 0, 'MERGE_HEAD is there');
  assert.equal(raw(c, 'status', '--porcelain'), 'UU a.txt\n');
  assert.equal(status(c, 'config', '--get', 'pull.twohead'), 'octopus', 'the named form left the config alone');
  status(c, 'merge', '--abort');

  // 2. different lines of the same file (a file-level merge that is clean): the named first pull merges
  s = site(true); c = s.c; feat(c, 'line 1', 'feat 10');
  r = pull(c);
  assert.equal(r.status, 0, 'the named first pull merges');
  assert.equal(text(c, PROBE).status, 1, 'no merge left open');
  assert.equal(parents(c), 2, 'a merge commit');
  assert.equal(`${status(c, 'show', 'HEAD:a.txt')}\n`, file('trunk 1', 'feat 10'), 'both sides are in the file');

  // 3. the config lives in the global file: the probe reads the effective value; the named form is the first pull
  s = site(false); c = s.c;
  const global = join(s.root, 'global.gitconfig'); writeFileSync(global, '[pull]\n\ttwohead = octopus\n');
  const env = { GIT_CONFIG_GLOBAL: global };
  feat(c, 'feat 1', 'line 10');
  assert.equal(text(c, CONFIG, env).out, 'octopus\n', 'the probe reads the value whichever file it is in');
  r = pull(c, env);
  assert.equal(r.status, 1, 'the named first pull stops on the conflict');
  assert.equal(text(c, PROBE, env).status, 0);
  status(c, 'merge', '--abort');

  // 4. a linked worktree (the real shape: the feature branch is checked out in a worktree, .git is a file)
  s = site(false); c = s.c;
  const w = join(s.root, 'wt'); mkdirSync(w); status(c, 'worktree', 'add', '-q', '-b', 'feat', w);
  status(c, 'config', 'pull.twohead', 'octopus');
  writeFileSync(join(w, 'a.txt'), file('feat 1', 'line 10')); status(w, 'commit', '-q', '-am', 'feat');
  assert.equal(text(w, CONFIG).out, 'octopus\n', 'the probe reads the repository config from inside the worktree');
  r = pull(w);
  assert.equal(r.status, 1);
  assert.equal(text(w, PROBE).status, 0, 'the probe works where .git is a file');
  assert.equal(raw(w, 'status', '--porcelain'), 'UU a.txt\n');
  status(w, 'merge', '--abort');

  // 5. no file-level merge needed: the named strategy handles files that only one side changed, and a fast-forward
  s = site(true); c = s.c;
  writeFileSync(join(c, 'f.txt'), 'feat\n'); status(c, 'checkout', '-q', '-b', 'feat'); status(c, 'add', 'f.txt'); status(c, 'commit', '-q', '-m', 'feat');
  r = pull(c);
  assert.equal(r.status, 0, 'the named strategy handles files that only one side changed');
  assert.equal(parents(c), 2);
  s = site(true); c = s.c; status(c, 'fetch', '-q', 'origin'); status(c, 'checkout', '-q', '-b', 'feat');
  r = pull(c);
  assert.equal(r.status, 0, 'a fast-forward is not refused');
  assert.equal(head(c), status(c, 'rev-parse', 'origin/main'));

  // 6. the failure is something else — the remote does not answer: the named first pull fails the same way; the
  //     fallback (report and stop) is what applies
  s = site(true); c = s.c; feat(c, 'feat 1', 'line 10');
  status(c, 'remote', 'set-url', 'origin', join(s.root, 'none.git'));
  const h6 = head(c);
  r = pull(c);
  assert.notEqual(r.status, 0);
  assert.equal(text(c, PROBE).status, 1);
  assert.equal(head(c), h6);
  assert.equal(raw(c, 'status', '--porcelain'), '');
  assert.equal(text(c, STATUS).out, '', 'the fallback command reports the untouched checkout');

  // 7. the failure is something else — an uncommitted change on a file trunk also touched: refused all the same
  s = site(true); c = s.c; status(c, 'fetch', '-q', 'origin'); status(c, 'checkout', '-q', '-b', 'feat'); writeFileSync(join(c, 'a.txt'), 'dirty\n');
  r = pull(c);
  assert.notEqual(r.status, 0);
  assert.equal(text(c, PROBE).status, 1);
  assert.equal(raw(c, 'status', '--porcelain'), ' M a.txt\n', 'the uncommitted change is still there, unstaged and unmerged');
  assert.equal(text(c, STATUS).out, ' M a.txt\n', 'the fallback command reports the uncommitted change, unstaged');

  // 8. without the config the plain pull stops on the conflict: the named form exists only under octopus (like every
  //    command here it runs with the system and global config switched off, so a developer's own pull.twohead cannot blur it)
  s = site(false); c = s.c; feat(c, 'feat 1', 'line 10');
  assert.equal(text(c, CONFIG).status, 1, 'the config probe exits non-zero when nothing is configured');
  r = pull(c);
  assert.equal(r.status, 1);
  assert.equal(text(c, PROBE).status, 0);
  assert.equal(raw(c, 'status', '--porcelain'), 'UU a.txt\n');
  status(c, 'merge', '--abort');

  // 9. a required filter fails while the merge result is checked out (the LFS shape): the merge is not made, HEAD
  //    does not move, and the working tree carries a half-made merge — "the checkout may not be as it was"
  s = site(false, { filter: true }); c = s.c; feat(c, 'line 1', 'feat 10');
  const h9 = head(c);
  r = pull(c);
  assert.notEqual(r.status, 0, 'the checkout of the merge result fails');
  assert.equal(text(c, PROBE).status, 1);
  assert.equal(head(c), h9, 'the merge was not committed');
  assert.equal(parents(c), 1);
  // what the text claims is that the checkout is not as it was and that status shows it — not the exact shape: Apple
  // Git 2.50.1 writes a.txt and then dies on big.bin's smudge (` M a.txt` and ` D big.bin`); where the checkout stops
  // may differ on another git version
  const half = raw(c, 'status', '--porcelain');
  assert.notEqual(half, '', 'the working tree carries a half-made merge');
  assert.equal(text(c, STATUS).out, half, 'the fallback command shows it');

  // 10. merge.autostash=true with an unrelated dirty file, octopus: the named first pull (it passes --no-autostash)
  //     stops on the conflict without stashing anything; the dirty file is still there and survives the abort
  s = site(true); c = s.c; feat(c, 'feat 1', 'line 10'); status(c, 'config', 'merge.autostash', 'true'); writeFileSync(join(c, 'b.txt'), 'dirty\n');
  r = pull(c);
  assert.equal(r.status, 1);
  assert.equal(text(c, PROBE).status, 0);
  assert.equal(raw(c, 'status', '--porcelain'), 'UU a.txt\n M b.txt\n', 'the conflict, and the dirty file still in place');
  assert.equal(raw(c, 'stash', 'list'), '', 'nothing was stashed');
  assert.ok(!existsSync(status(c, 'rev-parse', '--path-format=absolute', '--git-path', 'MERGE_AUTOSTASH')), 'no autostash');
  status(c, 'merge', '--abort');
  assert.equal(readFileSync(join(c, 'b.txt'), 'utf8'), 'dirty\n', 'the dirty file survives the whole detour');

  // 11. merge.autostash=true, an unrelated dirty file, a real conflict, no octopus: the plain pull itself (it passes
  //     --no-autostash) stops on the conflict with the dirty file still in place — nothing stashed
  s = site(false); c = s.c; feat(c, 'feat 1', 'line 10'); status(c, 'config', 'merge.autostash', 'true'); writeFileSync(join(c, 'b.txt'), 'dirty\n');
  r = pull(c);
  assert.equal(r.status, 1);
  assert.equal(text(c, PROBE).status, 0);
  assert.equal(raw(c, 'status', '--porcelain'), 'UU a.txt\n M b.txt\n', 'the conflict, and the dirty file still in place');
  assert.equal(raw(c, 'stash', 'list'), '', 'nothing was stashed');
  assert.ok(!existsSync(status(c, 'rev-parse', '--path-format=absolute', '--git-path', 'MERGE_AUTOSTASH')), 'no autostash');
  status(c, 'merge', '--abort');
  assert.equal(readFileSync(join(c, 'b.txt'), 'utf8'), 'dirty\n', 'the dirty file survives the whole detour');

  // 12. pull.rebase=true, a real conflict, no octopus: the plain pull (it passes --no-rebase) stops on the merge
  //     conflict — MERGE_HEAD is there — instead of stopping inside a rebase
  s = site(false); c = s.c; feat(c, 'feat 1', 'line 10'); status(c, 'config', 'pull.rebase', 'true');
  r = pull(c);
  assert.equal(r.status, 1);
  assert.equal(text(c, PROBE).status, 0, 'a merge is open, not a rebase');
  assert.equal(raw(c, 'status', '--porcelain'), 'UU a.txt\n');
  status(c, 'merge', '--abort');

  // 13. pull.rebase=true under octopus: the named first pull — its own --no-rebase beats the configured rebase —
  //     stops on the merge conflict with MERGE_HEAD there, not inside a rebase. Control first: the same pull without
  //     --no-rebase does stop inside a rebase — the configured rebase is in effect, and the flag is what deflects it
  s = site(true); c = s.c; feat(c, 'feat 1', 'line 10'); status(c, 'config', 'pull.rebase', 'true');
  const h13 = head(c);
  r = text(c, 'git -C <feature worktree 根> pull --no-autostash origin <default-branch>');
  assert.equal(r.status, 1, 'the control pull stops on the conflict');
  assert.ok(existsSync(status(c, 'rev-parse', '--path-format=absolute', '--git-path', 'rebase-merge')), 'the control pull stops inside a rebase');
  status(c, 'rebase', '--abort');
  assert.equal(head(c), h13, 'the control leaves the branch where it was');
  assert.equal(text(c, CONFIG).out, 'octopus\n');
  r = pull(c);
  assert.equal(r.status, 1, 'the named first pull stops on the merge conflict');
  assert.equal(text(c, PROBE).status, 0, 'a merge is open, not a rebase');
  assert.ok(!existsSync(status(c, 'rev-parse', '--path-format=absolute', '--git-path', 'rebase-merge')), 'no rebase is in progress');
  assert.equal(raw(c, 'status', '--porcelain'), 'UU a.txt\n');
  status(c, 'merge', '--abort');

  // 14. an initialized submodule with an uncommitted change inside it, octopus + submodule.recurse=true (the shape
  //     the design's decision 1 measured: without recurse the refusal only leaves the super project a dirty ` M sub`
  //     and the submodule's change survives). Control first — the bare pull the probe-first rule exists to prevent:
  //     refused, and the submodule's uncommitted change is silently reset (the damage no rerun undoes; the super
  //     project shows nothing). Then, on a fresh site, the skill's flow: the probe names octopus, the named first
  //     pull merges, and the submodule's uncommitted change is still there.
  s = subSite(true, { init: true, recurse: true }); c = s.c;
  assert.equal(readFileSync(join(s.sub, 'b.txt'), 'utf8'), 'dirty inside the submodule\n', 'the submodule carries an uncommitted change');
  r = text(c, BARE);
  assert.equal(r.status, 2, 'the bare pull is refused (the control)');
  assert.equal(raw(c, 'status', '--porcelain'), '', 'the super project shows nothing');
  assert.equal(readFileSync(join(s.sub, 'b.txt'), 'utf8'), 'base\n', 'the submodule\'s uncommitted change was silently reset — the damage the rule prevents');
  s = subSite(true, { init: true, recurse: true }); c = s.c;
  assert.equal(text(c, CONFIG).out, 'octopus\n');
  r = pull(c);
  assert.equal(r.status, 0, 'the named first pull merges');
  assert.equal(readFileSync(join(s.sub, 'b.txt'), 'utf8'), 'dirty inside the submodule\n', 'the submodule\'s uncommitted change survived the sync');

  // 15. a submodule that was never initialized with submodule.recurse=true, octopus: the refusal happens before any
  //     submodule recursion, so the bare pull (the control) is refused with nothing touched — the 128 + dangling
  //     sub/.git shape recorded on 2026-12-04 did not reproduce on git 2.50.1. The skill's flow, on a fresh site:
  //     the named first pull merges cleanly and status keeps working.
  s = subSite(true, { recurse: true }); c = s.c;
  r = text(c, BARE);
  assert.equal(r.status, 2, 'the bare pull is refused before any submodule recursion (the control)');
  assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: c, encoding: 'utf8', env: GIT_ENV }).status, 0, 'status still works');
  assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: c, encoding: 'utf8', env: GIT_ENV }).stdout, '', 'nothing was touched');
  s = subSite(true, { recurse: true }); c = s.c;
  assert.equal(text(c, CONFIG).out, 'octopus\n');
  r = pull(c);
  assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: c, encoding: 'utf8', env: GIT_ENV }).status, 0, 'status still works');
  assert.equal(r.status, 0, 'the named first pull merges');
  assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: c, encoding: 'utf8', env: GIT_ENV }).status, 0, 'status still works');
});
function landingRepo(t) {
  // main checkout on trunk + a numbered feature worktree with a checklist + a sub-change worktree
  const repo = realpathSync(makeRepo());
  // removed when the test ends, also when an assertion fails
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const mainRoot = dirname(sh(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
  assert.equal(mainRoot, repo);
  const feature = 'feature/a1b2c3d4-checkout-flow';
  const sub = 'worktree/a1b2c3d4-cart';
  const slug = 'a1b2c3d4-checkout-flow';
  const subSlug = 'a1b2c3d4-cart';
  sh(repo, '-C', mainRoot, 'worktree', 'add', '.speccode/worktrees/feature/a1b2c3d4-checkout-flow', '-b', feature, trunk);
  const featureWt = join(repo, '.speccode', 'worktrees', feature);
  mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
  writeFileSync(join(featureWt, 'speccode', 'features', slug, 'feature.md'), [
    `# feature/${slug} — 清单文档`, '', '## 子变更状态表', '',
    '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|',
    `| ${subSlug} | ${sub} | — | in_progress | 购物车 |`, '',
  ].join('\n'));
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): feature ${slug} - checklist`);
  // the sub-change worktree is cut with the anchored form (relative paths resolve against the cwd)
  sh(featureWt, '-C', mainRoot, 'worktree', 'add', '.speccode/worktrees/worktree/a1b2c3d4-cart', '-b', sub, feature);
  const subWt = join(repo, '.speccode', 'worktrees', 'worktree', 'a1b2c3d4-cart');
  writeFileSync(join(subWt, 'cart.md'), 'cart\n');
  sh(subWt, 'add', 'cart.md'); sh(subWt, 'commit', '-m', 'feat: cart');
  writeFileSync(join(subWt, 'cart.md'), 'cart v2\n');
  sh(subWt, 'commit', '-am', 'feat: cart v2');
  return { repo, trunk, mainRoot, feature, sub, slug, subSlug, featureWt, subWt };
}

test('landing a sub-change: squash with the Speccode-Sub trailer inside the feature worktree, then exact detection and the checklist write-back', (t) => {
  const { repo, trunk, mainRoot, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo(t);
  const landed = (ref) => sh(ref, 'log', `--grep=^Speccode-Sub: ${sub}$`, '--format=%h');
  // before: no trailer on the feature branch; the sub-change branch is an ancestor (not landed)
  assert.equal(landed(featureWt), '', 'nothing landed yet');
  // the squash, in the feature worktree, with the trailer (finishing-worktree "squash 并提交")
  sh(featureWt, 'merge', '--squash', sub);
  sh(featureWt, 'commit', '-m', `feat: add cart (${sub})\n\nSub-change of ${feature}, squashed from ${sub}.\n\nSpeccode-Sub: ${sub}`);
  const tip = sh(featureWt, 'rev-parse', '--short', 'HEAD');
  // exact detection: hits the landing commit. The hazardous direction is a sibling whose title
  // STARTS WITH this one (cart2 after cart, or cart after cart2): the query for `cart` must return
  // only cart's commit, never cart2's — the skill derives "already landed" from this query, so a
  // false positive would skip the squash, flip the row to done and delete the worktree.
  assert.equal(landed(featureWt), tip, 'the trailer is found on the feature branch');
  const sibling = 'worktree/a1b2c3d4-cart2';
  sh(featureWt, 'commit', '--allow-empty', '-m', `feat: cart2 (${sibling})\n\nSub-change of ${feature}, squashed from ${sibling}.\n\nSpeccode-Sub: ${sibling}`);
  assert.equal(landed(featureWt), tip, 'a landed sibling whose title starts with this one is NOT matched');
  assert.equal(sh(featureWt, 'log', `--grep=^Speccode-Sub: ${sibling}$`, '--format=%s').trim(), `feat: cart2 (${sibling})`, 'and the sibling is found by its own query');
  // control: --fixed-strings only disables regex, it is still a substring match — this is why the
  // skill MUST NOT use it
  assert.notEqual(sh(featureWt, 'log', '--fixed-strings', `--grep=Speccode-Sub: ${sub}`, '--format=%h'), tip, '--fixed-strings would wrongly match the sibling too');
  assert.deepEqual(sh(featureWt, 'log', '--format=%(trailers:key=Speccode-Sub,valueonly)').split('\n').map((l) => l.trim()).filter(Boolean).sort(), [sub, sibling].sort(), 'git reads both trailers back');
  // ancestry is useless after a squash — the trailer is the only link (sh throws on a non-zero exit)
  let ancestor = true; try { sh(featureWt, 'merge-base', '--is-ancestor', sub, feature); } catch { ancestor = false; }
  assert.equal(ancestor, false, 'the sub-change branch is not an ancestor of the feature after the squash');
  // the main checkout never moved
  assert.equal(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), trunk);
  // checklist write-back: the row flips to done, committed with a path limit
  const checklistPath = join(featureWt, 'speccode', 'features', slug, 'feature.md');
  let checklist = readFileSync(checklistPath, 'utf8');
  checklist = checklist.replace(`| ${subSlug} | ${sub} | — | in_progress | 购物车 |`, `| ${subSlug} | ${sub} | — | done | 购物车 |`);
  writeFileSync(checklistPath, checklist);
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): checklist ${slug} - land a1b2c3d4-cart`, '--', `speccode/features/${slug}/feature.md`);
  assert.ok(sh(featureWt, 'show', `${feature}:speccode/features/${slug}/feature.md`).includes(`| done | 购物车 |`), 'the row is done on the feature branch');
  // cleanup, then the "already landed" derivation holds: trailer present, worktree gone
  sh(repo, 'worktree', 'remove', '--force', subWt);
  sh(repo, 'branch', '-D', sub);
  assert.notEqual(landed(featureWt), '');
  assert.ok(!existsSync(subWt), 'the sub-change worktree is gone');
  assert.ok(existsSync(featureWt), 'the feature worktree stays');
  sh(repo, 'worktree', 'remove', '--force', featureWt); sh(repo, 'branch', '-D', feature);
});

test('the old landing form is refused by git when the feature is checked out in its own worktree', (t) => {
  const { repo, trunk, feature, featureWt } = landingRepo(t);
  const r = spawnSync('git', ['checkout', feature], { cwd: repo, encoding: 'utf8' });
  assert.notEqual(r.status, 0, 'git refuses to check out a branch that is held by another worktree');
  assert.match(r.stderr, /already (?:checked out|used by worktree) at/,
    'git 2.39 says "is already checked out at", newer git "is already used by worktree at": the fact under test is the refusal');
  assert.equal(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), trunk, 'the main checkout is unchanged');
  sh(repo, 'worktree', 'remove', '--force', join(repo, '.speccode', 'worktrees', 'worktree', 'a1b2c3d4-cart'));
  sh(repo, 'worktree', 'remove', '--force', featureWt); sh(repo, 'branch', '-D', feature); sh(repo, 'branch', '-D', 'worktree/a1b2c3d4-cart');
});

test('the finishing-feature gate: every row done or cancelled, every done row with its trailer; the four cases and the empty table', (t) => {
  const { repo, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo(t);
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const sibling = 'worktree/a1b2c3d4-cart2';
  const siblingSlug = 'a1b2c3d4-cart2';
  const checklistPath = join(featureWt, 'speccode', 'features', slug, 'feature.md');
  const landedOnFeature = (branch) => sh(featureWt, 'log', `--grep=^Speccode-Sub: ${branch}$`, '--format=%h') !== '';
  const trailersOnFeature = () => sh(featureWt, 'log', '--format=%(trailers:key=Speccode-Sub,valueonly)').split('\n').map((t) => t.trim()).filter(Boolean);
  const writeChecklist = (rows) => {
    mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
    writeFileSync(checklistPath, ['# feature/' + slug + ' — 清单文档', '', '## 子变更状态表', '',
      '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|', ...rows.map((r) => `| ${r[0]} | ${r[1]} | — | ${r[2]} | |`), '',
    ].join('\n'));
  };
  // the gate the skill prescribes, modelled row by row (finishing-feature「门禁」第 1–2 条)
  const gate = () => {
    const text = readFileSync(checklistPath, 'utf8');
    const rows = text.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| 子变更 |') && !l.startsWith('|---'))
      .map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).filter((cells) => cells.length === 5);
    const blocked = [];
    for (const [subName, branch, , state] of rows) {   // cells: 子变更 | 分支 | 依赖 | 状态 | 说明
      const landed = landedOnFeature(branch);
      if (state === 'done' && !landed) {
        blocked.push(`${subName}: done without trailer`);
      } else if (state !== 'done' && landed) {
        blocked.push(`${subName}: trailer without done`);
      } else if (state !== 'done' && state !== 'cancelled') {
        blocked.push(`${subName}: ${state}`);
      }
    }
    // the reverse direction (finishing-feature「门禁」第 2 条): every trailer of THIS feature on the branch
    // must map to a row — scoped to the parent id, because `git log` without a range walks into trunk's
    // history, where other features' landing trailers live once they merge
    const ours = trailersOnFeature().filter((t) => t.startsWith('worktree/a1b2c3d4-'));
    const rowBranches = new Set(rows.map((r) => r[1]));
    const orphan = ours.filter((t) => !rowBranches.has(t)).map((t) => `${t}: trailer without a row`);
    if (!rows.length) return orphan.length ? 'BLOCK: ' + orphan.join('; ') : 'PASS: empty table';
    blocked.push(...orphan);
    return blocked.length ? 'BLOCK: ' + blocked.join('; ') : 'PASS';
  };
  // case 0: an empty table with nothing landed passes
  writeChecklist([]);
  assert.equal(gate(), 'PASS: empty table', 'an empty table passes');
  // case 1: a row still in progress, nothing landed → blocks on the row state
  writeChecklist([[subSlug, sub, 'in_progress']]);
  assert.equal(gate(), `BLOCK: ${subSlug}: in_progress`, 'an in_progress row blocks');
  // case 2: done without a trailer → blocks (the write-back must never run ahead of the landing)
  writeChecklist([[subSlug, sub, 'done']]);
  assert.equal(gate(), `BLOCK: ${subSlug}: done without trailer`, 'a done row without its trailer blocks');
  // case 3: landed (trailer on the feature branch) but the row is not done → blocks as an inconsistency
  sh(featureWt, 'merge', '--squash', sub);
  sh(featureWt, 'commit', '-m', `feat: add cart (${sub})\n\nSub-change of ${feature}, squashed from ${sub}.\n\nSpeccode-Sub: ${sub}`);
  writeChecklist([[subSlug, sub, 'in_progress']]);
  assert.equal(gate(), `BLOCK: ${subSlug}: trailer without done`, 'a landed sub-change whose row is not done blocks');
  // case 4: a cancelled row whose sub-change never landed passes; an in-progress sibling blocks even when another row is done
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'cancelled']]);
  assert.equal(gate(), 'PASS', 'done with trailer + cancelled passes');
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'planned']]);
  assert.equal(gate(), `BLOCK: ${siblingSlug}: planned`, 'every row is checked, not only the first');
  // a landed sibling whose title starts with the first one must not satisfy the first one's done row
  sh(featureWt, 'commit', '--allow-empty', '-m', `feat: cart2 (${sibling})\n\nSub-change of ${feature}, squashed from ${sibling}.\n\nSpeccode-Sub: ${sibling}`);
  writeChecklist([[subSlug, sub, 'in_progress'], [siblingSlug, sibling, 'done']]);
  assert.equal(gate(), `BLOCK: ${subSlug}: trailer without done`, 'the sibling trailer does not satisfy the first row');
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'done']]);
  assert.equal(gate(), 'PASS', 'each done row is satisfied by its own trailer');
  assert.equal(landedOnFeature('worktree/a1b2c3d4-car'), false, 'a query for a prefix of a landed title finds nothing');
  // a cancelled row whose sub-change DID land is an inconsistency too: the code is on the feature branch,
  // so the row must say done (trailer ⟺ done, no cancelled exemption — the skill text has no exemption either)
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'cancelled']]);
  assert.equal(gate(), `BLOCK: ${siblingSlug}: trailer without done`, 'a cancelled row with a trailer blocks');
  // a trailer INHERITED FROM TRUNK: another feature's landing commit is on trunk, then trunk is merged
  // into this feature. An unscoped `git log` reaches it; the scoped reverse check must ignore it
  writeFileSync(join(repo, 'from-trunk.txt'), 'x\n');
  sh(repo, 'add', 'from-trunk.txt');
  sh(repo, 'commit', '-m', 'feat: checkout of another flow (worktree/deadbeef-zeta)\n\nSpeccode-Sub: worktree/deadbeef-zeta', '--', 'from-trunk.txt');
  sh(featureWt, 'merge', '--no-edit', '-m', `merge ${trunk} into the feature`, trunk);
  assert.ok(trailersOnFeature().includes('worktree/deadbeef-zeta'), 'an unscoped git log reaches the trailer that trunk inherited from another feature');
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'done']]);
  assert.equal(gate(), 'PASS', 'the scoped reverse check ignores trailers that belong to other features');
  writeChecklist([[subSlug, sub, 'done']]);
  assert.equal(gate(), 'BLOCK: worktree/a1b2c3d4-cart2: trailer without a row', 'a trailer of this feature with no checklist row at all blocks');
  writeChecklist([]);
  assert.equal(gate(), 'BLOCK: worktree/a1b2c3d4-cart2: trailer without a row; worktree/a1b2c3d4-cart: trailer without a row', 'an empty table does not hide landed sub-changes');
  // the archive move the skill prescribes, with the -feature suffix, commits cleanly (path-limited)
  mkdirSync(join(featureWt, 'speccode', 'archive'), { recursive: true });
  // the commands the skill prescribes, in its order: git mv; add <new> (the old path is out of the index by now);
  // the path-limited commit with both paths; then the three checks
  sh(featureWt, 'mv', `speccode/features/${slug}`, `speccode/archive/2026-11-30-${slug}-feature`);
  sh(featureWt, 'add', `speccode/archive/2026-11-30-${slug}-feature`);
  sh(featureWt, 'commit', '-m', `docs(speccode): archive feature ${slug}`, '--', `speccode/features/${slug}`, `speccode/archive/2026-11-30-${slug}-feature`);
  assert.ok(existsSync(join(featureWt, 'speccode', 'archive', `2026-11-30-${slug}-feature`, 'feature.md')), 'the checklist is archived under the -feature directory');
  assert.ok(!existsSync(join(featureWt, 'speccode', 'features', slug)), 'the live checklist directory is gone');
  // then the skill's three checks: the checklist in the commit at the new location, nothing at the old one, nothing left
  assert.ok(sh(featureWt, 'ls-tree', 'HEAD', `speccode/archive/2026-11-30-${slug}-feature/feature.md`).includes(`speccode/archive/2026-11-30-${slug}-feature/feature.md`), 'the commit has the checklist at the new location');
  assert.equal(sh(featureWt, 'ls-tree', 'HEAD', '--', `speccode/features/${slug}`), '', 'and nothing at the old one');
  assert.equal(sh(featureWt, 'status', '--porcelain', '--untracked-files=all', '--', `speccode/features/${slug}`, `speccode/archive/2026-11-30-${slug}-feature`), '', 'nothing is left under the two paths');
  sh(repo, 'worktree', 'remove', '--force', subWt); sh(repo, 'worktree', 'remove', '--force', featureWt);
  sh(repo, 'branch', '-D', feature); sh(repo, 'branch', '-D', sub);
});

// ---- testing: the test-branch loop (prose guards + a rehearsal in a real repo) ----

function testingSkill() {
  return readFileSync(join(__dirname, '..', 'skills', 'testing', 'SKILL.md'), 'utf8');
}

// the git and engine behaviour the testing command prescribes, modelled on a real repo:
// main checkout on trunk + a numbered feature worktree (checklist only, no registry) + two
// sub-change worktrees with one commit each; everything lives under the default worktree_dir
function testingRepo(t) {
  const repo = realpathSync(makeRepo());
  // removed when the test ends, also when an assertion fails
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const wtDir = join(repo, '.speccode', 'worktrees');
  const feature = 'feature/a1b2c3d4-checkout-flow';
  const slug = 'a1b2c3d4-checkout-flow';
  const cart = 'worktree/a1b2c3d4-cart';
  const pay = 'worktree/a1b2c3d4-pay';
  sh(repo, 'worktree', 'add', join(wtDir, feature), '-b', feature, trunk);
  const featureWt = join(wtDir, feature);
  mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
  writeFileSync(join(featureWt, 'speccode', 'features', slug, 'feature.md'), [
    `# feature/${slug} — 清单文档`, '', '## 概要', '', '## 约定', '',
    '- **测试来源**:(待填写——首次 `/speccode:testing` 时询问)',
    '- **测试命令**:(待填写——首次 `/speccode:testing` 时确认)', '',
    '## 子变更状态表', '', '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|',
    `| a1b2c3d4-cart | ${cart} | — | in_progress | 购物车 |`,
    `| a1b2c3d4-pay | ${pay} | cart | in_progress | 支付 |`, '',
  ].join('\n'));
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): feature ${slug} - checklist`);
  const subs = {};
  for (const [branch, file, content] of [[cart, 'a.txt', 'l1\nl2\nl3\n'], [pay, 'b.txt', 'b\n']]) {
    sh(repo, 'worktree', 'add', join(wtDir, branch), '-b', branch, feature);
    const w = join(wtDir, branch);
    writeFileSync(join(w, file), content);
    sh(w, 'add', file);
    sh(w, 'commit', '-m', `add ${file}`);
    subs[branch] = w;
  }
  return { repo, trunk, wtDir, feature, slug, cart, pay, cartWt: subs[cart], payWt: subs[pay], featureWt };
}

test('testing real-merges in-flight sub-changes into a disposable test branch based on trunk and never squashes', () => {
  const md = testingSkill();
  for (const kept of [
    '`git -C <测试 worktree> merge --no-ff --no-edit <分支>`',
    'MUST NOT 对测试分支 `merge --squash`',
    '`git -C <测试 worktree> merge --abort`',
    '先经 `/speccode:finishing-worktree` 落地其中一个子变更',
    "git -C <主仓根> log <feature 分支> --grep='^Speccode-Sub: <分支>$' --format=%h",
    '`<测试分支>` = `test/<default-branch>`',
    '`worktree_dir` 相对时是 `<主仓根>/<worktree_dir>/test/`,绝对时是 `<worktree_dir>/test/`',
    'git -C <主仓根> worktree add <测试 worktree> -b <测试分支> <trunk tip>',
    'git -C <主仓根> worktree add <测试 worktree> <测试分支>',
    'git -C <测试 worktree> reset --hard <trunk tip>',
    'git -C <测试 worktree> clean -fd',
    '测试分支不带编号,靠路径识别',
    '状态 ∉ {`done`, `cancelled`}',
    'MUST NOT 用 `--fixed-strings`',
    // spec-level sentences pinned whole (Task 1 review): conflict policy, rebuild prompt, cleanup steps
    'MUST NOT 在测试分支上解决冲突并提交',
    '报告冲突的子变更与文件并停止',
    '`git -C <测试 worktree> status --porcelain` 非空 → 提示这些改动将被丢弃',
    '`git -C <主仓根> branch -D <测试分支>`',
    '询问是否删远端分支(用户同意才 `git -C <主仓根> push --force-with-lease=refs/heads/<测试分支>:<已确认 SHA> origin :refs/heads/<测试分支>`)',
    // the test worktree: reuse, first creation on trunk's tip (fetch + fallback), never a second one
    '里有路径等于 `<测试 worktree>` 的条目 → 复用;否则:目录已残留在工作区 → 报错并提示手工处理(MUST NOT 自动删除);`<测试分支>` 已存在 → `git -C <主仓根> worktree add <测试 worktree> <测试分支>`;不存在 → 先 `git -C <主仓根> fetch origin <default-branch>`(无远端或失败 → 说明并改用本地 `<default-branch>`),`<trunk tip>` = `origin/<default-branch>`(或本地 `<default-branch>`),再 `git -C <主仓根> worktree add <测试 worktree> -b <测试分支> <trunk tip>`。',
    // the conflict report lists the files, then aborts; the suggestion ends with re-running
    '先记下冲突文件(`git -C <测试 worktree> diff --name-only --diff-filter=U`),再 `git -C <测试 worktree> merge --abort`',
    '再重跑本命令',
    // uncommitted changes in a sub-change worktree are announced, not blocking; --clean ends with prune
    '提示「其未提交改动未包含在测试里」,不阻断',
    '`git -C <主仓根> worktree prune`。',   // the cleanup sentence's tail (the prune-before-reuse clause names the same command)
    // Task 3 review: the feature branch is merged first; a refused merge is not a conflict; rebuild after the
    // test worktree exists; prune + realpath before reuse; a sub-change without merge_target
    '测试分支 = trunk + `<feature 分支>`(全部已落地子变更)+ 所选在飞子变更',
    '先合入 feature 分支:`git -C <测试 worktree> merge --no-ff --no-edit <feature 分支>`(「Already up to date」即已包含,继续)。',
    '(重跑会先合入 feature 分支,刚落地的内容随之进入测试分支;',
    '退出非零但 `git -C <测试 worktree> diff --name-only --diff-filter=U` 为空(不是冲突——通常是测试 worktree 里的未提交改动挡住了合并)→ 报告并建议改选第 3 项(重建会丢弃它们),MUST NOT `merge --abort`;',
    '本节 MUST 在「测试 worktree」与「合入对象」两节之后执行(菜单第 3 项的「先重建」指先于「合入」,不是先于测试 worktree 的创建/复用)',
    'MUST NOT 对不存在的目录执行 `git -C <测试 worktree>`',
    '先 `git -C <主仓根> worktree prune`(目录被手工删掉的条目会残留为 prunable,不该复用)',
    
    '询问是否只测 `<feature 分支>` 现状(发 PR 前的集成测试)',
    // Task 3 re-review: the feature-branch merge step has its own conflict handling (rebuild, not "land a sub-change")
    '报告「`<feature 分支>` 合入测试分支冲突」与文件并停止,建议改选第 3 项',
    '这一步 MUST NOT 给出落地子变更的建议(它解决不了,在飞为空时也无从落地)',
    '重建后仍冲突 → 先把 `<default-branch>` 合进 `<feature 分支>` 或 rebase 再重跑',
  ]) assert.ok(md.includes(kept), `testing must say: ${kept}`);
  // both conflict sites abort: the feature-branch merge step and the sub-change step (a presence-only pin would
  // let one of them regress)
  assert.equal(countIn(md, '`git -C <测试 worktree> merge --abort`'), 2, 'both conflict sites abort with merge --abort');
  // …and each records its conflict files first (a presence-only pin is satisfied by the other site)
  assert.equal(countIn(md, '先记下冲突文件(`git -C <测试 worktree> diff --name-only --diff-filter=U`),再 `git -C <测试 worktree> merge --abort`'), 2, 'both conflict sites record their files before the abort');
  // no squash command against the test branch, whatever the flag order
  const againstTest = (md.match(/`git -C <测试 worktree>[^`\n]*`/g) || []).join('\n');
  assert.ok(!againstTest.includes('--squash'), 'no `git -C <测试 worktree> … --squash` command');
  // the only --squash in the skill is the prohibition itself (a subshell form would evade the scan above)
  assert.equal(countIn(md, '--squash'), 1, 'the only --squash mention is the prohibition');
  // per-site, like the finishing-worktree guard: every --grep is one inline code span and the anchored form
  const grepSites = [...md.matchAll(/`([^`\n]*--grep[^`\n]*)`/g)].map((m) => m[1]);
  assert.equal(grepSites.length, countIn(md, '--grep'), 'every --grep sits inside one inline code span');
  for (const site of grepSites) {
    assert.ok(!site.includes('--fixed-strings'), `no detection site uses --fixed-strings, got: ${site}`);
    for (const arg of site.match(/--grep='[^']*'/g) || []) {
      assert.ok(/^--grep='\^Speccode-Sub: [^`'$]+\$'$/.test(arg), `every detection site is the anchored form, got: ${arg}`);
    }
  }
  // final review: polarity, the confirm/decline mapping of the empty-set question, and the cross-reference
  // of the feature-step rule (each survived every earlier pin)
  for (const kept of [
    '用户确认 → 「合入」只合入 `<feature 分支>`,再按「测试约定」执行;否则退出。',
    '清单「子变更状态表」里同时满足的行',
    "--grep='^Speccode-Sub: <分支>$' --format=%h` 为空——",
    '没有未合并文件 → 同下(改选第 3 项);',
    // the octopus follow-up: both merge sites probe the config before their refusal branches, and the named
    // strategy is the first thing that runs (a rebuild would be refused again)
    '两处合并(feature 分支与每个子变更分支)发起前都先查 `git -C <测试 worktree> config --get pull.twohead`:',
    '直接以点名策略的形式发起第一次合并:`git -C <测试 worktree> merge -s ort --no-ff --no-edit <分支>`(只对这一条命令生效,MUST NOT 改用户的配置;MUST NOT 先裸合并再重跑——重跑发生在被拒合并的损害之后);',
    '配置不是 `octopus` → 照下文原样执行。两种形态的合并退出非零都按下文各分支处理(有未合并文件 = 冲突;没有 = 非冲突的合并失败)。',
    
    
    
  ]) assert.ok(md.includes(kept), `testing must say: ${kept}`);
  // order of individually pinned steps (includes-pins are order-blind): the discard prompt precedes the
  // reset it warns about; cleanup runs remove → branch -D → ask remote → prune
  const section = (heading) => md.slice(md.indexOf(heading)).split('\n## ')[0];
  const rebuild = section('## 重建');
  const prompt = rebuild.indexOf('`git -C <测试 worktree> status --porcelain` 非空 → 提示这些改动将被丢弃');
  assert.ok(prompt !== -1 && prompt < rebuild.indexOf('`git -C <测试 worktree> reset --hard <trunk tip>`'), 'the discard prompt precedes reset --hard');
  const clean = section('## 清理');
  const order = ['worktree remove --force <测试 worktree>', 'branch -D <测试分支>', '询问是否删远端分支', 'worktree prune'].map((x) => clean.indexOf(x));
  assert.ok(order.every((i) => i !== -1) && order.every((v, k) => k === 0 || v > order[k - 1]), 'cleanup runs remove → branch -D → ask remote → prune in that order');
  // the write-back checks for dirt before it edits the checklist
  const writeBack = section('## 状态回写');
  const dirt = writeBack.indexOf('status --porcelain -- speccode/features/<父 slug>` 非空');
  assert.ok(dirt !== -1 && dirt < writeBack.indexOf('行翻成 `testing`'), 'the dirty check precedes the checklist edit');
  // every worktree add/remove is anchored at the main repo root (three adds: the feature-rebuild
  // hint in 前置 5 and the two test-worktree forms)
  assert.equal(countIn(md, 'git -C <主仓根> worktree add'), 3, 'the rebuild hint and both test-worktree additions are anchored');
  assert.equal(countIn(md, 'git -C <主仓根> worktree remove'), 1, 'the worktree removal is anchored');
  assert.ok(!md.includes('`git worktree add') && !md.includes('`git worktree remove'), 'no un-anchored worktree add/remove');
});

test('testing asks the test sources once, records them in the checklist, flips rows to testing, and never polls CI', () => {
  const md = testingSkill();
  for (const kept of [
    '「待填写」', '--ask', '本地运行 / 推送后 CI / 人工测试',
    // the detection table, row by row (marker → command, in order)
    // the detection table, row by row IN ORDER (first match wins: `npm test` must precede the node --test row)
    '| `package.json` 且 `scripts.test` 存在 | `npm test` |\n| `package.json` 且存在 `tests/*.test.mjs` | `node --test ./tests/*.test.mjs` |\n| `Cargo.toml` | `cargo test` |\n| `go.mod` | `go test ./...` |\n| `pyproject.toml` / `pytest.ini` / `setup.cfg` | `pytest` |\n| `pom.xml` | `mvn test` |\n| `build.gradle` / `build.gradle.kts` | `./gradlew test` |',
    'docs(speccode): checklist <父 slug> - test conventions',
    'docs(speccode): checklist <父 slug> - testing <子 slug 列表>',
    '翻成 `testing`',
    '-- speccode/features/<父 slug>/feature.md',
    '即使本轮重建过也先按普通快进规则检查', '不轮询', 'MUST NOT 推送测试分支',
    'speccode run-hook --cwd . --event onTestMerged', 'speccode run-hook --cwd . --event onTested',
    '"source":"local","result":"pass"',
    'MUST NOT 写进清单', 'MUST NOT 被其他命令自动衔接执行',
    '绝不在子变更 worktree 内改清单',
    // both sentences that keep test results out of the checklist, pinned whole (a twin sentence must
    // not satisfy the pin for a flipped one)
    '结果只报告,MUST NOT 写进清单。', '测试结果 MUST NOT 写进清单;',
    // spec-level sentences pinned whole (Task 1 review)
    '展示失败摘要(输出的最后若干行),`result:"fail"`,停止',
    '请用户在 `<测试 worktree>` 里测试并回报结果',
    '打印查看方式(`gh run list --branch <测试分支>` / GitLab 流水线页),请用户回报结果',
    '"worktree_branches":["<分支1>","<分支2>"],"test_branch":"<测试分支>"',
    '"test_branch":"<测试分支>","source":"local","result":"pass"',
    '引导对每个子变更执行 `/speccode:finishing-worktree`',
    '回写失败 MUST NOT 回滚合并',
    // the remaining load-bearing clauses: sources, ordering, write-back discipline, defaults
    ';都不选 → 「只合并不测试」(第 2 项下直接结束)',
    'git -C <主仓根> fetch origin <default-branch>`(同上降级)取 `<trunk tip>`',
    '`source` ∈ `local` / `ci` / `manual`',
    'git -C <主仓根> push --force-with-lease=refs/heads/<测试分支>:<已确认 SHA> origin <已测 SHA>:refs/heads/<测试分支>',
    '对每个所选子变更,按清单行顺序:',
    '分支列不是 `—` 且分支存在(`git -C <主仓根> rev-parse --verify --quiet <分支>` 成功)',
    '`git -C <测试 worktree> clean -fd`(默认否)',
    '(已是 `testing` 的不动;',
    '全部合入后触发 onTestMerged 钩子(失败仅警告,不阻断)',
    '向用户呈现,默认第 1 项:',
    '在 `<写回位置>` 里把每个被合入子变更的行翻成 `testing`',
    '回写前 `git -C <写回位置> status --porcelain -- speccode/features/<父 slug>` 非空 → 报告并请用户先处理',
    '该提交 MUST NOT 写进清单的变更记录',
    
    '按清单行顺序列出,默认全部;用户可指定子集。',
    'MUST NOT 把它当事实来源',
    // the three menu items, whole
    '1. **合入并测试**:按「合入对象」合入所选子变更,再按「测试约定」执行测试来源。',
    '2. **只重跑测试**:不合并;测试 worktree 不存在 → 报错并提示改选第 1 或第 3 项。',
    '3. **重建后合入并测试**:先按「重建」把测试分支重置到 trunk 最新,再同第 1 项。',
    // the conventions: asked once (first run or --ask), multi-select, confirmed command, first match wins, ask when nothing matches
    '清单「约定」段的「测试来源」与「测试命令」,任一条的值含「待填写」,或带 `--ask` → 询问,否则直接使用:',
    '- **测试来源**:多选,至少一项——本地运行 / 推送后 CI / 人工测试;都不选 → 「只合并不测试」(第 2 项下直接结束)。',
    '- **测试命令**:在 `<测试 worktree>` 根按标记文件探测(先命中先用),请用户确认或改写;均无匹配 → 询问用户:',
    '询问后把两条写回 `<写回位置>` 的清单(同一回写纪律;提交 `docs(speccode): checklist <父 slug> - test conventions`)',
    // write-back: anchored, path-limited
    'git -C <写回位置> commit -m "docs(speccode): checklist <父 slug> - testing <子 slug 列表>" -- speccode/features/<父 slug>/feature.md',
    // results: the pass report, per-source onTested, the enumerations
    '全部通过 → 报告「测试通过」并列出被合入的子变更,引导对每个子变更执行 `/speccode:finishing-worktree`。',
    '按记录的来源逐项执行;每项出结果时触发 onTested 钩子(失败仅警告,不阻断),`source` ∈ `local` / `ci` / `manual`,`result` ∈ `pass` / `fail`:',
    // Task 3 review: absent convention lines, none-selected sources, no-op write-back, CI retry, fixed order, option 2
    '(两条缺失不报错,留给「测试约定」处理)',
    '「测试来源」与「测试命令」两条在「约定」段里缺失(模板加占位之前建立的清单,如旧式 feature)→ 视同占位,走下面的询问,写回时在「约定」段末尾补上这两条。',
    '来源一个都不选时不询问测试命令、不写回清单(占位保留,下次仍询问)。',
    '本轮没有行被翻转(被合入的行都已是 `testing`)→ 跳过本节余下步骤。',
    '有行被翻转才提交(无变化的路径限定提交会以 nothing to commit 退出非零,那不是回写失败)',
    '只有明确非快进且用户单独授权覆盖该确切 SHA 才允许重推一次', '状态变化或实际推送被拒即停止',
    '执行顺序固定为下面三条的顺序(本地运行 → 推送后 CI → 人工测试)',
    '第 2 项没有本轮合入:「被合入的子变更」取测试分支上已包含的子变更分支——清单「子变更状态表」分支列里的分支中,`git -C <测试 worktree> branch --merged <测试分支>` 列出的那些(该列表还含 `<测试分支>` 自身与 `<default-branch>`、`<feature 分支>` 等恰好是祖先的无关分支,一律不算),并说明它们在本轮未重新合入;有新提交的子变更分支不在列表里,那些提交不在被测内容里。',
    // final review minors: the remaining prose clauses
    '比较路径前对 `<测试 worktree>` 取 realpath', '写回失败 → 报告并继续(本次按用户的回答执行)', '推送失败 → 报告,`result:"fail"`,停止',
    '(只读,从 feature 分支上读)', '`<父 slug>` = `<feature 分支>` 的 slug 段', '`--ask`:与任一项组合,进入「测试约定」时重新询问。',
    '任一项失败或用户中止 → 报告「测试未通过」并停止(清单行保持 `testing`;', '(检查先于改文件)', '复用的测试分支里还留着先合入的那个子变更的原始提交,不重建会在合入 feature 分支这一步再次冲突', '落地后改选第 3 项(重建)再重跑本命令',
    '只合入了 `<feature 分支>` 的路径(在飞为空)没有子变更可列:通过 → 清单里还有 `planned` 行 → 引导下一个子变更经 `/speccode:creating-worktree` 开始,没有 → 引导 `/speccode:finishing-feature`;未通过 → 引导经 `/speccode:creating-worktree` 开修复子变更(feature 分支不做实现)。',
    '两条与清单里已有的完全相同 → 不提交,直接继续',
  ]) assert.ok(md.includes(kept), `testing must say: ${kept}`);
  // both hook lines are real JSON with exactly the fields the spec requires (command + the event context)
  const hookLines = md.split('\n').filter((l) => /speccode run-hook --cwd \. --event on(TestMerged|Tested)/.test(l));
  assert.equal(hookLines.length, 2, 'exactly two hook invocations');
  const payloads = hookLines.map((l) => JSON.parse(l.match(/^echo '(.*)' \| speccode run-hook/)[1]));
  assert.deepEqual(payloads.map((p) => Object.keys(p)), [
    ['command', 'feature_branch', 'worktree_branches', 'test_branch'],
    ['command', 'feature_branch', 'test_branch', 'source', 'result'],
  ], 'onTestMerged carries command/feature_branch/worktree_branches/test_branch; onTested carries command/feature_branch/test_branch/source/result');
  assert.deepEqual(payloads.map((p) => p.command), ['testing', 'testing']);
  assert.ok(!/追加到清单/.test(md), 'test results are never appended to the checklist');
  // the menu is exactly three items, each named once; cleanup is a flag, not a menu item
  for (const item of ['**合入并测试**', '**只重跑测试**', '**重建后合入并测试**']) {
    assert.equal(countIn(md, item), 1, `menu item named exactly once: ${item}`);
  }
  // the menu section lists exactly three numbered items, bold or not (cleanup must not sneak in as a fourth)
  const at = md.indexOf('## 菜单');
  assert.ok(at !== -1, 'the menu section exists');
  const menu = md.slice(at).split('\n## ')[0];
  assert.equal(menu.split('\n').filter((l) => /^\d+\. /.test(l)).length, 3, 'the menu has exactly three items');
  assert.ok(md.includes('`--clean`:跳过菜单与前置第 2、4、5 步,只执行「清理」后结束'), 'cleanup is reached through --clean only and skips the checklist pre-steps');
  assert.ok(!/每 30s|query-pr/.test(proseOf(md)), 'testing never polls (the anchor may name query-pr as unavailable)');
});

test('testing keeps the shell out of the test worktree, anchors every path, and reads the checklist from the feature branch', () => {
  const md = testingSkill();
  const body = md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');   // frontmatter + anchor dropped
  for (const kept of [
    '(cd <测试 worktree> && <测试命令>)',
    'MUST NOT 把 shell 的 cwd 切进测试 worktree',
    '其他 speccode 命令 MUST NOT 在测试 worktree 里运行',
    'git -C <主仓根> show <feature 分支>:speccode/features/<父 slug>/feature.md',
    '分支名等于 `<feature 分支>` 的那一行 → `<写回位置>` = 该 worktree 的路径',
    '`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`',
    'speccode default-branch --cwd .', 'speccode read-config --cwd .',
    'MUST NOT 自动删除',
    // the repo-root definition is the engine's (git-common-dir), so it is right from a linked worktree too
    '`$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`',
  ]) assert.ok(body.includes(kept), `testing must say: ${kept}`);
  // the test branch name is never fed to parse-branch (not a numbered name; parse-branch rejects it)
  assert.ok(!/parse-branch/.test(proseOf(md)), 'testing never depends on parse-branch for the test branch (the anchor may name it as unavailable)');
  // every cd in the skill sits inside a subshell — a bare cd would leave the shell in another checkout
  for (const m of body.matchAll(/`(\(?cd [^`\n]*)`/g)) assert.ok(m[1].startsWith('(cd '), `bare cd: ${m[1]}`);
  // testing writes no state and no memory
  assert.ok(!/write-state|write-memory|delete-state|purge-memory|rename-memory/.test(body), 'testing writes no state and no memory');
});

test('the checklist template pre-seeds the test conventions and the finishing route offers testing as an optional step', async () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const tpl = readFileSync(join(skillsDir, 'creating-feature', 'feature-template.md'), 'utf8');
  for (const kept of ['- **测试来源**:(待填写', '- **测试命令**:(待填写']) assert.ok(tpl.includes(kept), `template must pre-seed: ${kept}`);
  assert.equal(tpl.split('\n').filter((l) => l.startsWith('## ')).length, 5, 'the template keeps its five sections (the test conventions live inside 约定)');
  for (const [name, pin] of [
    ['executing-plans', '`/speccode:archiving` →(`/speccode:testing`,可选——需用户在场,auto 模式 MUST NOT 自动衔接执行 `/speccode:testing`)→ `/speccode:finishing-worktree`'],
    ['subagent-driven-development', '`/speccode:archiving` →(`/speccode:testing`,可选——需用户在场,auto 模式 MUST NOT 自动衔接执行 `/speccode:testing`)→ `/speccode:finishing-worktree`'],
    ['subagent-driven-development', '再(可选:/speccode:testing,需用户在场,MUST NOT 自动衔接执行 `/speccode:testing`)→ /speccode:finishing-worktree'],
  ]) {
    const md = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    assert.ok(md.includes(pin), `${name} must route through the optional testing step: ${pin}`);
    assert.ok(md.includes('MUST NOT 自动衔接执行 `/speccode:testing`'), `${name}: testing is never auto-chained`);
  }
  const fw = readFileSync(join(skillsDir, 'finishing-worktree', 'SKILL.md'), 'utf8');
  assert.ok(fw.includes('(探测表见 `/speccode:testing`)——表在该命令「测试约定」节的「测试命令」条下,只读引用、MUST NOT 为此执行 testing') && !fw.includes('既有探测表'), 'finishing-worktree points at the testing detection table (read-only reference)');
  const init = readFileSync(join(skillsDir, 'init', 'SKILL.md'), 'utf8');
  const { HOOK_EVENTS } = await import('../lib/hooks.mjs');
  const initList = init.match(/事件名固定 (\d+) 个:([^。]+)。/);
  assert.ok(initList, 'init enumerates the hook events');
  assert.equal(Number(initList[1]), HOOK_EVENTS.length, 'init states the engine event count');
  assert.deepEqual(initList[2].split(' / '), HOOK_EVENTS, 'init lists exactly the engine events, in engine order');
  // AGENTS.md: the count AND the cross-file invariants of the test-branch loop (test-worktree exclusion by path, naming, the loop itself)
  const agents = readFileSync(join(__dirname, '..', 'AGENTS.md'), 'utf8');
  assert.ok(agents.includes('23 个 slash 命令') && !agents.includes('22 个 slash 命令'), 'AGENTS.md counts 23 commands');
  for (const kept of ['**测试分支循环(`testing`,可选)**', '`<worktree_dir>/test/` 下的测试 worktree 除外', '- **无注册表,全部派生**', 'MUST NOT squash,反复 squash 会 add/add 冲突', '清单行合入即翻 `testing`、落地才翻 `done`']) {
    assert.ok(agents.includes(kept), `AGENTS.md must say: ${kept}`);
  }
  const changelog = readFileSync(join(__dirname, '..', 'CHANGELOG.md'), 'utf8').split('## [0.8.0]')[0];
  assert.ok(changelog.includes('/speccode:testing') && changelog.includes('onTestMerged'), 'CHANGELOG announces testing and its events in the sections newer than 0.8.0');
});

test('the test-branch loop in a real repo: real merges keep history, a re-merge after a fix is clean, a conflict aborts cleanly, rebuild and clean', (t) => {
  const r = testingRepo(t);
  const { repo, trunk, wtDir, feature, cart, pay, cartWt, featureWt } = r;
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
  const testBranch = `test/${trunk}`;
  const testWt = join(wtDir, 'test');
  // the test worktree is created with the anchored form, on top of trunk, never registered in state
  sh(repo, 'worktree', 'add', testWt, '-b', testBranch, trunk);
  assert.equal(sh(testWt, 'rev-parse', '--abbrev-ref', 'HEAD'), testBranch);
  // the feature branch is real-merged FIRST (so sub-changes landed after a sub-change's cut point are
  // in the tested tree), then the sub-changes: original commits kept, one merge commit each
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', feature).status, 0);
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', cart).status, 0);
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', pay).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '6');   // checklist + add a.txt + add b.txt + 3 merges
  assert.equal(sh(testWt, 'rev-list', '--merges', '--count', `${trunk}..${testBranch}`), '3');
  assert.deepEqual(sh(testWt, 'log', '--no-merges', '--format=%s', `${trunk}..${testBranch}`).split('\n').sort(),   // git log, not rev-list: rev-list prints a `commit <sha>` header per entry
    ['add a.txt', 'add b.txt', `docs(speccode): feature ${r.slug} - checklist`].sort(), 'the three original commits ride along');
  // re-merging an unmoved feature branch is a no-op
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', feature).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '6');
  // a fix in the sub-change worktree that touches its own added line re-merges cleanly
  writeFileSync(join(cartWt, 'a.txt'), 'l1\nL2-fixed\nl3\n');
  sh(cartWt, 'commit', '-am', 'cart: fix own line');
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', cart).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '8');   // + the fix and its merge commit
  assert.equal(readFileSync(join(testWt, 'a.txt'), 'utf8'), 'l1\nL2-fixed\nl3\n');
  // control: the same second round done with squash conflicts on the file the sub-change itself added
  const squashWt = join(wtDir, 'squash-control');
  sh(repo, 'worktree', 'add', squashWt, '-b', 'test/control', trunk);
  run(squashWt, 'merge', '--squash', `${cart}~1`);
  sh(squashWt, 'commit', '-m', 'squash round 1');
  assert.notEqual(run(squashWt, 'merge', '--squash', cart).status, 0, 'a second squash merge of the same sub-change conflicts');
  assert.match(sh(squashWt, 'diff', '--name-only', '--diff-filter=U'), /a\.txt/);
  run(squashWt, 'reset', '--hard');
  assert.equal(sh(squashWt, 'status', '--porcelain'), '', 'reset --hard cleans up a conflicted squash (merge --abort needs MERGE_HEAD)');
  sh(repo, 'worktree', 'remove', '--force', squashWt);
  sh(repo, 'branch', '-D', 'test/control');
  // a conflicting sibling sub-change: the merge is aborted and the test branch is untouched
  const gift = 'worktree/a1b2c3d4-gift';
  sh(repo, 'worktree', 'add', join(wtDir, gift), '-b', gift, feature);
  const giftWt = join(wtDir, gift);
  writeFileSync(join(giftWt, 'a.txt'), 'totally different\n');
  sh(giftWt, 'add', 'a.txt');
  sh(giftWt, 'commit', '-m', 'gift: conflicting a');
  const tipBefore = sh(testWt, 'rev-parse', 'HEAD');
  assert.notEqual(run(testWt, 'merge', '--no-ff', '--no-edit', gift).status, 0);
  assert.equal(sh(testWt, 'diff', '--name-only', '--diff-filter=U'), 'a.txt');
  assert.equal(run(testWt, 'merge', '--abort').status, 0);
  assert.equal(sh(testWt, 'status', '--porcelain'), '');
  assert.equal(sh(testWt, 'rev-parse', 'HEAD'), tipBefore);
  // a merge refused for a NON-conflict reason (a dirty tracked file the merge would touch): no unmerged
  // paths and no MERGE_HEAD — the command must not treat this as a conflict (no merge --abort)
  writeFileSync(join(testWt, 'a.txt'), 'dirty in the test worktree\n');
  const refused = run(testWt, 'merge', '--no-ff', '--no-edit', gift);
  assert.notEqual(refused.status, 0, 'git refuses a merge that would overwrite a dirty tracked file');
  assert.equal(sh(testWt, 'diff', '--name-only', '--diff-filter=U'), '', 'nothing is unmerged: not a conflict');
  assert.notEqual(run(testWt, 'rev-parse', '--verify', '--quiet', 'MERGE_HEAD').status, 0, 'no merge is in progress');
  assert.equal(run(testWt, 'reset', '--hard').status, 0);
  assert.equal(sh(testWt, 'status', '--porcelain'), '');
  // once cart is landed on the feature branch by squash, the feature branch merges cleanly into the test branch
  sh(featureWt, 'merge', '--squash', cart);
  sh(featureWt, 'commit', '-m', `feat: add cart (${cart})\n\nSub-change of ${feature}, squashed from ${cart}.\n\nSpeccode-Sub: ${cart}`);
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', feature).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '10');   // + the squash landing and its merge commit
  // S2: a sibling that conflicts with an IN-FLIGHT sub-change (pay) lands on the feature branch; on the reused
  // test branch (which still holds pay's original commit) the FEATURE-branch merge now conflicts — the advice
  // for this step is a rebuild (option 3), never "land a sub-change"
  const giftB = 'worktree/a1b2c3d4-gift-b';
  sh(repo, 'worktree', 'add', join(wtDir, giftB), '-b', giftB, feature);
  const giftBWt = join(wtDir, giftB);
  writeFileSync(join(giftBWt, 'b.txt'), 'gift b\n');
  sh(giftBWt, 'add', 'b.txt');
  sh(giftBWt, 'commit', '-m', 'gift-b: conflicting b');
  // it lands cleanly (the feature branch has no pay yet)
  sh(featureWt, 'merge', '--squash', giftB);
  sh(featureWt, 'commit', '-m', `feat: gift b (${giftB})\n\nSub-change of ${feature}, squashed from ${giftB}.\n\nSpeccode-Sub: ${giftB}`);
  const beforeStale = sh(testWt, 'rev-parse', 'HEAD');
  const stale = run(testWt, 'merge', '--no-ff', '--no-edit', feature);
  assert.notEqual(stale.status, 0, 'the feature-branch merge conflicts on the reused test branch (pay original vs the landed gift-b)');
  assert.equal(sh(testWt, 'diff', '--name-only', '--diff-filter=U'), 'b.txt');
  assert.equal(run(testWt, 'merge', '--abort').status, 0);
  assert.equal(sh(testWt, 'rev-parse', 'HEAD'), beforeStale);
  // rebuild: the test branch is reset to trunk and the feature branch + sub-changes merge cleanly again
  const trunkTip = sh(repo, 'rev-parse', trunk);
  assert.equal(run(testWt, 'reset', '--hard', trunk).status, 0);
  assert.equal(sh(testWt, 'rev-parse', 'HEAD'), trunkTip);
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', feature).status, 0);   // the rebuilt branch takes the feature branch cleanly (S2 is over)
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', cart).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '7');   // feature (checklist + 2 squash landings) + cart (add, fix) + 2 merge commits
  // now the in-flight pay conflicts with the LANDED gift-b: the legitimate "in-flight vs landed" conflict — abort, land pay first
  assert.notEqual(run(testWt, 'merge', '--no-ff', '--no-edit', pay).status, 0);
  assert.equal(sh(testWt, 'diff', '--name-only', '--diff-filter=U'), 'b.txt');
  assert.equal(run(testWt, 'merge', '--abort').status, 0);
  // the test worktree is recognised by path alone (no registry): reset's in-flight check and status's overview skip it
  const stray = join(wtDir, 'stray');
  sh(repo, 'worktree', 'add', stray, '-b', 'feature/stray', trunk);
  const listedNow = sh(repo, 'worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9));
  const testPath0 = realpathSync(join(wtDir, 'test'));
  const inFlight = listedNow.filter((w) => realpathSync(w).startsWith(realpathSync(wtDir) + sep) && realpathSync(w) !== testPath0 && !realpathSync(w).startsWith(testPath0 + sep));
  const flight = inFlight.map((w) => realpathSync(w));
  assert.ok(flight.includes(realpathSync(stray)) && flight.includes(realpathSync(featureWt)), 'the feature worktree and the stray one count as in flight');
  const testPath = realpathSync(join(wtDir, 'test'));
  assert.ok(!flight.some((w) => w === testPath || w.startsWith(testPath + sep)), 'the test worktree is excluded by path');
  assert.ok(flight.every((w) => w.startsWith(realpathSync(wtDir) + sep)), 'everything counted lies under worktree_dir');
  // clean: the worktree and the branch are gone
  sh(repo, 'worktree', 'remove', '--force', stray);
  sh(repo, 'branch', '-D', 'feature/stray');
  sh(repo, 'worktree', 'remove', '--force', testWt);
  sh(repo, 'branch', '-D', testBranch);
  sh(repo, 'worktree', 'prune');
  assert.equal(sh(repo, 'worktree', 'list', '--porcelain').includes(join('.speccode', 'worktrees', 'test')), false, 'the test worktree is gone');
  assert.notEqual(run(repo, 'rev-parse', '--verify', '--quiet', testBranch).status, 0, 'the test branch is gone');
  for (const w of [cartWt, r.payWt, giftWt, giftBWt, featureWt]) sh(repo, 'worktree', 'remove', '--force', w);
  for (const b of [cart, pay, gift, giftB, feature]) sh(repo, 'branch', '-D', b);
});

// ---- checklist-status: change records, confirmation gates and the location-aware status (guards + rehearsals) ----

function statusSkill() {
  return readFileSync(join(__dirname, '..', 'skills', 'status', 'SKILL.md'), 'utf8');
}

// the checklist as the commands read it: status-table rows + the entries of the 变更记录 section, each
// attributed by the bracket tag right after its checkbox (no tag = feature level)
function parseChecklist(md) {
  const section = (name) => { const i = md.indexOf(`\n## ${name}`); return i === -1 ? '' : md.slice(i + 1).split('\n## ')[0]; };
  const rows = section('子变更状态表').split('\n')
    .filter((l) => l.startsWith('| ') && !l.startsWith('| 子变更 |') && !l.startsWith('|---'))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).filter((cells) => cells.length === 5)
    .map(([slug, branch, depends, state, note]) => ({ slug, branch, depends, state, note }));
  const entries = section('变更记录').split('\n')
    .map((l) => l.match(/^ ?- \[([ x])\] (?:\(([a-z0-9-]+)\) )?(.*)$/)).filter(Boolean)
    .map((m) => ({ state: m[1] === 'x' ? 'confirmed' : 'pending', tag: m[2] ?? null, text: m[3] }));
  return { rows, pending: entries.filter((e) => e.state === 'pending'), confirmed: entries.filter((e) => e.state === 'confirmed') };
}

// the two gates the skills prescribe (finishing-worktree「确认门禁」 / finishing-feature「待确认门禁」),
// on a checklist read from the feature branch
const landingGate = (md, subSlug) => {
  if (md === null) return 'SKIP: no checklist';
  const { pending } = parseChecklist(md);
  const mine = pending.filter((e) => e.tag === subSlug);
  if (mine.length) return `BLOCK: ${mine.length} pending for ${subSlug}`;
  const featureLevel = pending.filter((e) => e.tag === null).length;
  return `PASS${featureLevel ? ` (feature 级待确认 ${featureLevel} 条)` : ''}`;
};
const featureGate = (md) => {
  if (md === null) return 'SKIP: no checklist';
  const { pending } = parseChecklist(md);
  return pending.length ? `BLOCK: ${pending.length} pending` : 'PASS';
};

test('status is a read-only, location-aware report derived from git and the checklists', () => {
  const md = statusSkill();
  const body = md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');   // frontmatter + anchor dropped
  for (const kept of [
    'MUST NOT 调用任何写 verb,MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD',
    '`git -C <主仓根> show <分支>:speccode/features/<slug>/feature.md`,MUST NOT 读工作区里的副本',
    '归属 = 紧跟复选框的括号标签 `(<子 slug>)`', 'MUST NOT 用正文里的子变更名推断归属',
    "git -C <主仓根> for-each-ref refs/heads --format='%(refname:short)'",
    'git -C <主仓根> cat-file -e <分支>:speccode/features/<slug>/feature.md',
    '已归档的 feature 因分支上不再有清单而不在列,MUST NOT 列出',
    "git -C <主仓根> log <feature 分支> --grep='^Speccode-Sub: <分支>$' --format=%h", 'MUST NOT 用 `--fixed-strings`',
    '与 finishing-feature 门禁同一套判定,本命令只报告、不阻止',
    '**位置判定**(按清单推导)',
    '清单分支列含 `<当前分支>` → **子变更内**', '成功 → **feature 内**(编号 feature 与旧式集成分支同一规则;单子变更的 worktree 虽带着父清单的副本,已先被上一条判为子变更内)', '否则 → **总览**', 'MUST NOT 算作在飞 feature',
    '说明「这是测试 worktree,可丢弃」,按**总览**显示',
    '经 `/speccode:creating-worktree` 开工', '可选 `/speccode:testing`,再 `/speccode:finishing-worktree`',
    '先经 `/speccode:finishing-worktree --resume` 补齐', '发 PR 前全表必须清零(`finishing-feature`)',
    'git -C <主仓根> worktree list --porcelain', 'git -C <主仓根> branch --merged <测试分支>',
    '全部 `done` / `cancelled` 且无待确认 → `/speccode:finishing-feature`',
    '「当前没有在飞的 feature」', '「未登记的 worktree」',
    
    
    '待确认条目的归属只看括号标签',
    // what the report must contain (scenario THENs), not only the commands it runs
    '4. **在飞 feature**(总览与位置判定共用):', '(`<slug>` = 分支名 `/` 之后的部分;`test/<default-branch>` 不算)',
    '「变更记录」段里以 `- [ ]` 开头的行 = 待确认条目', '`- [x]` 开头的行 = 已确认(正文以「已驳回:」开头的为已驳回,同样算已确认)',
    '(`done` ⟺ 有 trailer;', '(编号 feature 只核对以 `worktree/<父编号>-` 开头的分支名,旧式集成分支限定 `origin/<default-branch>..<feature 分支>`',
    "反向检查的命令是 `git -C <主仓根> log <feature 分支> --format='%(trailers:key=Speccode-Sub,valueonly)'`",
    '变更文档是否已归档(当前 worktree 里 `speccode/archive/*-<子 slug>/` 存在)', ';清单行状态;是否已落地(第 5 步);', '带本子变更标签的待确认条目逐条列出',
    '2. **父清单**:状态表全部行;全部待确认条目(标注归属)', '从 feature 分支上读清单(`<父 slug>` = `<feature 分支>` 的 slug 段)',
    '已落地 → `/speccode:finishing-worktree --resume` 完成清理',
    '各状态的行数与行,`done` / 总行数', '**待确认条目**:全部,逐条标注归属(括号标签 / feature 级)',
    '清单行不是 `done` / `cancelled` 而没有 worktree 的 → 标「无 worktree」', '与清单分支列的交集 = 已包含的子变更',
    '分支名、`done` / 总行数、待确认数、检出情况(', '其下缩进列出属于它的子变更 worktree', '然后一行测试分支(存在与否',
    
    'lite 模式(无引擎)下本命令照常运行,输出与完整模式相同——派生报告是纯 git 与清单', '多于一个 → 全部列出并请用户选',
    '6. **下一步**(按顺序取第一条命中的):有待确认条目 → 先确认或驳回;有 `planned` 行 → 下一个子变更经 `/speccode:creating-worktree`;', '(按顺序取第一条命中的)', '分支列有分支名而 `git -C <主仓根> rev-parse --verify --quiet <分支>` 失败 = 已被丢弃:要放弃就按清单「约定」改行 `cancelled` 并写带标签的记录条目,要继续就经 `/speccode:creating-worktree` 重开',
    '失败 → 「无」;存在 → ', '(有待确认条目先确认或驳回)', '已归档未落地(非 `testing` 行)→ 可选 `/speccode:testing`',
    '里路径在 `<worktree_dir>` 下、却不属于任何在飞 feature 的 worktree → 单独一行「未登记的 worktree」提示。', ',其 `/` 之后的部分记作 `<当前 slug>`',
    '(旧式集成分支把 `<feature 分支>` 换成 `origin/<default-branch>..<feature 分支>`,没有远端引用时 `<default-branch>..<feature 分支>`)', '(三处共用;清单不存在 → 相应段落标「无清单」;', '`origin/<default-branch>` 不存在时改用本地 `<default-branch>`,两者都没有则一致性一项标「无法核对范围」(只读命令不 fetch)',
    '- 只读:MUST NOT 调用任何写 verb,MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。',
    '只读,无副作用:',
    // Task 3 review: exclusions, the lite declaration, the read-only reverse check, one-sentence disambiguations,
    // grouping by the checklist's branch column, labels, next steps — each pin kills a mutant that survived before
    '`<worktree_dir>/test/` 的测试 worktree 与在飞 feature 自己的 worktree 不算未登记', '(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径,比较前两边取 realpath)', 
    '派生报告末尾一行 config 摘要:`trunk / pr_tool`(lite 也打印)', '`--merged` 只列 tip 已在测试分支里的分支——合入后又有新提交的子变更分支不在列表里',
    '`<父编号>` = `<父 slug>` 开头的 8 位十六进制', '分支列 `—` 的行标「尚未开工」', '(两者都没有 → 标「无变更文档」)', '某段缺失 → 该段按空处理并提示「清单缺该段」',
    '不含表头与分隔行', '(`testing` 行且分支仍在 → 测试通过后 `/speccode:finishing-worktree`,或重跑 `/speccode:testing`;', '分支列为 `—` 的行视为无 trailer',
    
    '(分支名在该 feature 清单分支列里的)', '里分支名等于清单分支列的那些,各自路径', '`git -C <主仓根> branch --merged <测试分支>` 与各在飞 feature 清单分支列的交集',
    '存在则列出它已包含的在飞子变更分支', '没有 → 「未检出」', '`<default-branch>` 按锚点段降级;`<worktree_dir>` 直接读 config', ',没有标签 = feature 级——',
    '`<子 slug>`(编号路径 = `<父编号>-<子标题>`,旧式 = `<当前 slug>`)', '每个 `done` 行是否有 trailer', '每个在飞 feature(第 4 步)一行', '5. **落地判定**:',
    '(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<slug>`;`<父编号>` = `<父 slug>` 开头的 8 位十六进制)', '有未落地行 → 推进其文档链、`/speccode:testing`、`/speccode:finishing-worktree`(',
    '`testing` → 测试分支里,通过后 `/speccode:finishing-worktree`;',
    // final review B (status guard): landing determination, discovery, reverse-check row state, test-branch name, legacy label, next steps, polarity, data source
    '非空 = 该行分支已落地', 'cat-file -e <分支>:speccode/features/<slug>/feature.md` 成功的(', '本 feature 的 trailer 是否都有对应的 `done` 行',
    '<测试分支>` = `test/<default-branch>`;', '旧式集成分支检出在主仓 → 「主仓」', '`in_progress` 且变更文档未归档 → 继续文档链', '没有在飞的 feature → 打印「当前没有在飞的 feature」', '数据全部来自 git 与清单文档',
  ]) assert.ok(body.includes(kept), `status must say: ${kept}`);
  // read-only: (a) the only blockquote is the 10-line anchor, so stripping `>` lines strips exactly the anchor;
  // (b) an ALLOW-LIST of the verbs status invokes — a deny-list by name needs the `speccode ` prefix and lets
  //     the previous text's own phrase ("经一次纠正性 write-state 修复") and write-config through
  assert.equal((md.match(/^>.*\n/gm) || []).length, 9, 'the only blockquote is the anchor');
  const invoked = [...new Set([...body.matchAll(/speccode ([a-z-]+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(invoked, ['default-branch', 'read-config'], 'status invokes only read verbs');
  assert.ok(!/write-state|write-memory|write-config|backup-config|delete-state|rename-memory/.test(body), 'no write verb is named at all');
  assert.ok(!/pending_operation/.test(body), 'status no longer renders pending_operation');
  assert.ok(!/feature-progress/.test(body), 'status derives progress from the checklist, not from feature-progress');
  assert.ok(!/--squash/.test(md), 'status never squashes');
  // every --grep site is the anchored form inside one code span
  const grepSites = [...md.matchAll(/`([^`\n]*--grep[^`\n]*)`/g)].map((m) => m[1]);
  assert.equal(grepSites.length, countIn(md, '--grep'), 'every --grep sits inside one code span');
  assert.equal(countIn(md, '--grep'), 1, 'exactly one --grep site');
  const grepArgs = grepSites.flatMap((site) => site.match(/--grep='[^']*'/g) || []);
  assert.equal(grepArgs.length, countIn(md, '--grep'), 'every --grep takes a quoted pattern');
  for (const arg of grepArgs) {
    assert.ok(/^--grep='\^Speccode-Sub: [^`'$]+\$'$/.test(arg), `anchored form, got: ${arg}`);
  }
  // the three locations come in a fixed order and the transitional block sits after all of them
  const at = (heading) => { const i = md.indexOf(heading); assert.ok(i !== -1, `section present: ${heading}`); return i; };
  const order = ['## 前置', '## 子变更内', '## feature 内', '## 总览', '## 护栏'].map(at);
  assert.ok(order.every((v, k) => k === 0 || v > order[k - 1]), 'sections run 前置 → 子变更内 → feature 内 → 总览 → 护栏');
  assert.ok(!md.includes('## 过渡期块') && !md.includes('过渡期'), 'the transitional block is gone');
  // 前置 steps run in a fixed order
  const pre = md.slice(at('## 前置'), at('## 子变更内'));
  const po = ['0. **lite 门**', '1. `speccode read-config', '2. 取主仓根与分支', '3. **清单解析**', '4. **在飞 feature**', '5. **落地判定**', '6. **位置判定**'].map((x) => pre.indexOf(x));
  assert.ok(po.every((i) => i !== -1) && po.every((v, k) => k === 0 || v > po[k - 1]), '前置 runs lite 门 → read-config → roots → parse → in-flight → landed → position');
  // the branch column is consulted before the checklist path: a single sub-change carries the parent's title and holds a
  // copy of the parent checklist at its own slug path
  const colIdx = md.indexOf('清单分支列含 `<当前分支>` → **子变更内**'), ownIdx = md.indexOf('成功 → **feature 内**');
  assert.ok(colIdx !== -1 && ownIdx !== -1 && colIdx < ownIdx, 'position consults the branch column before the checklist path');
  // the feature 内 report items run in a fixed order
  const fin = md.slice(at('## feature 内'), at('## 总览'));
  const fo = ['1. **进度**', '2. **一致性**', '3. **待确认条目**', '4. **在飞的子变更 worktree**', '5. **测试分支**', '6. **下一步**'].map((x) => fin.indexOf(x));
  assert.ok(fo.every((i) => i !== -1) && fo.every((v, k) => k === 0 || v > fo[k - 1]), 'feature 内 runs 进度 → 一致性 → 待确认 → worktree → 测试分支 → 下一步');
});

test('the confirmation gates read the checklist on the feature branch and block on pending entries', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const fw = readFileSync(join(skillsDir, 'finishing-worktree', 'SKILL.md'), 'utf8');
  const gate = fw.indexOf('## 确认门禁(落地前)');
  assert.ok(gate !== -1, 'finishing-worktree has a confirmation gate section');
  assert.ok(fw.indexOf('## 推导进度') < gate && gate < fw.indexOf('## 变更文档检查'), 'the gate runs after progress is derived and before any landing step');
  assert.equal(countIn(fw, '## 确认门禁'), 1, 'exactly one confirmation gate section');
  for (const kept of [
    '`git -C <主仓根> show <目标分支>:speccode/features/<父 slug>/feature.md`',
    '归属 = 紧跟复选框的括号标签 `(<子 slug>)`', 'MUST NOT 用正文里的子变更名推断',
    '带本子变更标签的条目非空 → 阻止,逐条列出',
    '提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」并退出,MUST NOT 自动改清单,MUST NOT 进入任何合并路径',
    '无标签的待确认条目不拦落地,只在报告里提示「feature 级待确认 N 条,发 PR 前须清零」', '括号里不是本子变更 slug 的条目(其他子变更的标签或无法归属)同样不拦落地,另计「其他子变更待确认 M 条」', '每次运行重新读取(无状态)',
    // final review B (landing-era clauses restated by the deltas)
    '该提交 MUST NOT 写进清单的变更记录。', '→ 用户逐字输入 `discard` → 「清理」', '失败 → 展示摘要并停止,不进入落地。', '用户确认才继续,警告不硬阻断', '失败 → 停止,保留现场',
    '回写已做,清理未做 | 复测 → 清理 → 收尾 |', 'MUST NOT 创建提交或改动任何文件', '展示分支名、完整 commit 列表、worktree 路径 → 用户逐字输入 `discard`',
    '| 无 trailer,子变更分支存在 | 尚未落地 | 确认门禁 → 变更文档检查 → 测试门禁 → squash → … |',
    '- 确认门禁只读:MUST NOT 自动改清单,归属只看括号标签。',
    '→ 文件不存在 → 报错「目标分支 `<目标分支>` 上没有清单 speccode/features/<父 slug>/feature.md」并退出(旧式路径靠清单行定位目标;两条路径的回写都要把它的行翻成 `done`——清单行未翻成 `done` 之前 MUST NOT 进入「清理」);否则只取「变更记录」段里以 `- [ ]` 开头的行',
    '(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<子 slug>`)',
    '丢弃不翻清单行;要取消该子变更,再按清单「约定」在 feature 分支上把行改成 `cancelled` 并写一条带标签的变更记录条目(同一提交,路径限定)。',
  ]) assert.ok(fw.includes(kept), `finishing-worktree must say: ${kept}`);
  assert.ok(!fw.includes('跳过「确认门禁」'), 'no path is excluded from the confirmation gate');
  const ff = readFileSync(join(skillsDir, 'finishing-feature', 'SKILL.md'), 'utf8');
  for (const kept of [
    '2. **待确认门禁**:读同一清单的「变更记录」段:任何以 `- [ ]` 开头的条目(有无归属标签都算)非空 → 阻止,逐条列出并标注归属(括号标签里的子变更;无标签 = feature 级)',
    '提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」。MUST NOT 自动改清单。', '补齐」。MUST NOT 自动改清单。',
    '落在「无清单」那一行时跳过本节',
    '读清单前先按护栏确认检出无未提交改动(编号 feature:整个 worktree;旧式:`speccode/features/<父 slug>` 下),有 → 报告并停止', '各条逐项检查,汇总全部未过项后一次列出并退出(第 3 条的补记例外照该条:列出后经用户确认再补记、重跑)',
    '有 trailer 而清单行不是 `done` → 同样阻止并列出', '清单说 `done` 而无 trailer → 阻止,逐行列出',
    '里每个分支名都 MUST 对应一个 `done` 行', 
    '- MUST NOT 在清单门禁、待确认门禁或不一致门禁未过时归档或建 PR。',
  ]) assert.ok(ff.includes(kept), `finishing-feature must say: ${kept}`);
  const items = ['1. **清单门禁**', '2. **待确认门禁**', '3. **不一致即阻止**'].map((s) => ff.indexOf(s));
  assert.ok(items.every((i) => i !== -1) && items.every((v, k) => k === 0 || v > items[k - 1]), 'the gate items run 清单门禁 → 待确认门禁 → 不一致即阻止;the transitional state gate is gone');
  assert.ok(!ff.includes('2. **不一致即阻止**') && !ff.includes('过渡期 state 门禁'), 'the old numbering and the transitional state gate are gone');
  // every numbered cross-reference points at the item it names: the renumbering moved 不一致即阻止 to 3 and the state gate to 4
  for (const kept of ['(有 trailer 而表为空按第 3 条反向检查阻止)']) {
    assert.ok(ff.includes(kept), `finishing-feature cross-reference must say: ${kept}`);
  }
  for (const stale of ['按第 2 条反向检查', '只跑「门禁」第 3 条', '只执行第 3 条', '只跑「门禁」第 4 条', '只执行第 4 条']) assert.ok(!ff.includes(stale), `stale gate-item number is gone: ${stale}`);
  assert.ok(!ff.includes('过渡期') && !ff.includes('父实体'), 'no transitional branch survives in the gate');
  const tpl = readFileSync(join(skillsDir, 'creating-feature', 'feature-template.md'), 'utf8');
  assert.equal(tpl.split('\n').filter((l) => l.startsWith('## ')).length, 5, 'the template keeps its five sections');
  for (const kept of [
    '- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`',
    '确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留)',
    'testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑',
    '已落地的行不能取消',
    '- **测试来源**:(待填写', '- **测试命令**:(待填写',
    '括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;', '状态表的增/改/删与其记录条目在同一个提交里写全',
    '再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;', '由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更)',
    '子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。',
    '子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。',
    '(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定)',
    '确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;',
    '不在子变更 worktree 里改手里的副本', '**已落地的子变更**不能改删,只能新增一个子变更去修正',
  ]) assert.ok(tpl.includes(kept), `template must say: ${kept}`);
});

test('docs describe change records, confirmation gates and the new status', () => {
  const agents = readFileSync(join(__dirname, '..', 'AGENTS.md'), 'utf8');
  for (const kept of ['**变更记录与 status 只读派生**', '`- [ ] (<子 slug>) <YYYY-MM-DD> …`', '两者 MUST NOT 自动改清单', '按位置自适应(子变更内 / feature 内 / 总览)',
    '`finishing-worktree` 落地前拦本子变更的待确认条目,`finishing-feature` 拦全表', '无标签 = feature 级(只拦 `finishing-feature` 的 PR)',
    '先看当前分支是否被在飞 feature 的清单分支列收录 → 子变更内,再看当前分支是否带清单 → feature 内', '并以「已驳回:」开头且保留', ',只读,lite 模式下照常运行(派生报告是纯 git 与清单)',
    '确认与驳回都只在 feature 分支上改(路径限定提交)', 'worktree_dir 下不属于任何在飞清单的 worktree 由 `/speccode:status` 总览列为「未登记的 worktree」',
    // final review A (stale siblings) + B (polarity)
    '`/speccode:status` 从清单与 trailer 派生进度', '且「变更记录」无待确认条目,先归档清单',
    '清单行状态词表 `planned | in_progress | testing | done | cancelled`', '数据全部来自 git 与清单文档,位置判定也按清单(',
    '`finishing-worktree` 经 `git show` 读 feature 分支上的清单,`finishing-feature` 在 feature 的检出里读']) {
    assert.ok(agents.includes(kept), `AGENTS.md must say: ${kept}`);
  }
  const changelog = readFileSync(join(__dirname, '..', 'CHANGELOG.md'), 'utf8').split('## [0.8.0]')[0];
  for (const kept of ['**BREAKING** `/speccode:status` 输出改版', '变更记录条目规则与两道确认门禁', '不再按 state 渲染分支列表与 `pending_operation`', '两者都不自动改清单',
    '升级路径:依赖旧输出格式的脚本改为读清单文档', '按剩余 `planned` 行分别引导',
    '两者都只在 feature 分支上以路径限定提交改', '先经丢弃路径清理,再改行 `cancelled` + 带标签的记录(同一提交,路径限定;已落地的行不能取消)',
    '驳回改 `- [x]` 并以「已驳回:」开头且保留', '无标签 = feature 级;确认改', 'config 摘要仍在(派生报告末尾,lite 也打印)']) {
    assert.ok(changelog.includes(kept), `CHANGELOG must say: ${kept}`);
  }
});

test('testing guides the feature-only path by the remaining planned rows, exactly once', () => {
  const md = testingSkill();
  assert.equal(countIn(md, 'finishing-feature'), 1, 'finishing-feature is mentioned once only: the feature-only path with no planned row left');
  assert.ok(md.includes('没有 → 引导 `/speccode:finishing-feature`;未通过'), 'the suggestion is conditional on there being no planned row');
});

test('change records in a real repo: entries are read from the 变更记录 section only, attributed by their bracket tag, and the two gates block or pass accordingly', () => {
  const repo = realpathSync(makeRepo());
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const wtDir = join(repo, '.speccode', 'worktrees');
  const feature = 'feature/a1b2c3d4-checkout-flow';
  const slug = 'a1b2c3d4-checkout-flow';
  const rel = `speccode/features/${slug}/feature.md`;
  sh(repo, 'worktree', 'add', join(wtDir, feature), '-b', feature, trunk);
  const featureWt = join(wtDir, feature);
  const writeChecklist = (records) => {
    mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
    writeFileSync(join(featureWt, rel), [
      `# feature/${slug} — 清单文档`, '', '## 约定', '', '- **写入方式**:只经 feature worktree 修改。',
      '- [ ] 这一行在约定段,不是变更记录', '', '## 子变更状态表', '', '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|', '',
      '## 留给 proposing 的细节', '', '## 变更记录', '', ...records, '',
    ].join('\n'));
  };
  const commitChecklist = (msg) => { sh(featureWt, 'add', 'speccode/features'); sh(featureWt, 'commit', '-m', msg, '--', rel); };
  writeChecklist([
    '- 2026-12-01 建立需求。',
    '- [ ] (a1b2c3d4-cart) 2026-12-01 改为按数量折扣,影响 cart 与 pay。',
    '- [ ] (a1b2c3d4-pay) 2026-12-01 支付网关换成 B,只影响 pay。',
    '- [ ] 2026-12-01 范围调整:去掉礼盒包装(正文提到 a1b2c3d4-gift-wrap,但没有标签)。',
    '- [x] (a1b2c3d4-cart) 2026-11-30 购物车上限改为 99。',
    '- [x] (a1b2c3d4-pay) 已驳回:保留旧网关(2026-11-30)。',
  ]);
  commitChecklist('docs(speccode): checklist with change records');
  // the gates read the checklist FROM THE BRANCH, never the working copy
  const onBranch = () => sh(repo, 'show', `${feature}:${rel}`);
  const parsed = parseChecklist(onBranch());
  assert.deepEqual(parsed.pending.map((e) => e.tag), ['a1b2c3d4-cart', 'a1b2c3d4-pay', null], 'three pending entries: two tagged, one feature level; the 约定 line is not a record');
  assert.equal(parsed.confirmed.length, 2, 'the ticked entry and the rejected entry both count as confirmed');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-cart'), 'BLOCK: 1 pending for a1b2c3d4-cart');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-pay'), 'BLOCK: 1 pending for a1b2c3d4-pay');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-gift-wrap'), 'PASS (feature 级待确认 1 条)', 'an entry that merely mentions the sub-change in its text does not belong to it');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-tip'), 'PASS (feature 级待确认 1 条)');
  assert.equal(featureGate(onBranch()), 'BLOCK: 3 pending');
  // an uncommitted edit of the working copy changes nothing the gates see — and the two sources now DISAGREE,
  // so a gate reading the wrong one gives the wrong answer
  writeChecklist(['- 2026-12-01 建立需求。']);
  const workingCopy = readFileSync(join(featureWt, rel), 'utf8');
  assert.equal(parseChecklist(workingCopy).pending.length, 0, 'the working copy shows no pending entry');
  assert.equal(featureGate(workingCopy), 'PASS', 'a gate reading the working copy would let the PR through');
  assert.equal(featureGate(onBranch()), 'BLOCK: 3 pending', 'a gate reading the branch still blocks');
  sh(featureWt, 'checkout', '--', rel);
  // no checklist on the branch → the gates skip (null is what a failed git show yields)
  const mdOn = (branch) => { const r = run(repo, 'show', `${branch}:${rel}`); return r.status === 0 ? r.stdout : null; };
  assert.equal(mdOn(trunk), null, 'trunk has no checklist for this feature');
  assert.equal(landingGate(mdOn(trunk), 'a1b2c3d4-cart'), 'SKIP: no checklist');
  assert.equal(featureGate(mdOn(trunk)), 'SKIP: no checklist');
  // confirm cart's entry on the feature branch (path-limited commit) → cart may land, the PR gate still blocks
  writeChecklist([
    '- 2026-12-01 建立需求。',
    '- [x] (a1b2c3d4-cart) 2026-12-01 改为按数量折扣,影响 cart 与 pay。',
    '- [ ] (a1b2c3d4-pay) 2026-12-01 支付网关换成 B,只影响 pay。',
    '- [ ] 2026-12-01 范围调整:去掉礼盒包装(正文提到 a1b2c3d4-gift-wrap,但没有标签)。',
  ]);
  commitChecklist('docs(speccode): checklist - confirm a1b2c3d4-cart');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-cart'), 'PASS (feature 级待确认 1 条)');
  assert.equal(featureGate(onBranch()), 'BLOCK: 2 pending');
  // reject pay's entry: ticked, marked 已驳回, kept
  writeChecklist([
    '- 2026-12-01 建立需求。',
    '- [x] (a1b2c3d4-cart) 2026-12-01 改为按数量折扣,影响 cart 与 pay。',
    '- [x] (a1b2c3d4-pay) 已驳回:保留旧网关。',
    '- [ ] 2026-12-01 范围调整:去掉礼盒包装(正文提到 a1b2c3d4-gift-wrap,但没有标签)。',
  ]);
  commitChecklist('docs(speccode): checklist - reject a1b2c3d4-pay');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-pay'), 'PASS (feature 级待确认 1 条)');
  assert.equal(parseChecklist(onBranch()).confirmed.filter((e) => e.text.startsWith('已驳回:')).length, 1, 'the rejected entry is kept');
  assert.equal(featureGate(onBranch()), 'BLOCK: 1 pending');
  // the feature-level entry gates the PR only
  writeChecklist(['- 2026-12-01 建立需求。', '- [x] (a1b2c3d4-cart) 2026-12-01 改为按数量折扣,影响 cart 与 pay。', '- [x] (a1b2c3d4-pay) 已驳回:保留旧网关。', '- [x] 2026-12-01 范围调整:去掉礼盒包装。']);
  commitChecklist('docs(speccode): checklist - confirm the feature-level entry');
  assert.equal(featureGate(onBranch()), 'PASS');
  sh(repo, 'worktree', 'remove', '--force', featureWt); sh(repo, 'branch', '-D', feature);
  rmSync(repo, { recursive: true, force: true });
});

test('in-flight features are the local branches that carry a checklist, wherever status runs: discovery, progress and the position rule', () => {
  const repo = realpathSync(makeRepo());
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const wtDir = join(repo, '.speccode', 'worktrees');
  const A = 'feature/a1b2c3d4-checkout-flow';
  const cart = 'worktree/a1b2c3d4-cart';
  const B = 'feature/legacy-shop';
  const C = 'chore/20261201-cleanup';
  const D = 'feature/beefcafe-archived-flow';
  const makeFeature = (branch, rows, archive) => {
    const slug = branch.slice(branch.indexOf('/') + 1);
    const dir = join(wtDir, branch);
    sh(repo, 'worktree', 'add', dir, '-b', branch, trunk);
    mkdirSync(join(dir, 'speccode', 'features', slug), { recursive: true });
    writeFileSync(join(dir, 'speccode', 'features', slug, 'feature.md'), [
      `# feature/${slug} — 清单文档`, '', '## 约定', '', '## 子变更状态表', '', '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|',
      ...rows.map((r) => `| ${r[0]} | ${r[1]} | — | ${r[2]} | |`), '', '## 留给 proposing 的细节', '', '## 变更记录', '', '- 2026-12-01 建立需求。', '- [ ] (x) 2026-12-01 一条待确认。', '',
    ].join('\n'));
    sh(dir, 'add', 'speccode/features'); sh(dir, 'commit', '-m', `checklist ${slug}`, '--', 'speccode/features');
    if (archive) {
      mkdirSync(join(dir, 'speccode', 'archive'), { recursive: true });
      sh(dir, 'mv', `speccode/features/${slug}`, `speccode/archive/2026-12-01-${slug}-feature`);
      sh(dir, 'commit', '-m', `archive ${slug}`, '--', 'speccode/features', 'speccode/archive');
    }
    return dir;
  };
  const aDir = makeFeature(A, [['a1b2c3d4-cart', cart, 'in_progress'], ['a1b2c3d4-pay', 'worktree/a1b2c3d4-pay', 'planned']], false);
  const cartDir = join(wtDir, cart);
  sh(repo, 'worktree', 'add', cartDir, '-b', cart, A);                          // a sub-change worktree cut from A
  const bDir = makeFeature(B, [['legacy-pay', 'feature/legacy-pay', 'in_progress']], false);
  sh(repo, 'branch', C, trunk);                                                   // a branch without a checklist
  const dDir = makeFeature(D, [['beefcafe-old', 'worktree/beefcafe-old', 'done']], true);   // its checklist was archived on the branch
  // discovery: in flight = a local branch that carries a checklist
  const slugOf = (branch) => branch.slice(branch.indexOf('/') + 1);
  const hasChecklist = (branch) => run(repo, 'cat-file', '-e', `${branch}:speccode/features/${slugOf(branch)}/feature.md`).status === 0;
  const local = sh(repo, 'for-each-ref', 'refs/heads', '--format=%(refname:short)').split('\n');
  const inFlight = local.filter((b) => b !== `test/${trunk}`).filter(hasChecklist).sort();
  assert.deepEqual(inFlight, [A, B].sort(), 'the numbered feature and the legacy-named one are in flight; the checklist-less and the archived ones are not');
  // progress and pending confirmations per feature, read from the branch
  const a = parseChecklist(sh(repo, 'show', `${A}:speccode/features/${slugOf(A)}/feature.md`));
  assert.deepEqual(a.rows.map((r) => r.state), ['in_progress', 'planned']);
  assert.equal(a.pending.length, 1);
  assert.equal(parseChecklist(sh(repo, 'show', `${B}:speccode/features/${slugOf(B)}/feature.md`)).rows.length, 1);
  // the position rule: own checklist → feature 内; listed in an in-flight feature's checklist → 子变更内; else 总览
  const position = (branch) => hasChecklist(branch) ? 'feature 内'
    : (inFlight.some((f) => parseChecklist(sh(repo, 'show', `${f}:speccode/features/${slugOf(f)}/feature.md`)).rows.some((r) => r.branch === branch)) ? '子变更内' : '总览');
  assert.equal(position(A), 'feature 内'); assert.equal(position(B), 'feature 内');
  assert.equal(position(cart), '子变更内'); assert.equal(position(trunk), '总览'); assert.equal(position(C), '总览'); assert.equal(position(D), '总览');
  assert.equal(position('feature/legacy-pay'), '子变更内', "a legacy sub-change — its branch is named like a feature — is located by its parent's checklist column");
  assert.ok(!inFlight.includes('feature/legacy-pay'), 'the legacy sub-change is not itself a feature');
  // sub-change worktrees are grouped under their feature by the checklist's branch column
  const checkedOut = sh(repo, 'worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('branch refs/heads/')).map((l) => l.replace('branch refs/heads/', ''));
  assert.deepEqual(checkedOut.filter((b) => a.rows.some((r) => r.branch === b)), [cart]);
  for (const d of [aDir, cartDir, bDir, dDir]) sh(repo, 'worktree', 'remove', '--force', d);
  for (const b of [cart, A, B, C, D]) sh(repo, 'branch', '-D', b);
  rmSync(repo, { recursive: true, force: true });
});

test('repo-merge-config with pr_tool none: config null, squashOnly false, exit 0', () => {
  const repo = makeRepo();
  mkdirSync(join(repo, '.speccode'));
  writeFileSync(join(repo, '.speccode', 'config.json'), JSON.stringify({ version: 3, pr_tool: 'none' }));
  const { code, json } = runCli(repo, 'repo-merge-config', '--cwd', repo);
  assert.equal(code, 0);
  assert.deepEqual(json, { ok: true, config: null, squashOnly: false });
  rmSync(repo, { recursive: true, force: true });
});

test('backup-config verb: null without a config, the .bak path with one', () => {
  const repo = makeRepo();
  assert.deepEqual(runCli(repo, 'backup-config', '--cwd', repo).json, { ok: true, path: null });
  mkdirSync(join(repo, '.speccode'));
  writeFileSync(join(repo, '.speccode', 'config.json'), '{}');
  const { json } = runCli(repo, 'backup-config', '--cwd', repo);
  assert.match(json.path, /config\.json\.bak\.\d{4}-\d{2}-\d{2}T/);
  assert.ok(existsSync(json.path));
  rmSync(repo, { recursive: true, force: true });
});

test('query-pr refuses a bare --number instead of querying a PR called "true"', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'query-pr', '--cwd', repo, '--number');
  assert.equal(code, 1);
  assert.deepEqual(json, { ok: false, error: 'query-pr requires --number <N>' });
  rmSync(repo, { recursive: true, force: true });
});

test('write-config checks test_branch before creating or replacing a file', (t) => {
  const repo = makeRepo();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const path = join(repo, '.speccode', 'config.json');
  const write = (test_branch) => spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'], {
    cwd: repo, env: GIT_ENV, input: JSON.stringify({ version: 3, test_branch }), encoding: 'utf8',
  });
  assert.equal(write(null).status, 1);
  assert.equal(existsSync(path), false);
  assert.equal(write('qa/integration').status, 0);
  const saved = readFileSync(path);
  assert.equal(JSON.parse(saved).test_branch, 'qa/integration');
  for (const name of [' ', 'HEAD', '@', '@{-1}', '-x', 'refs/heads/test', 'origin/test', 'bad..name', 'qa/.bad', 'qa.lock', 'a\0b']) {
    const result = write(name);
    assert.equal(result.status, 1, name);
    assert.match(JSON.parse(result.stdout).error, /test_branch/);
    assert.deepEqual(readFileSync(path), saved);
  }
});
