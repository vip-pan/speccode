// lite-engine-docs.test.mjs — the engine's final verb set and the prose that replaced the retired convenience
// verbs: every command reads worktree_dir from the config itself, init and reset locate .speccode with git,
// the four orchestration commands refuse lite for their own true reason, the document-flow commands name <W>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { VERBS, STDIN_MODE } from '../lib/verbs.mjs';
import { TOOL_META, EXCLUDED_VERBS } from '../lib/mcp.mjs';
import { CONTRACT_VERSION } from '../lib/contract.mjs';
import { makeRepo } from './helpers/tmprepo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = join(ROOT, 'bin', 'speccode.mjs');
const skill = (name) => readFileSync(join(ROOT, 'skills', name, 'SKILL.md'), 'utf8');
const proseOf = (md) => md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');

const FINAL = ['backup-config', 'contract-version', 'default-branch', 'new-branch-id', 'parse-branch', 'plugin-root', 'query-pr', 'read-config', 'repo-merge-config', 'run-hook', 'write-config'];
const RETIRED = ['resolve-speccode-dir', 'resolve-worktree-dir', 'detect-remote'];

test('the engine keeps 11 verbs, 10 tools and reports contract 4', () => {
  assert.deepEqual(Object.keys(VERBS).sort(), FINAL, 'exactly the 11 verbs remain');
  assert.deepEqual(Object.keys(TOOL_META).sort(), FINAL.filter((v) => !EXCLUDED_VERBS.includes(v)), 'exactly the 10 tools remain');
  assert.deepEqual(STDIN_MODE, { 'write-config': 'payload', 'run-hook': 'fragment' }, 'the stdin modes are unchanged');
  assert.equal(CONTRACT_VERSION, 4, 'the contract was bumped for the retired verbs and tools');
});

test('the retired verbs answer unknown verb on the CLI and have no tool', (t) => {
  const repo = makeRepo();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  for (const verb of RETIRED) {
    const r = spawnSync('node', [BIN, verb, '--cwd', repo], { encoding: 'utf8' });
    assert.equal(r.status, 1, `${verb} exits 1`);
    assert.deepEqual(JSON.parse(r.stdout.trim()), { ok: false, error: `unknown verb: ${verb}` }, verb);
    assert.ok(!Object.hasOwn(TOOL_META, verb), `${verb} has no MCP tool`);
  }
  const cv = spawnSync('node', [BIN, 'contract-version', '--cwd', repo], { encoding: 'utf8' });
  assert.equal(JSON.parse(cv.stdout.trim()).contractVersion, 4);
});

test('the helpers that lost their last caller are gone', () => {
  const detect = readFileSync(join(ROOT, 'lib/detect.mjs'), 'utf8');
  const prtool = readFileSync(join(ROOT, 'lib/prtool.mjs'), 'utf8');
  const verbs = readFileSync(join(ROOT, 'lib/verbs.mjs'), 'utf8');
  for (const gone of ['resolveWorktreeDir', 'worktreeDirIgnoreState', 'isPathInside', 'DEFAULT_WORKTREE_DIR']) assert.ok(!detect.includes(gone), `detect.mjs no longer defines ${gone}`);
  for (const gone of ['detectPrToolFromUrl', 'isInstalled']) assert.ok(!prtool.includes(gone), `prtool.mjs no longer defines ${gone}`);
  assert.ok(detect.includes('export function resolveDefaultBranch'), 'the trunk-name resolver stays');
  assert.ok(!verbs.includes('worktreeDirIgnoreState') && !verbs.includes('detectPrToolFromUrl'), 'verbs.mjs imports neither');
});

test('no skill calls a retired verb; every command reads worktree_dir from the config itself', () => {
  const skillsDir = join(ROOT, 'skills');
  // a blank value is corrupt config, not the default (the retired verb folded one into the default)
  const BLANK = '键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值';
  const rule = '`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`(' + BLANK + ')';
  const rule2 = '`<worktree_dir>` = config 的 `worktree_dir` 字段(缺省 `.speccode/worktrees`;' + BLANK + ')';
  for (const name of readdirSync(skillsDir)) {
    for (const verb of RETIRED) assert.ok(!skill(name).includes(verb), `${name} no longer calls ${verb}`);
  }
  for (const name of ['creating-feature', 'creating-worktree']) assert.ok(proseOf(skill(name)).includes(rule2), `${name} reads worktree_dir from the config`);
  for (const name of ['finishing-worktree', 'status', 'testing']) assert.ok(proseOf(skill(name)).includes(rule), `${name} reads worktree_dir from the config`);
  assert.equal(proseOf(skill('reset')).split(BLANK).length, 3, 'reset scopes by worktree_dir from the config in both places, a blank value refused each time');
});

