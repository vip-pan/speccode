import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync, realpathSync, writeFileSync, readFileSync, mkdtempSync, existsSync, readdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { makeRepo, commitFile } from './helpers/tmprepo.mjs';
import { writeJsonAtomic } from '../lib/atomic.mjs';
import { parseArgs } from '../bin/speccode.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BIN = join(__dirname, '..', 'bin', 'speccode.mjs');

function runCli(cwd, ...args) {
  const r = spawnSync('node', [BIN, ...args], { cwd, encoding: 'utf8' });
  return { code: r.status, json: JSON.parse(r.stdout.trim()) };
}

test('parseArgs handles --k v, --k=v, and bool flags', () => {
  const { verb, flags } = parseArgs(['reconcile', '--cwd', '/x', '--json=1', '--force']);
  assert.equal(verb, 'reconcile');
  assert.equal(flags.cwd, '/x');
  assert.equal(flags.json, '1');
  assert.equal(flags.force, true);
});

test('resolve-speccode-dir returns <gitroot>/.speccode', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'resolve-speccode-dir', '--cwd', repo);
  assert.equal(code, 0);
  assert.ok(json.ok);
  assert.ok(json.speccodeDir.endsWith('/.speccode'));
  rmSync(repo, { recursive: true, force: true });
});

test('reconcile verb on empty repo returns ok with empty arrays', () => {
  const repo = makeRepo();
  mkdirSync(join(repo, '.speccode', 'state', 'features'), { recursive: true });
  const { code, json } = runCli(repo, 'reconcile', '--cwd', repo);
  assert.equal(code, 0);
  assert.ok(json.ok);
  assert.deepEqual(json.orphans, []);
  assert.deepEqual(json.conflicts, []);
  rmSync(repo, { recursive: true, force: true });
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

test('write-state then feature-progress reflects it', () => {
  const repo = makeRepo();
  const state = JSON.stringify({
    branch: 'feature/demo', type: 'feature', worktree: '/wt/demo', merge_target: 'master',
    status: 'completed', completed_at: '2026-07-10T00:00:00.000Z',
    created_at: '2026-07-10T00:00:00.000Z', initial_branch: 'master',
  });
  const w = spawnSync('node',
    [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/demo', '--json-stdin'],
    { cwd: repo, input: state, encoding: 'utf8' });
  assert.equal(w.status, 0);
  const r = runCli(repo, 'feature-progress', '--cwd', repo, '--branch', 'feature/demo');
  assert.equal(r.json.total, 1);
  assert.equal(r.json.completed, 1);
  rmSync(repo, { recursive: true, force: true });
});

test('resolve-speccode-dir inside a linked worktree resolves to the main repo .speccode', () => {
  const repo = realpathSync(makeRepo());
  const wtPath = join(repo, '.claude', 'worktrees', 'wt-probe');
  mkdirSync(join(repo, '.claude', 'worktrees'), { recursive: true });
  const add = spawnSync('git',
    ['worktree', 'add', wtPath, '-b', 'worktree-probe', 'HEAD'],
    { cwd: repo, encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);

  const { code, json } = runCli(wtPath, 'resolve-speccode-dir', '--cwd', wtPath);
  assert.equal(code, 0);
  assert.ok(json.ok);
  assert.equal(json.speccodeDir, join(repo, '.speccode'));

  spawnSync('git', ['worktree', 'remove', wtPath, '--force'], { cwd: repo, encoding: 'utf8' });
  rmSync(repo, { recursive: true, force: true });
});

test('reconcile without --advance-pr leaves pr_open worktree untouched', () => {
  const repo = makeRepo();
  const cfg = JSON.stringify({ version: 1, pr_tool: 'gh' });
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: cfg, encoding: 'utf8' });
  const state = JSON.stringify({
    branch: 'feature/p', type: 'feature', worktree: null, merge_target: 'master',
    status: 'pr_open', pr_number: 42,
    created_at: '2026-01-01T00:00:00.000Z', initial_branch: 'master',
  });
  spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/p', '--json-stdin'],
    { cwd: repo, input: state, encoding: 'utf8' });

  const { code, json } = runCli(repo, 'reconcile', '--cwd', repo);
  assert.equal(code, 0);
  assert.ok(json.ok);
  assert.deepEqual(json.advanced, []);
  const after = runCli(repo, 'feature-progress', '--cwd', repo, '--branch', 'feature/p');
  assert.equal(after.json.completed, 0);
  const onDisk = JSON.parse(readFileSync(join(repo, '.speccode', 'state', 'branches', 'feature__p.json'), 'utf8'));
  assert.equal(onDisk.status, 'pr_open');
  rmSync(repo, { recursive: true, force: true });
});

test('reconcile with --advance-pr but pr_tool=none does not crash and does not advance', () => {
  const repo = makeRepo();
  const cfg = JSON.stringify({ version: 1, pr_tool: 'none' });
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: cfg, encoding: 'utf8' });
  const state = JSON.stringify({
    feature_branch: 'feature/p', status: 'in_progress',
    worktrees: { 'worktree-p': { status: 'pr_open', pr_number: 42 } },
  });
  spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/p', '--json-stdin'],
    { cwd: repo, input: state, encoding: 'utf8' });

  const { code, json } = runCli(repo, 'reconcile', '--cwd', repo, '--advance-pr');
  assert.equal(code, 0);
  assert.ok(json.ok);
  assert.deepEqual(json.advanced, []);
  rmSync(repo, { recursive: true, force: true });
});

test('reconcile with --advance-pr and no config at all does not crash', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'reconcile', '--cwd', repo, '--advance-pr');
  assert.equal(code, 0);
  assert.ok(json.ok);
  assert.deepEqual(json.advanced, []);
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

test('write-state without --json-stdin returns ok:false and exit 1', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/x'],
    { cwd: repo, input: JSON.stringify({}), encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout.trim()).ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('reconcile treats unregistered worktrees under config worktree_dir as orphans', () => {
  const repo = realpathSync(makeRepo());
  const wtdir = join(repo, 'wts');
  mkdirSync(wtdir, { recursive: true });
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 2, worktree_dir: wtdir }), encoding: 'utf8' });
  // unregistered (no state entry): half-created worktrees are reconcile's own problem
  const add = spawnSync('git', ['worktree', 'add', join(wtdir, 'stray'), '-b', 'feature/stray'],
    { cwd: repo, encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);

  const { code, json } = runCli(repo, 'reconcile', '--cwd', repo);
  assert.equal(code, 0);
  assert.ok(json.ok);
  assert.deepEqual(json.conflicts, []);
  assert.ok(json.orphans.length === 1 && json.orphans[0].includes('stray'),
    `expected the stray worktree as orphan, got ${JSON.stringify(json.orphans)}`);
  rmSync(repo, { recursive: true, force: true });
});

test('reconcile works with unknown/old keys in config (unknown-key tolerance)', () => {
  const repo = makeRepo();
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 1, worktree_prefix: '' }), encoding: 'utf8' });
  // Unknown/old config keys are plain ignored; HEAD on a non-worktree branch
  // must not be bogusly self-registered as its own worktree.
  const co = spawnSync('git', ['checkout', '-b', 'feature/p'], { cwd: repo, encoding: 'utf8' });
  assert.equal(co.status, 0, co.stderr);
  commitFile(repo, 'p.txt', 'p\n', 'feature p commit');
  const state = JSON.stringify({ branch: 'feature/p', type: 'feature', worktree: null,
    merge_target: 'master', status: 'in_progress', created_at: '2026-01-01T00:00:00.000Z', initial_branch: 'master' });
  spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/p', '--json-stdin'],
    { cwd: repo, input: state, encoding: 'utf8' });

  const { code, json } = runCli(repo, 'reconcile', '--cwd', repo);
  assert.equal(code, 0);
  assert.ok(json.ok);
  assert.deepEqual(json.orphans, []);
  assert.deepEqual(json.conflicts, []);
  assert.equal(json.features.length, 1, '分支登记不丢');
  const after = runCli(repo, 'feature-progress', '--cwd', repo, '--branch', 'feature/p');
  assert.equal(after.json.total, 1);
  assert.equal(after.json.worktree, null);
  rmSync(repo, { recursive: true, force: true });
});

test('resolve-worktree-dir returns default when config lacks the key', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'resolve-worktree-dir', '--cwd', repo);
  assert.equal(code, 0);
  assert.deepEqual({ dir: json.dir, source: json.source },
    { dir: '.speccode/worktrees', source: 'default' });
  rmSync(repo, { recursive: true, force: true });
});

test('resolve-worktree-dir returns config value when present', () => {
  const repo = makeRepo();
  const w = spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 2, worktree_dir: '.wt' }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  const { code, json } = runCli(repo, 'resolve-worktree-dir', '--cwd', repo);
  assert.equal(code, 0);
  assert.deepEqual({ dir: json.dir, source: json.source }, { dir: '.wt', source: 'config' });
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

test('read-memory returns null when absent', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'read-memory', '--cwd', repo, '--branch', 'feature/x');
  assert.equal(code, 0);
  assert.deepEqual(json, { ok: true, memory: null });
  rmSync(repo, { recursive: true, force: true });
});

test('write-memory then read-memory round-trips (append mode)', () => {
  const repo = makeRepo();
  const w1 = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'feature/x', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'append', content: 'line1\n' }), encoding: 'utf8' });
  assert.equal(w1.status, 0);
  const w2 = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'feature/x', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'append', content: 'line2\n' }), encoding: 'utf8' });
  assert.equal(w2.status, 0);
  const r = runCli(repo, 'read-memory', '--cwd', repo, '--branch', 'feature/x');
  assert.equal(r.json.memory, 'line1\nline2\n');
  rmSync(repo, { recursive: true, force: true });
});

test('write-memory without --json-stdin returns ok:false', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'feature/x'],
    { cwd: repo, input: '{}', encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout.trim()).ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('write-memory rejects invalid mode', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'feature/x', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'upsert', content: 'x' }), encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout.trim()).ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('read-memory inside a linked worktree resolves to the main repo memory', () => {
  const repo = realpathSync(makeRepo());
  spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'feature/x', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'replace', content: 'shared\n' }), encoding: 'utf8' });
  const wtPath = join(repo, '.claude', 'worktrees', 'wt-mem');
  mkdirSync(join(repo, '.claude', 'worktrees'), { recursive: true });
  const add = spawnSync('git', ['worktree', 'add', wtPath, '-b', 'worktree-mem', 'HEAD'],
    { cwd: repo, encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);
  const r = runCli(wtPath, 'read-memory', '--cwd', wtPath, '--branch', 'feature/x');
  assert.equal(r.json.memory, 'shared\n');
  spawnSync('git', ['worktree', 'remove', wtPath, '--force'], { cwd: repo, encoding: 'utf8' });
  rmSync(repo, { recursive: true, force: true });
});

