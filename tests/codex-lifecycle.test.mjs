import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { commitFile, GIT_ENV, makeRepo } from './helpers/tmprepo.mjs';

const stage = fileURLToPath(new URL('../scripts/stage-codex.mjs', import.meta.url));
const tableDivider = '|---|---|---|---|---|';

function repo(t) {
  const path = realpathSync(makeRepo());
  t.after(() => rmSync(path, { recursive: true, force: true }));
  git(path, 'branch', '-m', 'main');
  return path;
}

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, env: GIT_ENV, encoding: 'utf8', timeout: 10000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, ['git', ...args, result.stderr].join(' '));
  return result.stdout.trimEnd();
}

const tip = (cwd) => git(cwd, 'rev-parse', 'HEAD');
const status = (cwd) => git(cwd, 'status', '--porcelain=v1', '--untracked-files=all');
const changedPaths = (cwd) => git(cwd, 'diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD');
const committed = (cwd, path) => git(cwd, 'show', 'HEAD:' + path);
const refs = (cwd) => git(cwd, 'for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads/');
const worktrees = (cwd) => git(cwd, 'worktree', 'list', '--porcelain');
const idOf = (prefix, branch) => {
  const segment = branch.slice(prefix.length, prefix.length + 8);
  assert.match(segment, /^[0-9a-f]{8}$/);
  return segment;
};

async function appServer(codexHome, desktop) {
  const assert = (await import('node:assert/strict')).default;
  const { createInterface } = await import('node:readline');
  assert.deepEqual(process.argv.slice(2), ['app-server', '--listen', 'stdio://']);
  const methods = ['initialize', 'initialized', 'config/read'];
  let step = 0;
  for await (const line of createInterface({ input: process.stdin })) {
    const { jsonrpc, method, id, params } = JSON.parse(line);
    assert.equal(jsonrpc, '2.0');
    assert.equal(method, methods[step++]);
    if (method === 'initialized') {
      assert.equal(id, undefined);
      continue;
    }
    if (method === 'config/read') assert.deepEqual(params, { includeLayers: false });
    const result = method === 'initialize' ? { codexHome } : { config: { desktop } };
    console.log(JSON.stringify({ jsonrpc: '2.0', id, result }));
  }
}

function fixture(t, prefix = 'team/codex.+/') {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'speccode-codex-lifecycle-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const nativeRoot = join(dir, 'native worktrees');
  const codexHome = join(dir, 'effective Codex home');
  const marketplace = join(dir, 'staged marketplace');
  const plugin = join(marketplace, 'plugins', 'speccode');
  const cli = join(plugin, '.codex-plugin', 'lifecycle.mjs');
  const env = {
    ...GIT_ENV,
    PATH: [dir, GIT_ENV.PATH].join(delimiter),
    HOME: dir,
    XDG_CONFIG_HOME: join(dir, 'xdg config'),
    CODEX_HOME: join(dir, 'environment Codex home'),
    GH_REPO: 'github.com/fixture/unrelated',
  };
  const pullRequest = join(dir, 'pull-request.json');
  writeFileSync(join(dir, 'gh'), '#!' + process.execPath + '\n'
    + 'const assert = require("node:assert/strict");\n'
    + 'assert.deepEqual(process.argv.slice(2, 4), ["pr", "view"]);\n'
    + 'assert.deepEqual(process.argv.slice(-2), ["--repo", "github.com/example/repo"]);\n'
    + 'process.stdout.write(require("node:fs").readFileSync(' + JSON.stringify(pullRequest) + ', "utf8"));\n', { mode: 0o700 });
  const desktop = { 'git-worktree-root': nativeRoot, 'git-branch-prefix': prefix };
  writeFileSync(join(dir, 'codex'), '#!' + process.execPath + '\n(' + appServer.toString()
    + ')(...' + JSON.stringify([codexHome, desktop]) + ');\n', { mode: 0o700 });
  const staged = spawnSync(process.execPath, [stage, marketplace], { cwd: dir, env, encoding: 'utf8', timeout: 10000 });
  assert.ifError(staged.error);
  assert.equal(staged.status, 0, staged.stderr);
  assert.ok(existsSync(cli), 'staging must publish .codex-plugin/lifecycle.mjs');

  function invoke(cwd, args, ok) {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd, env, encoding: 'utf8', timeout: 12000 });
    const command = args.join(' ');
    assert.ifError(result.error);
    assert.match(result.stdout, /^[^\r\n]+\n$/, command + ': ' + result.stderr);
    const value = JSON.parse(result.stdout);
    assert.equal(result.status, ok ? 0 : 1, command + ': ' + result.stdout + result.stderr);
    assert.equal(value.ok, ok, command + ': ' + result.stdout);
    if (!ok) assert.ok(typeof value.error === 'string' && value.error.trim(), command);
    return value;
  }

  function addFeature(cwd, slug, rows = [], type = 'feature') {
    const out = invoke(cwd, ['create-feature', type, slug], true);
    const { worktree, manifestPath } = out;
    assertWorktree(worktree, 'feature', prefix + idOf(prefix, worktree.branch) + '-' + slug + '-' + type, slug, nativeRoot);
    assert.equal(isAbsolute(manifestPath), false);
    assert.ok(!manifestPath.startsWith('..' + sep));
    const template = readFileSync(join(plugin, 'skills', 'creating-feature', 'feature-template.md'), 'utf8');
    assert.ok(template.includes(tableDivider));
    const manifest = template.replace(tableDivider, [tableDivider,
      ...rows.map((row) => '| ' + row + ' | — | — | planned | planned by fixture |'),
    ].join('\n'));
    commitFile(worktree.path, manifestPath, manifest, 'Plan ' + slug);
    return out;
  }

  return {
    nativeRoot, cli,
    setPullRequest: (value) => writeFileSync(pullRequest, JSON.stringify(value) + '\n'),
    call: (cwd, ...args) => invoke(cwd, args, true),
    reject: (cwd, ...args) => invoke(cwd, args, false),
    addFeature,
  };
}

