import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync, realpathSync, writeFileSync, readFileSync, existsSync, readdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { makeRepo, commitFile } from './helpers/tmprepo.mjs';
import { VERBS, STDIN_MODE, runVerb } from '../lib/verbs.mjs';
import { TOOL_META } from '../lib/mcp.mjs';
import { CONTRACT_VERSION } from '../lib/contract.mjs';
import * as slug from '../lib/slug.mjs';
import * as atomic from '../lib/atomic.mjs';

// remove-state-memory: the engine has no state, no reconcile and no memory; every command derives
// what it needs from the branch name (numbered), the checklist and git. These tests pin the
// terminal verb/tool sets, sweep the plugin for retired names, and rehearse the two derivations
// the legacy flow now relies on (parent feature from the checked-out branch, landing target from
// the checklist's branch column) in real temporary repositories.
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const BIN = join(ROOT, 'bin', 'speccode.mjs');
const skillsDir = join(ROOT, 'skills');
const skill = (name) => readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
const countIn = (md, s) => md.split(s).length - 1;

const RETIRED_VERBS = ['reconcile', 'write-state', 'delete-state', 'lint-state', 'feature-progress', 'read-memory', 'write-memory', 'list-memory', 'purge-memory', 'rename-memory', 'resolve-speccode-dir', 'resolve-worktree-dir', 'detect-remote'];
const FINAL_VERBS = ['backup-config', 'contract-version', 'default-branch', 'new-branch-id', 'parse-branch', 'plugin-root', 'query-pr', 'read-config', 'repo-merge-config', 'run-hook', 'write-config'].sort();
const ORCHESTRATION = ['creating-feature', 'creating-worktree', 'finishing-worktree', 'finishing-feature'];
const DOC_FLOW = ['applying', 'archiving', 'brainstorming', 'executing-plans', 'proposing', 'subagent-driven-development', 'syncing', 'writing-plans'];
// the lite refusal names the engine capabilities the command needs (branch numbering; the PR only for finishing-feature):
// clean-up is plain git scoped by the config's worktree_dir path rule
const GATE_REASON = { 'creating-feature': '分支编号', 'creating-worktree': '分支编号', 'finishing-worktree': '分支编号', 'finishing-feature': '分支编号 / PR' };
const gateOf = (name) => `本命令依赖编排引擎(${GATE_REASON[name]}),lite 模式不可用;已中止,未做任何改动`;
// the whole sentence, <W> definition included (lite-engine-docs): F is bound with git rev-parse and nothing else
const BIND = '`git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出;下文 hook 载荷里的 `<W>` 即 F)';
const proseOf = (md) => md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');

function runCli(cwd, ...args) {
  const r = spawnSync('node', [BIN, ...args], { cwd, encoding: 'utf8' });
  return { code: r.status, json: JSON.parse(r.stdout.trim()) };
}
function runCliStdin(cwd, ...args) {
  const input = args.pop();
  const r = spawnSync('node', [BIN, ...args], { cwd, encoding: 'utf8', input });
  return { code: r.status, json: JSON.parse(r.stdout.trim()) };
}
function sh(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
}
function anchorBlock(md) {
  const lines = md.split('\n');
  const s = lines.findIndex((l) => l.startsWith('> **引擎可用性'));
  if (s === -1) return null;
  let e = s;
  while (e + 1 < lines.length && lines[e + 1].startsWith('>')) e += 1;
  return lines.slice(s, e + 1).join('\n');
}
function gitOk(cwd, ...args) {
  return spawnSync('git', args, { cwd, encoding: 'utf8' }).status === 0;
}
// the lite contract, verbatim: nine lines in every engine-calling skill (proposing is the reference)
const ANCHOR = [
  '> **引擎可用性(lite 探测)**:命令开始时运行 `command -v speccode`——在场则一切照本命令正文调用引擎;不在场(lite 模式)则本命令内的 `speccode <verb>` 调用按下列降级表替换,其余步骤照常执行:',
  '>',
  '> - `read-config` → `cat "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.speccode/config.json"`(主仓根定位;文件缺失 = 未初始化,按各命令的未初始化分支处理)',
  '> - `write-config` → 仅 init / reset:手写或手改 config(JSON 数行,可 review);其余写类 verb 不可用',
  "> - `plugin-root` → 本 skill 目录的上两级(`<skill base>/../..`;宿主加载 skill 时报告的 base directory)",
  "> - `default-branch` → `git symbolic-ref --short refs/remotes/origin/HEAD`(剥 `origin/` 前缀),失败则依次 `git rev-parse --verify -q refs/heads/main`、`refs/heads/master`,全败兜底 `main`",
  '> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)',
  '> - `backup-config` → `cp` 主仓根 `.speccode/config.json` 为同目录 `config.json.bak.<timestamp>`(时间戳同引擎:`date -u +%Y-%m-%dT%H-%M-%S.000Z`,文件名即时间序;只保留最新 5 份;config 不存在则跳过)',
  '> - `query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch` → **编排不可用**:lite 模式不支持并行编排;依赖之的命令中止并提示安装引擎(`npm i -g speccode` 或宿主 PATH shim)后重跑',
].join('\n');
function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------- engine: the terminal sets

test('the verb table, the tool table and STDIN_MODE are the terminal sets', () => {
  assert.deepEqual(Object.keys(VERBS).sort(), FINAL_VERBS, 'exactly the 11 verbs remain');
  assert.deepEqual(Object.keys(TOOL_META).sort(), FINAL_VERBS.filter((v) => v !== 'plugin-root'), 'exactly the 10 tools remain');
  assert.deepEqual(STDIN_MODE, { 'write-config': 'payload', 'run-hook': 'fragment' }, 'only write-config reads a payload');
  assert.equal(CONTRACT_VERSION, 4, 'the contract was bumped for the removed verbs and tools (3 for state/memory, 4 for the convenience verbs)');
  for (const [name, meta] of Object.entries(TOOL_META)) {
    for (const [key, prop] of Object.entries(meta.inputSchema.properties)) assert.ok(!Object.prototype.hasOwnProperty.call(prop, 'default'), `${name}.${key} carries no schema default (applyDefaults is gone)`);
  }
  for (const v of RETIRED_VERBS) {
    assert.equal(VERBS[v], undefined, `${v} is no longer a verb`);
    assert.equal(TOOL_META[v], undefined, `${v} is no longer a tool`);
    assert.deepEqual(runVerb(v, {}), { ok: false, error: `unknown verb: ${v}` }, `${v} is rejected as unknown`);
  }
});