test('write-memory rejects an invalid branch name', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'worktree-typo', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'append', content: 'x\n' }), encoding: 'utf8' });
  assert.equal(r.status, 1);
  const json = JSON.parse(r.stdout.trim());
  assert.equal(json.ok, false);
  assert.ok(json.error.includes('invalid branch'));
  rmSync(repo, { recursive: true, force: true });
});

test('read-memory rejects an invalid branch name', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'read-memory', '--cwd', repo, '--branch', 'worktree-typo');
  assert.equal(code, 1);
  assert.equal(json.ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('write-memory rejects the legacy bare _exploring key', () => {
  const repo = makeRepo();
  const w = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', '_exploring', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'replace', content: 'explored\n' }), encoding: 'utf8' });
  assert.equal(w.status, 1, '无斜杠 _exploring 键已退役');
  assert.equal(JSON.parse(w.stdout.trim()).ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('write-memory accepts the _knowledge sentinel branch', () => {
  const repo = makeRepo();
  const w = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', '_knowledge', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'replace', content: 'distilled\n' }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  assert.ok(JSON.parse(w.stdout.trim()).ok);
  const r = runCli(repo, 'read-memory', '--cwd', repo, '--branch', '_knowledge');
  assert.equal(r.json.memory, 'distilled\n');
  rmSync(repo, { recursive: true, force: true });
});

test('write-memory accepts an _exploring topic branch', () => {
  const repo = makeRepo();
  const w = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', '_exploring/payment-rework', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'append', content: 'topic notes\n' }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  const r = runCli(repo, 'read-memory', '--cwd', repo, '--branch', '_exploring/payment-rework');
  assert.equal(r.json.memory, 'topic notes\n');
  rmSync(repo, { recursive: true, force: true });
});

test('write-memory rejects an invalid _exploring topic', () => {
  const repo = makeRepo();
  const w = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', '_exploring/Bad_Topic', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'replace', content: 'x' }), encoding: 'utf8' });
  assert.equal(w.status, 1);
  assert.ok(JSON.parse(w.stdout.trim()).error.includes('invalid branch'));
  rmSync(repo, { recursive: true, force: true });
});

test('list-memory lists only _exploring topics', () => {
  const repo = makeRepo();
  for (const branch of ['_exploring/b-p1', '_exploring/a', 'feature/c']) {
    const w = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', branch, '--json-stdin'],
      { cwd: repo, input: JSON.stringify({ mode: 'replace', content: 'x\n' }), encoding: 'utf8' });
    assert.equal(w.status, 0);
  }
  const r = runCli(repo, 'list-memory', '--cwd', repo);
  assert.equal(r.json.ok, true);
  assert.deepEqual(r.json.topics, ['_exploring/a', '_exploring/b-p1']);
  rmSync(repo, { recursive: true, force: true });
});

test('rename-memory adopts an exploring topic into a feature memory', () => {
  const repo = makeRepo();
  spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', '_exploring/payment-rework', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'replace', content: 'conclusions\n' }), encoding: 'utf8' });
  const r = spawnSync('node', [BIN, 'rename-memory', '--cwd', repo, '--branch', '_exploring/payment-rework',
    '--to', 'feature/payment-rework', '--json-stdin'],
    { cwd: repo, input: '{}', encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.ok(JSON.parse(r.stdout.trim()).ok);
  assert.equal(runCli(repo, 'read-memory', '--cwd', repo, '--branch', 'feature/payment-rework').json.memory, 'conclusions\n');
  assert.equal(runCli(repo, 'read-memory', '--cwd', repo, '--branch', '_exploring/payment-rework').json.memory, null);
  rmSync(repo, { recursive: true, force: true });
});

test('rename-memory refuses when the target already exists', () => {
  const repo = makeRepo();
  const write = (branch, content) => spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', branch, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'replace', content }), encoding: 'utf8' });
  write('_exploring/a', 'exploring\n');
  write('feature/b', 'existing\n');
  const r = spawnSync('node', [BIN, 'rename-memory', '--cwd', repo, '--branch', '_exploring/a', '--to', 'feature/b', '--json-stdin'],
    { cwd: repo, input: '{}', encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.ok(JSON.parse(r.stdout.trim()).error.includes('already exists'));
  assert.equal(runCli(repo, 'read-memory', '--cwd', repo, '--branch', '_exploring/a').json.memory, 'exploring\n');
  assert.equal(runCli(repo, 'read-memory', '--cwd', repo, '--branch', 'feature/b').json.memory, 'existing\n');
  rmSync(repo, { recursive: true, force: true });
});

test('read-memory accepts the _knowledge sentinel branch (returns null when absent)', () => {
  const repo = makeRepo();
  const { code, json } = runCli(repo, 'read-memory', '--cwd', repo, '--branch', '_knowledge');
  assert.equal(code, 0);
  assert.deepEqual(json, { ok: true, memory: null });
  rmSync(repo, { recursive: true, force: true });
});

// Form anchor for the command prose: multi-line JSON with \n escapes arrives via
// stdin exactly like a quoted heredoc (echo '<json>' would mangle it under zsh).
test('write-memory round-trips multi-line content byte-for-byte via stdin (heredoc form)', () => {
  const repo = makeRepo();
  const content = '# 摘要\n- 决策: 用 heredoc 传 JSON\n- 进度: task 3 done\n';
  const w = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'feature/x', '--json-stdin'],
    { cwd: repo, input: `${JSON.stringify({ mode: 'replace', content })}\n`, encoding: 'utf8' });
  assert.equal(w.status, 0);
  assert.ok(JSON.parse(w.stdout.trim()).ok);
  const r = runCli(repo, 'read-memory', '--cwd', repo, '--branch', 'feature/x');
  assert.equal(r.json.memory, content);
  rmSync(repo, { recursive: true, force: true });
});

test('write-memory round-trips content containing single quotes', () => {
  const repo = makeRepo();
  const content = "user's decision: don't split the repo\n";
  const w = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'feature/x', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'append', content }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  assert.ok(JSON.parse(w.stdout.trim()).ok);
  const r = runCli(repo, 'read-memory', '--cwd', repo, '--branch', 'feature/x');
  assert.equal(r.json.memory, content);
  rmSync(repo, { recursive: true, force: true });
});

test('resolve-worktree-dir: 仓库外 worktree_dir → ignore.scope outside(无 fatal)', () => {
  const repo = makeRepo();
  const outside = mkdtempSync(join(tmpdir(), 'speccode-outside-'));
  const w = spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 2, worktree_dir: outside }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  const { code, json } = runCli(repo, 'resolve-worktree-dir', '--cwd', repo);
  assert.equal(code, 0);
  assert.equal(json.ok, true);
  assert.equal(json.dir, outside);
  assert.deepEqual(json.ignore, { scope: 'outside' });
  rmSync(outside, { recursive: true, force: true });
  rmSync(repo, { recursive: true, force: true });
});

test('resolve-worktree-dir: 仓库内未忽略 → ignore inside+ignored:false', () => {
  const repo = makeRepo();
  const w = spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 2, worktree_dir: '.wt' }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  const { code, json } = runCli(repo, 'resolve-worktree-dir', '--cwd', repo);
  assert.equal(code, 0);
  assert.deepEqual(json.ignore, { scope: 'inside', ignored: false });
  rmSync(repo, { recursive: true, force: true });
});

test('resolve-worktree-dir: 仓库内已忽略 → ignore inside+ignored:true', () => {
  const repo = makeRepo();
  commitFile(repo, '.gitignore', '.wt/\n', 'ignore .wt');
  const w = spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 2, worktree_dir: '.wt' }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  const { code, json } = runCli(repo, 'resolve-worktree-dir', '--cwd', repo);
  assert.equal(code, 0);
  assert.deepEqual(json.ignore, { scope: 'inside', ignored: true });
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

test('a trailing flag with no value hits the usage guard, not a TypeError (read-memory --branch)', () => {
  const repo = makeRepo();
  // `--branch` as the trailing flag with nothing after it parses to boolean
  // `true` (parseArgs), not a missing value; handlers guard with `=== true`.
  const { code, json } = runCli(repo, 'read-memory', '--cwd', repo, '--branch');
  assert.equal(code, 1);
  assert.equal(json.ok, false);
  assert.equal(json.error, 'read-memory requires --branch <F>');
  assert.ok(!/is not a function/.test(json.error || ''), `expected a clean error, got: ${json.error}`);
  rmSync(repo, { recursive: true, force: true });
});

test('a trailing flag with no value never writes (write-memory --branch)', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ mode: 'replace', content: 'x' }), encoding: 'utf8' });
  assert.equal(r.status, 1);
  const out = JSON.parse(r.stdout.trim());
  assert.equal(out.ok, false);
  assert.equal(out.error, 'write-memory requires --branch <F>');
  assert.ok(!existsSync(join(repo, '.speccode', 'memory')), 'no memory file may be created');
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
    const g = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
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

test('write-state lands in state/branches and feature-progress reads it back', () => {
  const repo = makeRepo();
  const w = spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/x', '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ branch: 'feature/x', type: 'feature', worktree: null,
      status: 'pending', created_at: '2026-09-02T00:00:00.000Z', initial_branch: 'main' }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  assert.ok(existsSync(join(repo, '.speccode', 'state', 'branches', 'feature__x.json')));
  const p = spawnSync('node', [BIN, 'feature-progress', '--cwd', repo, '--branch', 'feature/x'], { cwd: repo, encoding: 'utf8' });
  assert.equal(p.status, 0);
  assert.equal(JSON.parse(p.stdout.trim()).total, 1);
  rmSync(repo, { recursive: true, force: true });
});

