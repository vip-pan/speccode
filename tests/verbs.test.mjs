import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, symlinkSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { CONTRACT_VERSION, MCP_PROTOCOL_VERSIONS } from '../lib/contract.mjs';
import { VERBS, STDIN_MODE, runVerb, readEngineVersion, usedBranchIds, newBranchId } from '../lib/verbs.mjs';
import { TOOL_META, EXCLUDED_VERBS } from '../lib/mcp.mjs';
import { GIT_ENV, makeRepo } from './helpers/tmprepo.mjs';

const CLI_BIN = fileURLToPath(new URL('../bin/speccode.mjs', import.meta.url));
const PKG = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'));

test('CONTRACT_VERSION is a positive integer', () => {
  assert.equal(Number.isInteger(CONTRACT_VERSION), true);
  assert.ok(CONTRACT_VERSION >= 1);
});

test('MCP_PROTOCOL_VERSIONS lists supported revisions, newest first', () => {
  assert.ok(MCP_PROTOCOL_VERSIONS.length >= 1);
  assert.equal(MCP_PROTOCOL_VERSIONS[0], '2025-06-18');
  assert.deepEqual([...MCP_PROTOCOL_VERSIONS].sort().reverse(), MCP_PROTOCOL_VERSIONS);
});

test('runVerb rejects unknown verbs with ok:false', () => {
  assert.deepEqual(runVerb('nope', {}), { ok: false, error: 'unknown verb: nope' });
});

// 'toString' and its siblings exist on every object: a bare table lookup would run them as the handler
test('runVerb rejects names inherited from Object.prototype as unknown verbs', () => {
  for (const v of ['toString', 'constructor', 'valueOf', 'hasOwnProperty', '__proto__', 'propertyIsEnumerable', 'toLocaleString', 'isPrototypeOf']) {
    assert.deepEqual(runVerb(v, { cwd: '/' }), { ok: false, error: `unknown verb: ${v}` }, v);
  }
});

// A verb that is not a string is no verb either, whatever coercion would do with it (tools/call got the same rule in #80):
// it answers unknown verb like a string that names no verb, and it is never dispatched — an array or an object whose
// toString names a real verb included. Before the guard the two coercible shapes ran that verb, and a Symbol, an object
// without a toString, an object whose toString throws and a callable whose toString throws escaped as exceptions
test('runVerb answers unknown verb for any verb that is not a string, whatever coercion would do with it', () => {
  const circular = {}; circular.self = circular;
  const { proxy: revoked, revoke } = Proxy.revocable(() => {}, {}); revoke();
  for (const [verb, shown] of [
    [42, '42'], [null, 'null'], [undefined, 'undefined'], [true, 'true'], [1n, '1'],
    [Symbol('x'), 'Symbol(x)'],
    [Object.create(null), '{}'], [{ toString() { throw new Error('x'); } }, '{}'],
    [[1, 2], '[1,2]'], [{ toString: 1 }, '{"toString":1}'], [circular, '[unserializable verb]'],
    // shapes that coerce to the name of a real verb: unknown verb all the same, that verb does not run
    [['contract-version'], '["contract-version"]'], [{ toString() { return 'contract-version'; } }, '{}'],
    // callables are not objects for typeof: their String() sits outside the JSON branch and throws the same way
    [Object.assign(() => {}, { toString() { throw new Error('x'); } }), '[unserializable verb]'], [revoked, '[unserializable verb]'],
  ]) {
    assert.deepEqual(runVerb(verb, {}), { ok: false, error: `unknown verb: ${shown}` }, `the verb ${shown}`);
  }
});

test('runVerb guards payload verbs against a non-object payload', () => {
  for (const payload of ['str', null, 42]) {
    assert.deepEqual(
      runVerb('write-config', { 'json-stdin': true, payload, cwd: '/' }),
      { ok: false, error: 'write-config requires a JSON object payload' },
    );
  }
});

test('runVerb converts handler throws into ok:false', () => {
  // git() throws for a non-existent cwd (spawnSync status null → code 1).
  const r = runVerb('read-config', { cwd: '/nonexistent/dir/for/speccode/test' });
  assert.equal(r.ok, false);
  assert.match(r.error, /git rev-parse/);
});

test('STDIN_MODE declares every stdin-reading verb and nothing else', () => {
  assert.deepEqual(STDIN_MODE, {
    'write-config': 'payload',
    'run-hook': 'fragment',
  });
  for (const verb of Object.keys(STDIN_MODE)) assert.ok(verb in VERBS, `${verb} is a verb`);
});

test('knowledge verbs and tools are retired', () => {
  for (const v of ['read-knowledge', 'read-consumed-archives', 'write-consumed-archives', 'write-knowledge']) {
    assert.equal(VERBS[v], undefined, `${v} must no longer be a verb`);
    assert.equal(TOOL_META[v], undefined, `${v} must no longer be an MCP tool`);
    assert.equal(STDIN_MODE[v], undefined, `${v} must no longer read stdin`);
  }
});

test('contract-version verb reports contract, engine version and protocol list', () => {
  assert.deepEqual(runVerb('contract-version', {}), {
    ok: true,
    contractVersion: CONTRACT_VERSION,
    engineVersion: PKG.version,
    protocolVersions: MCP_PROTOCOL_VERSIONS,
  });
  assert.equal(readEngineVersion(), PKG.version);
});