test('the lib modules for state, reconcile and memory are gone with their helpers', () => {
  for (const f of ['lib/state.mjs', 'lib/reconcile.mjs', 'lib/memory.mjs']) assert.equal(existsSync(join(ROOT, f)), false, `${f} is deleted`);
  const libs = readdirSync(join(ROOT, 'lib')).filter((f) => f.endsWith('.mjs')).sort();
  assert.deepEqual(libs, ['atomic.mjs', 'config.mjs', 'contract.mjs', 'detect.mjs', 'git.mjs', 'hooks.mjs', 'mcp.mjs', 'prtool.mjs', 'sanitize.mjs', 'slug.mjs', 'timestamp.mjs', 'verbs.mjs'], 'twelve lib modules remain');
  assert.equal(slug.branchToStateName, undefined, 'the state-file name helpers are gone');
  assert.equal(slug.stateNameToBranch, undefined);
  assert.equal(slug.parseBranchName('worktree/a1b2c3d4-cart').kind, 'sub', 'parseBranchName stays');
  assert.equal(atomic.writeTextAtomic, undefined, 'writeTextAtomic went with memory');
  assert.equal(typeof atomic.writeJsonAtomic, 'function', 'writeJsonAtomic stays for config');
  assert.equal(slug.validateBranch, undefined, 'validateBranch went with its only caller (memory)');
  assert.ok(!readFileSync(join(ROOT, 'lib/mcp.mjs'), 'utf8').includes('applyDefaults'), 'the schema-defaults helper went with the only schema that had a default');
  const verbsSrc = readFileSync(join(ROOT, 'lib/verbs.mjs'), 'utf8');
  for (const unused of ['isAbsolute', 'validateConfigShape', 'listActiveFeatures', 'lintStateEntries', 'WORKTREE_STATUS', 'reconcile', 'memoryStateFor']) assert.ok(!verbsSrc.includes(unused), `verbs.mjs no longer carries ${unused}`);
  assert.ok(!readFileSync(join(ROOT, 'lib/git.mjs'), 'utf8').includes('worktreeList'), 'worktreeList went with reconcile, its only caller');
  assert.ok(!readFileSync(join(ROOT, 'lib/mcp.mjs'), 'utf8').includes('import { VERBS,'), 'mcp.mjs imports only STDIN_MODE from the verb table');
});

test('contract-version reports 4 through the CLI', (t) => {
  const repo = makeRepo();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const r = runCli(repo, 'contract-version', '--cwd', repo);
  assert.equal(r.json.contractVersion, 4);
});

// ---------------------------------------------------------------- plugin-wide sweep

test('no retired verb, tool or transitional term survives in skills, lib, bin, hooks, references or the host adapter directories', () => {
  const files = [...walk(skillsDir), ...walk(join(ROOT, 'lib')), ...walk(join(ROOT, 'bin')), ...walk(join(ROOT, 'hooks')), ...walk(join(ROOT, 'references')),
    ...['.claude-plugin', '.codex-plugin', '.kimi-plugin', '.zcode-plugin', '.opencode', '.pi'].flatMap((dir) => walk(join(ROOT, dir)))]
    .filter((f) => /\.(md|mjs|json|ts)$/.test(f));
  const verbRe = new RegExp(`(^|[^a-z-])(${RETIRED_VERBS.join('|')})([^a-z-]|$)`);
  const offenders = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    const rel = f.slice(ROOT.length + 1);
    if (verbRe.test(text)) offenders.push(`retired verb: ${rel}`);
    if (rel.startsWith('skills/')) {
      for (const term of ['过渡期', '父实体', 'children', 'pending_operation', 'pr_open', 'state 登记', '写记忆', '读记忆', '长会话主动记忆', '会话记忆', 'speccode reconcile', '.speccode/state/branches']) {
        if (text.includes(term)) offenders.push(`${term}: ${rel}`);
      }
    }
    // the retired directories may be named by exactly one file: reset's whole-directory clean-up question
    for (const term of ['.speccode/state/', '.speccode/memory/']) {
      if (text.includes(term) && rel !== 'skills/reset/SKILL.md') offenders.push(`${term}: ${rel}`);
    }
  }
  assert.deepEqual(offenders, [], 'the retired vocabulary is gone everywhere');
});

test('the lite anchor is one identical nine-line block in every engine-calling skill, without memory rows', () => {
  const anchors = new Set();
  for (const name of readdirSync(skillsDir)) {
    const md = skill(name);
    const anchor = anchorBlock(md);
    if (anchor) anchors.add(anchor);
  }
  assert.equal(anchors.size, 1, `anchor blocks must be byte-identical, found ${anchors.size} variants`);
  const anchor = [...anchors][0];
  assert.equal(anchor, ANCHOR, 'the anchor is exactly these nine lines');
  for (const tok of ['command -v speccode', '`read-config` →', '`backup-config` → `cp`', '`write-config` → 仅 init', '`plugin-root` →', '`default-branch` →', '`run-hook` → 静默跳过', '`query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch` → **编排不可用**', 'npm i -g speccode']) {
    assert.ok(anchor.includes(tok), `anchor must contain: ${tok}`);
  }
  for (const gone of ['read-memory', 'write-memory', 'list-memory', 'reconcile', 'state 读写', 'resolve-worktree-dir']) assert.ok(!anchor.includes(gone), `anchor no longer mentions ${gone}`);
});