test('migrate-state verb no longer exists', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'migrate-state', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: '{}', encoding: 'utf8' });
  assert.equal(r.status, 1, '未知 verb → exit 1');
  assert.equal(JSON.parse(r.stdout.trim()).ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('reconcile resolves a relative config worktree_dir against the repo root, not process cwd', () => {
  const repo = realpathSync(makeRepo());
  const wtdir = join(repo, 'wts');
  mkdirSync(wtdir, { recursive: true });
  spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 2, worktree_dir: 'wts' }), encoding: 'utf8' });
  // unregistered (no state entry): half-created worktrees are reconcile's own problem
  const add = spawnSync('git', ['worktree', 'add', join(wtdir, 'stray'), '-b', 'feature/stray'],
    { cwd: repo, encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);

  // Process cwd deliberately NOT the repo: the stray only counts as a managed
  // orphan if the relative worktree_dir resolves against the repo root (which
  // the verb derives from --cwd). Resolve-against-process-cwd would look for
  // <elsewhere>/wts and silently report zero orphans.
  const elsewhere = mkdtempSync(join(tmpdir(), 'speccode-probe-'));
  const r = spawnSync('node', [BIN, 'reconcile', '--cwd', repo], { cwd: elsewhere, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const json = JSON.parse(r.stdout.trim());
  assert.ok(json.ok);
  assert.ok(json.orphans.length === 1 && json.orphans[0].includes('stray'),
    `expected the stray worktree as orphan, got ${JSON.stringify(json.orphans)}`);
  rmSync(elsewhere, { recursive: true, force: true });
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
  const viaWrapper = spawnSync(wrapper, ['resolve-speccode-dir', '--cwd', repo], { encoding: 'utf8' });
  const viaNode = spawnSync('node', [BIN, 'resolve-speccode-dir', '--cwd', repo], { encoding: 'utf8' });
  assert.equal(viaWrapper.status, 0, `wrapper exit ${viaWrapper.status}: ${viaWrapper.stderr}`);
  assert.equal(viaWrapper.stdout.trim(), viaNode.stdout.trim(), 'wrapper 与 node 直调输出必须一致');

  // 符号链接 shim:非 CC 宿主的 PATH shim 可以 symlink 到本 wrapper,$0 必须解析到真实位置
  const shimDir = mkdtempSync(join(tmpdir(), 'speccode-shim-'));
  symlinkSync(wrapper, join(shimDir, 'speccode'));
  const viaShim = spawnSync(join(shimDir, 'speccode'), ['resolve-speccode-dir', '--cwd', repo], { encoding: 'utf8' });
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
  const wt = runCli(repo, 'resolve-worktree-dir', '--cwd', repo);
  assert.equal(wt.code, 0, 'resolve-worktree-dir 对遗留 host 字段 MUST NOT 报错');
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

test('purge-memory verb: e2e delete, idempotent, invalid branch rejected', () => {
  const repo = makeRepo();
  mkdirSync(join(repo, '.speccode', 'memory'), { recursive: true });
  writeFileSync(join(repo, '.speccode', 'memory', 'feature__x.md'), 'm');
  const r1 = runCli(repo, 'purge-memory', '--cwd', repo, '--branch', 'feature/x');
  assert.equal(r1.code, 0);
  assert.deepEqual({ ok: r1.json.ok, purged: r1.json.purged }, { ok: true, purged: true });
  assert.ok(!existsSync(join(repo, '.speccode', 'memory', 'feature__x.md')));
  const r2 = runCli(repo, 'purge-memory', '--cwd', repo, '--branch', 'feature/x');
  assert.equal(r2.code, 0);
  assert.equal(r2.json.purged, false, '幂等:第二次 purged:false');
  const bad = runCli(repo, 'purge-memory', '--cwd', repo, '--branch', 'nope');
  assert.equal(bad.code, 1);
  assert.equal(bad.json.ok, false);
  rmSync(repo, { recursive: true, force: true });
});

test('list-memory: files annotate completed via state join; topics unchanged', () => {
  const repo = makeRepo();
  mkdirSync(join(repo, '.speccode', 'memory'), { recursive: true });
  writeFileSync(join(repo, '.speccode', 'memory', 'feature__done.md'), 'm');
  writeFileSync(join(repo, '.speccode', 'memory', 'feature__live.md'), 'm');
  writeFileSync(join(repo, '.speccode', 'memory', '_exploring__topic.md'), 'm');
  // v2 遗留条目不再参与派生:features 目录整体隐形
  writeFileSync(join(repo, '.speccode', 'memory', 'feature__legacy.md'), 'm');
  mkdirSync(join(repo, '.speccode', 'state', 'features'), { recursive: true });
  writeJsonAtomic(join(repo, '.speccode', 'state', 'features', 'feature__legacy.json'), {
    feature_branch: 'feature/legacy', status: 'in_progress',
    worktrees: { legacy: { status: 'completed' } },
  });
  mkdirSync(join(repo, '.speccode', 'state', 'branches'), { recursive: true });
  writeJsonAtomic(join(repo, '.speccode', 'state', 'branches', 'feature__done.json'),
    { branch: 'feature/done', status: 'completed' });
  writeJsonAtomic(join(repo, '.speccode', 'state', 'branches', 'feature__live.json'),
    { branch: 'feature/live', status: 'in_progress' });
  const { code, json } = runCli(repo, 'list-memory', '--cwd', repo);
  assert.equal(code, 0);
  assert.deepEqual(json.topics, ['_exploring/topic'], 'topics 形状不变');
  const byBranch = Object.fromEntries(json.files.map((f) => [f.branch, f.completed]));
  assert.deepEqual(byBranch,
    { 'feature/done': true, 'feature/live': false, 'feature/legacy': null, '_exploring/topic': null });
  rmSync(repo, { recursive: true, force: true });
});

// --- worktree-scoped memory homes:state 登记的分支,memory 落其 worktree ---
// (`worktree` 路径无需真实 `git worktree add`,state 登记即驱动解析。)

test('memory verbs are worktree-scoped for state-registered branches', () => {
  const repo = makeRepo();
  const wt = join(repo, 'wt1');
  mkdirSync(wt, { recursive: true });
  spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/alpha', '--json-stdin'],
    { cwd: repo, encoding: 'utf8', input: JSON.stringify({
      branch: 'feature/alpha', type: 'feature', worktree: wt, merge_target: 'master',
      status: 'in_progress', created_at: '2026-01-01T00:00:00.000Z', initial_branch: 'master',
    }) });
  const w = spawnSync('node', [BIN, 'write-memory', '--cwd', wt, '--branch', 'feature/alpha', '--json-stdin'],
    { cwd: wt, encoding: 'utf8', input: JSON.stringify({ mode: 'replace', content: 'in-worktree' }) });
  assert.equal(w.status, 0);
  assert.ok(JSON.parse(w.stdout).path.startsWith(join(wt, '.speccode', 'memory')));
  const r = runCli(repo, 'read-memory', '--cwd', repo, '--branch', 'feature/alpha');
  assert.equal(r.json.memory, 'in-worktree'); // 主仓 cwd 也能读到 worktree 记忆(解析按 state)
  rmSync(repo, { recursive: true, force: true });
});

test('rename-memory adopts a topic from main into the registered worktree', () => {
  const repo = makeRepo();
  const wt = join(repo, 'wt1');
  spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/beta', '--json-stdin'],
    { cwd: repo, encoding: 'utf8', input: JSON.stringify({
      branch: 'feature/beta', type: 'feature', worktree: wt, merge_target: 'master',
      status: 'in_progress', created_at: '2026-01-01T00:00:00.000Z', initial_branch: 'master',
    }) });
  spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', '_exploring/topic-b', '--json-stdin'],
    { cwd: repo, encoding: 'utf8', input: JSON.stringify({ mode: 'replace', content: 'exploration notes' }) });
  const mv = spawnSync('node', [BIN, 'rename-memory', '--cwd', repo, '--branch', '_exploring/topic-b',
    '--to', 'feature/beta', '--json-stdin'], { cwd: repo, encoding: 'utf8', input: '{}' });
  assert.equal(mv.status, 0);
  assert.ok(JSON.parse(mv.stdout).path.startsWith(join(wt, '.speccode', 'memory')));
  assert.ok(!existsSync(join(repo, '.speccode', 'memory', '_exploring__topic-b.md')));
  rmSync(repo, { recursive: true, force: true });
});

test('list-memory aggregates main and worktree homes with home annotation', () => {
  const repo = makeRepo();
  const wt = join(repo, 'wt1');
  spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/gamma', '--json-stdin'],
    { cwd: repo, encoding: 'utf8', input: JSON.stringify({
      branch: 'feature/gamma', type: 'feature', worktree: wt, merge_target: 'master',
      status: 'in_progress', created_at: '2026-01-01T00:00:00.000Z', initial_branch: 'master',
    }) });
  spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', '_exploring/t-a', '--json-stdin'],
    { cwd: repo, encoding: 'utf8', input: JSON.stringify({ mode: 'replace', content: 'x' }) });
  spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'feature/gamma', '--json-stdin'],
    { cwd: repo, encoding: 'utf8', input: JSON.stringify({ mode: 'replace', content: 'y' }) });
  const l = runCli(repo, 'list-memory', '--cwd', repo);
  const byBranch = Object.fromEntries(l.json.files.map((f) => [f.branch, f]));
  assert.equal(byBranch['_exploring/t-a'].home, 'main');
  assert.equal(byBranch['feature/gamma'].home, 'worktree');
  assert.equal(byBranch['feature/gamma'].completed, false);
  assert.deepEqual(l.json.topics, ['_exploring/t-a'], 'topics 仍只派生自主仓目录');
  rmSync(repo, { recursive: true, force: true });
});

test('list-memory dedups by branch with the worktree home winning over a stale main copy', () => {
  const repo = makeRepo();
  const wt = join(repo, 'wt1');
  spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/dual', '--json-stdin'],
    { cwd: repo, encoding: 'utf8', input: JSON.stringify({
      branch: 'feature/dual', type: 'feature', worktree: wt, merge_target: 'master',
      status: 'in_progress', created_at: '2026-01-01T00:00:00.000Z', initial_branch: 'master',
    }) });
  // live copy:write-memory 按 state 登记解析,落在 worktree
  spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', 'feature/dual', '--json-stdin'],
    { cwd: repo, encoding: 'utf8', input: JSON.stringify({ mode: 'replace', content: 'live' }) });
  // stale main copy:write-memory 写不进主目录(EXDEV 双写/陈旧副本场景),直接落盘模拟
  mkdirSync(join(repo, '.speccode', 'memory'), { recursive: true });
  writeFileSync(join(repo, '.speccode', 'memory', 'feature__dual.md'), 'stale main copy');
  spawnSync('node', [BIN, 'write-memory', '--cwd', repo, '--branch', '_exploring/t-a', '--json-stdin'],
    { cwd: repo, encoding: 'utf8', input: JSON.stringify({ mode: 'replace', content: 'x' }) });
  const l = runCli(repo, 'list-memory', '--cwd', repo);
  const dual = l.json.files.filter((f) => f.branch === 'feature/dual');
  assert.equal(dual.length, 1, '同分支双 home 只留一条(worktree 胜出)');
  assert.equal(dual[0].home, 'worktree');
  assert.equal(dual[0].completed, false);
  assert.deepEqual(l.json.topics, ['_exploring/t-a']);
  rmSync(repo, { recursive: true, force: true });
});

