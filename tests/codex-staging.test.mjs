import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = join(root, 'scripts', 'stage-codex.mjs');
const read = (path) => readFileSync(path, 'utf8');
const previewSkills = ['creating-feature', 'creating-worktree', 'finishing-worktree', 'finishing-feature', 'status', 'reset', 'testing'];

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'speccode-staging-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { dir, destination: join(dir, 'marketplace with spaces') };
}

function invokeStage(entry, cwd, ...args) {
  const result = spawnSync(process.execPath, [entry, ...args], { cwd, encoding: 'utf8', timeout: 10000 });
  assert.ifError(result.error);
  return result;
}

const stage = (cwd, ...args) => invokeStage(script, cwd, ...args);

test('stages a Codex marketplace with a self-contained plugin and shared companion files', (t) => {
  const { dir, destination } = fixture(t);
  const result = stage(dir, 'marketplace with spaces');
  assert.equal(result.status, 0, result.stderr);
  const marketplace = JSON.parse(read(join(destination, '.agents', 'plugins', 'marketplace.json')));
  assert.equal(marketplace.name, 'speccode-local');
  assert.deepEqual(marketplace.plugins, [{ name: 'speccode', source: { source: 'local', path: './plugins/speccode' } }]);
  const plugin = join(destination, marketplace.plugins[0].source.path);
  const manifest = JSON.parse(read(join(plugin, '.codex-plugin', 'plugin.json')));
  assert.equal(manifest.name, 'speccode');
  assert.equal(manifest.skills, './skills/');
  for (const file of ['.codex-plugin/worktree.mjs', 'skills/creating-feature/feature-template.md',
    'skills/subagent-driven-development/scripts/sdd-workspace.mjs', 'references/code-reviewer.md',
    'bin/speccode.mjs', 'lib/verbs.mjs', 'LICENSE']) {
    assert.equal(read(join(plugin, file)), read(join(root, file)), file);
  }
  for (const dirName of ['hooks', '.claude-plugin', '.git', '.speccode', 'speccode', 'tests']) {
    assert.ok(!existsSync(join(plugin, dirName)), dirName);
  }
  const files = readdirSync(join(root, 'skills')).filter((name) => existsSync(join(root, 'skills', name, 'SKILL.md')));
  assert.ok(files.length > previewSkills.length);
  for (const skill of files) {
    const file = join('skills', skill, 'SKILL.md');
    const generated = read(join(plugin, file));
    const shared = read(join(root, file));
    if (previewSkills.includes(skill)) {
      assert.ok(generated.startsWith('---\nname: ' + skill + '\n'));
      assert.match(generated, /unavailable in the Codex preview/i);
      assert.match(generated, /do not run the shared workflow/i);
      assert.doesNotMatch(generated, /git worktree add|git worktree remove|worktree_dir|new-branch-id/);
      assert.doesNotMatch(shared, /unavailable in the Codex preview/i);
    } else {
      assert.equal(generated, shared, skill);
    }
  }
});

test('refuses to replace an existing destination directory', (t) => {
  const { dir, destination } = fixture(t);
  mkdirSync(destination);
  writeFileSync(join(destination, 'keep.txt'), 'keep me');
  const result = stage(dir, destination);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /already exists/i);
  assert.deepEqual(readdirSync(destination), ['keep.txt']);
  assert.equal(read(join(destination, 'keep.txt')), 'keep me');
});

test('rejects missing, empty, or extra output arguments', (t) => {
  const { dir, destination } = fixture(t);
  for (const args of [[], [''], [destination, 'extra']]) {
    const result = stage(dir, ...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /usage/i);
  }
  assert.deepEqual(readdirSync(dir), []);
});

test('rejects destinations inside plugin inputs, including case aliases when supported', (t) => {
  const { dir } = fixture(t);
  const stageCopy = join(dir, 'scripts', 'stage-codex.mjs');
  for (const directory of ['scripts', 'references', 'bin', 'lib', '.codex-plugin']) mkdirSync(join(dir, directory));
  writeFileSync(stageCopy, read(script));
  const inside = join(dir, 'skills', 'creating-feature');
  mkdirSync(inside, { recursive: true });
  const assertRejected = (parent) => {
    const result = invokeStage(stageCopy, dir, join(parent, 'nested'));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /cannot be inside plugin source directories/i);
    assert.deepEqual(readdirSync(parent), []);
  };
  assertRejected(inside);
  const alias = join(dir, 'SKILLS', 'creating-feature');
  if (existsSync(alias)) {
    assertRejected(alias);
    // On disk casing may differ from both the source constants and user input.
    renameSync(join(dir, 'skills'), join(dir, 'intermediate'));
    renameSync(join(dir, 'intermediate'), join(dir, 'SKILLS'));
    assertRejected(inside);
    assertRejected(alias);
  }
});
