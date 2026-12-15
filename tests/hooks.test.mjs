import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HOOK_EVENTS, buildHookPayload, runHook } from '../lib/hooks.mjs';

// the real spawn path runs its hooks in a scratch directory and must not leave payload directories behind
const scratchDir = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'speccode-hooks-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
// payload directories carry the creating process's pid: other test files run in their own processes and
// may be inside a hook at the same moment, so the leftover check below only looks at this process's
const payloadDirs = () => readdirSync(tmpdir()).filter((f) => f.startsWith(`speccode-hook-${process.pid}-`));
// file descriptors are a process-wide resource and the MCP front end is long-lived: every hook must close
// the payload file it opened (/dev/fd lists the open descriptors on Linux and macOS)
const openFdCount = () => {
  try { return readdirSync('/dev/fd').length; } catch { return null; }
};

test('HOOK_EVENTS has exactly the 16 fixed events', () => {
  assert.deepEqual([...HOOK_EVENTS].sort(), [
    'onExplored', 'onFeatureCreated', 'onWorktreeCreated', 'onProposed', 'onBrainstormed', 'onPlanned', 'onTaskCompleted',
    'onCodeReviewRequested', 'onCodeReviewCompleted', 'onWorktreeFinished', 'onFeatureFinished', 'onPrOpened', 'onSynced', 'onArchived',
    // testing: one notification when the real merges are done, one per test-source result
    'onTestMerged', 'onTested',
  ].sort());
});

test('buildHookPayload fills the envelope and merges caller fields', () => {
  const p = buildHookPayload('onProposed', { command: 'proposing', feature_branch: 'feature/x' },
    { repoRoot: '/repo', cwd: '/repo/wt' });
  assert.equal(p.event, 'onProposed');
  assert.equal(p.repo_root, '/repo');
  assert.equal(p.cwd, '/repo/wt');
  assert.equal(p.command, 'proposing');
  assert.equal(p.feature_branch, 'feature/x');
  assert.ok(!Number.isNaN(Date.parse(p.timestamp)));
});

test('buildHookPayload envelope fields are authoritative over caller fields', () => {
  const p = buildHookPayload('onProposed',
    { event: 'onArchived', timestamp: 'bogus', repo_root: '/fake', cwd: '/fake', command: 'proposing' },
    { repoRoot: '/repo', cwd: '/repo/wt' });
  assert.equal(p.event, 'onProposed');
  assert.equal(p.repo_root, '/repo');
  assert.equal(p.cwd, '/repo/wt');
  assert.notEqual(p.timestamp, 'bogus');
  assert.equal(p.command, 'proposing');
});

test('runHook no-ops when event not configured', () => {
  assert.deepEqual(runHook({}, 'onProposed', {}), { ran: false, ok: true });
  assert.deepEqual(runHook({ hooks: {} }, 'onProposed', {}), { ran: false, ok: true });
});

test('runHook warns on unknown event name (typo guard)', () => {
  const r = runHook({ hooks: { onProposed: 'x' } }, 'onProposedd', {});
  assert.equal(r.ran, false);
  assert.equal(r.ok, true);
  assert.ok(r.warning.includes('onProposedd'));
});

test('runHook executes configured command via sh -c with JSON on stdin', () => {
  const calls = [];
  const spawn = (command, input) => { calls.push({ command, input }); return { code: 0 }; };
  const r = runHook({ hooks: { onSynced: 'cat >> /tmp/h.log' } }, 'onSynced',
    { event: 'onSynced', cwd: '/repo' }, { spawn });
  assert.deepEqual(r, { ran: true, ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, 'cat >> /tmp/h.log');
  assert.deepEqual(JSON.parse(calls[0].input), { event: 'onSynced', cwd: '/repo' });
});

test('runHook newline-terminates the JSON payload on stdin', () => {
  const calls = [];
  const spawn = (command, input) => { calls.push({ command, input }); return { code: 0 }; };
  const r = runHook({ hooks: { onSynced: 'cat >> /tmp/h.log' } }, 'onSynced',
    { event: 'onSynced', cwd: '/repo' }, { spawn });
  assert.deepEqual(r, { ran: true, ok: true });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].input.endsWith('\n'), 'hook stdin input must end with a newline');
  assert.deepEqual(JSON.parse(calls[0].input), { event: 'onSynced', cwd: '/repo' });
});