// --- memory lifecycle prose 守卫:记忆归属 worktree;收尾 purge 是义务步 ---

test('memory lifecycle wording: no main-shared memory narrative; purge is mandated', () => {
  const skillsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills');
  const banned = [/多个 worktree 共享(一份|同一份) memory/, /主仓定位使同 feature 多 worktree 共享/];
  const finWt = readFileSync(join(skillsDir, 'finishing-worktree', 'SKILL.md'), 'utf8');
  // 不止检查 token 存在:purge 步必须排在 worktree remove 之前(否则收尾先删 worktree,记忆无处可清)
  const purgeIdx = finWt.indexOf('purge-memory');
  const removeIdx = finWt.indexOf('worktree remove');
  assert.ok(purgeIdx !== -1 && removeIdx !== -1 && purgeIdx < removeIdx,
    'finishing-worktree must purge before worktree remove');
  for (const name of readdirSync(skillsDir).sort()) {
    const md = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    for (const re of banned) assert.ok(!re.test(md), `skills/${name} still claims shared main memory`);
  }
});

test('lint-state verb: reports config + state warnings, exit 0', () => {
  const repo = makeRepo();
  mkdirSync(join(repo, '.speccode', 'state', 'branches'), { recursive: true });
  writeJsonAtomic(join(repo, '.speccode', 'config.json'), { version: 2, trunk: 'main', pr_tool: 'hub' });
  writeJsonAtomic(join(repo, '.speccode', 'state', 'branches', 'feature__bad.json'),
    { branch: 'feature/bad', type: 'feature', status: 'done' });
  const { code, json } = runCli(repo, 'lint-state', '--cwd', repo);
  assert.equal(code, 0);
  assert.ok(json.config.warnings.some((x) => x.includes('pr_tool')), 'config 侧 pr_tool 非法警告');
  assert.ok(!json.config.warnings.some((x) => x.includes('version')), 'version 不再产出警告');
  const bad = json.states.find((s) => s.branch === 'feature/bad');
  assert.ok(bad && bad.warnings.some((x) => x.includes('status')), 'state 侧 status 非法警告');
  rmSync(repo, { recursive: true, force: true });
});

test('write-state gate: branch key mismatch rejected without touching disk', () => {
  const repo = makeRepo();
  const r = spawnSync('node', [BIN, 'write-state', '--cwd', repo, '--branch', 'feature/a', '--json-stdin'],
    { encoding: 'utf8',
      input: JSON.stringify({ branch: 'feature/b', type: 'feature', status: 'in_progress', created_at: '2026-01-01T00:00:00.000Z' }) });
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).ok, false);
  assert.ok(JSON.parse(r.stdout).error.includes('branch'));
  assert.equal(existsSync(join(repo, '.speccode', 'state', 'branches', 'feature__a.json')), false, '拒绝时不落盘');
  rmSync(repo, { recursive: true, force: true });
});

test('lint-state: features dir ignored, corrupt JSON described without crashing', () => {
  const repo = makeRepo();
  mkdirSync(join(repo, '.speccode', 'state', 'branches'), { recursive: true });
  mkdirSync(join(repo, '.speccode', 'state', 'features'), { recursive: true });
  writeJsonAtomic(join(repo, '.speccode', 'state', 'features', 'feature__old.json'),
    { feature_branch: 'feature/old', status: 'in_progress', worktrees: {} });
  writeFileSync(join(repo, '.speccode', 'state', 'branches', 'feature__mangled.json'), '{oops');
  const { code, json } = runCli(repo, 'lint-state', '--cwd', repo);
  assert.equal(code, 0, 'lint 永不因坏数据 exit 1');
  assert.ok(!json.states.some((x) => x.branch === 'feature/old'), 'features 目录条目不出现');
  const mangled = json.states.find((x) => x.branch === 'feature/mangled');
  assert.ok(mangled && mangled.warnings.some((w) => w.includes('unparseable')));
  rmSync(repo, { recursive: true, force: true });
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
  const lint = runCli(repo, 'lint-state', '--cwd', repo);
  assert.equal(lint.code, 0);
  assert.deepEqual(lint.json.config.warnings, []);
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
  for (const kept of ['speccode new-branch-id --cwd .', 'speccode parse-branch --cwd . --branch', 'speccode default-branch --cwd .', 'speccode resolve-worktree-dir --cwd .',
    'git -C <主仓根> worktree add', '否则取 `<主仓根>/<worktree_dir>/<分支名>`', '**预填子变更状态表**', '| — | — | planned |',
    'feature-template.md', 'speccode/features/', 'kind: "integration"', 'MUST NOT 含 worktree 字段', 'onFeatureCreated', '不要求当前检出在']) {
    assert.ok(prose.includes(kept), `creating-feature must say: ${kept}`);
  }
});

test('creating-worktree routes numbered features to worktree/<id>-<title> and keeps the legacy parent path', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const md = readFileSync(join(skillsDir, 'creating-worktree', 'SKILL.md'), 'utf8');
  const prose = proseOf(md);
  for (const kept of ['## 判定路径', '## 编号路径', '## 旧式路径', '`kind` 为 `feature`', '`kind` 必须为 `sub`', '`kind: "legacy"`',
    'type: "worktree"', '单子变更的 feature 这一行即父标题', 'MUST NOT 询问', 'MUST NOT 自行挑一个', 'MUST NOT 静默取 `<父标题>`', '子变更状态表', 'in_progress', 'rename-memory --cwd . --branch _exploring/<slug>',
    'git -C <主仓根> worktree add', '否则取 `<主仓根>/<worktree_dir>/…`', 'git -C <feature worktree 根> add', 'git -C <主仓根> add',
    '请先 `/speccode:creating-feature`', 'MUST NOT 从 trunk 直接切出', 'MUST NOT 走旧式路径、MUST NOT 创建任何分支', '清单只在 feature worktree 里修改;从子变更 worktree 运行本命令一律报错退出']) {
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
    ['creating-feature', cf, 'kind: "integration", children: [], status: "in_progress", created_at, initial_branch: <主干>}'],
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
    ['creating-worktree', cw, 'merge_target: <feature 分支名>, status: "in_progress", created_at, initial_branch: <feature 分支名>}'],
    ['creating-worktree', cw, 'worktree: <新 worktree 的绝对路径>'],
    ['creating-worktree', cw, '编辑步骤 2 的清单文件的「子变更状态表」'],
    // creating-worktree, legacy path: checkout verified first, write-back path-limited
    ['creating-worktree', cw, '`<主仓根>` 的检出在 `<父实体分支>` 上'],
    ['creating-worktree', cw, 'git -C <主仓根> add speccode/features/<父 slug>/feature.md'],
    ['creating-worktree', cw, 'git -C <主仓根> commit -m "docs(speccode): checklist <父 slug> - start <slug>" -- speccode/features/<父 slug>/feature.md'],
  ]) assert.ok(md.includes(line), `${name} must carry: ${line}`);
});

// End-to-end rehearsals against a real temporary repository and the real engine. They verify
// the state that results when the skills' steps are carried out (worktrees, checklist, state
// files, reconcile): the verb calls are real; the git commands are the rehearsals' own (absolute
// worktree_dir, plain add), not read from the skill text — the anchoring rule (-C <主仓根>) is
// rehearsed separately by the two "relative worktree_dir" cases at the end.
function sh(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
}

test('numbered path: creating-feature then creating-worktree produce claimed worktrees, a checklist row and a worktree-typed state', () => {
  const repo = realpathSync(makeRepo());
  const wtDir = join(repo, '.speccode', 'worktrees');
  assert.equal(runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({
    version: 3, initialized_at: '2026-11-30T00:00:00.000Z', pr_tool: 'none', worktree_dir: wtDir,
  })).code, 0);

  // creating-feature: id, name, validation, worktree cut from the trunk, checklist commit, parent state
  const id = runCli(repo, 'new-branch-id', '--cwd', repo).json.id;
  assert.match(id, /^[0-9a-f]{8}$/);
  const feature = `feature/${id}-checkout-flow`;
  const parsed = runCli(repo, 'parse-branch', '--cwd', repo, '--branch', feature).json;
  assert.equal(parsed.kind, 'feature');
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  sh(repo, 'worktree', 'add', join(wtDir, feature), '-b', feature, trunk);
  const featureWt = join(wtDir, feature);
  const slug = `${id}-checkout-flow`;
  const skillsDir = join(__dirname, '..', 'skills');
  const tpl = readFileSync(join(skillsDir, 'creating-feature', 'feature-template.md'), 'utf8');
  mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
  writeFileSync(join(featureWt, 'speccode', 'features', slug, 'feature.md'), tpl.replace('<分支名 / 之后的部分>', slug));
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): feature ${slug} - checklist`);
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', feature, '--json-stdin', JSON.stringify({
    branch: feature, type: 'feature', kind: 'integration', children: [], status: 'in_progress',
    created_at: '2026-11-30T03:00:00.000Z', initial_branch: trunk,
  })).code, 0);
  let rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, [], 'the feature worktree is claimed by its parent state');

  // creating-worktree, numbered path: a single sub-change copies the parent title without asking
  const sub = `worktree/${id}-checkout-flow`;
  assert.equal(runCli(featureWt, 'parse-branch', '--cwd', featureWt, '--branch', feature).json.kind, 'feature', 'path decision keys off the checked-out branch');
  assert.equal(runCli(featureWt, 'parse-branch', '--cwd', featureWt, '--branch', sub).json.kind, 'sub');
  sh(featureWt, 'worktree', 'add', join(wtDir, 'worktree', slug), '-b', sub, feature);
  const subWt = join(wtDir, 'worktree', slug);
  const checklistPath = join(featureWt, 'speccode', 'features', slug, 'feature.md');
  let checklist = readFileSync(checklistPath, 'utf8');
  const tableHead = '| 子变更 | 分支 | 依赖 | 状态 | 说明 |\n|---|---|---|---|---|';
  assert.ok(checklist.includes(tableHead));
  checklist = checklist.replace(tableHead, `${tableHead}\n| ${slug} | ${sub} | — | in_progress | 待补充 |`);
  writeFileSync(checklistPath, checklist);
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): checklist ${slug} - start ${slug}`);
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', sub, '--json-stdin', JSON.stringify({
    branch: sub, type: 'worktree', worktree: subWt, merge_target: feature, status: 'in_progress',
    created_at: '2026-11-30T03:01:00.000Z', initial_branch: feature,
  })).code, 0);
  const lintSub = runCli(repo, 'lint-state', '--cwd', repo).json;
  const subState = lintSub.states.find((s) => s.branch === sub);
  assert.ok(subState, 'the sub-change state is readable');
  assert.deepEqual(subState.warnings, [], 'a worktree-typed state passes the shape lint without warnings');
  const parent = JSON.parse(readFileSync(join(repo, '.speccode', 'state', 'branches', `feature__${slug}.json`), 'utf8'));
  assert.deepEqual(parent.children, []);
  parent.children.push({ slug });
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', feature, '--json-stdin', JSON.stringify(parent)).code, 0);
  // read the state back from disk: the write gate must not have added or kept a worktree field on a parent entity
  const onDisk = JSON.parse(readFileSync(join(repo, '.speccode', 'state', 'branches', `feature__${slug}.json`), 'utf8'));
  assert.equal('worktree' in onDisk, false, 'the parent entity written to disk must not carry a worktree field');

  rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, []);
  assert.deepEqual(rec.features.map((f) => f.branch).sort(), [feature, sub].sort());
  // the sub-change worktree was cut from the feature tip before the row was written, so it
  // carries the checklist document without the row; the feature branch has the row
  assert.ok(existsSync(join(subWt, 'speccode', 'features', slug, 'feature.md')), 'the sub-change worktree inherits the checklist document from the feature branch');
  assert.ok(sh(featureWt, 'show', `${feature}:speccode/features/${slug}/feature.md`).includes(`| ${slug} | ${sub} | — | in_progress |`), 'the checklist row is committed on the feature branch');
  assert.equal(sh(subWt, 'rev-parse', '--abbrev-ref', 'HEAD'), sub);

  // negative control: drop the parent state and the feature worktree becomes an orphan
  assert.equal(runCli(repo, 'delete-state', '--cwd', repo, '--branch', feature).code, 0);
  rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, [featureWt]);
  for (const w of [subWt, featureWt]) sh(repo, 'worktree', 'remove', '--force', w);
  rmSync(repo, { recursive: true, force: true });
});

