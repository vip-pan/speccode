import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveDefaultBranch } from '../lib/detect.mjs';

const fake = (behaviors) => (args) => {
  const key = args.join(' ');
  const b = behaviors[key];
  if (b === undefined) return { code: 1, stdout: '', stderr: '' };
  return typeof b === 'string' ? { code: 0, stdout: b, stderr: '' } : b;
};

test('resolveDefaultBranch: remote-head path strips the origin/ prefix', () => {
  const r = resolveDefaultBranch(fake({
    'symbolic-ref --short refs/remotes/origin/HEAD': 'origin/main\n',
  }));
  assert.deepEqual(r, { branch: 'main', source: 'remote-head' });
});

test('resolveDefaultBranch: fallback-main when origin/HEAD is unset but main exists', () => {
  const r = resolveDefaultBranch(fake({
    'rev-parse --verify --quiet refs/heads/main': { code: 0, stdout: '', stderr: '' },
  }));
  assert.deepEqual(r, { branch: 'main', source: 'fallback-main' });
});

test('resolveDefaultBranch: fallback-master when only master exists', () => {
  const r = resolveDefaultBranch(fake({
    'rev-parse --verify --quiet refs/heads/master': { code: 0, stdout: '', stderr: '' },
  }));
  assert.deepEqual(r, { branch: 'master', source: 'fallback-master' });
});

test('resolveDefaultBranch: main wins when both main and master exist (the lite anchor order)', () => {
  assert.deepEqual(resolveDefaultBranch(fake({
    'rev-parse --verify --quiet refs/heads/main': { code: 0, stdout: '', stderr: '' },
    'rev-parse --verify --quiet refs/heads/master': { code: 0, stdout: '', stderr: '' },
  })), { branch: 'main', source: 'fallback-main' });
});

test('resolveDefaultBranch: last-resort when everything misses (incl. empty symbolic-ref output)', () => {
  assert.deepEqual(resolveDefaultBranch(fake({})), { branch: 'main', source: 'last-resort' });
  assert.deepEqual(
    resolveDefaultBranch(fake({ 'symbolic-ref --short refs/remotes/origin/HEAD': '   \n' })),
    { branch: 'main', source: 'last-resort' },
  );
});