function assertWorktree(entry, kind, branch, slug, nativeRoot) {
  assert.equal(entry.kind, kind);
  assert.equal(entry.branch, branch);
  assert.equal(entry.slug, slug);
  assert.equal(git(entry.path, 'branch', '--show-current'), branch);
  assert.equal(entry.tip, tip(entry.path));
  const within = relative(nativeRoot, realpathSync(entry.path));
  assert.ok(within && !isAbsolute(within) && !within.startsWith('..' + sep) && within !== '..', entry.path);
}

function assertRemoved(cwd, entry) {
  assert.equal(existsSync(entry.path), false);
  assert.ok(!refs(cwd).split('\n').some((ref) => ref.startsWith('refs/heads/' + entry.branch + ' ')));
  assert.ok(!worktrees(cwd).includes('worktree ' + entry.path + '\n'));
}

test('staged lifecycle keeps checklist lineage, squash, completion and removal separate', (t) => {
  const prefix = 'team/codex.+/';
  const main = repo(t);
  const { call, reject, addFeature, nativeRoot, setPullRequest } = fixture(t, prefix);
  const mainTip = tip(main);
  const initial = call(main, 'inspect');
  assert.equal(realpathSync(initial.repoRoot), main);
  assert.equal(initial.currentBranch, 'main');
  assert.deepEqual(initial.features, []);
  const { worktree: feature, manifestPath } = addFeature(main, 'payments', ['payments'], 'bugfix');
  const plannedTip = tip(feature.path);
  assert.equal(feature.tip, mainTip);
  reject(feature.path, 'feature-gate', feature.branch);
  reject(main, 'create-child', 'payments');
  reject(feature.path, 'create-child', 'not-planned');
  assert.equal(tip(feature.path), plannedTip);

  const { worktree: child } = call(feature.path, 'create-child', 'payments');
  assertWorktree(child, 'child', prefix + idOf(prefix, feature.branch) + '-payments-dev', 'payments', nativeRoot);
  assert.equal(child.parentBranch, feature.branch);
  assert.equal(child.tip, plannedTip, 'child forks before checklist bookkeeping commit');
  assert.equal(git(feature.path, 'rev-parse', 'HEAD^'), plannedTip);
  assert.equal(changedPaths(feature.path), manifestPath);
  const beforeLand = tip(feature.path);
  const manifest = readFileSync(join(feature.path, manifestPath), 'utf8');
  const row = '| payments | ' + child.branch + ' | — | in_progress |';
  assert.ok(manifest.includes(row));
  assert.ok(committed(child.path, manifestPath).includes('| payments | — | — | planned |'));

  // Both a stale child copy and a dirty parent copy say planned. Context must use the parent ref.
  writeFileSync(join(feature.path, manifestPath), manifest.replace(row, '| payments | — | — | planned |'));
  const context = call(child.path, 'context');
  assert.equal(realpathSync(context.repoRoot), main);
  assert.equal(context.worktree.branch, child.branch);
  assert.equal(context.feature.branch, feature.branch);
  assert.equal(context.row.branch, child.branch);
  assert.equal(context.row.status, 'in_progress');
  const inventory = call(child.path, 'inspect');
  assert.equal(inventory.currentBranch, child.branch);
  assert.equal(inventory.current.branch, child.branch);
  assert.ok(inventory.worktrees.some((entry) => entry.branch === child.branch));
  const inspectedFeature = inventory.features.find((entry) => entry.branch === feature.branch);
  assert.equal(inspectedFeature.manifestPath, manifestPath);
  assert.equal(inspectedFeature.rows[0].branch, child.branch);
  assert.equal(inspectedFeature.rows[0].status, 'in_progress');
  assert.deepEqual(inspectedFeature.pending, []);
  assert.deepEqual(inspectedFeature.trailers, []);
  git(feature.path, 'restore', '--', manifestPath);

  reject(child.path, 'mark-done', child.branch, tip(feature.path));
  assert.equal(tip(feature.path), beforeLand);
  commitFile(child.path, 'payment.txt', 'implementation\n', 'Implement payment');
  git(child.path, 'merge', '--no-ff', '--no-edit', feature.branch);
  assert.ok(committed(child.path, manifestPath).includes(row), 'imported parent checklist is now part of the merge base');
  const landedTip = tip(child.path);
  reject(feature.path, 'land', child.branch);
  writeFileSync(join(main, '.git', 'info', 'exclude'), '/payment.txt\n');
  const collision = join(feature.path, 'payment.txt');
  writeFileSync(collision, 'ignored parent-local data\n');
  assert.equal(status(feature.path), '');
  reject(child.path, 'land', child.branch);
  assert.equal(readFileSync(collision, 'utf8'), 'ignored parent-local data\n');
  assert.equal(tip(feature.path), beforeLand);
  rmSync(collision);
  call(child.path, 'land', child.branch);
  const squash = tip(feature.path);
  assert.equal(git(feature.path, 'rev-list', '--parents', '-n', '1', 'HEAD'), squash + ' ' + beforeLand);
  assert.equal(committed(feature.path, 'payment.txt'), 'implementation');
  assert.ok(git(feature.path, 'show', '-s', '--format=%B', 'HEAD').split('\n').includes('Speccode-Sub: ' + child.branch));
  assert.equal(readFileSync(join(feature.path, manifestPath), 'utf8'), manifest);
  assert.equal(tip(child.path), landedTip);
  reject(feature.path, 'feature-gate', feature.branch);
  call(child.path, 'land', child.branch);
  assert.equal(tip(feature.path), squash, 'same-tip retry must not create another squash');

  git(feature.path, 'commit', '--allow-empty', '-m', 'Advance parent while testing');
  const testedTip = tip(feature.path);
  reject(child.path, 'mark-done', child.branch, squash);
  assert.equal(tip(feature.path), testedTip);
  assert.equal(call(child.path, 'context').row.status, 'in_progress');
  call(child.path, 'mark-done', child.branch, testedTip);
  const doneTip = tip(feature.path);
  assert.equal(git(feature.path, 'rev-parse', 'HEAD^'), testedTip);
  assert.equal(changedPaths(feature.path), manifestPath);
  assert.ok(committed(feature.path, manifestPath).includes(row.replace('in_progress', 'done')));
  assert.equal(call(child.path, 'context').row.status, 'done');
  reject(feature.path, 'feature-gate', feature.branch); // Do not archive while an owned child still needs cleanup.
  reject(main, 'remove', feature.branch, 'delivered', doneTip);

  commitFile(child.path, 'payment.txt', 'later work\n', 'Advance child after landing');
  reject(child.path, 'land', child.branch);
  reject(main, 'remove', child.branch, 'landed', landedTip);
  assert.equal(tip(feature.path), doneTip);
  assert.equal(status(child.path), '');
  git(child.path, 'reset', '--hard', landedTip);
  reject(feature.path, 'remove', child.branch, 'landed', landedTip);
  writeFileSync(join(child.path, 'untracked.txt'), 'keep me\n');
  reject(main, 'remove', child.branch, 'landed', landedTip);
  assert.equal(readFileSync(join(child.path, 'untracked.txt'), 'utf8'), 'keep me\n');
  rmSync(join(child.path, 'untracked.txt'));
  writeFileSync(join(main, '.git', 'info', 'exclude'), '/local-cache.txt\n');
  const ignored = join(child.path, 'local-cache.txt');
  writeFileSync(ignored, 'ignored data\n');
  assert.equal(status(child.path), '');
  reject(main, 'remove', child.branch, 'landed', landedTip);
  assert.equal(readFileSync(ignored, 'utf8'), 'ignored data\n');
  rmSync(ignored);
  for (const flag of ['assume-unchanged', 'skip-worktree']) {
    git(child.path, 'update-index', '--' + flag, 'payment.txt');
    const hidden = join(child.path, 'payment.txt');
    writeFileSync(hidden, 'hidden local edit\n');
    assert.equal(status(child.path), '', flag + ' hides the edit from status');
    reject(main, 'remove', child.branch, 'landed', landedTip);
    assert.equal(readFileSync(hidden, 'utf8'), 'hidden local edit\n');
    git(child.path, 'update-index', '--no-' + flag, 'payment.txt');
    git(child.path, 'restore', '--', 'payment.txt');
  }
  call(main, 'remove', child.branch, 'landed', landedTip);
  assertRemoved(main, child);
  call(feature.path, 'feature-gate', feature.branch);
  assert.equal(tip(main), mainTip);
  assert.equal(status(main), '');

  const archivePath = 'speccode/archive/2026-12-10-payments-feature/feature.md';
  mkdirSync(dirname(join(feature.path, archivePath)), { recursive: true });
  git(feature.path, 'mv', manifestPath, archivePath);
  git(feature.path, 'commit', '-m', 'Archive delivered payments');
  const archivedTip = tip(feature.path);
  const archived = call(feature.path, 'inspect').features.find((entry) => entry.branch === feature.branch);
  assert.equal(archived.archivePath, archivePath);
  git(main, 'merge', '--squash', feature.branch);
  git(main, 'commit', '-m', 'Deliver payments via squash');
  writeFileSync(join(main, '.git', 'info', 'exclude'), '/.speccode/\n');
  mkdirSync(join(main, '.speccode'));
  writeFileSync(join(main, '.speccode', 'config.json'), JSON.stringify({ pr_tool: 'gh' }) + '\n');
  const originUrl = 'https://github.com/example/repo.git';
  git(main, 'remote', 'add', 'origin', originUrl);
  const delivery = { state: 'MERGED', headRefName: feature.branch, headRefOid: archivedTip,
    baseRefName: 'main', isCrossRepository: false };
  setPullRequest({ ...delivery, headRefOid: doneTip });
  reject(main, 'remove', feature.branch, 'delivered', archivedTip);
  setPullRequest({ ...delivery, isCrossRepository: true });
  reject(main, 'remove', feature.branch, 'delivered', archivedTip);
  setPullRequest(delivery);
  git(main, 'remote', 'set-url', '--push', 'origin', 'https://github.com/example/fork.git');
  reject(main, 'remove', feature.branch, 'delivered', archivedTip);
  git(main, 'remote', 'set-url', '--push', 'origin', originUrl);
  reject(main, 'remove', feature.branch, 'delivered', doneTip);
  call(main, 'remove', feature.branch, 'delivered', archivedTip);
  assertRemoved(main, feature);
  assert.ok(committed(main, archivePath).includes(row.replace('in_progress', 'done')));
});