test('runHook reports non-zero exit without throwing', () => {
  const spawn = () => ({ code: 1, stderr: 'boom' });
  const r = runHook({ hooks: { onArchived: 'false' } }, 'onArchived', {}, { spawn });
  assert.equal(r.ran, true);
  assert.equal(r.ok, false);
  assert.equal(r.exitCode, 1);
});

test('runHook falls back to exit code in error when stderr is empty', () => {
  const spawn = () => ({ code: 3, stderr: '' });
  const r = runHook({ hooks: { onArchived: 'exit 3' } }, 'onArchived', {}, { spawn });
  assert.equal(r.ran, true);
  assert.equal(r.ok, false);
  assert.equal(r.exitCode, 3);
  assert.equal(r.error, 'exit code 3');
});

test('runHook reports spawn error/timeout without throwing', () => {
  const spawn = () => ({ code: null, signal: 'SIGTERM', error: new Error('spawn ETIMEDOUT') });
  const r = runHook({ hooks: { onPlanned: 'sleep 60' } }, 'onPlanned', {}, { spawn });
  assert.equal(r.ran, true);
  assert.equal(r.ok, false);
  assert.ok(r.error.includes('ETIMEDOUT'));
});

test('runHook swallows spawn throw and never returns ok:false at top level contract', () => {
  const spawn = () => { throw new Error('ENOENT'); };
  const r = runHook({ hooks: { onExplored: '/nonexistent' } }, 'onExplored', {}, { spawn });
  assert.equal(r.ran, true);
  assert.equal(r.ok, false);
  assert.ok(r.error.includes('ENOENT'));
});

// A hook that never reads its stdin can exit before the parent has finished writing the payload. Through
// a pipe that write fails with EPIPE and a successful hook was reported as failed (a flaky red on CI);
// a payload larger than any pipe buffer makes the race deterministic.
test('runHook reports a hook that never reads stdin by its exit status', (t) => {
  const dir = scratchDir(t);
  const r = runHook({ hooks: { onSynced: 'exit 0' } }, 'onSynced',
    { event: 'onSynced', pad: 'x'.repeat(256 * 1024) }, { spawnCwd: dir });
  assert.deepEqual(r, { ran: true, ok: true });
});

test('runHook hands a stdin-reading hook the exact single-line payload', (t) => {
  const dir = scratchDir(t);
  const out = join(dir, 'payload.json');
  const fields = { event: 'onSynced', note: '"quotes" 中文 \\ backslash', nested: { n: 1 } };
  const r = runHook({ hooks: { onSynced: `cat > "${out}"` } }, 'onSynced', fields, { spawnCwd: dir });
  assert.deepEqual(r, { ran: true, ok: true });
  assert.equal(readFileSync(out, 'utf8'), JSON.stringify(fields) + '\n');
});

test('runHook leaves no payload directory behind, whichever way the hook ends', (t) => {
  const dir = scratchDir(t);
  const config = { hooks: { onSynced: 'exit 0', onArchived: 'exit 3', onPlanned: 'sleep 5' } };
  const before = payloadDirs();
  assert.deepEqual(runHook(config, 'onSynced', {}, { spawnCwd: dir }), { ran: true, ok: true });
  assert.equal(runHook(config, 'onArchived', {}, { spawnCwd: dir }).ok, false);
  assert.equal(runHook(config, 'onPlanned', {}, { spawnCwd: dir, timeoutMs: 200 }).ok, false);
  assert.deepEqual(payloadDirs(), before);
});

test('runHook closes the payload file descriptor after the hook', (t) => {
  const before = openFdCount();
  if (before === null) return t.skip('no /dev/fd on this platform');
  const dir = scratchDir(t);
  const config = { hooks: { onSynced: 'exit 0', onArchived: 'exit 3', onPlanned: 'sleep 5' } };
  runHook(config, 'onSynced', {}, { spawnCwd: dir });
  runHook(config, 'onArchived', {}, { spawnCwd: dir });
  runHook(config, 'onPlanned', {}, { spawnCwd: dir, timeoutMs: 200 });
  assert.equal(openFdCount(), before);
});

