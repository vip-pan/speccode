import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = join(root, 'scripts', 'stage-codex.mjs');
const read = (path) => readFileSync(path, 'utf8');
const lifecycleCommands = {
  'creating-feature': ['create-feature'],
  'creating-worktree': ['inspect', 'create-child'],
  'finishing-worktree': ['context', 'land', 'mark-done', 'remove'],
  'finishing-feature': ['inspect', 'feature-gate', 'delivery-target', 'remove'],
  status: ['inspect'],
  reset: ['inspect', 'remove'],
  testing: ['inspect', 'create-test', 'rebuild-test', 'remove'],
  init: [],
};
const documentSkills = ['proposing', 'brainstorming', 'writing-plans', 'applying', 'subagent-driven-development',
  'executing-plans', 'syncing', 'archiving'];
const generatedSkills = [...Object.keys(lifecycleCommands), ...documentSkills];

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
  for (const file of ['.codex-plugin/worktree.mjs', '.codex-plugin/lifecycle.mjs', 'skills/creating-feature/feature-template.md',
    'skills/subagent-driven-development/scripts/sdd-workspace.mjs', 'references/code-reviewer.md',
    'bin/speccode.mjs', 'lib/verbs.mjs', 'LICENSE']) {
    assert.equal(read(join(plugin, file)), read(join(root, file)), file);
  }
  for (const dirName of ['hooks', '.claude-plugin', '.git', '.speccode', 'speccode', 'tests', '.codex-plugin/skill-overlays.mjs']) {
    assert.ok(!existsSync(join(plugin, dirName)), dirName);
  }
  const files = readdirSync(join(root, 'skills')).filter((name) => existsSync(join(root, 'skills', name, 'SKILL.md')));
  assert.ok(files.length > generatedSkills.length);
  const changed = [];
  for (const skill of files) {
    const file = join('skills', skill, 'SKILL.md');
    const generated = read(join(plugin, file));
    const shared = read(join(root, file));
    if (generated === shared) continue;
    changed.push(skill);
    assert.ok(generated.startsWith('---\nname: ' + skill + '\n'), skill);
    const base = join(plugin, 'skills', skill);
    assert.match(generated, /<skill base>\/\.\.\/\.\.\/\.codex-plugin\/lifecycle\.mjs/, skill);
    assert.equal(resolve(base, '../../.codex-plugin/lifecycle.mjs'), join(plugin, '.codex-plugin/lifecycle.mjs'));
    assert.doesNotMatch(generated, /unavailable in the Codex preview|git (?:-C [^\n]*? )?worktree (?:add|remove|prune)|\.speccode\/worktrees|new-branch-id/, skill);
    for (const command of lifecycleCommands[skill] ?? ['context']) {
      assert.ok(generated.includes('node "$LIFECYCLE" ' + command), skill + ': ' + command);
    }
    if (documentSkills.includes(skill)) {
      assert.match(generated, /row\.slug/);
      assert.match(generated, /worktree\.path/);
      assert.doesNotMatch(generated, /<type>\/<slug>|rev-parse --abbrev-ref HEAD/);
    }
    assert.doesNotMatch(shared, /Codex 伴生入口/, skill);
  }
  assert.deepEqual(changed.sort(), [...generatedSkills].sort());

  const skillText = (name) => read(join(plugin, 'skills', name, 'SKILL.md'));
  for (const term of ['--repos', '--id', 'branchId', '逐仓', '只读']) assert.ok(skillText('status').includes(term), term);
  for (const name of ['creating-feature','creating-worktree']) assert.match(skillText(name), /feature_id/);
  assert.doesNotMatch(skillText('creating-feature'), /numbered|<编号>|8 位编号/);
  assert.match(skillText('creating-feature'), /create-feature "<type>" "<slug>"\s+\["<id>"\]|create-feature "<type>" "<slug>" "<id>"/);
  assert.match(skillText('creating-feature'), /Feature-ID/);
  assert.match(skillText('creating-worktree'), /跨仓依赖/);
  assert.match(skillText('creating-worktree'), /planned.*变更记录/);
  assert.match(skillText('creating-worktree'), /清单提交失败[^\n]*parentBranch[^\n]*路径限定提交[^\n]*context/);
  assert.match(skillText('creating-worktree'), /基线失败 MUST 报告/);
  assert.match(skillText('finishing-worktree'), /--resume.*Speccode-Sub: <child-branch>/);
  assert.match(skillText('finishing-worktree'), /复测通过才运行 [^\n]*mark-done "<child-branch>" "<tested-feature-tip>"/);
  assert.match(skillText('finishing-worktree'), /remove "<child-branch>" landed "<expected-tip>"/);
  assert.match(skillText('finishing-worktree'), /逐字输入 .discard./);
  const deliver = skillText('finishing-feature');
  assert.match(deliver, /squash-only 探测[^\n]*gh api --hostname/);
  assert.doesNotMatch(deliver, /query-pr|repo-merge-config/);
  const prCalls = deliver.match(/(?:gh pr|glab mr) (?:list|view|create)[^\x60]*/g);
  assert.equal(prCalls.length, 6);
  for (const call of prCalls) assert.match(call, /--repo "\$DELIVERY_REPO"/);
  assert.match(deliver, /tool:none[^\n]*不进行任何 PR 写入、推送或交付清理/);
  assert.match(skillText('finishing-feature'), /PR\+等待[^\n]*UNKNOWN 连续 3 次[^\n]*--resume/);
  assert.match(skillText('finishing-feature'), /推送前 MUST 经 .*requesting-code-review/);
  assert.match(skillText('finishing-feature'), /MERGED[^\n]*head SHA[^\n]*remove "<feature-branch>" delivered "<expected-tip>"/);
  assert.match(skillText('testing'), /merge -s ort --no-ff --no-edit --no-autostash --no-overwrite-ignore/);
  assert.match(skillText('testing'), /本地测试失败 MUST NOT 推送测试分支/);
  assert.match(skillText('testing'), /remove "<test.branch>" test "<expected-tip>"/);
  assert.match(skillText('reset'), /worktree_dir[^\n]*原样保留/);
  assert.match(skillText('init'), /全新 init 不写 .worktree_dir./);
  assert.match(skillText('applying'), /完成后\(必经 review/);
  assert.match(skillText('subagent-driven-development'), /终审\(Final Review\)/);
  assert.match(skillText('executing-plans'), /code review 以它为 BASE/);
  assert.match(skillText('archiving'), /必须与 .row\.slug. 完全一致/);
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
  writeFileSync(join(dir, '.codex-plugin', 'skill-overlays.mjs'), read(join(root, '.codex-plugin', 'skill-overlays.mjs')));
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

test('a changed overlay anchor fails staging without publishing a marketplace', (t) => {
  const { dir, destination } = fixture(t);
  for (const name of ['skills', 'references', 'bin', 'lib', '.codex-plugin', 'package.json', 'LICENSE', 'scripts']) {
    cpSync(join(root, name), join(dir, name), { recursive: true });
  }
  const file = join(dir, 'skills', 'creating-feature', 'SKILL.md');
  const before = read(file);
  const drifted = before.replace('## 决定类型、标题与分支名', '## Renamed heading');
  assert.notEqual(drifted, before);
  writeFileSync(file, drifted);
  const result = invokeStage(join(dir, 'scripts', 'stage-codex.mjs'), dir, destination);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Codex overlay for creating-feature: expected exactly one anchor/);
  assert.equal(read(file), drifted);
  assert.ok(!existsSync(join(destination, '.agents', 'plugins', 'marketplace.json')));
});