test('the four orchestration commands refuse lite with their own true reason and no state wording', () => {
  for (const name of ORCHESTRATION) {
    const md = skill(name);
    assert.ok(md.includes(gateOf(name)), `${name} refuses lite with the reason that is true for it`);
    assert.ok(!md.includes('/ 清理)'), `${name} does not present clean-up as an engine dependency`);
    if (name !== 'finishing-feature') assert.ok(!md.includes('引擎(分支编号 / PR'), `${name} does not claim to need a PR`);
    assert.ok(!md.includes('(state/对账/PR)'), `${name} dropped the state/对账 reason`);
    assert.ok(md.includes('并中止(不做任何 git 操作)'), `${name} aborts without any git operation`);
    assert.ok(!/git\/state/.test(md), `${name} no longer mentions git/state operations`);
  }
});

test('the document-flow commands bind F from the current branch alone, in both modes', () => {
  for (const name of DOC_FLOW) {
    const md = skill(name);
    assert.ok(md.includes(BIND), `${name} binds F with git rev-parse`);
    assert.ok(!md.includes('speccode reconcile'), `${name} no longer binds through reconcile`);
    assert.ok(!md.includes('提示安装引擎),不做对账与状态推进'), `${name} dropped the lite-only binding sentence`);
    assert.ok(!md.includes('所属 feature 的 slug 段'), `${name} takes the slug from the current branch, not from a reconcile notion`);
  }
  assert.ok(skill('executing-plans').includes('BASE 用入口绑定第 3 步记录的 commit'), 'executing-plans: the review BASE points at the step that records it after the 读记忆 step went');
  assert.ok(!skill('proposing').includes('必须能归属到某个 active 分支'), 'proposing no longer promises the deleted reconcile check');
});

// every numbered list in every skill counts 1, 2, 3… — a deleted step must renumber its successors
test('numbered step lists are continuous in every skill', () => {
  const offenders = [];
  for (const name of readdirSync(skillsDir)) {
    const lines = skill(name).split('\n');
    let expect = null; let fence = false;
    lines.forEach((l, i) => {
      if (l.trim().startsWith('```')) { fence = ! fence; return; }
      if (fence) return;
      const m = /^(\d+)\. /.exec(l);
      if (m) {
        if (expect !== null && Number(m[1]) !== expect) offenders.push(`${name}:${i + 1} step ${m[1]} after ${expect - 1}`);
        expect = Number(m[1]) + 1;
      } else if (l.trim() === '' && (i + 1 >= lines.length || !/^\d+\. /.test(lines[i + 1]))) expect = null;
      else if (!/^\s/.test(l)) expect = null;
    });
  }
  assert.deepEqual(offenders, [], 'no gap in any numbered list');
});

test('no skill keeps a memory step', () => {
  for (const name of readdirSync(skillsDir)) {
    const md = skill(name);
    for (const gone of ['**读记忆**', '**写记忆**', '长会话主动记忆', 'read-memory', 'write-memory', 'rename-memory', 'purge-memory', 'list-memory']) {
      assert.ok(!md.includes(gone), `${name} still mentions ${gone}`);
    }
  }
  const exploring = skill('exploring');
  assert.ok(!exploring.includes('memory') && !exploring.includes('记忆'), 'exploring no longer talks about memory');
});

// ---------------------------------------------------------------- creation commands

test('creating-feature no longer registers anything and keeps its push rule', () => {
  const md = skill('creating-feature');
  assert.ok(!md.includes('write-state') && !md.includes('kind: "integration"'), 'no parent state');
  assert.ok(md.includes('## 创建时推送'), 'the section is about pushing only');
  assert.ok(!md.includes('创建时推送与记忆'), 'the memory half of the section title is gone');
  assert.ok(md.includes('创建时 MUST NOT 推送远端'), 'the push rule stays');
  for (const kept of ['MUST NOT 自行回滚或删除已建的 worktree', '`/speccode:status` 总览列为「未登记的 worktree」']) assert.ok(md.includes(kept), `creating-feature must say: ${kept}`);
  assert.ok(!md.includes('register the parent state'), 'creating-feature no longer promises registration in its description');
});

test('creating-worktree derives the legacy parent from the checked-out branch and the checklist alone', () => {
  const md = skill('creating-worktree');
  const body = proseOf(md);
  for (const kept of [
    '否则主仓检出的当前分支(`git -C <主仓根> rev-parse --abbrev-ref HEAD`',
    '带清单(`git -C <主仓根> show <该分支>:speccode/features/<slug>/feature.md` 存在,`<slug>` = 分支名 `/` 之后的部分)且经 `speccode parse-branch --cwd . --branch <该分支>` 解析为 `kind:"legacy"` → 它就是旧式父 feature(下文记作 `<父 feature 分支>`,其 slug 段记作 `<父 slug>`)',
    '并经用户确认',
    '报错「未找到 feature:请在带清单的旧式集成分支的检出上运行,或先 `/speccode:creating-feature`」并退出(MUST NOT 从 trunk 直接切出,MUST NOT 自行 `checkout`)',
    '已有(预填的 `planned` 行)→ 把状态改成 `in_progress`、把分支列填上 `<分支名>`;没有 → 追加一行',
    '`feature_branch` 为旧式父 feature 分支名',
    '不在 → 报错「主仓检出不在 <父 feature 分支> 上,未回写清单」并跳过本步',
    'MUST NOT 在没有父 feature(当前既不是编号 feature、主仓检出也不在带清单的旧式集成分支上)时创建分支',
  ]) assert.ok(body.includes(kept), `creating-worktree must say: ${kept}`);
  for (const gone of ['write-state', 'children', 'rename-memory', 'reconcile', '父实体', '承接任何记忆', 'register its state']) assert.ok(!md.includes(gone), `creating-worktree no longer mentions ${gone}`);
  assert.ok(!/^7\. \*\*子分支 state\*\*|^8\. \*\*父实体登记\*\*/m.test(md), 'the two state steps of the numbered path are gone');
  assert.ok(/^7\. 触发 onWorktreeCreated 钩子/m.test(md), 'the hook step directly follows the checklist write-back');
});