test('legacy path: a legacy integration parent still gets <type>/<slug> sub-branches and a checklist row when a checklist exists', () => {
  const repo = realpathSync(makeRepo());
  const wtDir = join(repo, '.speccode', 'worktrees');
  assert.equal(runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({
    version: 3, initialized_at: '2026-11-30T00:00:00.000Z', pr_tool: 'none', worktree_dir: wtDir,
  })).code, 0);
  const parentBranch = 'feature/git-native-flow';
  assert.equal(runCli(repo, 'parse-branch', '--cwd', repo, '--branch', parentBranch).json.kind, 'legacy');
  sh(repo, 'checkout', '-q', '-b', parentBranch);
  commitFile(repo, 'speccode/features/git-native-flow/feature.md', '# feature/git-native-flow — 清单文档\n\n## 子变更状态表\n\n| 子变更 | 分支 | 依赖 | 状态 | 说明 |\n|---|---|---|---|---|\n', 'checklist');
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', parentBranch, '--json-stdin', JSON.stringify({
    branch: parentBranch, type: 'feature', kind: 'integration', children: [], status: 'in_progress',
    created_at: '2026-11-29T10:17:03.515Z', initial_branch: 'master',
  })).code, 0);
  // path decision: the checked-out branch is legacy, so the parent comes from state
  const rec0 = runCli(repo, 'reconcile', '--cwd', repo).json;
  const parents = rec0.features.filter((f) => f.kind === 'integration' && runCli(repo, 'parse-branch', '--cwd', repo, '--branch', f.branch).json.kind === 'legacy');
  assert.deepEqual(parents.map((p) => p.branch), [parentBranch]);
  // and the engine classifies a sub-change branch as kind sub — its routing away from the
  // legacy path is prose, pinned by the creating-worktree guard above
  assert.equal(runCli(repo, 'parse-branch', '--cwd', repo, '--branch', 'worktree/a1b2c3d4-cart').json.kind, 'sub');

  const subBranch = 'feature/landing';
  const subWt = join(wtDir, subBranch);
  sh(repo, 'worktree', 'add', subWt, '-b', subBranch, parentBranch);
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', subBranch, '--json-stdin', JSON.stringify({
    branch: subBranch, type: 'feature', worktree: subWt, merge_target: parentBranch, status: 'in_progress',
    created_at: '2026-11-30T03:02:00.000Z', initial_branch: parentBranch,
  })).code, 0);
  const parent = JSON.parse(readFileSync(join(repo, '.speccode', 'state', 'branches', 'feature__git-native-flow.json'), 'utf8'));
  parent.children.push({ slug: 'landing' });
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', parentBranch, '--json-stdin', JSON.stringify(parent)).code, 0);
  // the legacy write-back first verifies the main checkout is on the parent-entity branch
  assert.equal(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), parentBranch, 'the main checkout is on the parent-entity branch');
  commitFile(repo, 'speccode/features/git-native-flow/feature.md', `# feature/git-native-flow — 清单文档\n\n## 子变更状态表\n\n| 子变更 | 分支 | 依赖 | 状态 | 说明 |\n|---|---|---|---|---|\n| landing | ${subBranch} | — | in_progress | 待补充 |\n`, 'docs(speccode): checklist git-native-flow - start landing');

  const rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, []);
  const child = rec.features.find((f) => f.branch === subBranch);
  assert.equal(child.merge_target, parentBranch);
  assert.equal(child.type, 'feature', 'the legacy path keeps the legacy type, not worktree');
  // the row was committed on the parent branch after the worktree was cut: the parent has
  // it now, and the sub-change worktree sees it on its next sync with the parent
  assert.ok(sh(repo, 'show', `${parentBranch}:speccode/features/git-native-flow/feature.md`).includes(`| landing | ${subBranch} | — | in_progress |`), 'the checklist row is committed on the parent branch');
  sh(repo, 'worktree', 'remove', '--force', subWt);
  rmSync(repo, { recursive: true, force: true });
});

test('a relative worktree_dir anchored at the main repo root keeps the worktree inside the managed directory from any cwd', () => {
  // Regression guard for the anchoring rule: worktree_dir is repo-root-relative by contract,
  // but `git worktree add` resolves a relative path against the cwd. creating-feature therefore
  // runs `git -C <主仓根> worktree add …`. This case replays that command from a subdirectory of
  // the main checkout; the plain form would land under the cwd and be invisible to reconcile.
  const repo = realpathSync(makeRepo());
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  assert.equal(runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({
    version: 3, initialized_at: '2026-11-30T00:00:00.000Z', pr_tool: 'none', worktree_dir: '.speccode/worktrees',
  })).code, 0);
  const dir = runCli(repo, 'resolve-worktree-dir', '--cwd', repo).json.dir;
  assert.equal(dir, '.speccode/worktrees', 'the verb returns the relative value verbatim');
  const mainRoot = dirname(sh(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
  assert.equal(mainRoot, repo);
  const feature = 'feature/a1b2c3d4-checkout-flow';
  mkdirSync(join(repo, 'sub', 'deeper'), { recursive: true });
  const cwd = join(repo, 'sub', 'deeper');
  // the anchored form creating-feature prescribes, run from the subdirectory (sh asserts the exit status)
  sh(cwd, '-C', mainRoot, 'worktree', 'add', join(dir, feature), '-b', feature, trunk);
  assert.ok(existsSync(join(repo, '.speccode', 'worktrees', feature, 'README.md')), 'the worktree lives under <main root>/<worktree_dir>');
  assert.ok(!existsSync(join(cwd, '.speccode')), 'nothing is created under the cwd');
  // with the parent state registered the worktree is claimed (not an orphan) from either cwd
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', feature, '--json-stdin', JSON.stringify({
    branch: feature, type: 'feature', kind: 'integration', children: [], status: 'in_progress',
    created_at: '2026-11-30T04:00:00.000Z', initial_branch: trunk,
  })).code, 0);
  assert.deepEqual(runCli(repo, 'reconcile', '--cwd', repo).json.orphans, [], 'claimed from the main root');
  assert.deepEqual(runCli(cwd, 'reconcile', '--cwd', cwd).json.orphans, [], 'and from the subdirectory');
  sh(repo, 'worktree', 'remove', '--force', join(repo, '.speccode', 'worktrees', feature));
  rmSync(repo, { recursive: true, force: true });
});