test('init and reset locate .speccode with git, and init detects the PR tool without an engine verb', () => {
  const init = proseOf(skill('init')), reset = proseOf(skill('reset'));
  const speccodeDir = '`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`speccodeDir` = `<主仓根>/.speccode`。';
  assert.ok(init.includes(speccodeDir) && reset.includes(speccodeDir), 'both commands derive speccodeDir from the main repo root');
  assert.ok(reset.includes('`speccode read-config --cwd .` 加载 config'), 'reset loads the config it reads worktree_dir from (lite: cat, per the anchor)');
  assert.ok(init.includes('写入(lite 模式:`mkdir -p <speccodeDir>` 后手写到 `<speccodeDir>/config.json`)'), 'init: the lite hand-written config has a stated target path');
  assert.ok(init.includes('写回(lite 模式:按锚点段手改 `<speccodeDir>/config.json` 的对应字段)'), 'init: the idempotent flow hand-edits the config in lite too');
  assert.ok(init.includes('旧值为空串或纯空白的 `worktree_dir` MUST NOT 选「保持」'), 'init: a blank old worktree_dir is never kept (it is corrupt config)');
  assert.ok(init.includes('`git remote get-url origin` 取远端 URL——含 `github.com` → 猜测 `gh`,含 `gitlab` → 猜测 `glab`'), 'init detects the PR tool from the remote URL');
  assert.ok(init.includes('`command -v <猜测的 CLI>` 判断它是否已安装(记作 `installed`)'), 'init checks installation with command -v');
  assert.ok(init.includes('`prToolGuess` 为 `none` 时 `installed` 直接记 `false`'), 'init: no CLI to look up when the guess is none');
  assert.ok(init.includes('自定义值 MUST NOT 为空或纯空白'), 'init refuses a blank worktree_dir (the retired verb fell back to the default for one)');
  const afterDetection = init.slice(init.indexOf('记作 `installed`')).split('\n').slice(1).join('\n');
  assert.ok(afterDetection.includes('prToolGuess') && afterDetection.includes('installed'), 'the later steps still use prToolGuess and installed');
  for (const [name, md] of [['init', init], ['creating-feature', proseOf(skill('creating-feature'))]]) {
    assert.ok(md.includes('位于仓库内且未被 `.gitignore` 忽略 → 建议用户把它加入 `.gitignore`'), `${name} suggests .gitignore for an in-repo worktree_dir`);
    assert.ok(md.includes('MUST NOT 代用户修改 `.gitignore`'), `${name} never edits .gitignore itself`);
    assert.ok(md.includes("`git -C <主仓根> check-ignore -q '<worktree_dir>/'`"), `${name} judges "ignored" with git -C <主仓根> and a trailing slash (directory semantics; plain git)`);
    assert.ok(md.includes('「仓库内」只比较路径——相对的 `<worktree_dir>` 先按 `<主仓根>` 解析,路径边界按分隔符判(`<主仓根>` 与 `<主仓根>-evil` 不算内);「已忽略」'), `${name} resolves a relative worktree_dir against the main repo root before comparing paths, the boundary on a separator`);
  }
  assert.ok(init.includes('或 `/speccode:creating-feature` 创建第一个 feature'), 'init points at creating-feature next');
  assert.ok(!init.includes('或直接 `/speccode:creating-worktree`'), 'init no longer points at creating-worktree before any feature exists');
  assert.ok(reset.includes('请先 /speccode:finishing-worktree 完成并清理子变更,或经 /speccode:finishing-feature 收尾 feature」'), 'reset names both finishing commands');
});

test('each orchestration command refuses lite for the reason that is true for it', () => {
  // the reason lists engine capabilities only: branch numbering (new-branch-id / parse-branch) and, for
  // finishing-feature alone, the PR steps; clean-up is plain git scoped by the config's worktree_dir path rule
  const reasons = { 'creating-feature': '分支编号', 'creating-worktree': '分支编号', 'finishing-worktree': '分支编号', 'finishing-feature': '分支编号 / PR' };
  for (const [name, reason] of Object.entries(reasons)) {
    const md = skill(name);
    assert.ok(md.includes(`本命令依赖编排引擎(${reason}),lite 模式不可用;已中止,未做任何改动`), `${name} refuses lite with「${reason}」`);
    assert.ok(!md.includes('/ 清理)'), `${name} does not present clean-up as an engine dependency`);
  }
  for (const name of ['creating-feature', 'creating-worktree', 'finishing-worktree']) assert.ok(!skill(name).includes('引擎(分支编号 / PR'), `${name} does not claim to need the PR`);
});