test('native-prefix lookalikes with real manifests and checklist rows are not adopted', (t) => {
  const prefix = 'team/codex.+/';
  const main = repo(t);
  const { call, reject, addFeature, nativeRoot } = fixture(t, prefix);
  const { worktree: feature, manifestPath } = addFeature(main, 'billing', ['impostor', 'legitimate']);
  const manualPath = join(nativeRoot, 'user feature');
  const childPath = join(nativeRoot, 'user child');
  const testPath = join(nativeRoot, 'user test');
  const manualBranch = prefix + 'user-feature';
  const childBranch = prefix + 'impostor-dev';
  const testBranch = prefix + 'speccode-test';
  git(main, 'worktree', 'add', '-b', manualBranch, manualPath);
  commitFile(manualPath, 'speccode/features/user/feature.md', committed(feature.path, manifestPath) + '\n', 'User-authored feature');
  git(main, 'worktree', 'add', '-b', childBranch, childPath, feature.branch);
  git(main, 'worktree', 'add', '-b', testBranch, testPath, 'main');
  const source = readFileSync(join(feature.path, manifestPath), 'utf8');
  commitFile(feature.path, manifestPath, source.replace('| impostor | — | — | planned |',
    '| impostor | ' + childBranch + ' | — | in_progress |'), 'Refer to user branch');
  writeFileSync(join(manualPath, 'dirty.txt'), 'user data\n');
  const before = { refs: refs(main), worktrees: worktrees(main) };

  const inspected = call(main, 'inspect');
  for (const [branch, path] of [[manualBranch, manualPath], [childBranch, childPath], [testBranch, testPath]]) {
    assert.ok(inspected.unmanaged.some((entry) => entry.branch === branch && realpathSync(entry.path) === path), branch);
    assert.ok(!inspected.worktrees.some((entry) => entry.branch === branch), branch);
  }
  assert.deepEqual(inspected.features.map((entry) => entry.branch), [feature.branch]);
  assert.notEqual(inspected.test?.branch, testBranch);
  reject(childPath, 'context');
  reject(childPath, 'land', childBranch);
  reject(main, 'remove', childBranch, 'discard', tip(childPath));
  reject(main, 'remove', testBranch, 'test', tip(testPath));
  reject(main, 'remove', manualBranch, 'delivered', tip(manualPath));
  reject(main, 'create-test');
  assert.equal(readFileSync(join(manualPath, 'dirty.txt'), 'utf8'), 'user data\n');
  assert.deepEqual({ refs: refs(main), worktrees: worktrees(main) }, before);

  const { worktree: legitimate } = call(feature.path, 'create-child', 'legitimate');
  const beforeDiscard = tip(feature.path);
  reject(main, 'remove', legitimate.branch, 'landed', legitimate.tip);
  call(main, 'remove', legitimate.branch, 'discard', legitimate.tip);
  assertRemoved(main, legitimate);
  assert.equal(tip(feature.path), beforeDiscard, 'discard does not silently modify the checklist');
});

