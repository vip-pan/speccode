import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readJson(rel) {
  return JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'));
}

test('.zcode-plugin manifest key set matches the official ZCode plugin shape', () => {
  const manifest = readJson('.zcode-plugin/plugin.json');
  assert.deepEqual(
    Object.keys(manifest).sort(),
    ['author', 'description', 'license', 'name', 'skills', 'version'],
    '.zcode-plugin/plugin.json must carry exactly the official key set '
    + '(name/version/description/author/license/skills) — skillInstructions is a '
    + 'Kimi-only field ZCode does not recognize',
  );
});

test('.zcode-plugin manifest version stays in sync with the Claude Code manifest', () => {
  const zcode = readJson('.zcode-plugin/plugin.json');
  const claude = readJson('.claude-plugin/plugin.json');
  assert.ok(/^\d+\.\d+\.\d+$/.test(zcode.version ?? ''), 'zcode manifest version must be semver');
  assert.equal(zcode.version, claude.version, 'both manifests must bump together at release');
});

test('.zcode-plugin skills field uses the official directory-name form', () => {
  const manifest = readJson('.zcode-plugin/plugin.json');
  assert.equal(manifest.skills, 'skills', 'official plugins use the bare directory name');
});

test('version triple-sync: package.json == .claude-plugin == .zcode-plugin', () => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
  const cc = JSON.parse(readFileSync(join(repoRoot, '.claude-plugin', 'plugin.json'), 'utf8'));
  const zc = JSON.parse(readFileSync(join(repoRoot, '.zcode-plugin', 'plugin.json'), 'utf8'));
  assert.ok(/^\d+\.\d+\.\d+$/.test(pkg.version), 'package.json version 必须为 x.y.z 形态');
  assert.equal(pkg.version, cc.version, 'package.json 与 .claude-plugin 版本必须一致');
  assert.equal(pkg.version, zc.version, 'package.json 与 .zcode-plugin 版本必须一致');
});

test('npm metadata shape: bin exposes both engine fronts, files whitelist, zero deps, repository object', () => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.bin?.speccode, 'bin/speccode.mjs');
  assert.equal(pkg.bin?.['speccode-mcp'], 'bin/speccode-mcp.mjs');
  assert.deepEqual([...pkg.files].sort(), ['bin', 'hooks', 'lib', 'references', 'skills']);
  assert.equal(pkg.dependencies, undefined, '零第三方依赖不变量');
  assert.equal(pkg.type, 'module');
  // npm turns a string repository into this object at publish time and warns: keep the object form
  assert.deepEqual(pkg.repository, { type: 'git', url: 'git+https://github.com/vip-pan/speccode.git' }, 'repository 是对象形式');
});

test('npm publish workflow authenticates by OIDC only: id-token granted, checkout readable, no token secret', () => {
  // npm trusted publishing: the job asks GitHub for an OIDC token (id-token: write) and the npm CLI exchanges it for a
  // short-lived publish token — no long-lived NPM_TOKEN. A permissions block sets every unlisted permission to none,
  // so checkout needs contents: read. The publish job runs this suite before `npm publish`: a token put back, or the
  // permission dropped, fails the suite before anything is published.
  const wf = readFileSync(join(repoRoot, '.github', 'workflows', 'npm-publish.yml'), 'utf8');
  assert.match(wf, /^permissions:\n  id-token: write\n  contents: read$/m, 'the workflow grants id-token: write and contents: read at the top level');
  assert.doesNotMatch(wf, /NODE_AUTH_TOKEN|secrets\.NPM_TOKEN/, 'the publish step carries no token');
  // a job-level permissions block replaces the workflow-level one for that job and could switch id-token off behind a
  // green guard; the workflow needs no secret at all, so any secret read is a token by another name
  assert.doesNotMatch(wf, /^[ \t]+permissions:/m, 'no job-level permissions block overrides the workflow-level ones');
  assert.doesNotMatch(wf, /\$\{\{\s*secrets\./, 'the workflow reads no secret');
});