test('every command whose hook payload names <W> defines it (and <F>) where it binds the branch', () => {
  // the list comes from the payloads themselves: a command that starts naming <W> is held to the same rule
  const names = readdirSync(join(ROOT, 'skills')).filter((n) => /"worktree_branch"\s*:\s*"<W>"/.test(skill(n))).sort();
  assert.deepEqual(names, ['applying', 'archiving', 'brainstorming', 'executing-plans', 'proposing', 'receiving-code-review', 'requesting-code-review', 'subagent-driven-development', 'syncing', 'writing-plans'], 'the ten commands whose hook payload names <W>');
  for (const name of names) {
    const md = proseOf(skill(name));
    assert.ok(md.includes('取当前分支为 F'), `${name} defines <F>`);
    assert.ok(md.includes('下文 hook 载荷里的 `<W>` 即 F'), `${name} defines <W>`);
  }
});

test('AGENTS.md states the lite boundary, the final counts and the facade guard', () => {
  const agents = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');
  for (const kept of ['风险 R1-R15', 'tests/docs-alignment.test.mjs', '11 个 verb', '契约版本 4']) assert.ok(agents.includes(kept), `AGENTS.md must say: ${kept}`);
  assert.ok(!agents.includes('待 `lite-engine-docs` 重写'), 'the deferred-note is gone: the facade documents are rewritten');
  assert.ok(!agents.includes('风险 R1-R13'), 'the risk range follows the design document');
  // the host-mapping upgrade notes say where the tool list really is: the verb returns versions only
  for (const f of readdirSync(join(ROOT, 'references/host-mapping')).filter((n) => n.endsWith('.md') && n !== 'README.md')) {
    const md = readFileSync(join(ROOT, 'references/host-mapping', f), 'utf8');
    assert.ok(md.includes('现行 tool 清单见 MCP `tools/list`') && !md.includes('现行清单见 `node bin/speccode.mjs contract-version`'), `${f}: the upgrade note points at tools/list`);
  }
});

test('no skill degrades <worktree_dir> through the anchor; init skips the squash probe and reset hand-edits in lite', () => {
  for (const name of readdirSync(join(ROOT, 'skills'))) {
    assert.ok(!proseOf(skill(name)).includes('`<worktree_dir>` 按锚点段降级'), `${name}: <worktree_dir> is read from the config, never degraded through the anchor`);
  }
  assert.ok(proseOf(skill('status')).includes('`<default-branch>` 按锚点段降级;`<worktree_dir>` 直接读 config'), 'status step 0 sends only the trunk name through the anchor');
  assert.ok(proseOf(skill('testing')).includes('`<worktree_dir>` 直接取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根;两种模式同一规则,不经锚点段,见第 3 步)'), 'testing step 0 reads worktree_dir from the config, not through the anchor');
  const init = proseOf(skill('init'));
  assert.ok(init.includes('lite 模式跳过本步并说明——`repo-merge-config` 属锚点段「编排不可用」行,本命令不因此中止'), 'init: the squash probe is skipped in lite and init does not abort');
  assert.ok(init.includes('squash 探测(lite 模式同样跳过)'), 'init: the idempotent flow skips the probe in lite too');
  const anchor = (md) => { const lines = md.replace(/^---[\s\S]*?---\n/, '').split('\n'); const o = []; for (const l of lines) { if (l.startsWith('>')) o.push(l); else if (o.length) break; } return o.join('\n'); };
  const WRITE_ROW = '> - `write-config` → 仅 init / reset:手写或手改 config(JSON 数行,可 review);其余写类 verb 不可用';
  const anchored = readdirSync(join(ROOT, 'skills')).filter((n) => /^> - `read-config`/m.test(skill(n)));
  assert.equal(anchored.length, 21, '21 skills carry the anchor');
  for (const n of anchored) assert.ok(anchor(skill(n)).includes(WRITE_ROW), `${n}: the anchor's hand-written exception names reset too`);
  assert.ok(proseOf(skill('reset')).includes('lite 模式按锚点段降级为手改 `<speccodeDir>/config.json`——删去用户选择清理的字段、其余原样保留'), 'reset: step 4 hand-edits the config in lite');
  // creating-feature aborts in lite at step 0: its hint must not talk about lite
  assert.ok(!proseOf(skill('creating-feature')).includes('lite 下同样可用'), 'creating-feature: no dead lite note in the .gitignore hint');
  assert.ok(proseOf(skill('init')).includes('纯 git,lite 下同样可用'), 'init: the hint is usable in lite');
  assert.ok(proseOf(skill('init')).includes('lite 模式按锚点段降级为例外——手写最小 config'), 'init: the "never hand-write" constraint names its lite exception');
});