test('empty prefix is literal and test ownership stays private to each checkout', (t) => {
  const main = repo(t);
  const foreign = repo(t);
  const { call, reject, addFeature, nativeRoot } = fixture(t, '');
  const { worktree: feature } = addFeature(main, 'local');
  assert.match(feature.branch, /^[0-9a-f]{8}-local-feature$/);
  const { worktree: owned } = call(main, 'create-test');
  assert.match(owned.branch, /^[0-9a-f]{8}-speccode-test$/);
  assertWorktree(owned, 'test', owned.branch, 'speccode-test', nativeRoot);
  assert.equal(call(main, 'inspect').test.branch, owned.branch);
  commitFile(owned.path, 'test-only.txt', 'temporary integration\n', 'Simulate integration branch');
  const testTip = tip(owned.path);
  reject(main, 'rebuild-test', owned.tip);
  writeFileSync(join(owned.path, 'save.txt'), 'keep this file\n');
  reject(main, 'rebuild-test', testTip);
  assert.equal(readFileSync(join(owned.path, 'save.txt'), 'utf8'), 'keep this file\n');
  assert.equal(tip(owned.path), testTip);
  rmSync(join(owned.path, 'save.txt'));
  const rebuilt = call(main, 'rebuild-test', testTip).worktree;
  assertWorktree(rebuilt, 'test', owned.branch, owned.slug, nativeRoot);
  assert.equal(rebuilt.path, owned.path);
  assert.equal(rebuilt.tip, owned.tip);
  assert.equal(existsSync(join(owned.path, 'test-only.txt')), false);
  git(foreign, 'fetch', '--no-tags', main, 'refs/heads/' + owned.branch);
  const foreignPath = join(nativeRoot, 'other repository test');
  git(foreign, 'worktree', 'add', '-b', owned.branch, foreignPath, 'FETCH_HEAD');
  assert.equal(tip(foreignPath), owned.tip, 'same branch and same commit in another repository');
  const inspected = call(foreign, 'inspect');
  assert.equal(realpathSync(inspected.repoRoot), foreign);
  assert.ok(inspected.unmanaged.some((entry) => entry.branch === owned.branch && realpathSync(entry.path) === foreignPath));
  assert.notEqual(inspected.test?.branch, owned.branch);
  reject(foreign, 'remove', owned.branch, 'test', owned.tip);
  assert.equal(tip(owned.path), owned.tip);

  call(main, 'remove', owned.branch, 'test', owned.tip);
  assertRemoved(main, owned);
  assert.equal(tip(foreignPath), owned.tip);
  // Even matching the former branch, tip, and exact path does not make a Git-created replacement owned.
  git(main, 'worktree', 'add', '-b', owned.branch, owned.path, owned.tip);
  reject(main, 'remove', owned.branch, 'test', owned.tip);
  assert.equal(tip(owned.path), owned.tip);
});