test('runHook gives the hook the payload as a private stdin: a 0600 file in a 0700 directory', (t) => {
  const dir = scratchDir(t);
  const out = join(dir, 'mode.txt');
  const staging = join(dir, 'staging');
  mkdirSync(staging);
  const saved = process.env.TMPDIR;
  process.env.TMPDIR = staging;
  t.after(() => {
    if (saved === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = saved;
  });
  // the hook inherits the staging directory through TMPDIR and reports the modes it finds there
  // (the payload file's own mode comes from fstat on stdin: its path is not portable to resolve)
  const script = 'const fs = require("fs"), path = require("path");'
    + 'const [name] = fs.readdirSync(process.env.TMPDIR);'
    + 'const payloadDir = path.join(process.env.TMPDIR, name);'
    + 'process.stdout.write(String(fs.statSync(payloadDir).mode & 0o777) + "/" + String(fs.fstatSync(0).mode & 0o777))';
  const command = `${JSON.stringify(process.execPath)} -e '${script}' > "${out}"`;
  const r = runHook({ hooks: { onSynced: command } }, 'onSynced', {}, { spawnCwd: dir });
  assert.deepEqual(r, { ran: true, ok: true });
  assert.equal(readFileSync(out, 'utf8'), `${0o700}/${0o600}`);
});

// A fallback is an environment problem in the making (a TMPDIR that points nowhere, a full disk): the hook
// still runs and its verdict stands, but the result says that the payload went through the pipe.
test('runHook falls back to the pipe when the payload cannot be staged, and warns about it', (t) => {
  const dir = scratchDir(t);
  const out = join(dir, 'piped.json');
  const saved = process.env.TMPDIR;
  process.env.TMPDIR = join(dir, 'no-such-directory');
  t.after(() => {
    if (saved === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = saved;
  });
  const warning = 'payload not staged (ENOENT); piped to the hook';
  const fields = { event: 'onSynced', note: 'piped' };
  const r = runHook({ hooks: { onSynced: `cat > "${out}"` } }, 'onSynced', fields, { spawnCwd: dir });
  assert.deepEqual(r, { ran: true, ok: true, warning });
  assert.equal(readFileSync(out, 'utf8'), JSON.stringify(fields) + '\n');
  // the warning rides along on each failing verdict too (non-zero exit, timeout); it never replaces it. Over
  // the pipe a hook that exits without reading its stdin can beat the write (EPIPE: the race the staging
  // removes, and the reason the fallback guarantees nothing), so the exiting hook drains the payload first;
  // the sleeping hook outlives the write by construction
  assert.deepEqual(runHook({ hooks: { onSynced: 'cat > /dev/null; exit 3' } }, 'onSynced', {}, { spawnCwd: dir }),
    { ran: true, ok: false, exitCode: 3, error: 'exit code 3', warning });
  const timedOut = runHook({ hooks: { onPlanned: 'sleep 5' } }, 'onPlanned', {}, { spawnCwd: dir, timeoutMs: 200 });
  assert.equal(timedOut.ok, false);
  assert.match(timedOut.error, /ETIMEDOUT/);
  assert.equal(timedOut.warning, warning);
});

test('feature_id precedence and omission', () => {
  const build = fields => buildHookPayload('onProposed', fields, {repoRoot:'/r', cwd:'/r'});
  const pair = {feature_branch:'feature/abcdef12-api', worktree_branch:'codex/11111111-ui-dev'};
  assert.equal(build({...pair, feature_id:'00000000'}).feature_id, '00000000');
  assert.equal(build({...pair, feature_id:'BAD'}).feature_id, 'abcdef12');
  assert.equal(build({...pair, feature_branch:'feature/x'}).feature_id, '11111111');
  for (const f of [{}, {feature_id:null}, {feature_id:12345678}, {feature_branch:'feature/x'}]) assert.ok(!Object.hasOwn(build(f), 'feature_id'));
});