test('handlers never read fd 0 (stdin stays in the CLI shell)', () => {
  const src = readFileSync(fileURLToPath(new URL('../lib/verbs.mjs', import.meta.url)), 'utf8');
  assert.equal(/readFileSync\(\s*0\b/.test(src), false);
  assert.equal(/isatty\(/.test(src), false);
});

test('CLI front runs when invoked through an npm-style symlink (no .mjs suffix)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'speccode-bin-'));
  const link = join(dir, 'speccode');
  symlinkSync(CLI_BIN, link);
  const r = spawnSync('node', [link, 'contract-version'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout.trim()).contractVersion, CONTRACT_VERSION);
  rmSync(dir, { recursive: true, force: true });
});

test('CLI front reports invalid stdin JSON uniformly for every payload verb', () => {
  for (const verb of Object.keys(STDIN_MODE).filter((v) => STDIN_MODE[v] === 'payload')) {
    const r = spawnSync('node', [CLI_BIN, verb, '--cwd', process.cwd(), '--json-stdin'],
      { encoding: 'utf8', input: '{not json' });
    assert.equal(r.status, 1, `${verb} exits 1`);
    assert.deepEqual(JSON.parse(r.stdout.trim()), { ok: false, error: 'invalid JSON on stdin' }, verb);
  }
});

test('TOOL_META and VERBS are in 1:1 correspondence (minus EXCLUDED_VERBS)', () => {
  assert.deepEqual(EXCLUDED_VERBS, ['plugin-root']);
  const verbs = Object.keys(VERBS).filter((v) => !EXCLUDED_VERBS.includes(v)).sort();
  assert.deepEqual(Object.keys(TOOL_META).sort(), verbs);
  for (const [name, meta] of Object.entries(TOOL_META)) {
    assert.equal(meta.inputSchema.type, 'object', `${name} schema type`);
    assert.equal(typeof meta.description, 'string');
    assert.ok(meta.description.trim().length > 0, `${name} description`);
    if (STDIN_MODE[name] === 'payload') assert.ok('payload' in meta.inputSchema.properties, `${name} declares payload`);
    if (STDIN_MODE[name] === 'fragment') assert.ok('fragment' in meta.inputSchema.properties, `${name} declares fragment`);
  }
});

test('both engine fronts have the node shebang and the executable bit', () => {
  for (const rel of ['../bin/speccode.mjs', '../bin/speccode-mcp.mjs']) {
    const p = fileURLToPath(new URL(rel, import.meta.url));
    assert.equal(readFileSync(p, 'utf8').split('\n')[0], '#!/usr/bin/env node', `${rel} shebang`);
    assert.ok(statSync(p).mode & 0o111, `${rel} executable`);
  }
});

test('parse-branch is a pure function of its argument', () => {
  assert.deepEqual(runVerb('parse-branch', { branch: 'worktree/a1b2c3d4-cart' }), {
    ok: true, kind: 'sub', type: 'worktree', parentId: 'a1b2c3d4', title: 'cart', slug: 'a1b2c3d4-cart',
  });
  assert.equal(runVerb('parse-branch', {}).error, 'parse-branch requires --branch <name>');
  assert.equal(runVerb('parse-branch', { branch: true }).error, 'parse-branch requires --branch <name>');
  assert.equal(runVerb('parse-branch', { branch: '' }).error, 'parse-branch requires --branch <name>');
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
    ['branch', 'bugfix/0000000f-fix'],
    ['branch', 'refactor/00000010-refactor'],
    ['branch', 'chore/00000011-chore'],
    ['update-ref', 'refs/remotes/origin/feature/0000000c-pay', 'HEAD'],
    ['update-ref', 'refs/remotes/upstream/worktree/0000000d-nice', 'HEAD'],
    ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/feature/0000000c-pay'],
  ]) {
    const g = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
    assert.equal(g.status, 0, g.stderr);
  }
  assert.deepEqual(usedBranchIds(repo), new Set(['0000000a', '0000000b', '0000000c', '0000000d', '0000000f', '00000010', '00000011']));
  rmSync(repo, { recursive: true, force: true });
});

test('new-branch-id never returns an id a numbered branch already uses (forced collision, real listTaken)', () => {
  const repo = makeRepo();
  const g = spawnSync('git', ['branch', 'feature/00000000-x'], { cwd: repo, encoding: 'utf8' });
  assert.equal(g.status, 0, g.stderr);
  assert.deepEqual(newBranchId(repo, { randomBytes: () => Buffer.alloc(4) }),
    { ok: false, error: 'no free branch id after 20 attempts' });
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

test('new-branch-id logic skips taken ids and fails after 20 collisions (injected source)', () => {
  const taken = new Set(['0000000a']);
  const seq = [Buffer.from([0, 0, 0, 0x0a]), Buffer.from([0, 0, 0, 0x0b])];
  assert.deepEqual(newBranchId('unused', { randomBytes: () => seq.shift(), listTaken: () => taken }), { ok: true, id: '0000000b' });
  let calls = 0;
  const r = newBranchId('unused', { randomBytes: () => { calls += 1; return Buffer.from([0, 0, 0, 0x0a]); }, listTaken: () => taken });
  assert.equal(r.ok, false);
  assert.match(r.error, /20 attempts/);
  assert.equal(calls, 20);
});

test('new-branch-id accepts an unused explicit 8-char lowercase hex id and rejects taken or invalid ids', () => {
  const repo = makeRepo();
  try {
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
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test('new-branch-id tool schema declares optional id property while keeping required empty', () => {
  assert.deepEqual(TOOL_META['new-branch-id'].inputSchema.required, []);
  assert.equal(TOOL_META['new-branch-id'].inputSchema.properties.id?.type, 'string');
});