test('moving or renaming an owned checkout invalidates its exact identity', (t) => {
  const main = repo(t);
  const { call, reject, nativeRoot } = fixture(t);
  const { worktree: owned } = call(main, 'create-test');
  const moved = join(dirname(owned.path), 'moved checkout');
  assert.ok(relative(nativeRoot, moved) && !relative(nativeRoot, moved).startsWith('..' + sep));
  git(main, 'worktree', 'move', owned.path, moved);
  assert.ok(call(main, 'inspect').unmanaged.some((entry) => entry.branch === owned.branch && entry.path === moved));
  reject(main, 'remove', owned.branch, 'test', owned.tip);
  assert.equal(tip(moved), owned.tip);
  git(main, 'worktree', 'move', moved, owned.path);
  assert.equal(call(main, 'inspect').test.branch, owned.branch);

  const renamed = owned.branch + '-renamed';
  git(owned.path, 'branch', '-m', renamed);
  assert.ok(call(main, 'inspect').unmanaged.some((entry) => entry.branch === renamed && entry.path === owned.path));
  reject(main, 'remove', renamed, 'test', owned.tip);
  assert.equal(tip(owned.path), owned.tip);
});

test('feature gate checks both directions and literal trailers', (t) => {
  const main = repo(t);
  const { call, reject, addFeature } = fixture(t);
  const { worktree: feature, manifestPath } = addFeature(main, 'gated', ['patch']);
  const planned = readFileSync(join(feature.path, manifestPath), 'utf8');
  const done = planned.replace('| patch | — | — | planned |', '| patch | team/codex.+/patch-dev | — | done |');
  commitFile(feature.path, manifestPath, done, 'Premature done without a trailer');
  reject(feature.path, 'feature-gate', feature.branch);
  commitFile(feature.path, manifestPath, planned, 'Restore planned status');
  const { worktree: child } = call(feature.path, 'create-child', 'patch');
  const beforeFakeLand = tip(feature.path);
  git(feature.path, 'commit', '--allow-empty', '-m', 'Unrelated trailer', '-m',
    'Speccode-Sub: ' + child.branch.replace('codex.+/', 'codex-near/'));
  const fakeLand = tip(feature.path);
  commitFile(child.path, 'patch.txt', 'actual change\n', 'Implement patch');
  reject(child.path, 'mark-done', child.branch, tip(feature.path));
  assert.equal(tip(feature.path), fakeLand);
  git(feature.path, 'reset', '--hard', beforeFakeLand);
  call(child.path, 'land', child.branch);
  call(child.path, 'mark-done', child.branch, tip(feature.path));
  call(main, 'remove', child.branch, 'landed', tip(child.path));
  call(feature.path, 'feature-gate', feature.branch);
  git(feature.path, 'commit', '--allow-empty', '-m', 'Unregistered squash', '-m',
    'Speccode-Sub: ' + child.branch + '-extra');
  reject(feature.path, 'feature-gate', feature.branch); // Valid row plus unrelated trailer fails reverse integrity.
});

test('a locked checkout stays owned but cannot be removed or rebuilt', (t) => {
  const main = repo(t);
  const { call, reject } = fixture(t);
  const { worktree: owned } = call(main, 'create-test');
  git(main, 'worktree', 'lock', '--reason', 'preserve locally', owned.path);
  const inspected = call(main, 'inspect');
  assert.equal(inspected.test.branch, owned.branch);
  assert.equal(inspected.test.locked, true);
  assert.match(reject(main, 'remove', owned.branch, 'test', owned.tip).error, /locked/);
  assert.match(reject(main, 'rebuild-test', owned.tip).error, /locked/);
  assert.equal(tip(owned.path), owned.tip);
  git(main, 'worktree', 'unlock', owned.path);
  call(main, 'remove', owned.branch, 'test', owned.tip);
  assertRemoved(main, owned);
});

test('missing or malformed status tables cannot pass the feature gate', (t) => {
  const main = repo(t);
  const { call, reject, addFeature } = fixture(t);
  const { worktree: feature, manifestPath } = addFeature(main, 'checklist');
  const valid = committed(feature.path, manifestPath);
  commitFile(feature.path, manifestPath, valid.replace(tableDivider, ''), 'Remove the status table separator');
  assert.match(call(main, 'inspect').features[0].error, /missing its status table/);
  assert.match(reject(feature.path, 'feature-gate', feature.branch).error, /missing its status table/);
  commitFile(feature.path, manifestPath, valid.replace(tableDivider, '| bad | - | - | - | - |'), 'Corrupt the status table separator');
  assert.match(reject(feature.path, 'feature-gate', feature.branch).error, /valid table separator/);
  commitFile(feature.path, manifestPath, valid, 'Restore the complete status table');
  call(feature.path, 'feature-gate', feature.branch);
});

test('pending decisions block only the applicable lifecycle gate', (t) => {
  const main = repo(t);
  const { call, reject, addFeature } = fixture(t);
  const { worktree: feature, manifestPath } = addFeature(main, 'notes', ['patch']);
  const { worktree: child } = call(feature.path, 'create-child', 'patch');
  const source = readFileSync(join(feature.path, manifestPath), 'utf8');
  const childNote = '  * [ ] (patch) 2026-12-10 Confirm child decision';
  const featureNote = '- [ ] 2026-12-10 Confirm feature decision';
  commitFile(feature.path, manifestPath, source + '\n' + childNote + '\n' + featureNote + '\n', 'Record pending decisions');
  commitFile(child.path, 'patch.txt', 'actual change\n', 'Implement patch');
  const noted = tip(feature.path);
  reject(child.path, 'land', child.branch);
  assert.equal(tip(feature.path), noted);
  const notes = readFileSync(join(feature.path, manifestPath), 'utf8');
  commitFile(feature.path, manifestPath, notes.replace(childNote, childNote.replace('[ ]', '[x]')), 'Confirm child decision');
  call(child.path, 'land', child.branch);
  call(child.path, 'mark-done', child.branch, tip(feature.path));
  call(main, 'remove', child.branch, 'landed', tip(child.path));
  reject(feature.path, 'feature-gate', feature.branch);
  const final = readFileSync(join(feature.path, manifestPath), 'utf8');
  commitFile(feature.path, manifestPath, final.replace(featureNote, featureNote.replace('[ ]', '[x]')), 'Confirm feature decision');
  call(feature.path, 'feature-gate', feature.branch);
});