// ---------------------------------------------------------------- finishing commands

test('finishing-worktree derives its target from the branch name or the checklist and cleans up without state', () => {
  const md = skill('finishing-worktree');
  for (const kept of [
    '推导 `<目标分支>`(不读任何注册表)',
    '4. 推导 `<目标分支>`(不读任何注册表):',   // after 3. 取主仓根 — <主仓根> is defined before it is used
    '`<父编号>` = 结果里的 `parentId`',
    '里名字以 `feature/`、`bugfix/`、`refactor/`、`chore/` 之一接 `<父编号>-` 开头的本地分支(不是 `worktree/`):恰一个 → 它就是 `<目标分支>`;零个 → 报错「找不到父 feature 分支」并退出;多于一个 → 全部列出并请用户选',
    '带清单(`git -C <主仓根> show <该分支>:speccode/features/<slug>/feature.md` 存在,`<slug>` = 分支名 `/` 之后的部分)的那些)里,清单「子变更状态表」分支列等于 `<当前分支>` 的那一个——恰一个 → 它就是 `<目标分支>`;零个 → 报错「清单里没有本子变更的行:请在 feature 分支上补行(或改用编号流程)后重跑」并退出;多于一个 → 全部列出并请用户选。',
    '`kind` 为 `legacy` 而当前分支上带清单(`speccode/features/<slug>/feature.md` 存在,`<slug>` = 分支名 `/` 之后的部分——即旧式集成分支;编号子变更 worktree 会带着父 feature 的清单副本,只有 `kind:"legacy"` 才以它判拒)→ 同样报错并退出。',
    '`kind` 为 `feature` → 报错「本命令完成的是子变更,不是 feature;feature 用 finishing-feature」并退出',
    '本命令不建 PR',
    '## 确认门禁(落地前)',
    '→ 文件不存在 → 报错「目标分支 `<目标分支>` 上没有清单 speccode/features/<父 slug>/feature.md」并退出(旧式路径靠清单行定位目标;两条路径的回写都要把它的行翻成 `done`——清单行未翻成 `done` 之前 MUST NOT 进入「清理」);否则只取',
    '旧式路径的第 4 步已保证目标分支带清单,编号路径由「确认门禁」把关',
    '"worktree_branch":"<当前分支>"}\' | speccode run-hook --cwd . --event onWorktreeFinished',
    '询问是否删远端分支(有远端时)',
    '第 1 步会删除当前目录',
    '无挂起状态字段。',
    '`/speccode:status` 总览会把它列为「未登记的 worktree」',
    '(路径取自 `git worktree list`;来源限定:路径在 `<worktree_dir>` 下;不满足 → 原样保留并说明)',
    '2. 第 1 步保留了 worktree(来源不满足)→ 跳过本步并说明',
    '4. 兜底的临时检出:',
    '「清理」第 4 项移除',
    '「清理」(不落地、不建 PR)。',
    '(清单不存在时只报落地提交)',
  ]) assert.ok(md.includes(kept), `finishing-worktree must say: ${kept}`);
  for (const gone of ['write-state', 'delete-state', 'purge-memory', 'feature-progress', 'reconcile', 'pending_operation', '过渡期', '父实体', 'pr_open']) assert.ok(!md.includes(gone), `finishing-worktree no longer mentions ${gone}`);
  // no trunk target: a sub-change only reaches trunk through its feature's PR, so nothing here pushes, creates a PR,
  // queries one or passes a pr_number to the hook (the lite anchor still lists query-pr for every skill)
  const body = proseOf(md);
  for (const gone of ['trunk 路径', '目标为 trunk', '三项菜单', '两条路径共用', 'query-pr', 'repo-merge-config', 'pr_tool', '同步 base', 'pr_number', 'default-branch --cwd', 'onPrOpened']) assert.ok(!body.includes(gone), `finishing-worktree no longer says: ${gone}`);
  assert.ok(body.includes('子变更只经 feature 的 PR(`/speccode:finishing-feature`)上 trunk,本命令不建 PR'), 'the intro states where a sub-change reaches trunk');
  // the checklist refusal is scoped to kind:"legacy" — a single sub-change inherits its parent checklist at its OWN slug path
  assert.ok(!body.includes('同样报错并退出;当前分支上带清单('), 'the checklist refusal is scoped to kind:"legacy" — a single sub-change inherits its parent checklist at its own slug path');
  const cleanup = md.slice(md.indexOf('## 清理'));
  const order = ['worktree remove --force <子变更 worktree 路径>', 'branch -D <当前分支>', 'worktree prune', '兜底的临时检出'].map((x) => cleanup.indexOf(x));
  assert.ok(order.every((i) => i !== -1) && order.every((v, k) => k === 0 || v > order[k - 1]), 'cleanup runs remove → branch -D → prune → temp checkout');
  assert.equal(countIn(md, '「清理」第 6 项'), 0, 'the stale step number is gone');
});