test('the numbered site of creating-worktree keeps the sub-change inside the managed directory from a subdirectory of the feature worktree', () => {
  // Regression guard for creating-worktree's own anchoring. Without -C <主仓根>, run from inside
  // the feature worktree with a relative worktree_dir, the sub-change worktree is nested INSIDE
  // the feature worktree — outside reconcile's managed root — and nothing turns red.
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
    'MUST NOT 读写 state 的 `pending_operation`',                  // stateless resume
    '`--resume` 与不带参数的运行 MUST 走同一张表',
    'MUST NOT 在主仓检出上 `git checkout` 编号 feature 分支',
    '状态改成 `done`',                                            // checklist write-back
    '-- speccode/features/<父 slug>/feature.md',                  // path-limited write-back commit
    'MUST NOT 在用户不知情的情况下 stash',
    'git -C <主仓根> worktree add --detach <临时目录> <目标分支>',  // fallback B, anchored
    'merge --ff-only --autostash <落地提交>',
    "speccode query-pr --cwd . --number <当前分支>",            // resume by head
    'MUST NOT 写 `pending_operation`',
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
  // before it is removed (git -C moves git's cwd, not the shell's); the trunk path still passes both
  // gates and reaches 清理/收尾; resume-by-head precedes PR creation; the temp checkout is a defined,
  // state-derivable location; the dirty predicate covers staged and untracked paths; the derivation
  // rows keep the checklist condition; state → completed happens before the worktree is removed
  const cdIdx = md.indexOf('MUST 先 `cd <主仓根>`'), firstRemove = md.indexOf('git -C <主仓根> worktree remove');
  assert.ok(cdIdx !== -1 && cdIdx < firstRemove, 'the shell leaves the sub-change worktree before the first worktree remove');
  assert.ok(!md.includes('cwd 已在子变更 worktree 之外'), 'the false "cwd is already outside the worktree" assertion must not come back');
  assert.ok(md.indexOf('子分支 state 置 `completed`') < firstRemove, 'the transitional state write happens while the worktree (and its cwd) still exist');
  for (const kept of [
    '仍 MUST 经「变更文档检查」与「全量测试门禁」',
    'MERGED → 「清理」(含过渡期 state 置 `completed`)→「收尾」',
    '`--resume` 时先按 head 查 PR',
    'MUST NOT 重复建 PR',
    '`<临时目录>` 为绝对路径:`<worktree_dir>` 相对时是 `<主仓根>/<worktree_dir>/landing-tmp-<子 slug>`,绝对时是 `<worktree_dir>/landing-tmp-<子 slug>`',
    'worktree remove --force <临时目录>`(不在 `git worktree list` 里则跳过',
    'MUST NOT 按前缀批删',
    '不做「跳过 squash 直接快进」的捷径',
    '或旧式的 `<子 slug>`',
    '`gh pr list --head <当前分支> --state all`',
    '`--resume` 只认**落点上**的 trailer',
    '`git -C <落点> diff --name-only --cached`',
    '`git -C <落点> ls-files --others --exclude-standard`',
    '复测一律重做',
    '清单行未翻成 `done` 之前 MUST NOT 进入「清理」',
    '只在落点检出上补回写',
    '条目 `kind:"integration"`',
    '尚未建 PR → 重新呈现三项菜单',
    '确认已合并 → 「清理」→「收尾」→ 第 8 项',
    '`fetch & pull` 失败仅警告,不阻断',
    '跳过 state 置 `completed` 那一步',
    // final review: the two main-spec behaviours the rewrite had dropped, and the commit form
    '建议先执行 /speccode:syncing 与 /speccode:archiving',
    '没有 `done`/`cancelled` 之外的行时建议下一步 `/speccode:finishing-feature`',
    '本节凡 `git -C <落点>` 一律是 `git -C <临时目录>`',
    '存在且 `speccode/changes/<slug>/` 不存在 → 通过',
    '存在(不论归档目录是否也在)',
    '或手工登记 state 后重跑',
    '并列出每个子变更的状态',
    '落地提交 MUST NOT 带路径限定',
    '`git -C <落点> commit -m "<第一行>" -m "<来源句>" -m "Speccode-Sub: <当前分支>"`',
    '没有条目 → 报错「子变更分支没有 state 登记,无法确定落点——请经 /speccode:creating-feature 或 /speccode:creating-worktree 创建,或手工登记 state 后重跑」',
    '第 3 步保留了 worktree(来源不满足)→ 跳过本步',
    '兜底时在 `<临时目录>`)上复跑',
    ',"pr_number":<PR 号>}',
    '冲突 → 停止并解决',
  ]) assert.ok(md.includes(kept), `finishing-worktree must say: ${kept}`);
  assert.ok(md.indexOf('`--resume` 时先按 head 查 PR') < md.indexOf('pr_tool 建 PR'), 'the trunk resume-by-head rule precedes PR creation');
  assert.ok(!md.includes('跳过 squash 直接快进。'), 'no reuse shortcut for a leftover temp checkout (it would skip the re-test and could fast-forward a stale commit)');
  // the three-option menu must be presented BEFORE anything is pushed or created, or "保留 worktree" cannot be honoured
  assert.ok(md.indexOf('先向用户呈现第 5–7 项的三项菜单') !== -1 && md.indexOf('先向用户呈现第 5–7 项的三项菜单') < md.indexOf('同步 base'), 'the menu is presented before the sync/push/PR steps');
});

test('finishing-worktree keeps purge ahead of worktree remove and drops the pending_operation writes', () => {
  const md = landingSkill('finishing-worktree');
  // ordered by the COMMAND, not by the phrase: the purge step's own parenthetical mentions
  // "worktree remove" in prose, so a phrase-based index would pass with the steps swapped
  const purgeIdx = md.indexOf('purge-memory'), removeIdx = md.indexOf('git -C <主仓根> worktree remove');
  assert.ok(purgeIdx !== -1 && removeIdx !== -1 && purgeIdx < removeIdx, 'purge-memory must precede worktree remove');
  // the retired state write must not come back as an instruction (a prohibition line is fine)
  const body = proseOf(md);
  const mentions = body.split('\n').filter((l) => l.includes('pending_operation'));
  assert.ok(mentions.length >= 1, 'the skill states that pending_operation is not used');
  for (const line of mentions) assert.ok(/MUST NOT/.test(line), `every mention of pending_operation must be a prohibition, got: ${line.slice(0, 80)}`);
  // and count occurrences on a text that still contains prohibition lines: a read instruction that
  // shares a line with a MUST NOT, or opens with a prohibition phrase, must not slip through
  const whole = md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');
  const occurrences = whole.split('pending_operation').length - 1;
  const prohibitions = (whole.match(/MUST NOT (?:读写 state 的 |写 )`pending_operation`/g) || []).length;
  assert.ok(occurrences > 0 && occurrences === prohibitions, `every occurrence of pending_operation must be a prohibition (occurrences ${occurrences}, prohibitions ${prohibitions})`);
});