test('failed bookkeeping leaves no committed child row or eligible cleanup', (t) => {
  const main = repo(t);
  const { call, reject, addFeature } = fixture(t);
  const { worktree: feature, manifestPath } = addFeature(main, 'bookkeeping', ['fix']);
  const base = tip(feature.path);
  const before = committed(feature.path, manifestPath);
  const hook = join(main, '.git', 'hooks', 'pre-commit');
  writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o700 });
  reject(feature.path, 'create-child', 'fix');
  assert.equal(tip(feature.path), base);
  assert.equal(committed(feature.path, manifestPath), before);
  const childBranch = 'team/codex.+/' + idOf('team/codex.+/', feature.branch) + '-fix-dev';
  const recovery = worktrees(main).split('\n\n').find((entry) => entry.includes('branch refs/heads/' + childBranch));
  assert.ok(recovery, 'do not silently delete the newly allocated checkout on bookkeeping failure');
  const childPath = recovery.split('\n')[0].slice('worktree '.length);
  assert.equal(tip(childPath), base);
  reject(childPath, 'context');
  reject(childPath, 'land', childBranch);
  reject(main, 'remove', childBranch, 'discard', base);
  assert.equal(call(main, 'inspect').features.find((entry) => entry.branch === feature.branch).rows[0].status, 'planned');
  assert.equal(tip(childPath), base);
});

test('squash conflict keeps the parent unmerged without a trailer or a done commit', (t) => {
  const main = repo(t);
  const { call, reject, addFeature } = fixture(t);
  const { worktree: feature, manifestPath } = addFeature(main, 'conflicts', ['fix']);
  const { worktree: child } = call(feature.path, 'create-child', 'fix');
  commitFile(feature.path, 'README.md', 'parent side\n', 'Parent changed base');
  commitFile(child.path, 'README.md', 'child side\n', 'Child changed base');
  const parentTip = tip(feature.path);
  const childTip = tip(child.path);
  const manifest = committed(feature.path, manifestPath);
  const originalRefs = refs(main);

  reject(child.path, 'land', child.branch);
  assert.equal(tip(feature.path), parentTip);
  assert.equal(committed(feature.path, manifestPath), manifest);
  assert.match(status(feature.path), /^UU README\.md$/m);
  assert.doesNotMatch(git(feature.path, 'log', '--format=%B'), /^Speccode-Sub: /m);
  reject(child.path, 'mark-done', child.branch, tip(feature.path));
  reject(main, 'remove', child.branch, 'landed', childTip);
  assert.equal(refs(main), originalRefs);
  assert.equal(tip(child.path), childTip);
  assert.equal(status(child.path), '');
});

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

test('create-feature accepts an explicit 8-hex id, inherits it in children, and rejects invalid, taken, or same-shape ids', (t) => {
  const main = repo(t);
  const prefix = 'team/codex.+/';
  const { call, reject } = fixture(t);
  const shared = 'a1b2c3d4';
  const created = call(main, 'create-feature', 'feature', 'order-api', shared);
  assert.equal(created.branchId, shared);
  assert.equal(created.worktree.branch, prefix + shared + '-order-api-feature');
  const template = readFileSync(fileURLToPath(new URL('../skills/creating-feature/feature-template.md', import.meta.url)), 'utf8');
  const manifest = template.replace(tableDivider, [tableDivider, '| schema | — | — | planned | db schema |'].join('\n'));
  commitFile(created.worktree.path, created.manifestPath, manifest, 'Plan order-api');
  const { worktree: child } = call(created.worktree.path, 'create-child', 'schema');
  assert.equal(child.branch, prefix + shared + '-schema-dev');
  assert.match(reject(main, 'create-feature', 'feature', 'other-api', shared).error, /branch id already in use/i);
  const remoteRef = 'refs/remotes/origin/' + prefix + 'cafebabe-remote-feature';
  git(main, 'update-ref', remoteRef, tip(main));
  assert.match(reject(main, 'create-feature', 'feature', 'another-api', 'cafebabe').error, /branch id already in use/i);
  assert.match(reject(main, 'create-feature', 'feature', 'order-api', 'deadbeef').error, /feature checklist slug already in use/);
  assert.match(reject(main, 'create-feature', 'feature', 'remote', 'deadbeef').error, /same-shape/);
  for (const bad of ['', 'A1B2C3D4', 'a1b2c3d', 'a1b2c3d45', 'a1b2c3dg']) {
    assert.match(reject(main, 'create-feature', 'feature', 'fresh-api', bad).error, /invalid branch id/i);
  }
  assert.match(reject(main, 'create-feature', 'feature', 'fresh-api', 'deadbeef', 'extra').error, /invalid Codex lifecycle command or arguments/);
});

test('inspect recovers id without splitting prefix or slug', t => {
  const main = repo(t);
  const {call, addFeature} = fixture(t, 'my-');
  const created = addFeature(main, 'deadbeef-order-api');
  const snapshot = call(main, 'inspect');
  assert.equal(snapshot.features[0].branchId, created.branchId);
  assert.ok(!Object.hasOwn(snapshot.worktrees.find(w => w.branch === created.worktree.branch), 'branchId'));
});