test('finishing-feature gates on three items, binds the feature from HEAD and wraps up without state', () => {
  const md = skill('finishing-feature');
  for (const kept of [
    '3. `<feature 分支>` = `git rev-parse --abbrev-ref HEAD`',
    '第 2 步已拒绝子变更分支', 'MUST 先按第 3 步切回 `<default-branch>`', '已在第 3 步切回的只做 `fetch` + `pull`',
    // wrong-command refusals: a numbered sub-branch, any unparsable branch, and a legacy SUB-branch (same kind:"legacy" as a
    // legacy integration branch — told apart only by running inside a worktree)
    '`kind` 为 `sub` → 报错「本命令完成的是 feature,不是子变更;子变更用 finishing-worktree」并退出',
    '`ok:false`(如 trunk)或其他 `kind` → 同样报错并退出',
    '`kind` 为 `legacy` 而 `<feature worktree 根>` ≠ `<主仓根>`(在 worktree 里运行——旧式子变更分支与旧式集成分支同为 `kind:"legacy"`)→ 报错「本命令完成的是 feature,不是子变更;子变更用 finishing-worktree」并退出',
    'MUST NOT 写任何挂起字段', '7. **保留 worktree**:不建 PR,不推送,不清理。', '选第 5 或第 6 项才执行第 1–4 项',
    '被关闭或冲突 → 同第 3 行报错退出', '第 2 步会删除当前目录', '(切回 trunk 时按「收尾」第 3 步处理)', '(「前置」第 2 步),检出与本地分支还在',
    '远端分支保留作历史',
    // the PR clauses that solely carry the rewritten deltas (the finishing-worktree twins went with the trunk target)
    '同步 base:`git -C <主仓根> push origin <default-branch>`;non-fast-forward → 中止提示处理分叉',
    '`speccode repo-merge-config --cwd .`;`squashOnly:false` → 打印警告「建议在仓库设置启用 squash-only 合并」+ 指路,不阻断;',
    '`pr_tool=none` → 打印等效命令并中止。',
    '每 30s `speccode query-pr --cwd . --number <PR 号>`,超时 30min',
    '"feature_branch":"<feature 分支>","pr_number":<PR 号>}' + "'" + ' | speccode run-hook --cwd . --event onPrOpened',
    '"feature_branch":"<feature 分支>","pr_number":<PR 号>}' + "'" + ' | speccode run-hook --cwd . --event onFeatureFinished',
    '落在「无清单」那一行时跳过本节',
    '→ 跳过「门禁」→ 跳过归档 → 建 PR |',
    '6. **PR+不等待**:只报告 PR 链接,不清理不阻塞(进度由按 head 查到的 PR 状态与归档目录推导)。',
    '摘要直接呈现在报告里。',
    '- MUST NOT 在清单门禁、待确认门禁或不一致门禁未过时归档或建 PR。',
    '收尾第 2 步会连带删掉它们',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
  for (const gone of ['过渡期', '父实体', 'children', 'delete-state', 'purge-memory', 'reconcile', 'pending_operation', 'pr_open', '写记忆']) assert.ok(!md.includes(gone), `finishing-feature no longer mentions ${gone}`);
  const items = ['1. **清单门禁**', '2. **待确认门禁**', '3. **不一致即阻止**'].map((s) => md.indexOf(s));
  assert.ok(items.every((i) => i !== -1) && items.every((v, k) => k === 0 || v > items[k - 1]), 'three gate items in order');
  assert.ok(!/^4\. /m.test(md.slice(md.indexOf('## 门禁'), md.indexOf('## 单 PR 流程'))), 'no fourth gate item');
  const wrap = md.slice(md.indexOf('## 收尾'));
  const steps = ['0. 先离开 feature worktree', '1. onFeatureFinished 钩子', '2. 清理 feature worktree 与本地分支', '3. 编号 feature:主仓检出', '4. 打印:'].map((s) => wrap.indexOf(s));
  assert.ok(steps.every((i) => i !== -1) && steps.every((v, k) => k === 0 || v > steps[k - 1]), 'wrap-up runs cd → hook → remove → trunk check → print');
  assert.ok(md.includes('MUST NOT 创建 `-complete` 分支') && md.includes('MUST NOT 执行 `git rm --cached` 类文档剥离'), 'the two prohibitions stay');
  // step 3 closes its one parenthesis (a stray ')' survived one review), and outside code the four creation/finishing
  // skills never leave a parenthesis open
  assert.ok(/^3\. `<feature 分支>` = `git rev-parse --abbrev-ref HEAD`\(本命令在 feature 的检出上运行:编号 feature 在它的 worktree 里,旧式集成分支在主仓;第 2 步已拒绝子变更分支\)。$/m.test(md), 'step 3 binds the feature from HEAD and closes its one parenthesis');
  const unbalanced = [];
  for (const name of ['creating-feature', 'creating-worktree', 'finishing-worktree', 'finishing-feature']) {
    let fence = false;
    skill(name).split('\n').forEach((l, i) => {
      if (l.trim().startsWith('```')) { fence = !fence; return; }
      if (fence) return;
      const prose = l.replace(/`[^`]*`/g, '');
      if ((prose.match(/\(/g) || []).length !== (prose.match(/\)/g) || []).length) unbalanced.push(`${name}:${i + 1}`);
    });
  }
  assert.deepEqual(unbalanced, [], 'every parenthesis opened outside code is closed on the same line');
});

// ---------------------------------------------------------------- status, reset, init, testing

test('status has no transitional block and runs identically in lite', () => {
  const md = skill('status');
  assert.ok(!md.includes('## 过渡期块') && !md.includes('过渡期'), 'the transitional block is gone');
  assert.ok(md.includes('lite 模式(无引擎)下本命令照常运行,输出与完整模式相同——派生报告是纯 git 与清单'), 'status is a derived report in both modes');
  assert.ok(md.includes('只读,无副作用:MUST NOT 调用任何写 verb,MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。'), 'read-only without the reconcile exception; the intro carries the write-verb prohibition');
  assert.ok(md.includes('the in-flight features elsewhere (状态总览)') && !/transitional/i.test(md.split('\n')[2]), 'the description no longer promises a transitional block');
  for (const kept of ['MUST NOT 算作在飞 feature', '单子变更沿用父标题,它的分支在同一个路径下带着父清单的副本', '已先被上一条判为子变更内',
    // the exclusion reads EVERY candidate's checklist, not only the branch's own copy (its own copy may list `—`)
    '候选里出现在任一候选清单「子变更状态表」分支列的,是子变更而不是 feature', '第 4 步的某个在飞 feature 的清单分支列含 `<当前分支>` → **子变更内**']) assert.ok(md.includes(kept), `status must say: ${kept}`);
  const col = md.indexOf('清单分支列含 `<当前分支>` → **子变更内**'), own = md.indexOf('成功 → **feature 内**');
  assert.ok(col !== -1 && own !== -1 && col < own, 'status consults the branch column before the checklist path: a single sub-change inherits its parent checklist at its own slug path');
  assert.ok(!md.includes('未做对账与状态推进'), 'the lite declaration is gone');
  const invoked = [...new Set([...proseOf(md).matchAll(/speccode ([a-z-]+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(invoked, ['default-branch', 'read-config'], 'status needs two read verbs only');
});

test('reset checks in-flight worktrees by path and treats state and memory as retired directories', () => {
  const md = skill('reset');
  for (const kept of [
    '扫描 `git worktree list --porcelain` 里路径位于 `<worktree_dir>`(= config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)之下、且不是 `<worktree_dir>/test/` 的 worktree(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径;比较前两边取 realpath):存在 → 报错「检测到在飞 worktree(<分支名>),请先 /speccode:finishing-worktree 完成并清理子变更,或经 /speccode:finishing-feature 收尾 feature」,退出;没有 → 允许。',
    '1. `<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`speccodeDir` = `<主仓根>/.speccode`。',
    '仅处理路径位于 `<worktree_dir>`(= config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)之下的 worktree',
    '询问是否整体清理 `.speccode/state/` 与 `.speccode/memory/`(已退役机制的遗留目录,存在时才问)',
    ';用户确认才 `rm -rf`)', '以及 `.speccode/sdd/`、`.speccode/brainstorm/`(visual companion 产物)', '其余(宿主环境自建)原样保留并说明', '+ `git branch -D <branch>`',
  ]) assert.ok(md.includes(kept), `reset must say: ${kept}`);
  for (const gone of ['rm -rf .speccode/state/', '曾在 state 中登记', 'active 分支', '记忆随步骤']) assert.ok(!md.includes(gone), `reset no longer says: ${gone}`);
  assert.ok(md.includes('clear worktrees and retired directories'), 'description updated');
});

test('init and testing carry no state wording', () => {
  const init = skill('init');
  assert.ok(!init.includes('`state/` 目录 MUST 不动'), 'init no longer protects a state directory');
  assert.ok(init.includes('4. 字段集之外的未知键'), 'init keeps the unknown-key rule');
  assert.ok(init.includes('3. 逐字段比较旧 config 与新值:') && !init.includes('diffFields'), 'init step 3 describes the comparison instead of naming a helper no verb exposes');
  assert.ok(init.includes('不进 diff、不被消费,整体重写时自然消失。'), 'unknown keys are neither diffed nor consumed and vanish on a full rewrite');
  const testing = skill('testing');
  for (const kept of [
    '2. **判定 feature**(`<主仓根>` 的取法见第 3 步):',
    '当前检出的分支带清单(`git -C <主仓根> cat-file -e <当前分支>:speccode/features/<slug>/feature.md`',
    '当前分支被某个在飞 feature 的清单「子变更状态表」分支列收录',
    '发现规则同 `/speccode:status` 总览', '多于一个 → 列出请用户选', '否则列出在飞 feature 让用户选,没有 → 报错「没有在飞的 feature」并退出。',
    '先看这一条:单子变更沿用父标题,它的 worktree 在同一个路径下带着父清单的副本,按清单路径会误判成 feature',
    '在飞 feature 的发现规则同 `/speccode:status` 总览——本地分支上带清单、且不出现在任何清单分支列的',
    '测试分支不带编号,靠路径识别。',
  ]) assert.ok(testing.includes(kept), `testing must say: ${kept}`);
  for (const gone of ['speccode reconcile', '不登记 state', '`orphans` 非空', 'kind:"integration"', 'merge_target']) assert.ok(!testing.includes(gone), `testing no longer says: ${gone}`);
  assert.ok(testing.indexOf('分支列收录') < testing.indexOf('当前检出的分支带清单('), 'testing consults the branch column before the checklist path: a single sub-change inherits its parent checklist at its own slug path');
});

// ---------------------------------------------------------------- docs

test('AGENTS.md and CHANGELOG describe the state-less engine', () => {
  const agents = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');
  for (const kept of ['12 个经单测的纯逻辑模块(atomic / config / contract / detect / git / hooks / mcp / prtool / sanitize / slug / timestamp / verbs)', '引擎没有 state、没有对账、没有 memory',
    '清理只处理「路径位于 `config.worktree_dir` 之下」的 worktree', '编号子变更的目标 = 分支名里父编号对应的 feature 分支', '目标恒为 feature 分支 → 本地 squash 到 feature 分支',
    '子变更的身份是清单「子变更状态表」里的一行', '引擎不对账、不登记;每个命令只按「分支名(编号)+ 清单 + trailer + `git worktree list`」推导它需要的一切',
    '`status` 总览的「未登记的 worktree」行与 `reset` 的在飞检查都按路径把它排除', '旧式父 feature 由 `creating-worktree` 按「主仓检出的当前分支带清单且非编号」识别', '- **无注册表,全部派生**', '- **feature 的身份 = 带清单的分支**', '- **worktree 管辖 = 路径识别**', '旧式子变更的目标 = 清单分支列等于它的那个在飞 feature(清单里没有行 → 拒绝落地并提示补行)', '子变更不再有「目标为 trunk」的路径——只经 feature 的 PR 上 trunk', '先看当前分支是否被在飞 feature 的清单分支列收录 → 子变更内,再看当前分支是否带清单 → feature 内', 'lite 模式下照常运行', '| speccode write-config --cwd . --json-stdin']) {
    assert.ok(agents.includes(kept), `AGENTS.md must say: ${kept}`);
  }
  for (const gone of ['对账算法', '分支状态枚举', 'children 仅身份', 'memory 走 writeTextAtomic', 'write-state', 'state/branches/', '按 state 的 `merge_target` 路由', '过渡期(state 移除之前)']) assert.ok(!agents.includes(gone), `AGENTS.md no longer says: ${gone}`);
  const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8').split('## [0.8.0]')[0];
  for (const kept of ['Removed: **BREAKING** state、reconcile 与 memory', 'Changed: **BREAKING** 契约版本 2 → 3', 'Changed: **BREAKING** 命令不再有记忆步骤', 'Changed: **BREAKING** 编排命令不再依赖 state', '`finishing-worktree` 不再有「目标为 trunk」的路径']) assert.ok(changelog.includes(kept), `CHANGELOG must say: ${kept}`);
  for (const rel of ['package.json', '.claude-plugin/plugin.json', '.codex-plugin/plugin.json', '.kimi-plugin/plugin.json']) {
    const text = readFileSync(join(ROOT, rel), 'utf8');
    assert.ok(!/\bmemory\b/.test(text), `${rel} no longer advertises memory`);
    assert.deepEqual(JSON.parse(text).keywords.includes('memory'), false, `${rel} keywords`);
  }
});

// ---------------------------------------------------------------- rehearsals in real repositories

function checklistMd(rows) {
  return ['# feature — 清单文档', '', '## 子变更状态表', '', '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|', ...rows, ''].join('\n');
}

test('numbered path without state: creating-feature then creating-worktree leave worktrees, a checklist row and nothing else to register', (t) => {
  const repo = realpathSync(makeRepo());
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const wtDir = join(repo, '.speccode', 'worktrees');
  assert.equal(runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({ version: 3, initialized_at: '2026-11-30T00:00:00.000Z', pr_tool: 'none', worktree_dir: wtDir })).code, 0);
  const id = runCli(repo, 'new-branch-id', '--cwd', repo).json.id;
  const feature = `feature/${id}-checkout-flow`;
  const slug = `${id}-checkout-flow`;
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const mainRoot = dirname(sh(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
  sh(repo, '-C', mainRoot, 'worktree', 'add', join(wtDir, feature), '-b', feature, trunk);
  const featureWt = join(wtDir, feature);
  mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
  writeFileSync(join(featureWt, 'speccode', 'features', slug, 'feature.md'), checklistMd([`| ${slug} | — | — | planned | 待补充 |`]));
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): feature ${slug} - checklist`);
  // creating-worktree, numbered path: cut the sub-change from the feature tip, flip the planned row
  const sub = `worktree/${id}-checkout-flow`;
  assert.equal(runCli(featureWt, 'parse-branch', '--cwd', featureWt, '--branch', feature).json.kind, 'feature');
  assert.equal(runCli(featureWt, 'parse-branch', '--cwd', featureWt, '--branch', sub).json.kind, 'sub');
  sh(featureWt, '-C', mainRoot, 'worktree', 'add', join(wtDir, 'worktree', slug), '-b', sub, feature);
  const subWt = join(wtDir, 'worktree', slug);
  const checklistPath = join(featureWt, 'speccode', 'features', slug, 'feature.md');
  let checklist = readFileSync(checklistPath, 'utf8');
  assert.ok(checklist.includes(`| ${slug} | — | — | planned | 待补充 |`), 'the planned row is prefilled');
  checklist = checklist.replace(`| ${slug} | — | — | planned | 待补充 |`, `| ${slug} | ${sub} | — | in_progress | 待补充 |`);
  writeFileSync(checklistPath, checklist);
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): checklist ${slug} - start ${slug}`);
  // no registry was written anywhere; the only bookkeeping is the checklist row on the feature branch
  assert.ok(!existsSync(join(repo, '.speccode', 'state')), 'no state directory is ever created');
  assert.ok(sh(featureWt, 'show', `${feature}:speccode/features/${slug}/feature.md`).includes(`| ${slug} | ${sub} | — | in_progress |`), 'the row is committed on the feature branch');
  assert.equal(sh(subWt, 'rev-parse', '--abbrev-ref', 'HEAD'), sub);
  // the copy sits at the sub-branch's OWN slug path (a single sub-change carries the parent's title): any "current
  // branch carries a checklist" test must be scoped to kind:"legacy" or consult the checklist's branch column first
  assert.ok(existsSync(join(subWt, 'speccode', 'features', slug, 'feature.md')), 'the sub-change worktree inherits the checklist document');
  // the feature's identity is its checklist: a branch that carries one is in flight
  assert.equal(gitOk(repo, 'cat-file', '-e', `${feature}:speccode/features/${slug}/feature.md`), true, 'the feature branch carries its checklist');
  for (const w of [subWt, featureWt]) sh(repo, 'worktree', 'remove', '--force', w);
});

test('legacy path without state: the parent feature is the checked-out branch with a checklist, and the prefilled row is flipped, not duplicated', (t) => {
  const repo = realpathSync(makeRepo());
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const wtDir = join(repo, '.speccode', 'worktrees');
  assert.equal(runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({ version: 3, initialized_at: '2026-11-30T00:00:00.000Z', pr_tool: 'none', worktree_dir: wtDir })).code, 0);
  const parentBranch = 'feature/git-native-flow';
  sh(repo, 'checkout', '-q', '-b', parentBranch);
  const rel = 'speccode/features/git-native-flow/feature.md';
  commitFile(repo, rel, checklistMd(['| landing | — | checklist-status | planned | 落地 |']), 'checklist');
  // parent detection: the checked-out branch is legacy and carries a checklist
  const current = sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD');
  assert.equal(runCli(repo, 'parse-branch', '--cwd', repo, '--branch', current).json.kind, 'legacy');
  assert.equal(gitOk(repo, 'cat-file', '-e', `${current}:speccode/features/${current.split('/')[1]}/feature.md`), true, 'the checked-out branch carries its checklist');
  // a numbered or checklist-less current branch is not a legacy parent
  assert.equal(runCli(repo, 'parse-branch', '--cwd', repo, '--branch', 'feature/a1b2c3d4-checkout-flow').json.kind, 'feature');
  assert.equal(gitOk(repo, 'cat-file', '-e', `${current}:speccode/features/nope/feature.md`), false, 'a branch without a checklist is not detected');
  // creating-worktree, legacy path: cut <type>/<slug> from the parent tip, flip the planned row
  const subBranch = 'feature/landing';
  const subWt = join(wtDir, subBranch);
  sh(repo, '-C', repo, 'worktree', 'add', subWt, '-b', subBranch, parentBranch);
  let md = sh(repo, 'show', `${parentBranch}:${rel}`);
  assert.ok(md.includes('| landing | — | checklist-status | planned | 落地 |'), 'the planned row is prefilled');
  md = md.replace('| landing | — | checklist-status | planned | 落地 |', `| landing | ${subBranch} | checklist-status | in_progress | 落地 |`);
  commitFile(repo, rel, md, 'docs(speccode): checklist git-native-flow - start landing');
  const after = sh(repo, 'show', `${parentBranch}:${rel}`);
  assert.ok(after.includes(`| landing | ${subBranch} | checklist-status | in_progress | 落地 |`), 'the row is flipped on the parent branch');
  assert.equal(countIn(after, '| landing |'), 1, 'the row is flipped, not duplicated');
  assert.ok(!existsSync(join(repo, '.speccode', 'state')), 'no state directory is ever created');
  sh(repo, 'worktree', 'remove', '--force', subWt);
});

test('the landing target of a legacy sub-change is derived from the checklist branch column: exactly one, none, or several', (t) => {
  // The rule finishing-worktree states: among the in-flight features (local branches that carry a
  // checklist), the one whose 子变更状态表 branch column contains the current branch.
  const repo = realpathSync(makeRepo());
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const inFlight = (branch) => {
    const r = spawnSync('git', ['cat-file', '-e', `${branch}:speccode/features/${branch.split('/')[1]}/feature.md`], { cwd: repo, encoding: 'utf8' });
    return r.status === 0;
  };
  const branchColumn = (branch) => {
    const md = sh(repo, 'show', `${branch}:speccode/features/${branch.split('/')[1]}/feature.md`);
    const section = md.slice(md.indexOf('## 子变更状态表'));
    return section.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| 子变更') && !l.startsWith('|---')).map((l) => l.split('|')[2].trim());
  };
  const targets = (sub) => sh(repo, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n').filter(inFlight).filter((b) => branchColumn(b).includes(sub));
  commitFile(repo, 'README.md', 'x\n', 'init');
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  sh(repo, 'checkout', '-q', '-b', 'feature/one');
  commitFile(repo, 'speccode/features/one/feature.md', checklistMd(['| pay | feature/pay | — | in_progress | 支付 |']), 'one');
  sh(repo, 'checkout', '-q', '-b', 'feature/two', trunk);
  commitFile(repo, 'speccode/features/two/feature.md', checklistMd(['| cart | feature/cart | — | in_progress | 购物车 |', '| pay | feature/pay | — | in_progress | 支付 |']), 'two');
  assert.deepEqual(targets('feature/pay').sort(), ['feature/one', 'feature/two'], 'listed in two checklists → ambiguous, the command asks');
  assert.deepEqual(targets('feature/cart'), ['feature/two'], 'listed in exactly one → that is the target');
  assert.deepEqual(targets('feature/ghost'), [], 'listed in none → the command refuses to land');
  // a numbered sub-change needs no checklist lookup: the parent id is in its own name
  const parsed = runCli(repo, 'parse-branch', '--cwd', repo, '--branch', 'worktree/a1b2c3d4-cart').json;
  assert.equal(parsed.parentId, 'a1b2c3d4');
});

test('reset\'s in-flight check counts worktrees under worktree_dir by path and skips the test worktree', (t) => {
  const repo = realpathSync(makeRepo());
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const wtDir = join(repo, '.speccode', 'worktrees');
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  sh(repo, 'worktree', 'add', join(wtDir, 'test'), '-b', `test/${trunk}`, trunk);
  assert.deepEqual(inFlightWorktrees(repo, wtDir), [], 'the test worktree is not in flight');
  sh(repo, 'worktree', 'add', join(wtDir, 'feature', 'x'), '-b', 'feature/x', trunk);
  assert.deepEqual(inFlightWorktrees(repo, wtDir).map((w) => w.split(sep).pop()), ['x'], 'a sub-change worktree is in flight');
  const outsideDir = mkdtempSync(join(tmpdir(), 'speccode-outside-'));
  t.after(() => rmSync(outsideDir, { recursive: true, force: true }));
  const outside = join(outsideDir, 'host-made');
  sh(repo, 'worktree', 'add', outside, '-b', 'feature/host', trunk);
  assert.deepEqual(inFlightWorktrees(repo, wtDir).map((w) => w.split(sep).pop()), ['x'], 'a worktree outside worktree_dir is not speccode\'s');
  sh(repo, 'worktree', 'remove', '--force', outside);
  for (const w of [join(wtDir, 'feature', 'x'), join(wtDir, 'test')]) sh(repo, 'worktree', 'remove', '--force', w);
});
function inFlightWorktrees(repo, wtDir) {
  const listed = sh(repo, 'worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice('worktree '.length));
  const test = realpathSync(join(wtDir, 'test'));
  return listed.filter((w) => realpathSync(w).startsWith(realpathSync(wtDir) + sep) && realpathSync(w) !== test && !realpathSync(w).startsWith(test + sep)).map((w) => realpathSync(w));
}
