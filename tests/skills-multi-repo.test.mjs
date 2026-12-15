import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRepo, commitFile, GIT_ENV } from './helpers/tmprepo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const skill = name => readFileSync(new URL(`../skills/${name}/SKILL.md`, import.meta.url), 'utf8');

test('creating-feature supports explicit --id reuse, fails closed, and outputs sibling-repo handoff', () => {
  const text = read('skills/creating-feature/SKILL.md');
  assert.match(text, /--id\s+<id>|--id\s+<8/);
  assert.match(text, /new-branch-id --cwd \. --id/);
  assert.match(text, /MUST NOT.*随机/);
  assert.match(text, /Feature-ID:/);
  assert.match(text, /关联仓库/);
});

test('feature-template carries optional 关联仓库 and cross-repo dependency/changelog conventions', () => {
  const text = read('skills/creating-feature/feature-template.md');
  assert.match(text, /- \*\*关联仓库\*\*:/);
  assert.match(text, /<repo>:<sub-slug>/);
  assert.match(text, /跨仓/);
  assert.ok(text.includes('| 子变更 | 分支 | 依赖 | 状态 | 说明 |'));
});

test('creating-worktree reminds user on cross-repo dependency <repo>:<sub-slug> without reading external dirs', () => {
  const text = read('skills/creating-worktree/SKILL.md');
  assert.match(text, /<repo>:<sub-slug>/);
  assert.match(text, /跨仓依赖/);
  assert.match(text, /不访问外部目录|MUST NOT.*外部/);
});

test('finishing-feature puts Feature-ID in PR body and reminds multi-repo PR alignment / merge order', () => {
  const text = read('skills/finishing-feature/SKILL.md');
  assert.match(text, /Feature-ID:/);
  assert.match(text, /关联仓库/);
  assert.match(text, /PR\+不等待|PR \+ 不等待/);
});

test('cross-repo scope and contract ownership', () => {
  for (const token of ['--repos', '--id', '已归档 / 已交付', '全局注册表', '上线顺序', '异常']) assert.ok(skill('status').includes(token), token);
  for (const token of ['关联仓库', '契约源', '兄弟仓', 'Feature-ID', '<repo>:<sub-slug>', '外部仓库', '待确认']) assert.ok(skill('proposing').includes(token), token);
});

test('read active and delivered evidence across different titles', t => {
  const a = makeRepo(), b = makeRepo();
  t.after(() => { for (const repo of [a, b]) rmSync(repo, { recursive: true, force: true }); });
  const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { env: GIT_ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const f = 'feature/abcdef12-api', path = 'speccode/features/abcdef12-api/feature.md';
  git(a, 'switch', '-q', '-c', f);
  commitFile(a, path, '| abcdef12-db | worktree/abcdef12-db | sdk:types | done | db |', 'land\n\nSpeccode-Sub: worktree/abcdef12-db');
  const archived = 'speccode/archive/2026-12-15-abcdef12-ui-feature/feature.md';
  commitFile(b, archived, '# UI', 'deliver');
  assert.match(git(a, 'show', f + ':' + path), /sdk:types/);
  assert.ok(git(a, 'log', f, '--grep=^Speccode-Sub: worktree/abcdef12-db$', '--format=%h'));
  assert.equal(git(b, 'ls-tree', '-r', '--name-only', 'master', '--', 'speccode/archive/'), archived);
  assert.throws(() => git(b + '/missing', 'rev-parse', '--git-dir'));
  for (const repo of [a, b]) assert.equal(git(repo, 'status', '--porcelain'), '');
});