test('shared target: owned base and mode protection', t => {
  const main = repo(t);
  const team = repo(t);
  const { call, reject } = fixture(t, 'team/codex/');
  git(main, 'remote', 'add', 'origin', team);
  git(team, 'switch', '-c', 'staging');
  commitFile(team, 'team.txt', 'team', 'team commit');
  git(team, 'switch', 'main');
  mkdirSync(join(main, '.speccode'), { recursive: true });
  const configure = cfg => writeFileSync(join(main, '.speccode/config.json'), JSON.stringify(cfg));
  configure({ test_branch: 'staging' });
  const result = call(main, 'create-test');
  const w = result.worktree;
  assert.equal(result.testTarget, 'staging');
  assert.equal(result.testBase, git(team, 'rev-parse', 'staging'));
  assert.equal(w.tip, result.testBase);
  assert.match(w.branch, /^team\/codex\/[a-f0-9]{8}-speccode-test$/);
  reject(main, 'rebuild-test', w.tip);
  configure({});
  reject(main, 'create-test');
  reject(main, 'remove', w.branch, 'test', w.tip);
  assert.equal(tip(w.path), w.tip);
});

function sharedFixture(t) {
  const main = repo(t), team = repo(t);
  git(main, 'remote', 'add', 'origin', team);
  git(team, 'switch', '-c', 'qa/integration');
  commitFile(team, 'baseline', 'one', 'baseline');
  git(team, 'switch', 'main');
  mkdirSync(join(main, '.speccode'));
  const configure = value => writeFileSync(join(main, '.speccode/config.json'), JSON.stringify(value));
  configure({ test_branch: 'qa/integration' });
  return { ...fixture(t, ''), main, team, configure };
}

test('shared target: concurrent create-test leaves one removable checkout', t => {
  const { main, nativeRoot, cli, call } = sharedFixture(t);
  const dir = dirname(nativeRoot);
  const result = join(dir, 'contender.json');
  // Run a second lifecycle process after branch checks but before Git creates any refs.
  // Both processes inherit the fixture's isolated GIT_ENV.
  writeFileSync(join(dir, 'git'), `#!/bin/sh
if [ "$1 $2" = "worktree add" ] && [ -z "$SPECCODE_CONTENDER" ]; then
  SPECCODE_CONTENDER=1 "${process.execPath}" "${cli}" create-test > "${result}"
fi
export PATH="\${PATH#*:}"
exec git "$@"
`, { mode: 0o700 });
  const w = call(main, 'create-test').worktree;
  const contender = JSON.parse(readFileSync(result, 'utf8'));
  assert.equal(contender.ok, false);
  assert.match(contender.error, /create-test.*lock/);
  assert.deepEqual(call(main, 'inspect').worktrees.map(entry => entry.path), [w.path]);
  assert.equal(call(main, 'create-test').worktree.path, w.path);
  call(main, 'remove', w.branch, 'test', w.tip);
  assertRemoved(main, w);
});

test('shared target: invalid config and either default branch fail closed', t => {
  const { main, team, configure, call, reject } = sharedFixture(t);
  git(team, 'switch', '-c', 'trunk');
  for (const value of [null, [], false, ...['', null, 3, 'HEAD', '@', '-bad', 'origin/main',
    'refs/heads/main', 'a b', 'a..b', 'main', 'trunk'].map(test_branch => ({ test_branch }))]) {
    configure(value);
    reject(main, 'create-test');
  }
  configure({});
  const w = call(main, 'create-test').worktree;
  commitFile(w.path, 'private', 'keep', 'local test');
  const local = tip(w.path);
  configure({ test_branch: 'qa/integration' });
  reject(main, 'create-test');
  reject(main, 'remove', w.branch, 'test', local);
  reject(main, 'rebuild-test', local);
  assert.equal(tip(w.path), local);
});

test('shared target: clean fast-forward, unpublished work and published cleanup', t => {
  const { main, team, call, reject } = sharedFixture(t);
  const w = call(main, 'create-test').worktree;
  assert.match(w.branch, /^[a-f0-9]{8}-speccode-test$/);
  git(team, 'switch', 'qa/integration');
  commitFile(team, 'baseline', 'two', 'advance');
  const next = tip(team);
  git(team, 'switch', 'main');
  writeFileSync(join(w.path, 'extra'), 'dirty');
  reject(main, 'create-test');
  rmSync(join(w.path, 'extra'));
  assert.equal(call(w.path, 'create-test').testBase, next);
  assert.equal(tip(w.path), next);
  commitFile(w.path, 'local', 'keep', 'local');
  const local = tip(w.path);
  reject(main, 'create-test');
  reject(main, 'remove', w.branch, 'test', local);
  assert.equal(tip(w.path), local);
  git(main, 'push', 'origin', local + ':refs/heads/qa/integration');
  call(main, 'remove', w.branch, 'test', local);
  assertRemoved(main, w);
  assert.equal(call(main, 'create-test').worktree.tip, local);
});

test('shared target: changed config, rewritten or deleted remote and offline inspect', t => {
  const { main, team, configure, call, reject } = sharedFixture(t);
  const w = call(main, 'create-test').worktree;
  git(team, 'branch', 'other', 'qa/integration');
  configure({ test_branch: 'other' });
  function retained() {
    reject(main, 'create-test');
    reject(main, 'remove', w.branch, 'test', w.tip);
    assert.equal(tip(w.path), w.tip);
  }
  retained();
  configure({ test_branch: 'qa/integration' });
  git(team, 'branch', '-f', 'qa/integration', 'main');
  retained();
  git(team, 'branch', '-D', 'qa/integration');
  retained();
  git(main, 'remote', 'remove', 'origin');
  assert.equal(call(main, 'inspect').test.tip, w.tip);
});