test('Codex shared target routing', t => {
  const { dir, destination } = fixture(t);
  const result = stage(dir, destination);
  assert.equal(result.status, 0, result.stderr);
  const skill = name => read(join(destination, 'plugins/speccode/skills', name, 'SKILL.md'));
  assert.match(skill('init'), /组装.*test_branch/);
  assert.match(skill('archiving'), /test_branch.*优先引导.*testing/);
  const testing = skill('testing');
  assert.doesNotMatch(skill('init') + skill('archiving'), /\blite\b/);
  assert.match(skill('init'), /test_branch.*逐字段 diff/);
  assert.match(testing, /speccode-shared-test\/target.json.*speccode-shared-test\.json/);
  assert.match(testing, /只重跑保持 HEAD 且不推送/);
  assert.match(testing, /rev-list --first-parent --reverse --parents/);
  assert.match(testing, /用户确认后、重置前.*全部复验.*远端仍等于 next.*配置、归属、来源、干净状态、HEAD 和第一父链均未变.*reset --keep <next>/);
  assert.match(testing, /共享模式已有 test 时.*两份内容.*临时模式.*均不存在/);
  assert.match(testing, /待验收/);
  assert.doesNotMatch(testing, /test\/<default-branch>|GIT_REFLOG_ACTION|force-with-lease[^\n]*testTarget/);
  assert.match(testing, /testTarget/);
  assert.match(testing, /testBase/);
  assert.ok(testing.includes('git push --no-follow-tags origin <verified-sha>:refs/heads/<testTarget>'));
  assert.match(testing, /第一父链/);
  assert.match(testing, /最多重试一次/);
  assert.match(skill('reset'), /清除.*test_branch.*之前/);
});

test('delivery regression advice appears once after gates and before either archive operation', t => {
  const { dir, destination } = fixture(t);
  const result = stage(dir, destination);
  assert.equal(result.status, 0, result.stderr);
  for (const base of [root, join(destination, 'plugins/speccode')]) {
    const skill = read(join(base, 'skills/finishing-feature/SKILL.md'));
    const gate = skill.indexOf('## 门禁(清单为准)');
    const archive = skill.indexOf('## 归档清单');
    const start = skill.indexOf('交付前回归提示');
    const copy = skill.indexOf('cp -R', archive);
    const move = skill.indexOf(' mv speccode/features/', archive);
    assert.ok(gate >= 0 && gate < archive && archive < start, base);
    assert.ok(start < copy && start < move && Math.max(copy, move) < skill.indexOf('## 单 PR 流程'), base);
    assert.equal(skill.split('交付前回归提示').length, 2);
    const advice = skill.slice(start, Math.min(copy, move));
    assert.match(advice, /仅首次正常交付且清单仍在、原门禁已通过/);
    assert.match(advice, /已归档续跑、补救、无清单与 PR 修正跳过/);
    assert.match(advice, /来源、构建和覆盖范围.*证据不足说明未核实/);
    assert.match(advice, /针对性回归或核对匹配构建/);
    assert.match(advice, /仅提示，不阻塞，不要求测试分支，不自动执行 testing，不改变分支或清单/);
  }
});