test('finishing-feature gates on the checklist plus trailers, archives the checklist, and resumes by head', () => {
  const md = landingSkill('finishing-feature');
  for (const kept of [
    '每行状态 MUST ∈ {`done`, `cancelled`}',
    "git -C <feature worktree 根> log --grep='^Speccode-Sub: <该行分支列的分支名>$' --format=%h",
    '先经 `/speccode:finishing-worktree --resume` 补齐',
    '两道门禁都过才放行',
    'speccode/archive/<YYYY-MM-DD>-<父 slug>-feature',
    '**绝不叠加第二个日期**',
    'git -C <feature worktree 根> commit -m "docs(speccode): archive feature <父 slug>" -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature',
    'MUST NOT 读写 state 的 `pending_operation`',
    "speccode query-pr --cwd . --number <feature 分支>",
    'MUST NOT 创建 `-complete` 分支',
    'HEAD MUST 已在 trunk',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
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
  for (const step of ['delete-state', 'purge-memory', 'onFeatureFinished']) {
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
    '`branch -D` 之前 MUST 先按第 5 步切回 `<default-branch>`',
    '本节在「推导进度」表落在「清单目录存在(未归档)」且去向为「门禁 → 归档 → 建 PR」的那一行时全部执行',
    '按 head 查不到 PR(`state` 为 `UNKNOWN` 或 `ok:false`)',
    '仅当 `git -C <主仓根> status --porcelain -- speccode/features/<父 slug>` 非空时停止',
    'commit --allow-empty -m "chore: record landed sub-change (<分支名>)"',
    '先向用户呈现第 5–7 项的三项菜单',
    'mkdir -p <feature worktree 根>/speccode/archive',
    'cp -R <feature worktree 根>/speccode/features/<父 slug>/. ',
    '| speccode run-hook --cwd . --event onPrOpened',
    '省略时连同前面的逗号一起去掉',
    '旧式 → `features` 里 `branch` 以 `/<slug>` 结尾的条目',
    'MUST NOT 改变既有检出的 HEAD',
    '视为收尾进行到一半',
    '提示先经 `/speccode:finishing-worktree` 完成该子变更',
    '清单为空(没有数据行)且 feature 分支上没有本 feature 的 trailer → 放行',
    // re-review: no menu bypass after 保留 worktree; pathspec on the backfill commit; the half-done
    // rerun; the no-checklist legacy feature; origin ref fallback; archive overwrite rule
    '尚未建 PR → 回到「单 PR 流程」开头(重新呈现三项菜单',
    '-m "Speccode-Sub: <分支名>" -- speccode/features/<父 slug>`',
    '等于当前检出根 `$(git rev-parse --show-toplevel)` 的那一项不算',
    '或查到的 PR 已关闭未合并(`CLOSED`)',
    '清单未归档却有开着的 PR(异常)',
    '清单未归档却有已合并的 PR(异常)',
    'MUST NOT 归档或再建',
    'MUST NOT 自动归档或再建',
    '旧式集成分支无 worktree,跳过 worktree remove;否则',
    '从第 0 步 `cd <主仓根>` 开始,第 1 步已做过则跳过',
    '清单目录与归档目录都不存在(清单机制之前创建的旧式集成分支)',
    '`MERGED` → 同第 1 行进「收尾」',
    '查不到 → 同第 4 行的三选一',
    '向用户确认这是收尾进行到一半',
    '补记前 `git -C <feature worktree 根> status --porcelain -- speccode/features/<父 slug>` 非空',
    '不存在时先 `git -C <主仓根> fetch origin <default-branch>`',
    '同名文件以现清单为准',
    '已在第 4 步切回的只做 `fetch` + `pull`',
    '清单目录不存在(无清单的旧式集成分支)→ 跳过归档',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
  assert.ok(md.indexOf('## 推导进度') < md.indexOf('## 门禁'), 'progress is derived before the gates run (the checklist no longer exists after the archive)');
  assert.ok(md.indexOf('先向用户呈现第 5–7 项的三项菜单') < md.indexOf('同步 base'), 'the menu is presented before the sync/push/PR steps');
});

test('finishing-feature never instructs a pending_operation write or a -complete branch', () => {
  const md = landingSkill('finishing-feature');
  const body = proseOf(md);
  const mentions = body.split('\n').filter((l) => l.includes('pending_operation'));
  assert.ok(mentions.length >= 1, 'the skill states that pending_operation is not used');
  for (const line of mentions) assert.ok(/MUST NOT/.test(line), `every mention of pending_operation must be a prohibition, got: ${line.slice(0, 80)}`);
  // and count occurrences on a text that still contains prohibition lines: a read instruction that
  // shares a line with a MUST NOT, or opens with a prohibition phrase, must not slip through
  const whole = md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');
  const occurrences = whole.split('pending_operation').length - 1;
  const prohibitions = (whole.match(/MUST NOT (?:读写 state 的 |写 )`pending_operation`/g) || []).length;
  assert.ok(occurrences > 0 && occurrences === prohibitions, `every occurrence of pending_operation must be a prohibition (occurrences ${occurrences}, prohibitions ${prohibitions})`);
  // the two retired operations are named as prohibitions, never as instructions
  assert.ok(md.includes('MUST NOT 创建 `-complete` 分支'), 'no -complete branch is ever created');
  assert.ok(md.includes('MUST NOT 执行 `git rm --cached` 类文档剥离'), 'no document stripping');
  for (const line of body.split('\n').filter((l) => l.includes('-complete') || l.includes('git rm --cached'))) {
    assert.ok(/MUST NOT/.test(line), `every mention of -complete / git rm --cached must be a prohibition, got: ${line.slice(0, 80)}`);
  }
});

// End-to-end rehearsals of the landing commands' git facts in a real temporary repository:
// squash with a trailer inside the feature worktree, exact trailer detection, the checklist
// write-back, the "already landed" derivation, the finishing-feature gate and the archive move.
// They run their own git commands (the anchored forms the skills prescribe) against real repos.
function landingRepo() {
  // main checkout on trunk + a numbered feature worktree with a checklist + a sub-change worktree
  const repo = realpathSync(makeRepo());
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

test('landing a sub-change: squash with the Speccode-Sub trailer inside the feature worktree, then exact detection and the checklist write-back', () => {
  const { repo, trunk, mainRoot, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo();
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
  rmSync(repo, { recursive: true, force: true });
});

test('the old landing form is refused by git when the feature is checked out in its own worktree', () => {
  const { repo, trunk, feature, featureWt } = landingRepo();
  const r = spawnSync('git', ['checkout', feature], { cwd: repo, encoding: 'utf8' });
  assert.notEqual(r.status, 0, 'git refuses to check out a branch that is held by another worktree');
  assert.match(r.stderr, /already used by worktree/);
  assert.equal(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), trunk, 'the main checkout is unchanged');
  sh(repo, 'worktree', 'remove', '--force', join(repo, '.speccode', 'worktrees', 'worktree', 'a1b2c3d4-cart'));
  sh(repo, 'worktree', 'remove', '--force', featureWt); sh(repo, 'branch', '-D', feature); sh(repo, 'branch', '-D', 'worktree/a1b2c3d4-cart');
  rmSync(repo, { recursive: true, force: true });
});

test('the finishing-feature gate: every row done or cancelled, every done row with its trailer; the four cases and the empty table', () => {
  const { repo, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo();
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
  sh(featureWt, 'mv', `speccode/features/${slug}`, `speccode/archive/2026-11-30-${slug}-feature`);
  sh(featureWt, 'commit', '-m', `docs(speccode): archive feature ${slug}`, '--', `speccode/features/${slug}`, `speccode/archive/2026-11-30-${slug}-feature`);
  assert.ok(existsSync(join(featureWt, 'speccode', 'archive', `2026-11-30-${slug}-feature`, 'feature.md')), 'the checklist is archived under the -feature directory');
  assert.ok(!existsSync(join(featureWt, 'speccode', 'features', slug)), 'the live checklist directory is gone');
  sh(repo, 'worktree', 'remove', '--force', subWt); sh(repo, 'worktree', 'remove', '--force', featureWt);
  sh(repo, 'branch', '-D', feature); sh(repo, 'branch', '-D', sub);
  rmSync(repo, { recursive: true, force: true });
});

// ---- testing: the test-branch loop (prose guards + a rehearsal in a real repo) ----

function testingSkill() {
  return readFileSync(join(__dirname, '..', 'skills', 'testing', 'SKILL.md'), 'utf8');
}

// the git and engine behaviour the testing command prescribes, modelled on a real repo:
// main checkout on trunk + a numbered feature worktree (checklist + parent state) + two
// sub-change worktrees with one commit each; everything lives under the default worktree_dir
function testingRepo() {
  const repo = realpathSync(makeRepo());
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
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', feature, '--json-stdin', JSON.stringify({
    branch: feature, type: 'feature', kind: 'integration', children: [], status: 'in_progress',
    created_at: '2026-12-01T03:00:00.000Z', initial_branch: trunk,
  })).code, 0);
  const subs = {};
  for (const [branch, file, content] of [[cart, 'a.txt', 'l1\nl2\nl3\n'], [pay, 'b.txt', 'b\n']]) {
    sh(repo, 'worktree', 'add', join(wtDir, branch), '-b', branch, feature);
    const w = join(wtDir, branch);
    writeFileSync(join(w, file), content);
    sh(w, 'add', file);
    sh(w, 'commit', '-m', `add ${file}`);
    assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', branch, '--json-stdin', JSON.stringify({
      branch, type: 'worktree', worktree: w, merge_target: feature, status: 'in_progress',
      created_at: '2026-12-01T03:00:00.000Z', initial_branch: feature,
    })).code, 0);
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
    '不带编号、不登记 state',
    '状态 ∉ {`done`, `cancelled`}',
    'MUST NOT 用 `--fixed-strings`',
    // spec-level sentences pinned whole (Task 1 review): conflict policy, rebuild prompt, cleanup steps
    'MUST NOT 在测试分支上解决冲突并提交',
    '报告冲突的子变更与文件并停止',
    '`git -C <测试 worktree> status --porcelain` 非空 → 提示这些改动将被丢弃',
    '`git -C <主仓根> branch -D <测试分支>`',
    '询问是否删远端分支(用户同意才 `git -C <主仓根> push origin --delete <测试分支>`)',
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
    '(该条目没有 `merge_target` = 直接以 trunk 为目标的子变更 → 报错「该子变更没有 feature,不适用本命令」并退出)',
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
    '`orphans` 非空 → 告知用户,不阻断', '`conflicts` 非空 → 报告并退出',
    '当前检出的分支在返回的 `features` 里的条目 `kind:"integration"` → `<feature 分支>` = 当前分支',
    '列出候选(`kind:"integration"` 的条目)让用户选',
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
    '(本轮重建过 → 加 `--force-with-lease`)', '不轮询', 'MUST NOT 推送测试分支',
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
    'git -C <主仓根> push -u origin <测试分支>',
    '对每个所选子变更,按清单行顺序:',
    '分支列不是 `—` 且分支存在(`git -C <主仓根> rev-parse --verify --quiet <分支>` 成功)',
    '`git -C <测试 worktree> clean -fd`(默认否)',
    '(已是 `testing` 的不动;',
    '全部合入后触发 onTestMerged 钩子(失败仅警告,不阻断)',
    '向用户呈现,默认第 1 项:',
    '在 `<写回位置>` 里把每个被合入子变更的行翻成 `testing`',
    '回写前 `git -C <写回位置> status --porcelain -- speccode/features/<父 slug>` 非空 → 报告并请用户先处理',
    '该提交 MUST NOT 写进清单的变更记录',
    '有条目但不是父实体(在子变更 worktree 里)→ `<feature 分支>` = 该条目的 `merge_target`',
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
    '普通推送被拒(non-fast-forward——远端还是此前某轮重建前的历史)→ 加 `--force-with-lease` 重推一次',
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
  assert.ok(!/每 30s|query-pr/.test(md), 'testing never polls');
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
    'speccode reconcile --cwd . --advance-pr', 'speccode resolve-worktree-dir --cwd .',
    'speccode default-branch --cwd .', 'speccode read-config --cwd .',
    'MUST NOT 自动删除',
    // the repo-root definition is the engine's (git-common-dir), so it is right from a linked worktree too
    '`$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`',
  ]) assert.ok(body.includes(kept), `testing must say: ${kept}`);
  // the test branch name is never fed to parse-branch (not a numbered name; parse-branch rejects it)
  assert.ok(!/parse-branch/.test(md), 'testing never depends on parse-branch for the test branch');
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
  // AGENTS.md: the count AND the cross-file invariants of the test-branch loop (reconcile exception, naming, the loop itself)
  const agents = readFileSync(join(__dirname, '..', 'AGENTS.md'), 'utf8');
  assert.ok(agents.includes('23 个 slash 命令') && !agents.includes('22 个 slash 命令'), 'AGENTS.md counts 23 commands');
  for (const kept of ['**测试分支循环(`testing`,可选)**', '`<worktree_dir>/test/` 下的测试 worktree 除外', 'creating-worktree / finishing-worktree / finishing-feature / testing 等;`status` 例外', 'MUST NOT squash,反复 squash 会 add/add 冲突', '清单行合入即翻 `testing`、落地才翻 `done`']) {
    assert.ok(agents.includes(kept), `AGENTS.md must say: ${kept}`);
  }
  const changelog = readFileSync(join(__dirname, '..', 'CHANGELOG.md'), 'utf8').split('## [0.8.0]')[0];
  assert.ok(changelog.includes('/speccode:testing') && changelog.includes('onTestMerged'), 'CHANGELOG announces testing and its events under [Unreleased]');
});