test('shared target: detached remote HEAD and invalid private binding', t => {
  const { main, team, configure, call, reject } = sharedFixture(t);
  git(team, 'switch', '--detach');
  const w = call(main, 'create-test').worktree;
  const file = join(git(w.path, 'rev-parse', '--absolute-git-dir'), 'speccode-shared-test', 'target.json');
  const binding = readFileSync(file, 'utf8');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(binding), base: tip(team) }));
  reject(main, 'create-test');
  writeFileSync(file, '{');
  reject(main, 'remove', w.branch, 'test', w.tip);
  rmSync(file);
  writeFileSync(file + '.copy', binding);
  symlinkSync(file + '.copy', file);
  reject(main, 'create-test');
  rmSync(file);
  configure({});
  reject(main, 'rebuild-test', w.tip);
  reject(main, 'remove', w.branch, 'test', w.tip);
  assert.equal(tip(w.path), w.tip);
});

test('shared target: lost binding directory cannot expose unpublished history to temporary cleanup', t => {
  const { main, configure, call, reject } = sharedFixture(t);
  const w = call(main, 'create-test').worktree;
  commitFile(w.path, 'private', 'save', 'unpublished');
  const local = tip(w.path);
  const admin = git(w.path, 'rev-parse', '--absolute-git-dir');
  rmSync(join(admin, 'speccode-shared-test'), { recursive: true });
  configure({});
  reject(main, 'rebuild-test', local);
  reject(main, 'remove', w.branch, 'test', local);
  reject(main, 'create-test');
  assert.equal(tip(w.path), local);
});

test('shared target: missing or inconsistent independent marker blocks reuse and cleanup', t => {
  const { main, call, reject } = sharedFixture(t);
  const w = call(main, 'create-test').worktree;
  const marker = join(git(w.path, 'rev-parse', '--absolute-git-dir'), 'speccode-shared-test.json');
  writeFileSync(marker, JSON.stringify({ name: 'other', base: w.base }));
  reject(main, 'create-test');
  rmSync(marker);
  reject(main, 'create-test');
  reject(main, 'remove', w.branch, 'test', w.tip);
  assert.equal(tip(w.path), w.tip);
});

test('Codex shared target: remerge verified sources once after a peer advances a bare remote', t => {
  const { call } = fixture(t);
  const main = repo(t), peer = repo(t);
  const remote = join(peer, 'origin.git');
  git(main, 'init', '--bare', '--initial-branch=main', remote);
  git(main, 'remote', 'add', 'origin', remote);
  git(main, 'push', 'origin', 'main', 'main:refs/heads/qa/team');
  const trunk = tip(main);
  mkdirSync(join(main, '.speccode'));
  writeFileSync(join(main, '.speccode/config.json'), JSON.stringify({ test_branch: 'qa/team' }));
  const { worktree: w, testTarget, testBase } = call(main, 'create-test');
  const ref = 'refs/heads/' + testTarget;
  git(main, 'switch', '-c', 'source');
  commitFile(main, 'source', 'ours', 'source');
  const source = tip(main);
  function merge(base) {
    git(w.path, 'merge', '-s', 'ort', '--no-ff', '--no-edit', '--no-autostash', '--no-overwrite-ignore', source);
    const verified = tip(w.path);
    assert.equal(git(w.path, 'rev-list', '--first-parent', '--reverse', '--parents', base + '..' + verified),
      [verified, base, source].join(' '));
    assert.equal(committed(w.path, 'source'), 'ours');
    return verified;
  }
  const first = merge(testBase);
  git(peer, 'fetch', remote, ref);
  git(peer, 'switch', '--detach', 'FETCH_HEAD');
  commitFile(peer, 'peer', 'theirs', 'peer');
  git(peer, 'push', remote, 'HEAD:' + ref);
  const rejected = spawnSync('git', ['push', '--no-follow-tags', 'origin', first + ':' + ref], { cwd: main, env: GIT_ENV });
  assert.equal(rejected.status, 1);
  assert.equal(git(remote, 'rev-parse', ref), tip(peer));
  git(main, 'fetch', '--no-tags', '--refmap=', 'origin', ref);
  const next = git(main, 'rev-parse', 'FETCH_HEAD');
  assert.equal(next, tip(peer));
  git(main, 'merge-base', '--is-ancestor', testBase, next);
  assert.equal(call(main, 'inspect').test.tip, first);
  assert.equal(status(w.path), '');
  git(w.path, 'reset', '--keep', next);
  const second = merge(next);
  assert.equal(committed(w.path, 'peer'), 'theirs');
  git(main, 'push', '--no-follow-tags', 'origin', second + ':' + ref);
  assert.equal(git(remote, 'rev-parse', ref), second);
  assert.equal(git(remote, 'rev-parse', 'main'), trunk);
  assert.equal(call(main, 'create-test').worktree.branch, w.branch);
  assert.notEqual(w.branch, testTarget);
});

test('test flow guide: local landing needs no test checkout until create-test', t => {
  const main = repo(t);
  const { call, addFeature, nativeRoot } = fixture(t);
  const { worktree: feature } = addFeature(main, 'local', ['patch']);
  const { worktree: child } = call(feature.path, 'create-child', 'patch');
  commitFile(child.path, 'patch.txt', 'local change\n', 'Implement patch');
  call(child.path, 'land', child.branch);
  call(child.path, 'mark-done', child.branch, tip(feature.path));
  call(main, 'remove', child.branch, 'landed', tip(child.path));
  call(feature.path, 'feature-gate', feature.branch);
  assert.equal(call(main, 'inspect').test, null);
  const { worktree } = call(main, 'create-test');
  assertWorktree(worktree, 'test', worktree.branch, 'speccode-test', nativeRoot);
  assert.equal(call(main, 'inspect').test.path, worktree.path);
});
