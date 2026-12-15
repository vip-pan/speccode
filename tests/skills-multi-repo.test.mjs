import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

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