test('the test-branch loop in a real repo: real merges keep history, a re-merge after a fix is clean, a conflict aborts cleanly, rebuild and clean', () => {
  const r = testingRepo();
  const { repo, trunk, wtDir, feature, cart, pay, cartWt, featureWt } = r;
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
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
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', gift, '--json-stdin', JSON.stringify({
    branch: gift, type: 'worktree', worktree: giftWt, merge_target: feature, status: 'in_progress',
    created_at: '2026-12-01T03:00:00.000Z', initial_branch: feature,
  })).code, 0);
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
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', giftB, '--json-stdin', JSON.stringify({
    branch: giftB, type: 'worktree', worktree: giftBWt, merge_target: feature, status: 'in_progress',
    created_at: '2026-12-01T03:00:00.000Z', initial_branch: feature,
  })).code, 0);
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
  // reconcile must not report the unregistered test worktree, while a stray sibling still is an orphan
  let rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, [], 'the test worktree is recognised by path, not reported as an orphan');
  const stray = join(wtDir, 'stray');
  sh(repo, 'worktree', 'add', stray, '-b', 'feature/stray', trunk);
  rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.equal(rec.orphans.length, 1, `only the stray worktree is an orphan, got ${JSON.stringify(rec.orphans)}`);
  assert.ok(rec.orphans[0].includes('stray'));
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
  rmSync(repo, { recursive: true, force: true });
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
    '**位置判定**(按清单推导,不依赖 state)',
    '成功 → **feature 内**(编号 feature 与旧式集成分支同一规则)', '清单分支列含 `<当前分支>` → **子变更内**', '否则 → **总览**',
    '说明「这是测试 worktree,可丢弃」,按**总览**显示',
    '经 `/speccode:creating-worktree` 开工', '可选 `/speccode:testing`,再 `/speccode:finishing-worktree`',
    '先经 `/speccode:finishing-worktree --resume` 补齐', '发 PR 前全表必须清零(`finishing-feature`)',
    'git -C <主仓根> worktree list --porcelain', 'git -C <主仓根> branch --merged <测试分支>',
    '全部 `done` / `cancelled` 且无待确认 → `/speccode:finishing-feature`',
    '「当前没有在飞的 feature」', '「未登记的 worktree」',
    '标注「过渡期(state 仍在)」,置于派生报告之后', '以派生报告为准并提示',
    '`speccode reconcile --cwd . --advance-pr`', '`speccode lint-state --cwd .`', '`speccode list-memory --cwd .`',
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
    '报告 `orphans` / `conflicts`(若有),提示如何处理', '一行提示可经 purge-memory 清理',
    'lite 模式(无引擎)下本命令照常运行——派生报告是纯 git,只是跳过「过渡期块」', '多于一个 → 全部列出并请用户选',
    '6. **下一步**(按顺序取第一条命中的):有待确认条目 → 先确认或驳回;有 `planned` 行 → 下一个子变更经 `/speccode:creating-worktree`;', '(按顺序取第一条命中的)', '分支列有分支名而 `git -C <主仓根> rev-parse --verify --quiet <分支>` 失败 = 已被丢弃:要放弃就按清单「约定」改行 `cancelled` 并写带标签的记录条目,要继续就经 `/speccode:creating-worktree` 重开',
    '失败 → 「无」;存在 → ', '(有待确认条目先确认或驳回)', '已归档未落地(非 `testing` 行)→ 可选 `/speccode:testing`',
    '里路径在 `<worktree_dir>` 下、却不属于任何在飞 feature 的 worktree → 单独一行「未登记的 worktree」提示。', ',其 `/` 之后的部分记作 `<当前 slug>`',
    '(旧式集成分支把 `<feature 分支>` 换成 `origin/<default-branch>..<feature 分支>`,没有远端引用时 `<default-branch>..<feature 分支>`)', '(三处共用;清单不存在 → 相应段落标「无清单」;', '`origin/<default-branch>` 不存在时改用本地 `<default-branch>`,两者都没有则一致性一项标「无法核对范围」(只读命令不 fetch)',
    '非空 → 报告一行,不阻断。', '- 只读:MUST NOT 调用任何写 verb(过渡期的对账 `--advance-pr` 自愈除外),MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。',
    '只读——除过渡期的对账自愈外无副作用:',
    // Task 3 review: exclusions, the lite declaration, the read-only reverse check, one-sentence disambiguations,
    // grouping by the checklist's branch column, labels, next steps — each pin kills a mutant that survived before
    '`<worktree_dir>/test/` 的测试 worktree 与在飞 feature 自己的 worktree 不算未登记', '(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径,比较前两边取 realpath)', '并声明「lite 模式:未做对账与状态推进」',
    '派生报告末尾一行 config 摘要:`trunk / pr_tool`(lite 也打印)', '`--merged` 只列 tip 已在测试分支里的分支——合入后又有新提交的子变更分支不在列表里',
    '`<父编号>` = `<父 slug>` 开头的 8 位十六进制', '分支列 `—` 的行标「尚未开工」', '(两者都没有 → 标「无变更文档」)', '某段缺失 → 该段按空处理并提示「清单缺该段」',
    '不含表头与分隔行', '(`testing` 行且分支仍在 → 测试通过后 `/speccode:finishing-worktree`,或重跑 `/speccode:testing`;', '分支列为 `—` 的行视为无 trailer',
    '对账返回的 `features` 里按 `branch` 对应清单分支列的条目的 `status`',
    '(分支名在该 feature 清单分支列里的)', '里分支名等于清单分支列的那些,各自路径', '`git -C <主仓根> branch --merged <测试分支>` 与各在飞 feature 清单分支列的交集',
    '存在则列出它已包含的在飞子变更分支', '没有 → 「未检出」', '`<default-branch>` 按锚点段降级', ',没有标签 = feature 级——',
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
  assert.equal((md.match(/^>.*\n/gm) || []).length, 10, 'the only blockquote is the anchor');
  const invoked = [...new Set([...body.matchAll(/speccode ([a-z-]+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(invoked, ['default-branch', 'lint-state', 'list-memory', 'read-config', 'reconcile', 'resolve-worktree-dir'], 'status invokes only read verbs (plus reconcile --advance-pr)');
  assert.ok(!/write-state|write-memory|write-config|backup-config|delete-state|rename-memory/.test(body), 'no write verb is named at all');
  assert.equal(countIn(body, 'purge-memory'), 1, 'purge-memory appears only as the clean-up hint');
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
  const order = ['## 前置', '## 子变更内', '## feature 内', '## 总览', '## 过渡期块', '## 护栏'].map(at);
  assert.ok(order.every((v, k) => k === 0 || v > order[k - 1]), 'sections run 前置 → 子变更内 → feature 内 → 总览 → 过渡期块 → 护栏');
  assert.ok(md.slice(at('## 过渡期块'), at('## 护栏')).includes('lite 模式跳过'), 'the transitional block is skipped in lite mode');
  const trans = md.slice(at('## 过渡期块'), at('## 护栏'));
  assert.ok(!/lite 模式下本块/.test(trans), 'the transitional block never runs in lite mode');
  assert.ok(!trans.includes('config 摘要'), 'the config summary is not a state line — printed in every mode, outside the transitional block');
  // 前置 steps run in a fixed order
  const pre = md.slice(at('## 前置'), at('## 子变更内'));
  const po = ['0. **lite 门**', '1. `speccode read-config', '2. 取主仓根与分支', '3. **清单解析**', '4. **在飞 feature**', '5. **落地判定**', '6. **位置判定**'].map((x) => pre.indexOf(x));
  assert.ok(po.every((i) => i !== -1) && po.every((v, k) => k === 0 || v > po[k - 1]), '前置 runs lite 门 → read-config → roots → parse → in-flight → landed → position');
  // the feature 内 report items run in a fixed order
  const fin = md.slice(at('## feature 内'), at('## 总览'));
  const fo = ['1. **进度**', '2. **一致性**', '3. **待确认条目**', '4. **在飞的子变更 worktree**', '5. **测试分支**', '6. **下一步**'].map((x) => fin.indexOf(x));
  assert.ok(fo.every((i) => i !== -1) && fo.every((v, k) => k === 0 || v > fo[k - 1]), 'feature 内 runs 进度 → 一致性 → 待确认 → worktree → 测试分支 → 下一步');
});

test('the confirmation gates read the checklist on the feature branch and block on pending entries', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const fw = readFileSync(join(skillsDir, 'finishing-worktree', 'SKILL.md'), 'utf8');
  const gate = fw.indexOf('## 确认门禁(落地前,两条路径共用)');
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
    '7. **保留 worktree**:不合并不清理,state 不动,清单行不动(`testing` 行不翻回、不翻 `done`)', '回写已做,清理未做 | 复测 → 清理 → 收尾 |', 'MUST NOT 创建提交或改动任何文件', '展示分支名、完整 commit 列表、worktree 路径 → 用户逐字输入 `discard`',
    '| 无 trailer,子变更分支存在 | 尚未落地 | 确认门禁 → 变更文档检查 → 测试门禁 → squash → … |',
    '**先经「确认门禁」,仍 MUST 经「变更文档检查」与「全量测试门禁」**',
    '- 确认门禁只读:MUST NOT 自动改清单,归属只看括号标签。',
    '→ 文件不存在(没有清单的旧式 feature,或目标为 trunk)→ 跳过本节;否则只取「变更记录」段里以 `- [ ]` 开头的行',
    '(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<子 slug>`)',
    '丢弃不翻清单行;要取消该子变更,再按清单「约定」在 feature 分支上把行改成 `cancelled` 并写一条带标签的变更记录条目(同一提交,路径限定)。',
  ]) assert.ok(fw.includes(kept), `finishing-worktree must say: ${kept}`);
  assert.ok(!fw.includes('跳过「确认门禁」'), 'no path is excluded from the confirmation gate');
  const ff = readFileSync(join(skillsDir, 'finishing-feature', 'SKILL.md'), 'utf8');
  for (const kept of [
    '2. **待确认门禁**:读同一清单的「变更记录」段:任何以 `- [ ]` 开头的条目(有无归属标签都算)非空 → 阻止,逐条列出并标注归属(括号标签里的子变更;无标签 = feature 级)',
    '提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」。MUST NOT 自动改清单。', '补齐」。MUST NOT 自动改清单。',
    '落在「无清单」那一行时只执行第 4 条',
    '读清单前先按护栏确认检出无未提交改动(编号 feature:整个 worktree;旧式:`speccode/features/<父 slug>` 下),有 → 报告并停止', '各条逐项检查,汇总全部未过项后一次列出并退出(第 3 条的补记例外照该条:列出后经用户确认再补记、重跑)',
    '残留 worktree → 提示先清理', '任一 `pending` / `in_progress` / `pr_open` → 阻止并列出', '有 trailer 而清单行不是 `done` → 同样阻止并列出', '清单说 `done` 而无 trailer → 阻止,逐行列出',
    '里每个分支名都 MUST 对应一个 `done` 行', '(有 slug 无子 state = `pending`)',
    '- MUST NOT 在清单门禁、待确认门禁或 state 门禁未过时归档或建 PR。',
  ]) assert.ok(ff.includes(kept), `finishing-feature must say: ${kept}`);
  const items = ['1. **清单门禁**', '2. **待确认门禁**', '3. **不一致即阻止**', '4. **过渡期 state 门禁**'].map((s) => ff.indexOf(s));
  assert.ok(items.every((i) => i !== -1) && items.every((v, k) => k === 0 || v > items[k - 1]), 'the gate items run 清单门禁 → 待确认门禁 → 不一致即阻止 → state 门禁');
  assert.ok(!ff.includes('2. **不一致即阻止**') && !ff.includes('3. **过渡期 state 门禁**'), 'the old numbering is gone');
  // every numbered cross-reference points at the item it names: the renumbering moved 不一致即阻止 to 3 and the state gate to 4
  for (const kept of ['(有 trailer 而表为空按第 3 条反向检查阻止)', '只跑「门禁」第 4 条(过渡期 state 门禁)']) {
    assert.ok(ff.includes(kept), `finishing-feature cross-reference must say: ${kept}`);
  }
  for (const stale of ['按第 2 条反向检查', '只跑「门禁」第 3 条', '只执行第 3 条']) assert.ok(!ff.includes(stale), `stale gate-item number is gone: ${stale}`);
  assert.ok(ff.includes('两道门禁都过才放行'), 'the checklist side and the state side both have to pass');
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
    '当前分支上有清单 → feature 内;被在飞 feature 的清单分支列收录 → 子变更内;否则总览', '并以「已驳回:」开头且保留', ',只读;过渡期的 state 行', 'lite 模式跳过',
    '确认与驳回都只在 feature 分支上改(路径限定提交)', '`status` 例外:派生报告之后才在「过渡期块」里对账,lite 模式不对账',
    // final review A (stale siblings) + B (polarity)
    '`/speccode:status` 不再从 children / state 渲染,改按清单与 trailer 派生', '且「变更记录」无待确认条目(过渡期同时看父实体 children 全 completed)',
    '清单行状态词表 `planned | in_progress | testing | done | cancelled`', '数据全部来自 git 与清单文档,位置判定也按清单(',
    '`finishing-worktree` 经 `git show` 读 feature 分支上的清单,`finishing-feature` 在 feature 的检出里读']) {
    assert.ok(agents.includes(kept), `AGENTS.md must say: ${kept}`);
  }
  const changelog = readFileSync(join(__dirname, '..', 'CHANGELOG.md'), 'utf8').split('## [0.8.0]')[0];
  for (const kept of ['**BREAKING** `/speccode:status` 输出改版', '变更记录条目规则与两道确认门禁', '不再按 state 渲染分支列表与 `pending_operation`', '两者都不自动改清单',
    '升级路径:依赖旧输出格式的脚本改为读清单文档', '按剩余 `planned` 行分别引导', 'lite 模式跳过',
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
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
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
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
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
