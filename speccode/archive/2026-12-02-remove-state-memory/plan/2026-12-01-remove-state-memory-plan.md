# remove-state-memory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 引擎里不再有 state、reconcile、memory(模块、verb、MCP tool、测试全部删除,`CONTRACT_VERSION` 2 → 3);23 个 skill 去掉记忆步骤与 state 步骤,只按「分支名(编号)+ 清单 + trailer + `git worktree list`」推导(旧式父 feature = 主仓检出的带清单非编号分支;旧式落点 = 清单分支列等于当前分支的在飞 feature;`finishing-worktree` 不再有「目标为 trunk」的路径——落点改为推导后它不可达,子变更只经 feature 的 PR 上 trunk);规格与 `AGENTS.md` 说同一件事。

**Architecture:** 纯删减 + 派生规则改写,不新增引擎能力。verb 24 → 14、tool 23 → 13、lib 15 → 12 个模块。prose 编辑面覆盖全部 23 个 skill,为避免 60 余处手抄错误,每个 prose 阶段由一段确定性的 Python 转换脚本完成(脚本即本计划的代码块,锚点全部先核对再写;任一锚点不唯一即中止、不写任何文件),实现者只负责「把代码块落成文件 → 在 worktree 根运行 → 跑计划给出的校验命令」。测试先行:新守卫与演练在 `tests/remove-state-memory.test.mjs`,既有测试的删除与重切由两段脚本完成。

**Tech Stack:** Node ≥ 24 内置模块(`node:test` / `node:assert`),真实 git 临时仓库(`tests/helpers/tmprepo.mjs`),引擎经 CLI;prose 转换用 Python 3 标准库(仅本计划执行期间使用,不进仓库)。

## Global Constraints

- **引擎终集**:verb 恰为 `backup-config` / `contract-version` / `default-branch` / `detect-remote` / `new-branch-id` / `parse-branch` / `plugin-root` / `query-pr` / `read-config` / `repo-merge-config` / `resolve-speccode-dir` / `resolve-worktree-dir` / `run-hook` / `write-config`(14 个);MCP tool = 同集去掉 `plugin-root`(13 个);`STDIN_MODE` 只剩 `write-config: payload` 与 `run-hook: fragment`;`CONTRACT_VERSION` = 3,注释改为覆盖「config v3 形状、verb 与 tool 清单、verb 输出形状」。
- **删除清单**:`lib/state.mjs`、`lib/reconcile.mjs`、`lib/memory.mjs`;`tests/state.test.mjs`、`tests/reconcile.test.mjs`、`tests/memory.test.mjs`;`slug.mjs` 的 `branchToStateName` / `stateNameToBranch`;`atomic.mjs` 的 `writeTextAtomic`(及其测试用例)。删除一律 `git rm`。
- **lite 锚点段**(21 个含引擎调用的 skill,以 `proposing` 为基准逐字一致):删 `read-memory` / `list-memory` 与 `write-memory` 两行,新增 `> - \`resolve-worktree-dir\` → 取 config 的 \`worktree_dir\`(缺省 \`.speccode/worktrees\`,相对仓库根)`(紧跟 `read-config` 行之后),末行改为 `> - \`query-pr\` / \`repo-merge-config\` / \`new-branch-id\` / \`parse-branch\` → **编排不可用**:lite 模式不支持并行编排;依赖之的命令中止并提示安装引擎(\`npm i -g speccode\` 或宿主 PATH shim)后重跑`。锚点 10 行 → 9 行(21 个含引擎调用的 skill;`verification-before-completion` 与 `dispatching-parallel-agents` 无引擎调用,不带锚点);`tests/lite.test.mjs` 的 token 列表随之重切。
- **四个编排命令的 lite 拒绝语**统一为 `本命令依赖编排引擎(分支编号 / PR / 清理),lite 模式不可用;已中止,未做任何改动`,尾部 `(不做任何 git 操作)`。**文档流八个命令**(applying / archiving / brainstorming / executing-plans / proposing / subagent-driven-development / syncing / writing-plans——archiving 的 slug 默认值同样取自当前分支)绑定 F 一律 `git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出),引擎路径与 lite 路径合一。
- **MUST NOT 残留**:skills / lib / bin / hooks / references 中不再出现十个被删 verb 名(作为独立 token),skills 中不再出现「过渡期」「父实体」「children」「pending_operation」「pr_open」「state 登记」「写记忆」「读记忆」「长会话主动记忆」「speccode reconcile」「.speccode/state/branches」。`finishing-worktree` 正文此外不再出现「trunk 路径」「目标为 trunk」「两条路径共用」「pr_number」「query-pr」(锚点段里的降级行除外)。允许的例外只有 `reset` 对遗留目录 `.speccode/state/`、`.speccode/memory/` 的整体清理询问。
- **既有钉子**:除本计划 Task 1 明确删除 / 重切的用例之外的全部钉子 MUST 继续满足。被删除的 43 个用例全部是 state / reconcile / memory 的行为测试或被改写的演练(清单见 Task 1 脚本);被重切的钉子逐条写在脚本里,每条对应一句被本计划改写的正文。
- **转换脚本的使用方式**:每个脚本代码块落成 `/tmp/rsm-<name>.py`(或 Task 1 的 `tests/remove-state-memory.test.mjs`),在 **worktree 根**以 `python3 /tmp/rsm-<name>.py . <phase>` 运行;脚本先核对全部锚点,任一失败打印 `NOT WRITTEN` 并退出 1——此时 MUST 停下报告,MUST NOT 手工改文件绕过。脚本只用于本计划的执行,不提交进仓库。
- **提交纪律**:每个 Task 一次路径限定提交(删除的文件用 `git rm` 后一并提交);MUST NOT `git add -A`;MUST NOT 触碰 `speccode/changes/remove-state-memory/propose/`(规格 delta 与设计已定稿;执行期间对它们的修订只由控制器在计划修订时一并提交)。基线 330;本计划完成后 248(删 103 个旧用例、新增 21 个,净减 82)。
- **specs 与 references 不动**:`speccode/spec/*.md` 由 syncing 合并 delta 时改;`references/`、host adapter 目录、`docs/`、`README*.md` 不在本计划内(README / DESIGN 留给 lite-engine-docs)。

---

### Task 1: 测试先行——新守卫与演练,既有测试的删除与重切

**Files:**
- Create: `tests/remove-state-memory.test.mjs`(21 个用例:引擎终集 3 个、插件级清扫 5 个、创建命令 2 个、收尾命令 2 个、status / reset / init / testing 3 个、文档 1 个、真实仓库演练 4 个)
- Modify: `tests/cli.test.mjs`(删 43 个用例、重切约 70 条钉子、改写 2 个 helper)、`tests/verbs.test.mjs`、`tests/mcp.test.mjs`、`tests/lite.test.mjs`、`tests/slug.test.mjs`

- [x] **Step 1: 写入新测试文件**

把下面代码块落成 `tests/remove-state-memory.test.mjs`(整文件;代码块首尾的五个反引号行不是文件内容):

`````mjs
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

const RETIRED_VERBS = ['reconcile', 'write-state', 'delete-state', 'lint-state', 'feature-progress', 'read-memory', 'write-memory', 'list-memory', 'purge-memory', 'rename-memory'];
const FINAL_VERBS = ['backup-config', 'contract-version', 'default-branch', 'detect-remote', 'new-branch-id', 'parse-branch', 'plugin-root', 'query-pr', 'read-config', 'repo-merge-config', 'resolve-speccode-dir', 'resolve-worktree-dir', 'run-hook', 'write-config'].sort();
const ORCHESTRATION = ['creating-feature', 'creating-worktree', 'finishing-worktree', 'finishing-feature'];
const DOC_FLOW = ['applying', 'archiving', 'brainstorming', 'executing-plans', 'proposing', 'subagent-driven-development', 'syncing', 'writing-plans'];
const GATE = '本命令依赖编排引擎(分支编号 / PR / 清理),lite 模式不可用;已中止,未做任何改动';
const BIND = '`git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出)';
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
  "> - `resolve-worktree-dir` → 取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根)",
  '> - `write-config` → 仅 init:手写最小 config(JSON 数行,可 review);其余写类 verb 不可用',
  "> - `plugin-root` → 本 skill 目录的上两级(`<skill base>/../..`;宿主加载 skill 时报告的 base directory)",
  "> - `default-branch` → `git symbolic-ref --short refs/remotes/origin/HEAD`(剥 `origin/` 前缀),失败则依次 `git rev-parse --verify -q refs/heads/main`、`refs/heads/master`,全败兜底 `main`",
  '> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)',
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
  assert.deepEqual(Object.keys(VERBS).sort(), FINAL_VERBS, 'exactly the 14 verbs remain');
  assert.deepEqual(Object.keys(TOOL_META).sort(), FINAL_VERBS.filter((v) => v !== 'plugin-root'), 'exactly the 13 tools remain');
  assert.deepEqual(STDIN_MODE, { 'write-config': 'payload', 'run-hook': 'fragment' }, 'only write-config reads a payload');
  assert.equal(CONTRACT_VERSION, 3, 'the contract was bumped for the removed verbs and tools');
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

test('contract-version reports 3 through the CLI', (t) => {
  const repo = makeRepo();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const r = runCli(repo, 'contract-version', '--cwd', repo);
  assert.equal(r.json.contractVersion, 3);
});

// ---------------------------------------------------------------- plugin-wide sweep

test('no retired verb, tool or transitional term survives in skills, lib, bin, hooks or references', () => {
  const files = [...walk(skillsDir), ...walk(join(ROOT, 'lib')), ...walk(join(ROOT, 'bin')), ...walk(join(ROOT, 'hooks')), ...walk(join(ROOT, 'references')),
    ...['.claude-plugin', '.codex-plugin', '.kimi-plugin', '.zcode-plugin', '.opencode', '.pi'].flatMap((dir) => walk(join(ROOT, dir)))]
    .filter((f) => /\.(md|mjs|json)$/.test(f));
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
  for (const tok of ['command -v speccode', '`read-config` →', '`resolve-worktree-dir` → 取 config 的 `worktree_dir`', '`write-config` → 仅 init', '`plugin-root` →', '`default-branch` →', '`run-hook` → 静默跳过', '`query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch` → **编排不可用**', 'npm i -g speccode']) {
    assert.ok(anchor.includes(tok), `anchor must contain: ${tok}`);
  }
  for (const gone of ['read-memory', 'write-memory', 'list-memory', 'reconcile', 'state 读写']) assert.ok(!anchor.includes(gone), `anchor no longer mentions ${gone}`);
});

test('the four orchestration commands refuse lite with the new reason and no state wording', () => {
  for (const name of ORCHESTRATION) {
    const md = skill(name);
    assert.ok(md.includes(GATE), `${name} refuses lite with the new reason`);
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
  assert.deepEqual(invoked, ['default-branch', 'read-config', 'resolve-worktree-dir'], 'status needs three read verbs only');
});

test('reset checks in-flight worktrees by path and treats state and memory as retired directories', () => {
  const md = skill('reset');
  for (const kept of [
    '扫描 `git worktree list --porcelain` 里路径位于 `resolve-worktree-dir` 解析结果之下、且不是 `<worktree_dir>/test/` 的 worktree(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径,`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;比较前两边取 realpath):存在 → 报错「检测到在飞 worktree(<分支名>),请先 /speccode:finishing-worktree 完成并清理」,退出;没有 → 允许。',
    '仅处理路径位于 `resolve-worktree-dir` 解析目录之下的 worktree',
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
`````


- [x] **Step 2: 既有测试的删除与重切(两段脚本,先核对后写)**

把下面两个代码块分别落成 `/tmp/rsm-tests.py` 与 `/tmp/rsm-tests2.py`,在 worktree 根依次运行 `python3 /tmp/rsm-tests.py .` 与 `python3 /tmp/rsm-tests2.py .`。

`````python
# -*- coding: utf-8 -*-
"""rsm-tests.py — test surgery for remove-state-memory: deletes the tests that exercise retired behaviour and
re-cuts the pins whose sentence changed. Every deletion/re-cut is named; nothing is written unless all match.
usage: rsm-tests.py <worktree-root> [--list]"""
import sys, os, re
root = sys.argv[1]; p = os.path.join(root, 'tests/cli.test.mjs')
s = open(p, encoding='utf-8').read()

DELETE = [
 'reconcile verb on empty repo returns ok with empty arrays', 'write-state then feature-progress reflects it',
 'reconcile without --advance-pr leaves pr_open worktree untouched', 'reconcile with --advance-pr but pr_tool=none does not crash and does not advance',
 'reconcile with --advance-pr and no config at all does not crash', 'write-state without --json-stdin returns ok:false and exit 1',
 'reconcile treats unregistered worktrees under config worktree_dir as orphans', 'reconcile works with unknown/old keys in config (unknown-key tolerance)',
 'read-memory returns null when absent', 'write-memory then read-memory round-trips (append mode)', 'write-memory without --json-stdin returns ok:false',
 'write-memory rejects invalid mode', 'read-memory inside a linked worktree resolves to the main repo memory', 'write-memory rejects an invalid branch name',
 'read-memory rejects an invalid branch name', 'write-memory rejects the legacy bare _exploring key', 'write-memory accepts the _knowledge sentinel branch',
 'write-memory accepts an _exploring topic branch', 'write-memory rejects an invalid _exploring topic', 'list-memory lists only _exploring topics',
 'rename-memory adopts an exploring topic into a feature memory', 'rename-memory refuses when the target already exists',
 'read-memory accepts the _knowledge sentinel branch (returns null when absent)',
 'write-memory round-trips multi-line content byte-for-byte via stdin (heredoc form)', 'write-memory round-trips content containing single quotes',
 'a trailing flag with no value hits the usage guard, not a TypeError (read-memory --branch)', 'a trailing flag with no value never writes (write-memory --branch)',
 'write-state lands in state/branches and feature-progress reads it back', 'reconcile resolves a relative config worktree_dir against the repo root, not process cwd',
 'purge-memory verb: e2e delete, idempotent, invalid branch rejected', 'list-memory: files annotate completed via state join; topics unchanged',
 'memory verbs are worktree-scoped for state-registered branches', 'rename-memory adopts a topic from main into the registered worktree',
 'list-memory aggregates main and worktree homes with home annotation', 'list-memory dedups by branch with the worktree home winning over a stale main copy',
 'memory lifecycle wording: no main-shared memory narrative; purge is mandated', 'lint-state verb: reports config + state warnings, exit 0',
 'write-state gate: branch key mismatch rejected without touching disk', 'lint-state: features dir ignored, corrupt JSON described without crashing',
]

def split_tests(text):
    parts = re.split(r'(?m)^(?=test\()', text); return parts[0], parts[1:]

def name_of(part): return re.match(r"test\('((?:[^'\\]|\\.)*)'", part).group(1)

def delete_tests(text, names):
    head, parts = split_tests(text); missing = [n for n in names if n not in [name_of(p) for p in parts]]
    if missing: raise SystemExit('tests not found: ' + '; '.join(missing))
    keep = [p for p in parts if name_of(p) not in set(names)]
    return head + ''.join(keep)

def recut(text, test_name, old, new, count=1):
    head, parts = split_tests(text); hit = [k for k, p in enumerate(parts) if name_of(p) == test_name]
    if len(hit) != 1: raise SystemExit(f'recut: test not found: {test_name}')
    k = hit[0]; n = parts[k].count(old)
    if n != count: raise SystemExit(f'recut {test_name}: found {n} (expected {count}): {old[:60]}')
    parts[k] = parts[k].replace(old, new); return head + ''.join(parts)

REcuts = []   # (test name, old, new) — filled in below after the first dry run

# ---- more deletions: rehearsals rewritten state-less in tests/remove-state-memory.test.mjs ----
DELETE += [
 'numbered path: creating-feature then creating-worktree produce claimed worktrees, a checklist row and a worktree-typed state',
 'legacy path: a legacy integration parent still gets <type>/<slug> sub-branches and a checklist row when a checklist exists',
 'a relative worktree_dir anchored at the main repo root keeps the worktree inside the managed directory from any cwd',
 'finishing-worktree keeps purge ahead of worktree remove and drops the pending_operation writes',
]
s = delete_tests(s, DELETE)

# ---- guard re-cuts (test name, old pin, new pin or None = drop the pin) ----
def pin(name, old, new=None):
    global s
    if new is None:
        for pat in (f"'{old}', ", f"'{old}',", f", '{old}'"):
            if s.count(pat) == 1:
                head, parts = split_tests(s); k = [i for i, p in enumerate(parts) if name_of(p) == name]
                if len(k) != 1: raise SystemExit(f'pin drop: test not found {name}')
                if pat not in parts[k[0]]: raise SystemExit(f'pin drop: pattern in another test: {old[:50]}')
                parts[k[0]] = parts[k[0]].replace(pat, ''); s = head + ''.join(parts); return
        raise SystemExit(f'pin drop: pattern not found once: {old[:60]}')
    s = recut(s, name, f"'{old}'", f"'{new}'")

pin('creating-feature no longer checks out, pushes or adopts memory; it uses the numbered-name verbs', 'kind: "integration"')
pin('creating-feature no longer checks out, pushes or adopts memory; it uses the numbered-name verbs', 'MUST NOT 含 worktree 字段')
pin('creating-worktree routes numbered features to worktree/<id>-<title> and keeps the legacy parent path', '`kind: "legacy"`', '`kind:"legacy"`')
pin('creating-worktree routes numbered features to worktree/<id>-<title> and keeps the legacy parent path', 'rename-memory --cwd . --branch _exploring/<slug>')
pin('creating-worktree routes numbered features to worktree/<id>-<title> and keeps the legacy parent path', 'type: "worktree"')
pin('creating-worktree routes numbered features to worktree/<id>-<title> and keeps the legacy parent path', '否则取 `<主仓根>/<worktree_dir>/…`')
pin('creating-worktree routes numbered features to worktree/<id>-<title> and keeps the legacy parent path', '请先 `/speccode:creating-feature`', '或先 `/speccode:creating-feature`')
pin('creation commands anchor every git call that takes a path', 'kind: "integration", children: [], status: "in_progress", created_at, initial_branch: <主干>}')
pin('creation commands anchor every git call that takes a path', '`<主仓根>` 的检出在 `<父实体分支>` 上', '`<主仓根>` 的检出在 `<父 feature 分支>` 上')
pin('creation commands anchor every git call that takes a path', 'merge_target: <feature 分支名>, status: "in_progress", created_at, initial_branch: <feature 分支名>}')
pin('creation commands anchor every git call that takes a path', 'worktree: <新 worktree 的绝对路径>')
pin('finishing-worktree squashes onto the feature branch with a Speccode-Sub trailer and derives progress from git', 'MUST NOT 读写 state 的 `pending_operation`', '无挂起状态字段。')
pin('finishing-worktree squashes onto the feature branch with a Speccode-Sub trailer and derives progress from git', 'MERGED → 「清理」(含过渡期 state 置 `completed`)→「收尾」', 'MERGED → 「清理」→「收尾」')
pin('finishing-worktree squashes onto the feature branch with a Speccode-Sub trailer and derives progress from git', 'MUST NOT 写 `pending_operation`', 'MUST NOT 写任何挂起字段')
pin('finishing-worktree squashes onto the feature branch with a Speccode-Sub trailer and derives progress from git', '条目 `kind:"integration"`', '推导 `<目标分支>`(不读任何注册表)')
pin('finishing-worktree squashes onto the feature branch with a Speccode-Sub trailer and derives progress from git', '或手工登记 state 后重跑', '清单里没有本子变更的行')
pin('finishing-worktree squashes onto the feature branch with a Speccode-Sub trailer and derives progress from git', '第 3 步保留了 worktree(来源不满足)→ 跳过本步', '第 1 步保留了 worktree(来源不满足)→ 跳过本步')
pin('finishing-worktree squashes onto the feature branch with a Speccode-Sub trailer and derives progress from git', '跳过 state 置 `completed` 那一步', '「清理」(不落地、不建 PR)')
# the two order checks that pinned the transitional state write
s = s.replace("  assert.ok(md.indexOf('子分支 state 置 `completed`') < firstRemove, 'the transitional state write happens while the worktree (and its cwd) still exist');\n", "  assert.ok(!/state 置 `completed`|purge-memory|write-state/.test(md), 'no state write and no memory purge survives in the cleanup');\n")
pin('finishing-feature gates on the checklist plus trailers, archives the checklist, and resumes by head', 'MUST NOT 读写 state 的 `pending_operation`', '无挂起状态字段:')
pin('finishing-feature gates on the checklist plus trailers, archives the checklist, and resumes by head', '从第 0 步 `cd <主仓根>` 开始,第 1 步已做过则跳过')
pin('finishing-feature gates on the checklist plus trailers, archives the checklist, and resumes by head', '向用户确认这是收尾进行到一半')
pin('finishing-feature gates on the checklist plus trailers, archives the checklist, and resumes by head', '旧式 → `features` 里 `branch` 以 `/<slug>` 结尾的条目')
pin('finishing-feature gates on the checklist plus trailers, archives the checklist, and resumes by head', '等于当前检出根 `$(git rev-parse --show-toplevel)` 的那一项不算')
pin('finishing-feature gates on the checklist plus trailers, archives the checklist, and resumes by head', '视为收尾进行到一半')
s = s.replace("  for (const step of ['delete-state', 'purge-memory', 'onFeatureFinished']) {", "  for (const step of ['onFeatureFinished']) {")

pin('the confirmation gates read the checklist on the feature branch and block on pending entries', '7. **保留 worktree**:不合并不清理,state 不动,清单行不动(`testing` 行不翻回、不翻 `done`)', '7. **保留 worktree**:不合并不清理,清单行不动(`testing` 行不翻回、不翻 `done`)')
pin('the confirmation gates read the checklist on the feature branch and block on pending entries', '落在「无清单」那一行时只执行第 4 条', '落在「无清单」那一行时跳过本节')
pin('the confirmation gates read the checklist on the feature branch and block on pending entries', '残留 worktree → 提示先清理')
pin('the confirmation gates read the checklist on the feature branch and block on pending entries', '任一 `pending` / `in_progress` / `pr_open` → 阻止并列出')
pin('the confirmation gates read the checklist on the feature branch and block on pending entries', '(有 slug 无子 state = `pending`)')
pin('the confirmation gates read the checklist on the feature branch and block on pending entries', '- MUST NOT 在清单门禁、待确认门禁或 state 门禁未过时归档或建 PR。', '- MUST NOT 在清单门禁、待确认门禁或不一致门禁未过时归档或建 PR。')
G = 'the confirmation gates read the checklist on the feature branch and block on pending entries'
s = recut(s, G, "const items = ['1. **清单门禁**', '2. **待确认门禁**', '3. **不一致即阻止**', '4. **过渡期 state 门禁**'].map((s) => ff.indexOf(s));", "const items = ['1. **清单门禁**', '2. **待确认门禁**', '3. **不一致即阻止**'].map((s) => ff.indexOf(s));")
s = recut(s, G, "'the gate items run 清单门禁 → 待确认门禁 → 不一致即阻止 → state 门禁');", "'the gate items run 清单门禁 → 待确认门禁 → 不一致即阻止;the transitional state gate is gone');")
s = recut(s, G, "assert.ok(!ff.includes('2. **不一致即阻止**') && !ff.includes('3. **过渡期 state 门禁**'), 'the old numbering is gone');", "assert.ok(!ff.includes('2. **不一致即阻止**') && !ff.includes('过渡期 state 门禁'), 'the old numbering and the transitional state gate are gone');")
s = recut(s, G, "for (const kept of ['(有 trailer 而表为空按第 3 条反向检查阻止)', '只跑「门禁」第 4 条(过渡期 state 门禁)']) {", "for (const kept of ['(有 trailer 而表为空按第 3 条反向检查阻止)']) {")
s = recut(s, G, "for (const stale of ['按第 2 条反向检查', '只跑「门禁」第 3 条', '只执行第 3 条'])", "for (const stale of ['按第 2 条反向检查', '只跑「门禁」第 3 条', '只执行第 3 条', '只跑「门禁」第 4 条', '只执行第 4 条'])")
s = recut(s, G, "  assert.ok(ff.includes('两道门禁都过才放行'), 'the checklist side and the state side both have to pass');\n", "  assert.ok(!ff.includes('过渡期') && !ff.includes('父实体'), 'no transitional branch survives in the gate');\n")

# ---- status guard ----
S = 'status is a read-only, location-aware report derived from git and the checklists'
s = recut(s, S, "'**位置判定**(按清单推导,不依赖 state)'", "'**位置判定**(按清单推导)'")
s = recut(s, S, "'`<default-branch>` 按锚点段降级'", "'`<default-branch>` 与 `<worktree_dir>` 按锚点段降级'")
s = recut(s, S, "'- 只读:MUST NOT 调用任何写 verb(过渡期的对账 `--advance-pr` 自愈除外),MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。'", "'- 只读:MUST NOT 调用任何写 verb,MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。'")
s = recut(s, S, "'只读——除过渡期的对账自愈外无副作用:'", "'只读,无副作用:'")
s = recut(s, S, "'lite 模式(无引擎)下本命令照常运行——派生报告是纯 git,只是跳过「过渡期块」'", "'lite 模式(无引擎)下本命令照常运行,输出与完整模式相同——派生报告是纯 git 与清单'")
for old in ["'`speccode lint-state --cwd .`'", "'`speccode list-memory --cwd .`'", "'`speccode reconcile --cwd . --advance-pr`'", "'一行提示可经 purge-memory 清理'", "'以派生报告为准并提示'", "'对账返回的 `features` 里按 `branch` 对应清单分支列的条目的 `status`'", "'并声明「lite 模式:未做对账与状态推进」'", "'报告 `orphans` / `conflicts`(若有),提示如何处理'", "'标注「过渡期(state 仍在)」,置于派生报告之后'", "'非空 → 报告一行,不阻断。'"]:
    pin(S, old[1:-1])
s = recut(s, S, "assert.deepEqual(invoked, ['default-branch', 'lint-state', 'list-memory', 'read-config', 'reconcile', 'resolve-worktree-dir'], 'status invokes only read verbs (plus reconcile --advance-pr)');", "assert.deepEqual(invoked, ['default-branch', 'read-config', 'resolve-worktree-dir'], 'status invokes only read verbs');")
s = recut(s, S, "  assert.equal(countIn(body, 'purge-memory'), 1, 'purge-memory appears only as the clean-up hint');\n", "")
s = recut(s, S, "'## 总览', '## 过渡期块', '## 护栏']", "'## 总览', '## 护栏']")
s = recut(s, S, "'sections run 前置 → 子变更内 → feature 内 → 总览 → 过渡期块 → 护栏'", "'sections run 前置 → 子变更内 → feature 内 → 总览 → 护栏'")
s = recut(s, S, "  assert.ok(md.slice(at('## 过渡期块'), at('## 护栏')).includes('lite 模式跳过'), 'the transitional block is skipped in lite mode');\n  const trans = md.slice(at('## 过渡期块'), at('## 护栏'));\n  assert.ok(!/lite 模式下本块/.test(trans), 'the transitional block never runs in lite mode');\n  assert.ok(!trans.includes('config 摘要'), 'the config summary is not a state line — printed in every mode, outside the transitional block');\n", "  assert.ok(!md.includes('## 过渡期块') && !md.includes('过渡期'), 'the transitional block is gone');\n")

# ---- finishing-feature pending_operation guard → rewritten in the new test file ----

# ---- testing guards ----
T = 'testing asks the test sources once, records them in the checklist, flips rows to testing, and never polls CI'
pin(T, '有条目但不是父实体(在子变更 worktree 里)→ `<feature 分支>` = 该条目的 `merge_target`')
T2 = 'testing keeps the shell out of the test worktree, anchors every path, and reads the checklist from the feature branch'
pin(T2, 'speccode reconcile --cwd . --advance-pr')
T3 = 'testing real-merges in-flight sub-changes into a disposable test branch based on trunk and never squashes'
pin(T3, '不带编号、不登记 state', '测试分支不带编号,靠路径识别')
for old in ['(该条目没有 `merge_target` = 直接以 trunk 为目标的子变更 → 报错「该子变更没有 feature,不适用本命令」并退出)', '`orphans` 非空 → 告知用户,不阻断', '`conflicts` 非空 → 报告并退出', '当前检出的分支在返回的 `features` 里的条目 `kind:"integration"` → `<feature 分支>` = 当前分支', '列出候选(`kind:"integration"` 的条目)让用户选']:
    pin(T3, old)

# ---- test-branch loop rehearsal: drop the state registrations and the reconcile section ----
TB = 'the test-branch loop in a real repo: real merges keep history, a re-merge after a fix is clean, a conflict aborts cleanly, rebuild and clean'
s = recut(s, TB, "  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', gift, '--json-stdin', JSON.stringify({\n    branch: gift, type: 'worktree', worktree: giftWt, merge_target: feature, status: 'in_progress',\n    created_at: '2026-12-01T03:00:00.000Z', initial_branch: feature,\n  })).code, 0);\n", "")
s = recut(s, TB, "  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', giftB, '--json-stdin', JSON.stringify({\n    branch: giftB, type: 'worktree', worktree: giftBWt, merge_target: feature, status: 'in_progress',\n    created_at: '2026-12-01T03:00:00.000Z', initial_branch: feature,\n  })).code, 0);\n", "")
s = recut(s, TB, "  // reconcile must not report the unregistered test worktree, while a stray sibling still is an orphan\n  let rec = runCli(repo, 'reconcile', '--cwd', repo).json;\n  assert.deepEqual(rec.orphans, [], 'the test worktree is recognised by path, not reported as an orphan');\n  const stray = join(wtDir, 'stray');\n  sh(repo, 'worktree', 'add', stray, '-b', 'feature/stray', trunk);\n  rec = runCli(repo, 'reconcile', '--cwd', repo).json;\n  assert.equal(rec.orphans.length, 1, `only the stray worktree is an orphan, got ${JSON.stringify(rec.orphans)}`);\n  assert.ok(rec.orphans[0].includes('stray'));\n  // clean: the worktree and the branch are gone\n  sh(repo, 'worktree', 'remove', '--force', stray);\n  sh(repo, 'branch', '-D', 'feature/stray');\n", "  // the test worktree is recognised by path alone (no registry): reset's in-flight check and status's overview skip it\n  const stray = join(wtDir, 'stray');\n  sh(repo, 'worktree', 'add', stray, '-b', 'feature/stray', trunk);\n  const listedNow = sh(repo, 'worktree', 'list', '--porcelain').split('\\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9));\n  const testPath0 = realpathSync(join(wtDir, 'test'));\n  const inFlight = listedNow.filter((w) => realpathSync(w).startsWith(realpathSync(wtDir) + sep) && realpathSync(w) !== testPath0 && !realpathSync(w).startsWith(testPath0 + sep));\n  const flight = inFlight.map((w) => realpathSync(w));\n  assert.ok(flight.includes(realpathSync(stray)) && flight.includes(realpathSync(featureWt)), 'the feature worktree and the stray one count as in flight');\n  const testPath = realpathSync(join(wtDir, 'test'));\n  assert.ok(!flight.some((w) => w === testPath || w.startsWith(testPath + sep)), 'the test worktree is excluded by path');\n  assert.ok(flight.every((w) => w.startsWith(realpathSync(wtDir) + sep)), 'everything counted lies under worktree_dir');\n  // clean: the worktree and the branch are gone\n  sh(repo, 'worktree', 'remove', '--force', stray);\n  sh(repo, 'branch', '-D', 'feature/stray');\n")

# ---- detect-code-intel-tools: config warnings without lint-state ----
s = recut(s, 'detect-code-intel-tools verb no longer exists; retired config keys read clean', "  const lint = runCli(repo, 'lint-state', '--cwd', repo);\n  assert.equal(lint.code, 0);\n  assert.deepEqual(lint.json.config.warnings, []);\n", "  const cfg = runCli(repo, 'read-config', '--cwd', repo).json.config;\n  assert.deepEqual(validateConfigShape(cfg), []);\n")
head, parts = split_tests(s)
if "import { validateConfigShape }" not in head:
    head = head.replace("import { writeJsonAtomic } from '../lib/atomic.mjs';", "import { writeJsonAtomic } from '../lib/atomic.mjs';\nimport { validateConfigShape } from '../lib/config.mjs';", 1)
s = head + ''.join(parts)

# ---- other test files ----
def edit_file(rel, reps):
    t = open(os.path.join(root, rel), encoding='utf-8').read()
    for old, new in reps:
        if t.count(old) != 1: raise SystemExit(f'{rel}: found {t.count(old)}: {old[:60]}')
        t = t.replace(old, new)
    open(os.path.join(root, rel), 'w', encoding='utf-8').write(t)

V = 'tests/verbs.test.mjs'
edit_file(V, [
 ("      runVerb('write-state', { 'json-stdin': true, payload, branch: 'feature/x', cwd: '/' }),\n      { ok: false, error: 'write-state requires a JSON object payload' },",
  "      runVerb('write-config', { 'json-stdin': true, payload, cwd: '/' }),\n      { ok: false, error: 'write-config requires a JSON object payload' },"),
 ("  assert.deepEqual(STDIN_MODE, {\n    'write-config': 'payload',\n    'write-state': 'payload',\n    'write-memory': 'payload',\n    'rename-memory': 'payload',\n    'run-hook': 'fragment',\n  });",
  "  assert.deepEqual(STDIN_MODE, {\n    'write-config': 'payload',\n    'run-hook': 'fragment',\n  });"),
])
M = 'tests/mcp.test.mjs'
edit_file(M, [
 ("test('tools/call runs the verb with defaults: cwd fallback, json-stdin for payload verbs, schema defaults', () => {", "test('tools/call runs the verb with defaults: cwd fallback and json-stdin for payload verbs', () => {"),
 ("  const r = s.handleMessage(req(3, 'tools/call', { name: 'write-state', arguments: { branch: 'feature/x', payload: { a: 1 } } }));\n  assert.equal(r.result.isError, false);\n  const got = r.result.structuredContent;\n  assert.equal(got.verb, 'write-state');",
  "  const r = s.handleMessage(req(3, 'tools/call', { name: 'write-config', arguments: { payload: { a: 1 } } }));\n  assert.equal(r.result.isError, false);\n  const got = r.result.structuredContent;\n  assert.equal(got.verb, 'write-config');"),
 ("  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'read-memory', arguments: { branch: 'not a branch' } } }) + '\\n');",
  "  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'parse-branch', arguments: {} } }) + '\\n');"),
])
t = open(os.path.join(root, M), encoding='utf-8').read()
h, ps = split_tests(t); k = [i for i, p in enumerate(ps) if name_of(p).startswith('e2e: initialize')]
if len(k) != 1: raise SystemExit('mcp e2e test not found')
ps[k[0]] = """test('e2e: initialize → write-config → list → read-config parity → contract-version', async (t) => {
  const repo = makeRepo();
  const cfg = {
    version: 3, initialized_at: '2026-01-01T00:00:00.000Z', pr_tool: 'none', worktree_dir: '.speccode/worktrees',
  };
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const { code, lines, parsed, stderr } = await rpcSession(repo, [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'write-config', arguments: { payload: cfg } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'read-config', arguments: {} } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'contract-version', arguments: {} } },
  ]);
  assert.equal(code, 0);
  assert.equal(stderr, '');
  assert.equal(lines.length, 5, 'the notification produces no line');
  const byId = Object.fromEntries(parsed.map((p) => [p.id, p]));
  assert.equal(byId[1].result.protocolVersion, '2025-06-18');
  // write-config over MCP lands the same bytes the CLI stdin path would.
  assert.equal(byId[7].result.isError, false);
  assert.deepEqual(JSON.parse(readFileSync(join(repo, '.speccode', 'config.json'), 'utf8')), cfg);
  assert.deepEqual(cli(repo, 'read-config').config, cfg);
  assert.ok(byId[2].result.tools.some((t) => t.name === 'read-config'));
  assert.ok(!byId[2].result.tools.some((t) => ['reconcile', 'write-state', 'read-memory'].includes(t.name)), 'the state and memory tools are gone');
  assert.deepEqual(byId[5].result.structuredContent, cli(repo, 'read-config'));
  const cv = cli(repo, 'contract-version');
  assert.deepEqual(byId[6].result.structuredContent, cv);
  assert.equal(cv.contractVersion, CONTRACT_VERSION);
  assert.equal(cv.contractVersion, 3);
});
"""
open(os.path.join(root, M), 'w', encoding='utf-8').write(h + ''.join(ps))
L = 'tests/lite.test.mjs'
edit_file(L, [("for (const tok of ['command -v speccode', 'read-config', 'read-memory', 'write-memory', 'write-config', 'plugin-root', 'default-branch', 'run-hook', 'reconcile', 'npm i -g speccode']) {",
               "for (const tok of ['command -v speccode', 'read-config', 'resolve-worktree-dir', 'write-config', 'plugin-root', 'default-branch', 'run-hook', 'query-pr', 'new-branch-id', 'npm i -g speccode']) {")])
GT = 'tests/git.test.mjs'
g = open(os.path.join(root, GT), encoding='utf-8').read()
g = g.replace('  git, currentBranch, branchExists, isAncestor, worktreeList,', '  git, currentBranch, branchExists, isAncestor,', 1)
gh, gps = split_tests(g); gps = [x for x in gps if name_of(x) != 'worktreeList parses porcelain including linked worktrees']
if len(gps) != len(split_tests(g)[1]) - 1: raise SystemExit('git test: worktreeList test not found')
open(os.path.join(root, GT), 'w', encoding='utf-8').write(gh + ''.join(gps))
SL = 'tests/slug.test.mjs'
t = open(os.path.join(root, SL), encoding='utf-8').read()
t = t.replace("  TYPES, validateSlug, validateBranch, branchToStateName, stateNameToBranch,", "  TYPES, validateSlug,", 1)
h, ps = split_tests(t); drop = ['branchToStateName uses double underscore', 'stateNameToBranch inverts branchToStateName', 'branchToStateName and stateNameToBranch work for numbered names', 'validateBranch requires <type>/<slug> shape', 'validateBranch accepts all three legal forms and rejects the rest']
ps = [p for p in ps if name_of(p) not in drop]; open(os.path.join(root, SL), 'w', encoding='utf-8').write(h + ''.join(ps))

open(p, 'w', encoding='utf-8').write(s)
print('test surgery applied; cli tests now:', len(split_tests(s)[1]))
`````


`````python
# -*- coding: utf-8 -*-
"""rsm-tests2.py — second pass of the test surgery (runs after rsm-tests.py): the pending_operation guard is
rewritten in place (the landingRepo helper that follows it must survive), degenerate pairs are removed,
the docs / testing / status guards follow the rewritten texts, testingRepo registers no state, the mcp
defaults case no longer uses rename-memory. usage: rsm-tests2.py <worktree-root>"""
import sys, os, re
root = sys.argv[1]; p = os.path.join(root, 'tests/cli.test.mjs')
s = open(p, encoding='utf-8').read()
def split_tests(text): return re.split(r'(?m)^(?=test\()', text)[0], re.split(r'(?m)^(?=test\()', text)[1:]
def name_of(part): return re.match(r"test\('((?:[^'\\]|\\.)*)'", part).group(1)
def recut(text, test_name, old, new, count=1):
    head, parts = split_tests(text); hit = [k for k, p in enumerate(parts) if name_of(p) == test_name]
    if len(hit) != 1: raise SystemExit(f'recut: test not found: {test_name}')
    k = hit[0]; n = parts[k].count(old)
    if n != count: raise SystemExit(f'recut {test_name}: found {n} (expected {count}): {old[:70]}')
    parts[k] = parts[k].replace(old, new); return head + ''.join(parts)
def sub1(text, old, new, what):
    n = text.count(old)
    if n != 1: raise SystemExit(f'{what}: found {n}: {old[:70]}')
    return text.replace(old, new)

# 1. the pending_operation guard: rewritten in place, the helper after it survives
head, parts = split_tests(s)
k = [i for i, q in enumerate(parts) if name_of(q).startswith('finishing-feature never instructs a pending_operation')]
if len(k) != 1: raise SystemExit('pending_operation guard not found')
part = parts[k[0]]; end = part.index('\n});\n') + len('\n});\n')
parts[k[0]] = """test('finishing-feature never instructs a pending_operation write, a state write or a -complete branch', () => {
  const md = landingSkill('finishing-feature');
  for (const retired of ['pending_operation', 'write-state', 'delete-state', 'purge-memory', 'reconcile', 'lint-state', 'feature-progress']) {
    assert.ok(!md.includes(retired), `finishing-feature never mentions ${retired} again`);
    assert.ok(!landingSkill('finishing-worktree').includes(retired), `finishing-worktree never mentions ${retired} again`);
  }
  // the two retired operations are named as prohibitions, never as instructions
  assert.ok(md.includes('MUST NOT 创建 `-complete` 分支'), 'no -complete branch is ever created');
  assert.ok(md.includes('MUST NOT 执行 `git rm --cached` 类文档剥离'), 'no document stripping');
  for (const line of proseOf(md).split('\\n').filter((l) => l.includes('-complete') || l.includes('git rm --cached'))) {
    assert.ok(/MUST NOT/.test(line), `every mention of -complete / git rm --cached must be a prohibition, got: ${line.slice(0, 80)}`);
  }
});
""" + part[end:]
s = head + ''.join(parts)

# 2. creation anchor guard: the dropped pins leave degenerate pairs — remove those whole pairs
s = re.sub(r"(?m)^\s*\['(creating-feature|creating-worktree)', (cf|cw)\],\s*\n", '', s)
# 3. the long "no state registration" pin of the finishing-worktree guard, wherever it sits
s = re.sub(r"(?m)^\s*'[^'\n]*子变更分支没有 state 登记[^'\n]*',\s*\n", '', s)
s = re.sub(r",\s*'[^'\n]*子变更分支没有 state 登记[^'\n]*'", '', s)
# 4. the state-side pins that survive as kept-list entries
s = re.sub(r"(?m)^\s*'两道门禁都过才放行',\s*\n", '', s)
s = s.replace(", '两道门禁都过才放行'", '')
# 5. testing guards: the anchor now names parse-branch and query-pr; the guards mean the prose
s = sub1(s, "  assert.ok(!/每 30s|query-pr/.test(md), 'testing never polls');", "  assert.ok(!/每 30s|query-pr/.test(proseOf(md)), 'testing never polls (the anchor may name query-pr as unavailable)');", 'polls')
s = sub1(s, "  assert.ok(!/parse-branch/.test(md), 'testing never depends on parse-branch for the test branch');", "  assert.ok(!/parse-branch/.test(proseOf(md)), 'testing never depends on parse-branch for the test branch (the anchor may name it as unavailable)');", 'parse-branch')
# 6. docs guard + template guard: AGENTS.md pins follow the rewritten document
for old, new in [
  ("'creating-worktree / finishing-worktree / finishing-feature / testing 等;`status` 例外'", "'- **无注册表,全部派生**'"),
  ("'`status` 例外:派生报告之后才在「过渡期块」里对账,lite 模式不对账'", "'worktree_dir 下不属于任何在飞清单的 worktree 由 `/speccode:status` 总览列为「未登记的 worktree」'"),
  ("',只读;过渡期的 state 行'", "',只读,lite 模式下照常运行(派生报告是纯 git 与清单)'"),
  ("'`/speccode:status` 不再从 children / state 渲染,改按清单与 trailer 派生'", "'`/speccode:status` 从清单与 trailer 派生进度'"),
  ("'且「变更记录」无待确认条目(过渡期同时看父实体 children 全 completed)'", "'且「变更记录」无待确认条目,先归档清单'"),
]:
    if s.count(old) < 1: raise SystemExit(f'docs pin not found: {old[:60]}')
    s = s.replace(old, new)
if s.count(", 'lite 模式跳过',\n") != 2: raise SystemExit('lite pins: ' + str(s.count(", 'lite 模式跳过',\n")))
s = s.replace(", 'lite 模式跳过',\n", ",\n")
# 7. the status guard's blockquote count: the anchor is nine lines now
s = sub1(s, "  assert.equal((md.match(/^>.*\\n/gm) || []).length, 10, 'the only blockquote is the anchor');", "  assert.equal((md.match(/^>.*\\n/gm) || []).length, 9, 'the only blockquote is the anchor');", 'blockquote count')
# 8. testingRepo helper: no state registrations
s = sub1(s, "  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', feature, '--json-stdin', JSON.stringify({\n    branch: feature, type: 'feature', kind: 'integration', children: [], status: 'in_progress',\n    created_at: '2026-12-01T03:00:00.000Z', initial_branch: trunk,\n  })).code, 0);\n", "", 'testingRepo parent state')
s = sub1(s, "    assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', branch, '--json-stdin', JSON.stringify({\n      branch, type: 'worktree', worktree: w, merge_target: feature, status: 'in_progress',\n      created_at: '2026-12-01T03:00:00.000Z', initial_branch: feature,\n    })).code, 0);\n", "", 'testingRepo sub state')
s = sub1(s, "// main checkout on trunk + a numbered feature worktree (checklist + parent state) + two", "// main checkout on trunk + a numbered feature worktree (checklist only, no registry) + two", 'testingRepo comment')
# (cli.test.mjs is written at the very end, after every re-cut below)

# 9. mcp defaults: the payload-{} case no longer uses rename-memory
m = os.path.join(root, 'tests/mcp.test.mjs'); t = open(m, encoding='utf-8').read()
t = sub1(t, "  const rn = s.handleMessage(req(5, 'tools/call', { name: 'rename-memory', arguments: { branch: '_exploring/t', to: 'feature/t' } }));", "  const rn = s.handleMessage(req(5, 'tools/call', { name: 'write-config', arguments: { payload: {} } }));", 'mcp rename case')
open(m, 'w', encoding='utf-8').write(t)
# reconcile is no longer a verb: the parseArgs sample and the comments use a surviving verb
s = sub1(s, "parseArgs(['reconcile', '--cwd', '/x', '--json=1', '--force'])", "parseArgs(['query-pr', '--cwd', '/x', '--json=1', '--force'])", 'reconcile sample 0')
s = sub1(s, "assert.equal(verb, 'reconcile');", "assert.equal(verb, 'query-pr');", 'reconcile sample 1')
s = sub1(s, "// the state that results when the skills' steps are carried out (worktrees, checklist, state\n// files, reconcile): the verb calls are real;", "// what results when the skills' steps are carried out (worktrees, checklist rows): the verb calls are real;", 'reconcile sample 2')
s = sub1(s, "— outside reconcile's managed root —", '— outside worktree_dir —', 'reconcile sample 3')
s = sub1(s, '(reconcile exception, naming, the loop itself)', '(test-worktree exclusion by path, naming, the loop itself)', 'reconcile sample 4')
# finishing-feature's wrap-up lost its two transitional steps: the checkout moved from step 5 to 3
for old, new in [("'`branch -D` 之前 MUST 先按第 5 步切回 `<default-branch>`',", "'`branch -D` 之前 MUST 先按第 3 步切回 `<default-branch>`',"), ("'已在第 4 步切回的只做 `fetch` + `pull`',", "'已在第 3 步切回的只做 `fetch` + `pull`',")]:
    s = sub1(s, old, new, 'wrap-up step reference')
open(p, 'w', encoding='utf-8').write(s)
head, parts = split_tests(s)
print('second pass ok; cli tests:', len(parts))
`````


Run: `python3 /tmp/rsm-tests.py . && python3 /tmp/rsm-tests2.py . && node --check tests/cli.test.mjs && node --check tests/verbs.test.mjs && node --check tests/mcp.test.mjs && node --check tests/lite.test.mjs && node --check tests/slug.test.mjs && node --check tests/remove-state-memory.test.mjs`
Expected: 第一段输出 `test surgery applied; cli tests now: 69`(`tests/cli.test.mjs` 从 112 个用例减到 69 个),第二段输出 `second pass ok; cli tests: 69`;六个 `node --check` 无输出。

Run: `node --test --test-name-pattern="terminal sets|lib modules for state|contract-version reports|no retired verb|lite anchor is one|four orchestration|document-flow commands bind|no skill keeps a memory|creating-feature no longer registers|creating-worktree derives|finishing-worktree derives|finishing-feature gates on three|status has no transitional|reset checks|init and testing carry|AGENTS.md and CHANGELOG|numbered path without state|legacy path without state|landing target of a legacy|reset's in-flight" tests/remove-state-memory.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: FAIL,16 个——引擎与正文尚未改动;PASS,4 个(三个真实仓库演练里不依赖引擎的……实际上只有 `the landing target…`、`reset's in-flight check…` 两个纯 git 演练与 `no skill keeps a memory step`、`the four orchestration commands…`?——以实际回放为准:回放结果为 pass 4 / fail 16,通过的 4 个是 `the landing target…`、`reset's in-flight check…`、`numbered path without state…`、`legacy path without state…`(它们只跑 git 与仍然存在的 `write-config` / `parse-branch` / `new-branch-id` / `default-branch`)。

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs 2>&1 | grep -E '^ℹ (pass|fail) '`
Expected: FAIL 1 / PASS 8(`anchor contains probe, degrade rows, and install guidance` 等待 Task 3)。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) |^✖ [A-Za-z]' | sort -u`
Expected: `tests 302`、`fail 29`、`pass 273`。MUST NOT 为了让它们通过而提前改引擎、skill 或文档。

- [x] **Step 3: 提交**

```bash
git add tests/remove-state-memory.test.mjs tests/cli.test.mjs tests/verbs.test.mjs tests/mcp.test.mjs tests/lite.test.mjs tests/slug.test.mjs
git commit -m "test(engine): failing tests for the state-less engine - terminal verb and tool sets, plugin-wide sweep, derivation rehearsals; retired-behaviour tests deleted, pins re-cut" -- tests/remove-state-memory.test.mjs tests/cli.test.mjs tests/verbs.test.mjs tests/mcp.test.mjs tests/lite.test.mjs tests/slug.test.mjs
```

---

### Task 2: 引擎阶段 A——memory 退役

**Files:**
- Delete: `lib/memory.mjs`、`tests/memory.test.mjs`
- Modify: `lib/verbs.mjs`(删 5 个 memory verb、import、`memoryStateFor`、`STDIN_MODE` 两项)、`lib/mcp.mjs`(删 5 个 tool)、`lib/atomic.mjs`(删 `writeTextAtomic`)、`tests/atomic.test.mjs`(删两个用例与 import)

- [x] **Step 1: 运行引擎转换脚本(阶段 A)**

把下面代码块落成 `/tmp/rsm-engine.py`,在 worktree 根运行 `python3 /tmp/rsm-engine.py . A`,然后 `git rm lib/memory.mjs tests/memory.test.mjs`。

`````python
# -*- coding: utf-8 -*-
"""rsm-engine.py — the engine edits of remove-state-memory, applied deterministically.
usage: rsm-engine.py <worktree-root> <A|B>
A = memory (lib/memory.mjs, 5 verbs + 5 tools, writeTextAtomic); B = state (lib/state.mjs, lib/reconcile.mjs,
5 verbs + 5 tools, CONTRACT_VERSION 3, slug's state-name helpers). All anchors checked before anything is written."""
import sys, os, re, subprocess
root, phase = sys.argv[1], sys.argv[2]
fails = []
def rd(rel): return open(os.path.join(root, rel), encoding='utf-8').read().split('\n')
def wr(rel, L): open(os.path.join(root, rel), 'w', encoding='utf-8').write('\n'.join(L))

def drop_handler(L, key):
    """remove the VERBS entry `key` (from its first line to the closing `  },`), plus one blank line after"""
    starts = [i for i, l in enumerate(L) if re.match(r"^  '?%s'?: \(" % re.escape(key), l)]
    if len(starts) != 1: fails.append(f'verbs: handler {key} found {len(starts)}'); return L
    s = starts[0]; e = next((j for j in range(s, len(L)) if L[j] == '  },'), None)
    if e is None: fails.append(f'verbs: handler {key} end not found'); return L
    e += 1
    if e < len(L) and L[e].strip() == '': e += 1
    del L[s:e]; return L

def drop_tool(L, key):
    starts = [i for i, l in enumerate(L) if re.match(r"^  '?%s'?: tool\(" % re.escape(key), l)]
    if len(starts) != 1: fails.append(f'mcp: tool {key} found {len(starts)}'); return L
    s = starts[0]
    e = next((j for j in range(s + 1, len(L)) if re.match(r"^  '?[a-z-]+'?: tool\(", L[j]) or L[j] == '};'), None)
    if e is None: fails.append(f'mcp: tool {key} end not found'); return L
    del L[s:e]; return L

def drop_line(L, pred, what, count=1):
    idx = [i for i, l in enumerate(L) if pred(l)]
    if len(idx) != count: fails.append(f'{what}: found {len(idx)} (expected {count})'); return L
    for i in reversed(idx): del L[i]
    return L

def sub1(L, old, new, what):
    idx = [i for i, l in enumerate(L) if old in l]
    if len(idx) != 1: fails.append(f'{what}: found {len(idx)}'); return L
    L[idx[0]] = L[idx[0]].replace(old, new); return L

def drop_block(L, start_pred, end_pred, what):
    s = [i for i, l in enumerate(L) if start_pred(l)]
    if len(s) != 1: fails.append(f'{what}: start found {len(s)}'); return L
    e = next((j for j in range(s[0], len(L)) if end_pred(L[j])), None)
    if e is None: fails.append(f'{what}: end not found'); return L
    e += 1
    if e < len(L) and L[e].strip() == '': e += 1
    del L[s[0]:e]; return L

V = rd('lib/verbs.mjs'); M = rd('lib/mcp.mjs'); removed_files = []
if phase == 'A':
    V = drop_line(V, lambda l: l.startswith("import { listMemory, listMemoryKeys"), 'verbs: memory import')
    V = drop_line(V, lambda l: l.strip() in ("'write-memory': 'payload',", "'rename-memory': 'payload',"), 'verbs: STDIN_MODE memory', count=2)
    V = drop_block(V, lambda l: l.startswith('// Branch-keyed memory home'), lambda l: l.startswith('const memoryStateFor'), 'verbs: memoryStateFor')
    for k in ['read-memory', 'write-memory', 'list-memory', 'purge-memory', 'rename-memory']: V = drop_handler(V, k)
    for k in ['read-memory', 'write-memory', 'list-memory', 'purge-memory', 'rename-memory']: M = drop_tool(M, k)
    A = rd('lib/atomic.mjs')
    A = drop_block(A, lambda l: l.startswith('export function writeTextAtomic'), lambda l: l == '}', 'atomic: writeTextAtomic')
    removed_files += ['lib/memory.mjs', 'tests/memory.test.mjs']
elif phase == 'B':
    V = drop_line(V, lambda l: l.startswith("import { reconcile } from './reconcile.mjs';"), 'verbs: reconcile import')
    V = drop_line(V, lambda l: l.startswith("import { readState, writeState, deleteState"), 'verbs: state import')
    V = drop_line(V, lambda l: l.strip() == "'write-state': 'payload',", 'verbs: STDIN_MODE state')
    for k in ['reconcile', 'write-state', 'delete-state', 'lint-state', 'feature-progress']: V = drop_handler(V, k)
    # the three comment lines that introduced lint-state
    i = next((k for k, l in enumerate(V) if l.strip().startswith('// Read-only shape lint over config')), None)
    if i is None: fails.append('verbs: lint-state comment not found')
    else:
        j = i
        while j < len(V) and V[j].strip().startswith('//'): j += 1   # the whole comment block above lint-state (four lines today)
        del V[i:j]
    for k in ['reconcile', 'write-state', 'delete-state', 'lint-state', 'feature-progress']: M = drop_tool(M, k)
    S = rd('lib/slug.mjs')
    S = drop_block(S, lambda l: l.startswith('export function branchToStateName'), lambda l: l == '}', 'slug: branchToStateName')
    S = drop_block(S, lambda l: l.startswith('export function stateNameToBranch'), lambda l: l == '}', 'slug: stateNameToBranch')
    C = ['// Contract version between the engine and the prose (skills) layer. It covers',
         '// every surface prose can observe: the config v3 shape (config.mjs), the verb and',
         '// tool inventory (verbs.mjs / mcp.mjs) and the result shape of every verb',
         '// (verbs.mjs). Bump on any incompatible change to those surfaces (removing a verb',
         '// or a tool is one); additive changes (a new optional field, a new verb) do not bump.',
         'export const CONTRACT_VERSION = 3;',
         '',
         '// MCP protocol revisions this engine speaks, newest first. `initialize`',
         '// echoes the client\'s requested revision when it is listed here and falls',
         '// back to the first entry otherwise.',
         "export const MCP_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];"]
    removed_files += ['lib/state.mjs', 'lib/reconcile.mjs', 'tests/state.test.mjs', 'tests/reconcile.test.mjs']
    # mcp.mjs: applyDefaults served the removed rename-memory schema (the only one that carried a default)
    m = '\n'.join(M)
    s0 = m.index('function applyDefaults(schema, args) {'); s1 = m.index('\n}\n', s0) + len('\n}\n')
    if m[s0 - 1] != '\n': fails.append('mcp: blank before applyDefaults not found')
    m = m[:s0 - 1] + m[s1:]
    if m.count('const flags = applyDefaults(meta.inputSchema, args);') != 1: fails.append('mcp: applyDefaults call not found')
    m = m.replace('const flags = applyDefaults(meta.inputSchema, args);', 'const flags = { ...args };')
    M = m.split('\n')
    # verbs.mjs: imports that lost their last user with reconcile / lint-state, and the blank line before the closing brace
    V = sub1(V, "import { join, dirname, resolve, isAbsolute } from 'node:path';", "import { join, dirname, resolve } from 'node:path';", 'verbs: isAbsolute import')
    V = sub1(V, "import { loadConfig, saveConfig, backupConfig, validateConfigShape } from './config.mjs';", "import { loadConfig, saveConfig, backupConfig } from './config.mjs';", 'verbs: validateConfigShape import')
    close = V.index('};', V.index('export const VERBS = {'))
    if V[close - 1] == '': del V[close - 1]   # the blank line the last removed handler left behind
    # slug.mjs: validateBranch's only caller was memory.mjs's validateMemoryBranch
    S = drop_block(S, lambda l: l.startswith('export function validateBranch'), lambda l: l == '}', 'slug: validateBranch')
    # mcp.mjs: VERBS lost its last user with the state tools (only STDIN_MODE is read now)
    if not re.search(r'(?<![A-Z_])VERBS(?![A-Z_])', '\n'.join(M).replace("import { VERBS, STDIN_MODE } from './verbs.mjs';", '')):
        M = sub1(M, "import { VERBS, STDIN_MODE } from './verbs.mjs';", "import { STDIN_MODE } from './verbs.mjs';", 'mcp: VERBS import')
    # git.mjs: worktreeList's only caller was reconcile.mjs
    G = drop_block(rd('lib/git.mjs'), lambda l: l.startswith('export function worktreeList'), lambda l: l == '}', 'git: worktreeList')
    D = rd('lib/detect.mjs')
    D = sub1(D, '// Neutral default worktree root — single source of truth. reconcile.mjs', '// Neutral default worktree root — single source of truth (resolveWorktreeDir reads', 'detect: comment 1')
    D = sub1(D, '// imports this constant; the previous default carried host flavor and was', '// it; the lite anchor quotes the same value); the previous default carried host', 'detect: comment 2')
if fails:
    print('NOT WRITTEN — anchor failures:'); [print('  !!', f) for f in fails]; sys.exit(1)
wr('lib/verbs.mjs', V); wr('lib/mcp.mjs', M)
if phase == 'A':
    wr('lib/atomic.mjs', A)
    # atomic test: drop the writeTextAtomic case(s)
    s = open(os.path.join(root, 'tests/atomic.test.mjs'), encoding='utf-8').read()
    parts = re.split(r'(?m)^(?=test\()', s); keep = [p for p in parts if 'writeTextAtomic' not in p]
    final = (parts[0] + ''.join(keep)).rstrip('\n') + '\n'
    if final.count('readJson, writeJsonAtomic, writeTextAtomic') != 1: raise SystemExit('atomic test import not found')
    final = final.replace('readJson, writeJsonAtomic, writeTextAtomic', 'readJson, writeJsonAtomic', 1)
    # readFileSync was used only by the writeTextAtomic tests
    i = final.index("from 'node:fs';")
    line = final[final.rfind('\n', 0, i) + 1:i]
    new_line = line
    for unused in ['readFileSync', 'existsSync']:
        if (unused + '(') not in final: new_line = new_line.replace(', ' + unused, '')
    final = final.replace(line, new_line, 1)
    open(os.path.join(root, 'tests/atomic.test.mjs'), 'w', encoding='utf-8').write(final)
else:
    wr('lib/slug.mjs', S); wr('lib/detect.mjs', D); wr('lib/git.mjs', G); open(os.path.join(root, 'lib/contract.mjs'), 'w', encoding='utf-8').write('\n'.join(C) + '\n')
print('phase', phase, 'ok')
`````


Run: `python3 /tmp/rsm-engine.py . A && git rm -q lib/memory.mjs tests/memory.test.mjs && for f in lib/*.mjs; do node --check "$f" || echo "SYNTAX $f"; done; node -e 'import("./lib/verbs.mjs").then(m=>console.log(Object.keys(m.VERBS).length, JSON.stringify(m.STDIN_MODE)))'`
Expected: `phase A ok`;无 `SYNTAX` 行;`19 {"write-config":"payload","write-state":"payload","run-hook":"fragment"}`。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '`
Expected: `tests 274`、`fail 29`、`pass 245`(本任务删了 26 个 memory 用例与 2 个 `writeTextAtomic` 用例;Task 1 的手术另删了 2 个 `validateBranch` 用例与 1 个 `worktreeList` 用例——它们的被测代码在 Task 4 随 reconcile / memory 一起退役;失败数不变——memory 相关的失败原本就是新守卫在等 Task 3)。

- [x] **Step 2: 提交**

```bash
git add lib/verbs.mjs lib/mcp.mjs lib/atomic.mjs tests/atomic.test.mjs
git commit -m "refactor(engine): retire memory - five verbs and tools, memory.mjs, writeTextAtomic" -- lib/verbs.mjs lib/mcp.mjs lib/atomic.mjs lib/memory.mjs tests/atomic.test.mjs tests/memory.test.mjs
```

---

### Task 3: prose 阶段 A——锚点、记忆步骤、文档流绑定

**Files:**
- Modify: 21 个 skill 的锚点段;9 个 skill 的记忆步骤(读记忆 / 写记忆 / 长会话主动记忆);8 个文档流 skill 的绑定步骤(archiving 的 slug 默认值也取自当前分支;executing-plans 的审查 BASE 指向重编号后的第 3 步;proposing 不再承诺已删除的对账检查)(`skills/*/SKILL.md`)

- [x] **Step 1: 运行 prose 转换脚本(anchor、memory、binding 三个阶段)**

把下面代码块落成 `/tmp/rsm-skills.py`,在 worktree 根依次运行 `python3 /tmp/rsm-skills.py . anchor`、`python3 /tmp/rsm-skills.py . memory`、`python3 /tmp/rsm-skills.py . binding`。

`````python
# -*- coding: utf-8 -*-
"""rsm-skills.py — the prose edits of remove-state-memory, applied deterministically.
usage: rsm-skills.py <worktree-root> <phase> [--check]
phases: anchor | memory | binding | creation | finishing | misc
Every anchor must match exactly once (or the stated count); nothing is written unless all anchors of the phase match."""
import sys, os, re, glob
root, phase = sys.argv[1], sys.argv[2]; check = '--check' in sys.argv
skills = sorted(glob.glob(os.path.join(root, 'skills/*/SKILL.md')))
fails = []; touched = []; PENDING = {}   # two-pass: every anchor of the phase is checked before any file is written
def rd(p): return open(p, encoding='utf-8').read().split('\n')
def wr(p, L): open(p, 'w', encoding='utf-8').write('\n'.join(L))
def rep1(L, old, new, what, count=1):
    n = sum(1 for l in L if old in l)
    if n != count: fails.append(f'{what}: found {n} (expected {count})'); return L
    return [new(l) if old in l else l for l in L]
def drop_line(L, pred, what, count=1, also_blank_after=True):
    idx = [i for i, l in enumerate(L) if pred(l)]
    if len(idx) != count: fails.append(f'{what}: found {len(idx)} (expected {count})'); return L
    for i in reversed(idx):
        end = i + 1
        if also_blank_after and end < len(L) and L[end].strip() == '' and i > 0 and L[i - 1].strip() == '': end += 1
        del L[i:end]
    return L
def drop_block(L, start_pred, end_pred, what, count=1, max_len=12):
    """delete from the first line matching start_pred through the first later line matching end_pred (inclusive), plus one blank"""
    starts = [i for i, l in enumerate(L) if start_pred(l)]
    if len(starts) != count: fails.append(f'{what}: found {len(starts)} (expected {count})'); return L
    for s in reversed(starts):
        e = next((j for j in range(s, min(len(L), s + max_len)) if end_pred(L[j])), None)
        if e is None: fails.append(f'{what}: end not found after line {s + 1}'); return L
        e += 1
        if e < len(L) and L[e].strip() == '' and s > 0 and L[s - 1].strip() == '': e += 1
        del L[s:e]
    return L
def renumber(L, start, k):
    """numbered steps > k that follow `start` in the same list lose one; indented and fenced continuation lines are skipped;
    the list ends at a blank line not followed by a numbered line, or at a heading"""
    j = start
    while j < len(L):
        m = re.match(r'^(\d+)\. (.*)$', L[j])
        if m:
            if int(m.group(1)) > k: L[j] = f'{int(m.group(1)) - 1}. {m.group(2)}'
            j += 1; continue
        if L[j].startswith('## '): break
        if L[j].strip() == '' and (j + 1 >= len(L) or not re.match(r'^\d+\. ', L[j + 1])): break
        j += 1
    return L

def renumber_after(L, deleted_index_hint, what):
    """after deleting numbered step k in a list, decrement the following numbered lines of the same list"""
    return L

NEW_UNAVAILABLE = "> - `query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch` → **编排不可用**:lite 模式不支持并行编排;依赖之的命令中止并提示安装引擎(`npm i -g speccode` 或宿主 PATH shim)后重跑"
NEW_RESOLVE = "> - `resolve-worktree-dir` → 取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根)"
GATE_OLD = '本命令依赖编排引擎(state/对账/PR),lite 模式不可用;已中止,未做任何改动'
GATE_NEW = '本命令依赖编排引擎(分支编号 / PR / 清理),lite 模式不可用;已中止,未做任何改动'

def bind(skill): return os.path.relpath(skill, root).split('/')[1]

# ---------------------------------------------------------------- anchor (all 21 skills with an anchor)
if phase == 'anchor':
    for sk in skills:
        L = rd(sk); name = bind(sk)
        if not any(l.startswith('> - `read-memory') for l in L): continue   # verification-before-completion / dispatching have no anchor
        before = list(L)
        L = drop_line(L, lambda l: l.startswith('> - `read-memory') or l.startswith('> - `write-memory'), f'{name}: memory rows', count=2, also_blank_after=False)
        L = rep1(L, "> - `reconcile` / state 读写 / PR / 清理 → **编排不可用**", lambda l: NEW_UNAVAILABLE, f'{name}: unavailable row')
        i = next((k for k, l in enumerate(L) if l.startswith('> - `read-config`')), None)
        if i is None: fails.append(f'{name}: read-config row not found')
        else: L.insert(i + 1, NEW_RESOLVE)
        if L != before: touched.append(name)
        PENDING[sk] = L

# ---------------------------------------------------------------- memory steps (the skills that carry a 读记忆 / 写记忆 / 长会话主动记忆 block)
if phase == 'memory':
    for sk in skills:
        L = rd(sk); name = bind(sk); before = list(L)
        # 写记忆 block (heredoc, fenced or not) — from the **写记忆** line through the heredoc's EOF (+ closing fence)
        if any(re.sub(r'^(\s*(- |\d+\. )?)', '', l).startswith('**写记忆**') for l in L):
            starts = [i for i, l in enumerate(L) if re.sub(r'^(\s*(- |\d+\. )?)', '', l).startswith('**写记忆**')]
            for s in reversed(starts):
                ind = re.match(r'^(\s*)', L[s]).group(1)
                e = s
                for j in range(s, min(len(L), s + 12)):
                    if L[j].strip() == 'EOF' or L[j].strip() == 'EOF`': e = j
                if e == s: fails.append(f'{name}: 写记忆 heredoc end not found'); break
                if e + 1 < len(L) and L[e + 1].strip() == '```' and L[e + 1].startswith(ind): e += 1
                # the step number of a numbered 写记忆 step (applying) is renumbered below
                k = re.match(r'^(\d+)\. ', L[s])
                e += 1
                if e < len(L) and L[e].strip() == '': e += 1
                del L[s:e]
                if k: renumber(L, s, int(k.group(1)))
        if any(l.startswith('**长会话主动记忆') for l in L):
            starts = [i for i, l in enumerate(L) if l.startswith('**长会话主动记忆')]
            for s in reversed(starts):
                e = s
                while e + 1 < len(L) and L[e + 1].strip() != '' and not L[e + 1].startswith('**') and not L[e + 1].startswith('## '): e += 1
                e += 1
                if e < len(L) and L[e].strip() == '' and s > 0 and L[s - 1].strip() == '': e += 1
                del L[s:e]
        # 读记忆 step (numbered step or bullet), then renumber
        if any(re.match(r'^(\s*)(- |\d+\. )?\*\*读记忆\*\*', l) or re.match(r'^(\s*)(- |\d+\. )?\*\*读记忆\*\*', l) for l in L):
            idx = [i for i, l in enumerate(L) if re.match(r'^(\s*)(- |\d+\. )?\*\*读记忆\*\*', l)]
            for s in reversed(idx):
                k = re.match(r'^(\d+)\. ', L[s]); ind = re.match(r'^(\s*)', L[s]).group(1)
                e = s + 1
                while e < len(L) and L[e].strip() != '' and L[e].startswith(ind + '  ') and not re.match(r'^' + re.escape(ind) + r'(- |\d+\. )', L[e]): e += 1
                if e < len(L) and L[e].strip() == '' and s > 0 and L[s - 1].strip() == '': e += 1
                del L[s:e]
                if k: renumber(L, s, int(k.group(1)))
        L = rep1(L, '也 MUST NOT 写任何文档文件或 memory——探索结论只存在于会话上下文', lambda l: l.replace('也 MUST NOT 写任何文档文件或 memory——探索结论只存在于会话上下文', '也 MUST NOT 写任何文档文件——探索结论只存在于会话上下文'), f'{name}: exploring 19') if name == 'exploring' else L
        L = rep1(L, '探索结论不再写 memory。把结论整理成清单概要段的素材', lambda l: l.replace('探索结论不再写 memory。把结论整理成清单概要段的素材', '把结论整理成清单概要段的素材'), f'{name}: exploring 79') if name == 'exploring' else L
        if name == 'exploring': L = drop_line(L, lambda l: l.startswith('- **不写记忆**'), 'exploring: 不写记忆 bullet')
        if L != before: touched.append(name)
        PENDING[sk] = L


# ====== the phases below replace whole lines; the helpers replace the generic tail above ======
def finish(L, sk, name, before):
    if L != before: touched.append(name)
    PENDING[sk] = L

def line_rep(L, needle, new, what, count=1):
    idx = [i for i, l in enumerate(L) if needle in l]
    if len(idx) != count: fails.append(f'{what}: found {len(idx)} (expected {count})'); return L
    for i in idx: L[i] = new(L[i]) if callable(new) else new
    return L

def sub_in(L, old, new, what):
    idx = [i for i, l in enumerate(L) if old in l]
    if len(idx) != 1: fails.append(f'{what}: found {len(idx)}'); return L
    L[idx[0]] = L[idx[0]].replace(old, new); return L

def del_numbered(L, needle, what):
    """delete the numbered step whose line contains needle; renumber the following numbered steps of the same list"""
    idx = [i for i, l in enumerate(L) if needle in l and re.match(r'^\d+\. ', l)]
    if len(idx) != 1: fails.append(f'{what}: found {len(idx)}'); return L
    s = idx[0]; e = s + 1
    while e < len(L) and L[e].startswith('   ') and not re.match(r'^\d+\. ', L[e]): e += 1   # indented continuation (fenced block)
    if e < len(L) and L[e].strip() == '' and s > 0 and L[s - 1].strip() == '': e += 1
    k = int(re.match(r'^(\d+)\. ', L[s]).group(1)); del L[s:e]
    return renumber(L, s, k)

def skill(name): return os.path.join(root, 'skills', name, 'SKILL.md')

BIND = '`git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出)'
if phase == 'binding':
    for name, tail in [('applying', ';计算 slug。'), ('writing-plans', ';计算 slug。'), ('proposing', '。'), ('brainstorming', ';计算 slug = F 的 slug 段。'), ('executing-plans', '。'), ('subagent-driven-development', '。')]:
        sk = skill(name); L = rd(sk); before = list(L)
        def new(l):
            m = re.match(r'^(\d+\. |\s*)(\*\*[^*]+\*\*:)?', l); return f"{m.group(1) or ''}{m.group(2) or ''}{BIND}{tail}"
        L = line_rep(L, 'speccode reconcile --cwd .', new, f'{name}: F binding')
        if name == 'syncing': pass
        finish(L, sk, name, before)
    sk = skill('syncing'); L = PENDING.pop(sk, None) or rd(sk); before = list(rd(sk))
    L = line_rep(L, '可用 `speccode reconcile --cwd .` 的 features 判定归属', lambda l: '3. 确定 slug:' + BIND + ',slug = F 的 slug 段;`speccode/changes/<slug>/` 不存在 → 报错"未找到需求目录,请先 /speccode:proposing",退出。', 'syncing: slug step')
    L = sub_in(L, '不从会话记忆臆测', '不从会话上下文臆测', 'syncing: 护栏')
    finish(L, sk, 'syncing', before)
    for name, (old, new) in [('executing-plans', ('入口绑定第 4 步记录的 commit', '入口绑定第 3 步记录的 commit')), ('archiving', ('3. 确定 slug:默认取当前 worktree 所属 feature 的 slug 段;用户也可在命令参数中显式指定。', '3. 确定 slug:`git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出),默认取 F 的 slug 段;用户也可在命令参数中显式指定。')), ('proposing', ('校验,且当前 worktree 必须能归属到某个 active 分支)', '校验)'))]:
        sk = skill(name); L = PENDING.pop(sk, None) or rd(sk); before = list(rd(sk)); L = sub_in(L, old, new, f'{name}: review fix'); finish(L, sk, name, before)
    sk = skill('applying'); L = PENDING.pop(sk, None) or rd(sk); before = list(rd(sk))
    L = sub_in(L, '已 review 则继续写记忆与收尾路由', '已 review 则继续收尾路由', 'applying: resume wording'); finish(L, sk, 'applying', before)

if phase == 'creation':
    sk = skill('creating-feature'); L = rd(sk); before = list(L)
    L = sub_in(L, 'from trunk holding only the checklist document, and register the parent state; sub-changes then start', 'from trunk holding only the checklist document; sub-changes then start', 'creating-feature: description')
    L = sub_in(L, GATE_OLD, GATE_NEW, 'creating-feature: gate'); L = sub_in(L, '(不做任何 git/state 操作)', '(不做任何 git 操作)', 'creating-feature: gate tail')
    L = sub_in(L, '脱离对账管辖', '脱离托管目录', 'creating-feature: anchored path')
    L = del_numbered(L, '写父实体 state(过渡期', 'creating-feature: parent state step')
    L = line_rep(L, '## 创建时推送与记忆', '## 创建时推送', 'creating-feature: section title')
    L = drop_line(L, lambda l: l.startswith('- 创建时 MUST NOT 写分支记忆'), 'creating-feature: memory bullet', also_blank_after=False)
    L = sub_in(L, '父目录不存在时 git 会自动创建)。', '父目录不存在时 git 会自动创建)(第 1 步建好 worktree 之后任一步失败:报告做到了哪一步,MUST NOT 自行回滚或删除已建的 worktree——半截创建由 `/speccode:status` 总览列为「未登记的 worktree」,是设计的发现路径)。', 'creating-feature: failure rule')
    finish(L, sk, 'creating-feature', before)
    sk = skill('creating-worktree'); L = rd(sk); before = list(L)
    L = sub_in(L, 'from an older integration parent), register its state and write the checklist row', 'from a legacy integration branch checked out in the main repo) and write the checklist row', 'creating-worktree: description')
    L = sub_in(L, GATE_OLD, GATE_NEW, 'creating-worktree: gate'); L = sub_in(L, '(不做任何 git/state/记忆操作)', '(不做任何 git 操作)', 'creating-worktree: gate tail')
    L = del_numbered(L, '`speccode reconcile --cwd . --advance-pr`', 'creating-worktree: reconcile step')
    L = sub_in(L, '下文写进 state 的「新 worktree 的绝对路径」=`<worktree_dir>` 是绝对路径时取 `<worktree_dir>/…`,否则取 `<主仓根>/<worktree_dir>/…`。', '', 'creating-worktree: state path sentence')
    L = line_rep(L, '**旧式路径**:否则在 reconcile 返回的 `features` 里找', lambda l: '3. **旧式路径**:否则主仓检出的当前分支(`git -C <主仓根> rev-parse --abbrev-ref HEAD`,`<主仓根>` 的取法见「前置」第 2 步)带清单(`git -C <主仓根> show <该分支>:speccode/features/<slug>/feature.md` 存在,`<slug>` = 分支名 `/` 之后的部分)且经 `speccode parse-branch --cwd . --branch <该分支>` 解析为 `kind:"legacy"` → 它就是旧式父 feature(下文记作 `<父 feature 分支>`,其 slug 段记作 `<父 slug>`):打印「检测到旧式集成分支 <分支>,将从其当前 head 切出」并经用户确认,走「旧式路径」;不满足 → 报错「未找到 feature:请在带清单的旧式集成分支的检出上运行,或先 `/speccode:creating-feature`」并退出(MUST NOT 从 trunk 直接切出,MUST NOT 自行 `checkout`)。', 'creating-worktree: legacy rule')
    if sum(1 for l in L if '见「前置」第 3 步' in l) != 2: fails.append('creating-worktree: step refs (expected 2)')
    L = [l.replace('见「前置」第 3 步', '见「前置」第 2 步') for l in L]
    L = del_numbered(L, '**子分支 state**:`speccode write-state --cwd . --branch <分支名> --json-stdin`,内容 `{branch: <分支名>, type: "worktree"', 'creating-worktree: numbered state step')
    L = del_numbered(L, '**父实体登记**:读父分支(`<feature 分支名>`)的 state', 'creating-worktree: numbered children step')
    L = drop_line(L, lambda l: re.sub(r'^\d+\. ', '', l).startswith('编号路径 MUST NOT 承接任何记忆'), 'creating-worktree: numbered memory rule', also_blank_after=False)
    L = line_rep(L, '供改造前创建的旧式父实体(检出在主仓、无 worktree)继续使用;', lambda l: '供改造前创建的旧式集成分支(检出在主仓、无 worktree、带清单)继续使用;分支命名与切点与改造前一致,清单回写是新增的:', 'creating-worktree: legacy intro')
    L = del_numbered(L, '**子分支 state**:`speccode write-state --cwd . --branch <分支名> --json-stdin`,内容 `{branch, type: <type>', 'creating-worktree: legacy state step')
    L = del_numbered(L, '**父实体登记**:读父实体 state(「前置」第 2 步的 reconcile 结果里该分支的条目),`children` 追加 `{slug: "<slug>"}`', 'creating-worktree: legacy children step')
    L = sub_in(L, '存在 → 在「子变更状态表」追加一行 `| <slug> | <分支名> | — | in_progress | <一句话说明> |`,提交到父实体分支(带路径限定):', '存在 → 在「子变更状态表」里以「子变更」列等于 `<slug>` 的行定位:已有(预填的 `planned` 行)→ 把状态改成 `in_progress`、把分支列填上 `<分支名>`;没有 → 追加一行 `| <slug> | <分支名> | — | in_progress | <一句话说明> |`。提交到父 feature 分支(带路径限定):', 'creating-worktree: legacy checklist write-back')
    L = del_numbered(L, '**承接探索结论**(slug=topic 命中时才迁)', 'creating-worktree: rename-memory step')
    L = sub_in(L, '触发 onWorktreeCreated 钩子(payload 同编号路径,`feature_branch` 为父实体分支名)', '触发 onWorktreeCreated 钩子(payload 同编号路径,`feature_branch` 为旧式父 feature 分支名)', 'creating-worktree: legacy hook')
    L = sub_in(L, 'MUST NOT 在没有父实体(当前不是编号 feature、state 里也没有旧式父实体)时创建分支', 'MUST NOT 在没有父 feature(当前既不是编号 feature、主仓检出也不在带清单的旧式集成分支上)时创建分支', 'creating-worktree: guardrail 1')
    L = sub_in(L, '旧式路径只服务于 `kind:"legacy"` 的父实体', '旧式路径只服务于带清单的 `kind:"legacy"` 集成分支', 'creating-worktree: guardrail 3')
    L = [l.replace('<父实体分支>', '<父 feature 分支>') for l in L]
    finish(L, sk, 'creating-worktree', before)

if phase == 'finishing':
    sk = skill('finishing-feature'); L = rd(sk); before = list(L)
    L = sub_in(L, GATE_OLD, GATE_NEW, 'finishing-feature: gate'); L = sub_in(L, '(不做任何 git/state/记忆操作)', '(不做任何 git 操作)', 'finishing-feature: gate tail')
    L = line_rep(L, '`speccode reconcile --cwd . --advance-pr`;`conflicts` 非空 → 报告并退出;`orphans` 中有本 feature 的**子变更**残留 worktree', lambda l: '3. `<feature 分支>` = `git rev-parse --abbrev-ref HEAD`(本命令在 feature 的检出上运行:编号 feature 在它的 worktree 里,旧式集成分支在主仓;第 2 步已拒绝子变更分支)。', 'finishing-feature: feature binding')
    L = del_numbered(L, '过渡期:父实体条目的 `kind` MUST 为 `"integration"`', 'finishing-feature: kind check step')
    # the deleted transitional step was the only thing that told a legacy integration branch from a legacy SUB-branch (both
    # parse as kind:"legacy"): refuse unparsable branches in step 2, and in step 4 (where <主仓根> is defined) refuse a
    # legacy branch that is checked out in a worktree — a legacy integration branch lives in the main checkout by definition
    L = sub_in(L, '子变更用 finishing-worktree」并退出。下文记当前分支为 `<feature 分支>`', '子变更用 finishing-worktree」并退出;`ok:false`(如 trunk)或其他 `kind` → 同样报错并退出。下文记当前分支为 `<feature 分支>`', 'finishing-feature: ok:false refusal')
    L = sub_in(L, '(旧式集成分支即 `<主仓根>`);凡向 git 传路径一律', '(旧式集成分支即 `<主仓根>`);`kind` 为 `legacy` 而 `<feature worktree 根>` ≠ `<主仓根>`(在 worktree 里运行——旧式子变更分支与旧式集成分支同为 `kind:"legacy"`)→ 报错「本命令完成的是 feature,不是子变更;子变更用 finishing-worktree」并退出;凡向 git 传路径一律', 'finishing-feature: legacy sub-branch refusal')
    L = sub_in(L, 'MUST NOT 读写 state 的 `pending_operation`(残留值忽略):', '无挂起状态字段:', 'finishing-feature: resume sentence')
    L = sub_in(L, '→ 只跑「门禁」第 4 条(过渡期 state 门禁)→ 跳过归档 → 建 PR |', '→ 跳过「门禁」→ 跳过归档 → 建 PR |', 'finishing-feature: derivation row')
    L = line_rep(L, '## 门禁(清单为准,过渡期加一道 state)', '## 门禁(清单为准)', 'finishing-feature: gate title')
    L = sub_in(L, '落在「无清单」那一行时只执行第 4 条;归档目录已存在时', '落在「无清单」那一行时跳过本节;归档目录已存在时', 'finishing-feature: gate lead-in')
    L = del_numbered(L, '**过渡期 state 门禁**', 'finishing-feature: state gate item')
    L = sub_in(L, 'MUST NOT 写 `pending_operation`**。', 'MUST NOT 写任何挂起字段**。', 'finishing-feature: PR wait')
    L = line_rep(L, '**PR+不等待**:只报告 PR 链接,不清理不阻塞(过渡期不写 state 的 `pr_open`', lambda l: '6. **PR+不等待**:只报告 PR 链接,不清理不阻塞(进度由按 head 查到的 PR 状态与归档目录推导)。', 'finishing-feature: PR no-wait')
    L = del_numbered(L, '过渡期:`speccode delete-state --cwd . --branch <feature 分支>`', 'finishing-feature: delete-state step')
    L = del_numbered(L, '过渡期:`speccode purge-memory --cwd . --branch <feature 分支>`', 'finishing-feature: purge step')
    L = sub_in(L, '不写记忆(父记忆已清理;摘要直接呈现在报告里)', '摘要直接呈现在报告里', 'finishing-feature: final print')
    L = sub_in(L, 'MUST NOT 在清单门禁、待确认门禁或 state 门禁未过时归档或建 PR', 'MUST NOT 在清单门禁、待确认门禁或不一致门禁未过时归档或建 PR', 'finishing-feature: guardrail')
    for old, new in [('「收尾」第 4 步', '「收尾」第 2 步'), ('收尾第 4 步', '收尾第 2 步'), ('「收尾」第 5 步', '「收尾」第 3 步'), ('第 4 步会删除当前目录', '第 2 步会删除当前目录'), ('(同 creating-worktree「前置」第 3 步)', '(同 creating-worktree「前置」第 2 步)'), ('MUST 先按第 5 步切回', 'MUST 先按第 3 步切回'), ('已在第 4 步切回的', '已在第 3 步切回的')]:
        for i, l in enumerate(L):
            if old in l: L[i] = l.replace(old, new)
    finish(L, sk, 'finishing-feature', before)
    sk = skill('finishing-worktree'); L = rd(sk); before = list(L)
    L = sub_in(L, GATE_OLD, GATE_NEW, 'finishing-worktree: gate'); L = sub_in(L, '(不做任何 git/state/记忆操作)', '(不做任何 git 操作)', 'finishing-worktree: gate tail')
    L = line_rep(L, '`speccode reconcile --cwd . --advance-pr`;`conflicts` 非空 → 报告并退出(恒应为空,出现即异常)。`orphans` 里有本子变更自己的残留 worktree', lambda l: '3. 推导 `<目标分支>`(不读任何注册表):当前分支经 `parse-branch` 为 `kind:"sub"`(编号)→ `<父编号>` = 结果里的 `parentId`,`<目标分支>` = `git -C <主仓根> for-each-ref refs/heads --format=\'%(refname:short)\'` 里名字以 `feature/`、`bugfix/`、`refactor/`、`chore/` 之一接 `<父编号>-` 开头的本地分支(不是 `worktree/`):恰一个 → 它就是 `<目标分支>`;零个 → 报错「找不到父 feature 分支」并退出;多于一个 → 全部列出并请用户选;为 `kind:"legacy"`(旧式)→ 在飞 feature(`git -C <主仓根> for-each-ref refs/heads --format=\'%(refname:short)\'` 列出的本地分支里,带清单(`git -C <主仓根> show <该分支>:speccode/features/<slug>/feature.md` 存在,`<slug>` = 分支名 `/` 之后的部分)的那些)里,清单「子变更状态表」分支列等于 `<当前分支>` 的那一个——恰一个 → 它就是 `<目标分支>`;零个 → 报错「清单里没有本子变更的行:请在 feature 分支上补行(或改用编号流程)后重跑」并退出;多于一个 → 全部列出并请用户选。', 'finishing-worktree: target derivation')
    L = del_numbered(L, '读记忆 `speccode read-memory --cwd . --branch <当前分支>`', 'finishing-worktree: read-memory step')
    # 前置: <主仓根> must be defined before the target derivation uses it — steps 3 and 4 swap
    j3 = next((q for q, l in enumerate(L) if l.startswith('3. 推导 `<目标分支>`(不读任何注册表):')), None); j4 = next((q for q, l in enumerate(L) if l.startswith('4. 取主仓根:`<主仓根>` =')), None)
    if j3 is None or j4 != j3 + 1: fails.append('finishing-worktree: 前置 steps 3/4 not adjacent')
    else:
        L[j3], L[j4] = '3' + L[j4][1:], '4' + L[j3][1:]
    L = sub_in(L, 'MUST NOT 读写 state 的 `pending_operation`(残留值忽略)。', '无挂起状态字段。', 'finishing-worktree: resume sentence')
    L = sub_in(L, '(放在 `<worktree_dir>` 下,快进之前中断时对账会把这个未登记的 detached worktree 当孤儿暴露,不会静默遗留)', '(放在 `<worktree_dir>` 下,快进之前中断时 `/speccode:status` 总览会把它列为「未登记的 worktree」,不会静默遗留)', 'finishing-worktree: temp checkout note')
    L = del_numbered(L, '过渡期:`speccode purge-memory --cwd . --branch <当前分支>`', 'finishing-worktree: purge step')
    L = del_numbered(L, '过渡期:子分支 state 置 `completed` + `completed_at`', 'finishing-worktree: completed step')
    L = sub_in(L, '第 3 步保留了 worktree(来源不满足)', '第 1 步保留了 worktree(来源不满足)', 'finishing-worktree: remove-step reference')
    L = sub_in(L, '第 3 步会删除当前目录', '第 1 步会删除当前目录', 'finishing-worktree: cd-before-remove reference')
    L = sub_in(L, '(路径取自 state 登记或 `git worktree list`;来源限定:路径在 `<worktree_dir>` 下 ∪ state 登记;不满足 → 原样保留并说明)', '(路径取自 `git worktree list`;来源限定:路径在 `<worktree_dir>` 下;不满足 → 原样保留并说明)', 'finishing-worktree: worktree remove')
    L = del_numbered(L, '过渡期:`speccode feature-progress --cwd . --branch <目标分支>` 取进度', 'finishing-worktree: feature-progress step')
    L = sub_in(L, '(清单不存在时按父实体 children 派生)', '(清单不存在时只报落地提交)', 'finishing-worktree: report progress')
    L = sub_in(L, '不写分支记忆(分支记忆已随清理消亡)。', '', 'finishing-worktree: report memory')
    L = sub_in(L, '「清理」(跳过 state 置 `completed` 那一步;不落地、不建 PR)+ 过渡期 `speccode delete-state --cwd . --branch <当前分支>`(父实体 children 不动——slug 保留供重开)。', '「清理」(不落地、不建 PR)。', 'finishing-worktree: discard path')
    for i, l in enumerate(L):
        if '「清理」第 6 项' in l: L[i] = l.replace('「清理」第 6 项', '「清理」第 4 项')
    # S2 (follows from D3 / Q2): a sub-change never targets trunk — the landing target is always derived as a feature
    # branch, so the PR menu, the PR wait, onPrOpened and the pr_number payload have no reachable path any more
    L = sub_in(L, '(PR to trunk for trunk targets; stateless --resume)', '(stateless --resume)', 'finishing-worktree: description')
    L = sub_in(L, '完成一个子变更并落地到它的 feature 分支(目标为 trunk 时走 PR)。', '完成一个子变更并落地(squash)到它的 feature 分支——子变更只经 feature 的 PR(`/speccode:finishing-feature`)上 trunk,本命令不建 PR。', 'finishing-worktree: intro')
    L = sub_in(L, 'feature 用 finishing-feature」并退出。本命令始终在子变更 worktree 内运行', 'feature 用 finishing-feature」并退出;`ok:false`(如 trunk)或其他 `kind` → 同样报错并退出;`kind` 为 `legacy` 而当前分支上带清单(`speccode/features/<slug>/feature.md` 存在,`<slug>` = 分支名 `/` 之后的部分——即旧式集成分支;编号子变更 worktree 会带着父 feature 的清单副本,只有 `kind:"legacy"` 才以它判拒)→ 同样报错并退出。本命令始终在子变更 worktree 内运行', 'finishing-worktree: wrong-command refusals')
    L = sub_in(L, '(`<落点>` 见「判定落点」;旧式路径清单可能不存在,不存在则跳过回写)', '(`<落点>` 见「判定落点」;旧式路径的第 4 步已保证目标分支带清单,编号路径由「确认门禁」把关)', 'finishing-worktree: checklist note')
    L = drop_line(L, lambda l: l.startswith('- 目标为 trunk('), 'finishing-worktree: trunk bullet', also_blank_after=False)
    L = sub_in(L, '## 确认门禁(落地前,两条路径共用)', '## 确认门禁(落地前)', 'finishing-worktree: gate title')
    L = sub_in(L, '→ 文件不存在(没有清单的旧式 feature,或目标为 trunk)→ 跳过本节;否则只取', '→ 文件不存在 → 报错「目标分支 `<目标分支>` 上没有清单 speccode/features/<父 slug>/feature.md」并退出(旧式路径靠清单行定位目标;两条路径的回写都要把它的行翻成 `done`——清单行未翻成 `done` 之前 MUST NOT 进入「清理」);否则只取', 'finishing-worktree: gate without a checklist')
    L = sub_in(L, '## 本地 squash 路径(目标为 feature 分支)', '## 本地 squash 路径', 'finishing-worktree: squash path title')
    L = drop_block(L, lambda l: l.startswith('## trunk 路径(目标为 trunk)'), lambda l: l.startswith('8. 任一合并完成路径'), 'finishing-worktree: trunk path', max_len=40)
    for old, new in [('## 清理(两条路径共用)', '## 清理'), ('## 收尾(两条路径共用)', '## 收尾'), ('## 丢弃路径(仅显式要求;两条路径共用)', '## 丢弃路径(仅显式要求)')]:
        L = sub_in(L, old, new, f'finishing-worktree: {old}')
    L = line_rep(L, '1. onWorktreeFinished 钩子(', lambda l: '1. onWorktreeFinished 钩子(payload 只有 `command` / `feature_branch` / `worktree_branch`——本命令不建 PR,没有 PR 号):', 'finishing-worktree: hook step')
    L = sub_in(L, '"worktree_branch":"<当前分支>","pr_number":<PR 号>}', '"worktree_branch":"<当前分支>"}', 'finishing-worktree: hook payload')
    L = sub_in(L, '子变更已落地到 `<目标分支>`(落地提交短 sha;trunk 路径写「已合并进 trunk」)、清单行已翻成 `done`(squash 路径;trunk 路径无清单回写,略去此项)、feature 进度', '子变更已落地到 `<目标分支>`(落地提交短 sha)、清单行已翻成 `done`、feature 进度', 'finishing-worktree: report')
    finish(L, sk, 'finishing-worktree', before)

if phase == 'misc':
    sk = skill('status'); L = rd(sk); before = list(L)
    L = sub_in(L, '只读——除过渡期的对账自愈外无副作用:', '只读,无副作用:', 'status: intro')
    L = sub_in(L, '; a labelled transitional block while state still exists (状态总览)', ' (状态总览)', 'status: description')
    L = line_rep(L, '0. **lite 门**:按「引擎可用性」锚点段探测;lite 模式(无引擎)下本命令照常运行', lambda l: '0. **lite 门**:按「引擎可用性」锚点段探测;lite 模式(无引擎)下本命令照常运行,输出与完整模式相同——派生报告是纯 git 与清单;`<default-branch>` 与 `<worktree_dir>` 按锚点段降级。', 'status: lite gate')
    L = sub_in(L, '**位置判定**(按清单推导,不依赖 state):', '**位置判定**(按清单推导):', 'status: position rule')
    # a single sub-change carries the parent's title, so its branch holds a copy of the parent checklist at its OWN slug
    # path — the file-path test alone would make it a feature; the branch column is consulted first, in both commands
    L = sub_in(L, '成功的(`<slug>` = 分支名 `/` 之后的部分;`test/<default-branch>` 不算)。已归档的 feature', '成功的(`<slug>` = 分支名 `/` 之后的部分;`test/<default-branch>` 不算)为候选;候选里出现在任一候选清单「子变更状态表」分支列的,是子变更而不是 feature——单子变更沿用父标题,它的分支在同一个路径下带着父清单的副本,MUST NOT 算作在飞 feature;其余即在飞 feature。已归档的 feature', 'status: in-flight features exclude listed sub-changes')
    L = sub_in(L, '`git -C <主仓根> cat-file -e <当前分支>:speccode/features/<当前 slug>/feature.md` 成功 → **feature 内**(编号 feature 与旧式集成分支同一规则);否则,第 4 步的某个在飞 feature 的清单分支列含 `<当前分支>` → **子变更内**(那个 feature 即 `<feature 分支>`;多于一个 → 全部列出并请用户选);否则 → **总览**。', '第 4 步的某个在飞 feature 的清单分支列含 `<当前分支>` → **子变更内**(那个 feature 即 `<feature 分支>`;多于一个 → 全部列出并请用户选);否则,`git -C <主仓根> cat-file -e <当前分支>:speccode/features/<当前 slug>/feature.md` 成功 → **feature 内**(编号 feature 与旧式集成分支同一规则;单子变更的 worktree 虽带着父清单的副本,已先被上一条判为子变更内);否则 → **总览**。', 'status: position consults the branch column first')
    s = next((i for i, l in enumerate(L) if l.startswith('## 过渡期块')), None); e = next((i for i, l in enumerate(L) if l.startswith('## 护栏')), None)
    if s is None or e is None: fails.append('status: transitional block not found')
    else: del L[s:e]
    L = sub_in(L, '- 只读:MUST NOT 调用任何写 verb(过渡期的对账 `--advance-pr` 自愈除外),MUST NOT 改清单', '- 只读:MUST NOT 调用任何写 verb,MUST NOT 改清单', 'status: guardrail')
    L = drop_line(L, lambda l: l.startswith('- 派生报告为准:过渡期块'), 'status: derived-first guardrail', also_blank_after=False)
    finish(L, sk, 'status', before)
    sk = skill('reset'); L = rd(sk); before = list(L)
    L = sub_in(L, 'Reset the speccode environment: clear state and worktrees, ask per-field whether to clear config (requires no active branches)', 'Reset the speccode environment: clear worktrees and retired directories, ask per-field whether to clear config (requires no in-flight worktrees)', 'reset: description')
    L = line_rep(L, '扫描 `state/`(`branches/` 与 `features/`):存在状态 ∉ {completed} 的 state 文件', lambda l: '2. 扫描 `git worktree list --porcelain` 里路径位于 `resolve-worktree-dir` 解析结果之下、且不是 `<worktree_dir>/test/` 的 worktree(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径,`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;比较前两边取 realpath):存在 → 报错「检测到在飞 worktree(<分支名>),请先 /speccode:finishing-worktree 完成并清理」,退出;没有 → 允许。', 'reset: active check')
    L = sub_in(L, '仅处理满足「路径位于 `resolve-worktree-dir` 解析目录之下 或 曾在 state 中登记」的 worktree', '仅处理路径位于 `resolve-worktree-dir` 解析目录之下的 worktree', 'reset: worktree scope')
    L = line_rep(L, '询问是否整体清理 `.speccode/memory/`、`.speccode/sdd/` 与 `.speccode/brainstorm/`(visual companion 产物)三个目录', lambda l: '3. 询问是否整体清理 `.speccode/state/` 与 `.speccode/memory/`(已退役机制的遗留目录,存在时才问)以及 `.speccode/sdd/`、`.speccode/brainstorm/`(visual companion 产物)(按目录整体粒度,不提供按 feature 挑选;用户确认才 `rm -rf`)。', 'reset: directory question')
    L = del_numbered(L, '`rm -rf .speccode/state/`', 'reset: state rm step')
    finish(L, sk, 'reset', before)
    sk = skill('init'); L = rd(sk); before = list(L)
    L = sub_in(L, '4. `state/` 目录 MUST 不动;字段集之外的未知键', '4. 字段集之外的未知键', 'init: state sentence')
    L = sub_in(L, '3. 用 `diffFields` 逐字段比较旧/新:', '3. 逐字段比较旧 config 与新值:', 'init: step 3 names no unreachable helper'); finish(L, sk, 'init', before)
    sk = skill('testing'); L = rd(sk); before = list(L)
    L = sub_in(L, '`reconcile` 不可用时跳过第 2 步的对账、按该步的 lite 说明判定 feature,`<worktree_dir>` 直接取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根)。', '`<worktree_dir>` 按锚点段降级(直接取 config 的 `worktree_dir`,缺省 `.speccode/worktrees`,相对仓库根)。', 'testing: lite gate')
    L = line_rep(L, '**判定 feature**:`speccode reconcile --cwd . --advance-pr`', lambda l: '2. **判定 feature**(`<主仓根>` 的取法见第 3 步):当前分支被某个在飞 feature 的清单「子变更状态表」分支列收录(先看这一条:单子变更沿用父标题,它的 worktree 在同一个路径下带着父清单的副本,按清单路径会误判成 feature;在飞 feature 的发现规则同 `/speccode:status` 总览——本地分支上带清单、且不出现在任何清单分支列的)→ `<feature 分支>` = 那个 feature(在子变更 worktree 里运行;多于一个 → 列出请用户选);否则当前检出的分支带清单(`git -C <主仓根> cat-file -e <当前分支>:speccode/features/<slug>/feature.md`,`<slug>` = 分支名 `/` 之后的部分)→ `<feature 分支>` = 当前分支;否则列出在飞 feature 让用户选,没有 → 报错「没有在飞的 feature」并退出。', 'testing: feature detection')
    L = sub_in(L, '测试分支不带编号、不登记 state,靠路径识别。', '测试分支不带编号,靠路径识别。', 'testing: test branch note')
    finish(L, sk, 'testing', before)

if fails:
    print('NOT WRITTEN — anchor failures:'); [print('  !!', f) for f in fails]; sys.exit(1)
for sk, L in PENDING.items(): wr(sk, L)
print('phase', phase, 'ok; touched:', ', '.join(dict.fromkeys(touched)) or '(none)')
`````


Run: `python3 /tmp/rsm-skills.py . anchor && python3 /tmp/rsm-skills.py . memory && python3 /tmp/rsm-skills.py . binding`
Expected: 三行 `phase … ok; touched: …`(anchor 触及 21 个 skill,memory 触及 9 个,binding 触及 8 个),无 `NOT WRITTEN`。

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs 2>&1 | grep -E '^ℹ (pass|fail) '`
Expected: PASS,9 / 0。

Run: `grep -rl -E "read-memory|write-memory|长会话主动记忆" skills/*/SKILL.md`
Expected: 恰好一行 `skills/finishing-worktree/SKILL.md`(它前置第 6 步的「读记忆」没有加粗,由 Task 5 的 finishing 阶段删除;剩余的 `purge-memory` / `list-memory` / `rename-memory` 同样只在 finishing-* / status / creating-worktree 的 state 段落里,Task 5 / 6 处理)。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '`
Expected: `tests 274`、`fail 26`、`pass 248`。

- [x] **Step 2: 提交**

```bash
git add skills/
git commit -m "refactor(skills): drop memory steps and the memory rows of the lite anchor; document-flow commands bind F from HEAD alone" -- skills/
```

---

### Task 4: 引擎阶段 B——state 与 reconcile 退役

**Files:**
- Delete: `lib/state.mjs`、`lib/reconcile.mjs`、`tests/state.test.mjs`、`tests/reconcile.test.mjs`
- Modify: `lib/verbs.mjs`(含失去最后使用方的 `isAbsolute` / `validateConfigShape` import 与对象结尾前多出的空行)、`lib/mcp.mjs`(含失去唯一带 default 的 schema 的 `applyDefaults`、失去使用方的 `VERBS` import)、`lib/contract.mjs`、`lib/slug.mjs`(含失去唯一调用方的 `validateBranch`)、`lib/git.mjs`(含失去唯一调用方的 `worktreeList`)、`lib/detect.mjs`(一行注释)

- [x] **Step 1: 运行引擎转换脚本(阶段 B)**

`python3 /tmp/rsm-engine.py . B`(脚本已在 Task 2 落成),然后 `git rm lib/state.mjs lib/reconcile.mjs tests/state.test.mjs tests/reconcile.test.mjs`。阶段 B 顺手删除随 memory / state 一起失去使用方的死代码:`mcp.mjs` 的 `applyDefaults`、`slug.mjs` 的 `validateBranch`、`verbs.mjs` 的两个无用 import 与对象结尾前多出的空行。

Run: `python3 /tmp/rsm-engine.py . B && git rm -q lib/state.mjs lib/reconcile.mjs tests/state.test.mjs tests/reconcile.test.mjs && for f in lib/*.mjs; do node --check "$f" || echo "SYNTAX $f"; done; ls lib | wc -l; node -e 'import("./lib/verbs.mjs").then(async m=>{const t=await import("./lib/mcp.mjs");const c=await import("./lib/contract.mjs");console.log(Object.keys(m.VERBS).length, Object.keys(t.TOOL_META).length, c.CONTRACT_VERSION, JSON.stringify(m.STDIN_MODE))})'`
Expected: `phase B ok`;无 `SYNTAX` 行;`12`;`14 13 3 {"write-config":"payload","run-hook":"fragment"}`。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '`
Expected: `tests 248`、`fail 21`、`pass 227`。

- [x] **Step 2: 提交**

```bash
git add lib/ tests/slug.test.mjs
git commit -m "refactor(engine): retire state and reconcile - five verbs and tools, state.mjs, reconcile.mjs, contract 3; dead helpers go with them" -- lib/ tests/state.test.mjs tests/reconcile.test.mjs
```

---

### Task 5: prose 阶段 B1——创建与收尾命令去 state(trunk 落点随之删除)

落点改为推导之后(编号 → 父 feature 分支;旧式 → 清单行所在的 feature,零行即拒绝),`finishing-worktree` 的「目标为 trunk」不再可达——它是旧 `merge_target` 路由的遗留。本任务随之删除它的 trunk 菜单、PR 等待、`onPrOpened`、第 8 项 fetch & pull、hook payload 的 `pr_number` 与 `<default-branch>` 的取用(设计 D3);`finishing-feature` 则补上「旧式子变更分支」的拒绝(删掉过渡期那一步后,它与旧式集成分支同为 `kind:"legacy"`,只能靠「是否在 worktree 里运行」区分)。

**Files:**
- Modify: `skills/creating-feature/SKILL.md`、`skills/creating-worktree/SKILL.md`、`skills/finishing-worktree/SKILL.md`、`skills/finishing-feature/SKILL.md`
- Modify: `tests/remove-state-memory.test.mjs`(钉子随正文修订:落点推导、拒绝语、trunk 落点的反向钉子)
- Modify: `tests/cli.test.mjs`(重切钉住 trunk 路径的断言——第三段脚本)

- [x] **Step 1: 运行 prose 转换脚本(creation、finishing 两个阶段)**

Run: `python3 /tmp/rsm-skills.py . creation && python3 /tmp/rsm-skills.py . finishing`
Expected: 两行 `phase … ok`(creation 触及 creating-feature / creating-worktree,finishing 触及 finishing-feature / finishing-worktree),无 `NOT WRITTEN`。

- [x] **Step 2: 重切 cli.test.mjs 里钉住 trunk 路径的断言**

把下面代码块落成 `/tmp/rsm-tests3.py`,在 worktree 根运行 `python3 /tmp/rsm-tests3.py .`(锚点全部先核对再写;打印 `NOT WRITTEN` 即停下报告)。

`````python
# -*- coding: utf-8 -*-
"""rsm-tests3.py — re-cut the tests/cli.test.mjs pins that described finishing-worktree's trunk target (remove-state-memory, Task 5).
A sub-change never targets trunk any more: the landing target is always derived as a feature branch, so the pins on the PR
menu / PR wait / pr_number payload go and pins on the new refusal clauses arrive. Every anchor must match exactly once;
nothing is written unless all of them do."""
import sys, os, re
root = sys.argv[1]
p = os.path.join(root, 'tests/cli.test.mjs')
s = open(p, encoding='utf-8').read()
fails = []
def rep(old, new, what):
    global s
    n = s.count(old)
    if n != 1: fails.append(f'{what}: found {n}'); return
    s = s.replace(old, new)
def resub(pattern, new, what):
    global s
    s, n = re.subn(pattern, new, s)
    if n != 1: fails.append(f'{what}: found {n}')

# ---- the finishing-worktree test
resub(r'(?m)^.*"speccode query-pr --cwd \. --number <当前分支>", *// resume by head\n', '', 'resume-by-head pin')
rep(r'''    'MUST NOT 写任何挂起字段',
''', '', 'pending-field pin (finishing-worktree)')
rep(r'''  // before it is removed (git -C moves git's cwd, not the shell's); the trunk path still passes both
  // gates and reaches 清理/收尾; resume-by-head precedes PR creation; the temp checkout is a defined,
  // state-derivable location; the dirty predicate covers staged and untracked paths; the derivation
  // rows keep the checklist condition; state → completed happens before the worktree is removed
''', r'''  // before it is removed (git -C moves git's cwd, not the shell's); the temp checkout is a defined,
  // state-derivable location; the dirty predicate covers staged and untracked paths; the derivation
  // rows keep the checklist condition. The trunk target is gone (a sub-change only reaches trunk through
  // its feature's PR): no PR menu, no PR wait and no pr_number in the hook payload remain here
''', 'review comment')
rep(r'''    '仍 MUST 经「变更文档检查」与「全量测试门禁」',
    'MERGED → 「清理」→「收尾」',
    '`--resume` 时先按 head 查 PR',
    'MUST NOT 重复建 PR',
''', '', 'trunk-path pins 1')
rep(r'''    '或旧式的 `<子 slug>`',
    '`gh pr list --head <当前分支> --state all`',
''', r'''    '或旧式的 `<子 slug>`',
''', 'trunk-path pins 2')
rep(r'''    '推导 `<目标分支>`(不读任何注册表)',
    '尚未建 PR → 重新呈现三项菜单',
    '确认已合并 → 「清理」→「收尾」→ 第 8 项',
    '`fetch & pull` 失败仅警告,不阻断',
''', r'''    '推导 `<目标分支>`(不读任何注册表)',
    '里名字以 `feature/`、`bugfix/`、`refactor/`、`chore/` 之一接 `<父编号>-` 开头的本地分支(不是 `worktree/`):恰一个 → 它就是 `<目标分支>`',
    '清单「子变更状态表」分支列等于 `<当前分支>` 的那一个',
    '本命令不建 PR',
    '→ 文件不存在 → 报错「目标分支 `<目标分支>` 上没有清单 speccode/features/<父 slug>/feature.md」并退出(旧式路径靠清单行定位目标;',
    '`ok:false`(如 trunk)或其他 `kind` → 同样报错并退出',
    '`kind` 为 `legacy` 而当前分支上带清单(`speccode/features/<slug>/feature.md` 存在',
''', 'derivation and refusal pins')
rep(r'''    '兜底时在 `<临时目录>`)上复跑',
    ',"pr_number":<PR 号>}',
''', r'''    '兜底时在 `<临时目录>`)上复跑',
''', 'pr_number payload pin')
rep(r'''  assert.ok(md.indexOf('`--resume` 时先按 head 查 PR') < md.indexOf('pr_tool 建 PR'), 'the trunk resume-by-head rule precedes PR creation');
''', '', 'resume positional pin')
rep(r'''  // the three-option menu must be presented BEFORE anything is pushed or created, or "保留 worktree" cannot be honoured
  assert.ok(md.indexOf('先向用户呈现第 5–7 项的三项菜单') !== -1 && md.indexOf('先向用户呈现第 5–7 项的三项菜单') < md.indexOf('同步 base'), 'the menu is presented before the sync/push/PR steps');
});
''', r'''  // no trunk target: nothing here pushes, creates a PR, queries one or carries a pr_number (the lite anchor, stripped
  // here, still lists query-pr for every skill); onWorktreeFinished is the only hook this command fires
  const prose = md.replace(/^>.*\n/gm, '');
  for (const gone of ['trunk 路径', '目标为 trunk', 'query-pr', 'pr_tool', 'pr_number', 'default-branch --cwd', 'onPrOpened']) assert.ok(!prose.includes(gone), `finishing-worktree no longer says: ${gone}`);
  assert.ok(prose.includes('"command":"finishing-worktree","feature_branch":"<目标分支>","worktree_branch":"<当前分支>"}\' | speccode run-hook --cwd . --event onWorktreeFinished'), 'onWorktreeFinished fires without pr_number');
  assert.ok(prose.includes('## 清理\n') && prose.includes('## 收尾\n') && !prose.includes('两条路径共用'), 'cleanup and wrap-up are no longer shared between two paths');
});
''', 'menu positional pin -> trunk-target pins')

# ---- the confirmation-gate test
rep(r'''  const gate = fw.indexOf('## 确认门禁(落地前,两条路径共用)');
''', r'''  const gate = fw.indexOf('## 确认门禁(落地前)');
''', 'gate heading')
rep(r'''    '7. **保留 worktree**:不合并不清理,清单行不动(`testing` 行不翻回、不翻 `done`)', '回写已做,清理未做 | 复测 → 清理 → 收尾 |', 'MUST NOT 创建提交或改动任何文件', '展示分支名''', r'''    '回写已做,清理未做 | 复测 → 清理 → 收尾 |', 'MUST NOT 创建提交或改动任何文件', '展示分支名''', 'gate: keep-worktree pin')
rep(r'''    '**先经「确认门禁」,仍 MUST 经「变更文档检查」与「全量测试门禁」**',
''', '', 'gate: trunk bullet pin')
rep(r'''    '→ 文件不存在(没有清单的旧式 feature,或目标为 trunk)→ 跳过本节;否则只取「变更记录」段里以 `- [ ]` 开头的行',
''', r'''    '→ 文件不存在 → 报错「目标分支 `<目标分支>` 上没有清单 speccode/features/<父 slug>/feature.md」并退出(旧式路径靠清单行定位目标;两条路径的回写都要把它的行翻成 `done`——清单行未翻成 `done` 之前 MUST NOT 进入「清理」);否则只取「变更记录」段里以 `- [ ]` 开头的行',
''', 'gate: missing checklist')


# ---- the status / testing / AGENTS pins: the branch column is consulted before the checklist path (a single sub-change
# carries the parent's title and holds a copy of the parent checklist at its own slug path); these tests are RED until
# Task 6 (status / testing prose) and Task 7 (AGENTS.md) land, so the counts do not move
rep(r'''    '成功 → **feature 内**(编号 feature 与旧式集成分支同一规则)', '清单分支列含 `<当前分支>` → **子变更内**', '否则 → **总览**',
''', r'''    '清单分支列含 `<当前分支>` → **子变更内**', '成功 → **feature 内**(编号 feature 与旧式集成分支同一规则;单子变更的 worktree 虽带着父清单的副本,已先被上一条判为子变更内)', '否则 → **总览**', 'MUST NOT 算作在飞 feature',
''', 'status: position pins')
rep(r'''  assert.ok(po.every((i) => i !== -1) && po.every((v, k) => k === 0 || v > po[k - 1]), '前置 runs lite 门 → read-config → roots → parse → in-flight → landed → position');
''', r'''  assert.ok(po.every((i) => i !== -1) && po.every((v, k) => k === 0 || v > po[k - 1]), '前置 runs lite 门 → read-config → roots → parse → in-flight → landed → position');
  // the branch column is consulted before the checklist path: a single sub-change carries the parent's title and holds a
  // copy of the parent checklist at its own slug path
  const colIdx = md.indexOf('清单分支列含 `<当前分支>` → **子变更内**'), ownIdx = md.indexOf('成功 → **feature 内**');
  assert.ok(colIdx !== -1 && ownIdx !== -1 && colIdx < ownIdx, 'position consults the branch column before the checklist path');
''', 'status: position order')
rep(r'''    '当前分支上有清单 → feature 内;被在飞 feature 的清单分支列收录 → 子变更内;否则总览', '并以「已驳回:」开头且保留', ',只读,lite 模式下照常运行(派生报告是纯 git 与清单)',
''', r'''    '先看当前分支是否被在飞 feature 的清单分支列收录 → 子变更内,再看当前分支是否带清单 → feature 内', '并以「已驳回:」开头且保留', ',只读,lite 模式下照常运行(派生报告是纯 git 与清单)',
''', 'AGENTS: position pin')

# ---- the finishing-feature test: the PR clauses that solely carry the rewritten deltas
rep(r'''    '清单目录不存在(无清单的旧式集成分支)→ 跳过归档',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
''', r'''    '清单目录不存在(无清单的旧式集成分支)→ 跳过归档',
    // remove-state-memory: finishing-worktree no longer builds a PR, so these clauses are the only carriers of the PR deltas
    '同步 base:`git -C <主仓根> push origin <default-branch>`;non-fast-forward → 中止提示处理分叉',
    '`speccode repo-merge-config --cwd .`;`squashOnly:false` → 打印警告「建议在仓库设置启用 squash-only 合并」+ 指路,不阻断;',
    '`pr_tool=none` → 打印等效命令并中止。',
    '每 30s `speccode query-pr --cwd . --number <PR 号>`,超时 30min',
    '"feature_branch":"<feature 分支>","pr_number":<PR 号>}' + "'" + ' | speccode run-hook --cwd . --event onPrOpened',
    '"feature_branch":"<feature 分支>","pr_number":<PR 号>}' + "'" + ' | speccode run-hook --cwd . --event onFeatureFinished',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
''', 'finishing-feature: n7 pins')

if fails:
    print('NOT WRITTEN — anchor failures:'); [print('  !!', f) for f in fails]; sys.exit(1)
open(p, 'w', encoding='utf-8').write(s)
print('cli test re-cut ok')
`````


Run: `python3 /tmp/rsm-tests3.py . && node --check tests/cli.test.mjs`
Expected: `cli test re-cut ok`;`node --check` 无输出。

- [x] **Step 3: 全量测试**

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '`
Expected: `tests 248`、`fail 10`、`pass 238`。

- [x] **Step 4: 提交**

```bash
git add skills/creating-feature/SKILL.md skills/creating-worktree/SKILL.md skills/finishing-worktree/SKILL.md skills/finishing-feature/SKILL.md tests/cli.test.mjs tests/remove-state-memory.test.mjs
git commit -m "refactor(skills): creation and finishing commands derive everything from the branch name and the checklist - no registration, no reconcile, gate 4 -> 3, finishing-worktree loses its unreachable trunk target" -- skills/creating-feature/SKILL.md skills/creating-worktree/SKILL.md skills/finishing-worktree/SKILL.md skills/finishing-feature/SKILL.md tests/cli.test.mjs tests/remove-state-memory.test.mjs
```

---

### Task 6: prose 阶段 B2——status、reset、init、testing

位置判定的一个陷阱随本任务一起修:单子变更沿用父标题,它的分支在**自己的** slug 路径下带着父清单的副本(`tests/remove-state-memory.test.mjs` 的编号路径演练断言了这一点),所以「当前分支上带清单 → feature 内」不能先判。`status` 的在飞 feature = 带清单的候选里不出现在任何清单分支列的分支;`status` 与 `testing` 的位置判定都先看「被在飞 feature 的清单分支列收录」,再看清单路径。钉住旧顺序的断言已由 Task 5 的 `rsm-tests3.py` 重切(本任务落地前它们是红的)。

**Files:**
- Modify: `skills/status/SKILL.md`、`skills/reset/SKILL.md`、`skills/init/SKILL.md`、`skills/testing/SKILL.md`

- [x] **Step 1: 运行 prose 转换脚本(misc 阶段)**

Run: `python3 /tmp/rsm-skills.py . misc`
Expected: `phase misc ok; touched: status, reset, init, testing`。

Run: `node --test --test-name-pattern="no retired verb|no skill keeps a memory|status has no transitional|reset checks|init and testing carry|status is a read-only|the confirmation gates|test-branch loop" ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail) '`
Expected: PASS 全部(25 个),`fail 0`。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '`
Expected: `tests 248`、`fail 3`、`pass 245`(只剩 AGENTS.md / CHANGELOG 两个文档守卫与 template 守卫的 AGENTS 钉子,等 Task 7)。

- [x] **Step 2: 提交**

```bash
git add skills/status/SKILL.md skills/reset/SKILL.md skills/init/SKILL.md skills/testing/SKILL.md
git commit -m "refactor(skills): status without the transitional block (lite runs it identically), reset checks in-flight worktrees by path and treats state and memory as retired directories" -- skills/status/SKILL.md skills/reset/SKILL.md skills/init/SKILL.md skills/testing/SKILL.md
```

---

### Task 7: AGENTS.md 与 CHANGELOG

**Files:**
- Modify: `AGENTS.md`、`CHANGELOG.md`,以及 `package.json` 与 `.claude-plugin/plugin.json` / `.codex-plugin/plugin.json` / `.kimi-plugin/plugin.json` 的 `keywords`(去掉 `"memory"`)

- [x] **Step 1: 运行文档转换脚本**

把下面代码块落成 `/tmp/rsm-docs.py`,在 worktree 根运行 `python3 /tmp/rsm-docs.py .`。

`````python
# -*- coding: utf-8 -*-
"""rsm-docs.py — AGENTS.md and CHANGELOG.md edits of remove-state-memory (Task 7). All anchors checked before writing.
usage: rsm-docs.py <worktree-root>"""
import sys, os
root = sys.argv[1]; fails = []
A = open(os.path.join(root, 'AGENTS.md'), encoding='utf-8').read().split('\n')
C = open(os.path.join(root, 'CHANGELOG.md'), encoding='utf-8').read()

def line_sub(needle, old, new, what):
    idx = [i for i, l in enumerate(A) if needle in l]
    if len(idx) != 1: fails.append(f'{what}: line found {len(idx)}'); return
    i = idx[0]
    if A[i].count(old) != 1: fails.append(f'{what}: substring found {A[i].count(old)}'); return
    A[i] = A[i].replace(old, new)

def line_drop(needle, what):
    idx = [i for i, l in enumerate(A) if l.startswith(needle)]
    if len(idx) != 1: fails.append(f'{what}: found {len(idx)}'); return
    i = idx[0]; e = i + 1
    if e < len(A) and A[e].strip() == '': e += 1
    del A[i:e]

line_sub('+ hooks/memory」', '+ hooks/memory」', '+ hooks」', 'intro')
A = [l.replace('node --test tests/reconcile.test.mjs', 'node --test tests/verbs.test.mjs').replace('node --test --test-name-pattern="advances pr_open" tests/reconcile.test.mjs', 'node --test --test-name-pattern="STDIN_MODE" tests/verbs.test.mjs') for l in A]
line_sub('speccode 编排的分支拓扑是**双层**', '改造前创建的旧式集成分支(检出在主仓、父实体 state)作为过渡形态继续可用直至收尾。过渡期(state 移除之前)编号 feature 分支仍登记父实体 state(不带 `worktree` 字段),其 worktree 靠「路径在 worktree_dir 下 + 分支名与父实体配对」被对账认领;',
        '没有任何注册表:feature 的身份就是带清单的分支(编号 feature 分支,或改造前创建、检出在主仓的旧式集成分支——作为过渡形态继续可用直至收尾);旧式父 feature 由 `creating-worktree` 按「主仓检出的当前分支带清单且非编号」识别,旧式子变更的落点由 `finishing-worktree` 按清单分支列派生。', 'topology')
line_sub('speccode 编排的分支拓扑是**双层**', '`--resume` 从 git 与清单推导进度,不读写 `pending_operation`。', '`--resume` 从 git 与清单推导进度,无挂起状态字段。', 'resume')
line_sub('**引擎 lib**', '15 个经单测的纯逻辑模块(atomic / config / contract / detect / git / hooks / mcp / memory / prtool / reconcile / sanitize / slug / state / timestamp / verbs)。所有 git 操作、JSON 读写、对账、hooks/memory、verb 表与 MCP 协议都在这里。',
        '12 个经单测的纯逻辑模块(atomic / config / contract / detect / git / hooks / mcp / prtool / sanitize / slug / timestamp / verbs)。所有 git 操作、JSON 读写、hooks、verb 表与 MCP 协议都在这里。引擎没有 state、没有对账、没有 memory:簿记全在清单文档与 git(trailer、worktree list)里。', 'lib list')
line_sub('- **原子写**', '所有 `.speccode/config.json` 和 `state/branches/*.json` 写入必须走', '所有 `.speccode/config.json` 写入必须走', 'atomic 1')
line_sub('- **原子写**', '命令层通过 `write-config` / `write-state` verb 间接调用', '命令层通过 `write-config` verb 间接调用', 'atomic 2')
line_sub('- **`.speccode/`(运行时数据)vs 插件源码**', '(config + `state/branches/` + `memory/` + `sdd/` + `backup/`)', '(config + `config.json.bak.*` 备份 + `sdd/` + `brainstorm/`(visual companion 产物);改造前遗留的 `state/` 与 `memory/` 目录无人读取,由 `reset` 的整体清理询问处理)', 'runtime data 1')
line_sub('- **`.speccode/`(运行时数据)vs 插件源码**', '其中 `memory/` 与 `sdd/` 由插件自写目录内 `.gitignore`', '其中 `sdd/` 由插件自写目录内 `.gitignore`', 'runtime data 2')
line_sub('- **对账算法**(`reconcile.mjs`)是核心', 'e', 'e', 'noop') if False else None
i = [k for k, l in enumerate(A) if l.startswith('- **对账算法**(`reconcile.mjs`)是核心')]
if len(i) != 1: fails.append('reconcile bullet not found')
else: A[i[0]] = '- **无注册表,全部派生**:引擎不对账、不登记;每个命令只按「分支名(编号)+ 清单 + trailer + `git worktree list`」推导它需要的一切。管辖识别 = **路径识别**:路径位于 `config.worktree_dir`(缺省 `.speccode/worktrees`)之下的 worktree 才归 speccode 管,分支名 / ancestry 一概不参与(用户手工分支零误伤);`<worktree_dir>/test/` 下的测试 worktree 除外(见下方「测试分支循环」)。worktree_dir 下不属于任何在飞清单的 worktree 由 `/speccode:status` 总览列为「未登记的 worktree」,`reset` 的在飞检查按同一路径规则拦住。'
line_drop('- **分支状态枚举**', 'status enum bullet')
line_sub('- **worktree 管辖 = 路径识别 ∪ state 登记**', '**worktree 管辖 = 路径识别 ∪ state 登记**:清理与对账只处理「路径位于 `config.worktree_dir` 之下」或「state 有登记」的 worktree,与分支名无关;宿主自建的 worktree 原样保留并说明。开发分支按下方「命名规则」编号命名(过渡期旧式 `<type>/<slug>` 仍被接受),身份锚点是 state 登记而非分支名前缀。',
        '**worktree 管辖 = 路径识别**:清理只处理「路径位于 `config.worktree_dir` 之下」的 worktree,与分支名无关;宿主自建的 worktree 原样保留并说明。开发分支按下方「命名规则」编号命名(改造前旧式 `<type>/<slug>` 仍被接受),身份锚点是清单行而非分支名前缀。', 'jurisdiction')
i = [k for k, l in enumerate(A) if l.startswith('- **children 仅身份,状态派生**')]
if len(i) != 1: fails.append('children bullet not found')
else: A[i[0]] = '- **feature 的身份 = 带清单的分支**:父 feature 没有注册表,子变更的身份是清单「子变更状态表」里的一行;`/speccode:status` 从清单与 trailer 派生进度(见下方「变更记录与 status 只读派生」)。'
line_sub('- **测试分支循环(`testing`,可选)**', '不带编号、不登记 state、`parse-branch` 拒绝它,归属只靠路径:对账按路径把它排除在 orphan 之外(`lib/reconcile.mjs` 规则 ②),`reset` 按现行路径规则一并清理。',
        '不带编号、`parse-branch` 拒绝它,归属只靠路径:`status` 总览的「未登记的 worktree」行与 `reset` 的在飞检查都按路径把它排除,`reset` 按现行路径规则一并清理。', 'test branch')
line_sub('- **变更记录与 status 只读派生**', '位置判定也按清单(当前分支上有清单 → feature 内;被在飞 feature 的清单分支列收录 → 子变更内;否则总览)', '位置判定也按清单(先看当前分支是否被在飞 feature 的清单分支列收录 → 子变更内,再看当前分支是否带清单 → feature 内——单子变更沿用父标题,其 worktree 带着父清单的副本,顺序不能反;否则总览)', 'status position rule')
line_sub('- **变更记录与 status 只读派生**', '只读;过渡期的 state 行(对账 / lint / 滞留记忆)单独标注,lite 模式跳过。清单行状态词表 `planned | in_progress | testing | done | cancelled`(与 state 枚举不同)。',
        '只读,lite 模式下照常运行(派生报告是纯 git 与清单)。清单行状态词表 `planned | in_progress | testing | done | cancelled`。', 'status bullet')
line_sub('- **单 PR 直通 trunk(按 merge_target 路由)**', '子变更由 finishing-worktree 按 state 的 `merge_target` 路由:目标为 trunk(`merge_target` 缺省)→ 直接 PR → trunk;目标为 feature 分支(编号 feature 的子变更,`creating-worktree` 登记 `merge_target`)→ 本地 squash 到 feature 分支(带 `Speccode-Sub` trailer,翻清单行)。',
        '子变更由 finishing-worktree 按派生的目标路由:编号子变更的目标 = 分支名里父编号对应的 feature 分支,旧式子变更的目标 = 清单分支列等于它的那个在飞 feature(清单里没有行 → 拒绝落地并提示补行);目标恒为 feature 分支 → 本地 squash 到 feature 分支(带 `Speccode-Sub` trailer,翻清单行);子变更不再有「目标为 trunk」的路径——只经 feature 的 PR 上 trunk。', 'routing')
line_sub('- **单 PR 直通 trunk(按 merge_target 路由)**', '且「变更记录」无待确认条目(过渡期同时看父实体 children 全 completed)', '且「变更记录」无待确认条目', 'gate')
line_sub('- **单 PR 直通 trunk(按 merge_target 路由)**', '**单 PR 直通 trunk(按 merge_target 路由)**', '**单 PR 直通 trunk(按派生的目标路由)**', 'bullet title')
line_drop('- **memory 走 writeTextAtomic**', 'memory bullet')
line_sub('- **写 verb 必须 `--json-stdin`**', 'write-config / write-state / write-memory 等写 verb', '带 payload 的写 verb `write-config`', 'stdin bullet')
line_sub('- **写 verb 必须 `--json-stdin`**', '缺省直接 `{ok:false,error}`。命令层不许用 argv 传长 JSON。', '缺省直接 `{ok:false,error}`。带片段的 `run-hook` 不受此约束:stdin 是管道时读取可选的 JSON 片段,没有管道则按空片段运行,结果恒为 `ok:true`。命令层不许用 argv 传长 JSON。', 'stdin bullet fragment')
line_sub('- PR/等待类逻辑(`prtool` / reconcile 的 pr_open 推进)', '(`prtool` / reconcile 的 pr_open 推进)', '(`prtool`)', 'test convention')

line_sub('**引擎前端**', "`echo '<json>' | speccode write-state --json-stdin`", "`echo '<json>' | speccode write-config --cwd . --json-stdin`", 'front example')
line_sub('- **命名规则**', 'state 文件名用 `<type>__<slug>.json`(双下划线分隔;slug = 分支名 `/` 之后的部分),子变更分支 state 的 `type` 为 `worktree`。', '', 'naming state files')
line_sub('- **命名规则**', '只在旧式父实体(分支名 `kind:"legacy"`)下才继续创建', '只在带清单的旧式集成分支(分支名 `kind:"legacy"`,检出在主仓)下才继续创建', 'naming legacy parent')
line_sub('- **命名规则**', '是过渡期的旧式命名', '是改造前的旧式命名', 'naming wording')
line_sub('- **仓库根定位**', '`bin/speccode.mjs` 用 `git rev-parse', '`lib/verbs.mjs` 的 `repoRoot()`(`bin/speccode.mjs` 与 MCP 前端共用)用 `git rev-parse', 'repo root location')
line_sub('**多语言维护**', '两版结构一一对应(根 11 段 / 设计文档 §1-14)', '两版结构一一对应(根 15 段 / 设计文档 §1-14)', 'readme section count')
line_sub('- PR/等待类逻辑', '- PR/等待类逻辑(`prtool`)通过**依赖注入**(注入 `run` / `queryPr` / `spawn`)做单测,不依赖真实 `gh`/`glab` 或真实等待。', '- PR/等待类逻辑(`prtool`)与 hook 执行(`hooks`)通过**依赖注入**(`prtool` 注入 `run`,`hooks` 注入 `spawn`)做单测,不依赖真实 `gh`/`glab`、真实 hook 进程或真实等待。', 'test convention 2')
line_sub('**引擎前端**', '非法 JSON 统一 `invalid JSON on stdin` + exit 1。', '`write-config` 的非法 JSON 统一 `invalid JSON on stdin` + exit 1(`run-hook` 的片段解析失败只进警告字段,见下方「run-hook 永远 exit 0」)。', 'invalid json scope')
line_sub('完整设计文档见 `docs/DESIGN.md`', '风险 R1-R13)。', '风险 R1-R13)。README / DESIGN 中 state、memory、对账的相关内容待 `lite-engine-docs` 重写,其间以本文与 `speccode/spec/` 为准。', 'design doc pointer')
# the manifests' keyword lists: memory is no longer a feature (checked before anything is written)
MANIFESTS = ['package.json', '.claude-plugin/plugin.json', '.codex-plugin/plugin.json', '.kimi-plugin/plugin.json']
manifest_text = {}
for rel in MANIFESTS:
    t = open(os.path.join(root, rel), encoding='utf-8').read()
    if t.count('"hooks", "memory"') != 1: fails.append(f'{rel}: keyword anchor found {t.count(chr(34) + "hooks" + chr(34) + ", " + chr(34) + "memory" + chr(34))}')
    manifest_text[rel] = t
if fails:
    print('NOT WRITTEN — anchor failures:'); [print('  !!', f) for f in fails]; sys.exit(1)
for rel in MANIFESTS: open(os.path.join(root, rel), 'w', encoding='utf-8').write(manifest_text[rel].replace('"hooks", "memory"', '"hooks"', 1))
open(os.path.join(root, 'AGENTS.md'), 'w', encoding='utf-8').write('\n'.join(A))
new_entries = """- Removed: **BREAKING** state、reconcile 与 memory——`.speccode/state/` 与 `.speccode/memory/` 不再被任何命令读写;删除 verb 与同名 MCP tool `reconcile` / `write-state` / `delete-state` / `lint-state` / `feature-progress` / `read-memory` / `write-memory` / `list-memory` / `purge-memory` / `rename-memory`(verb 24 → 14,tool 23 → 13),`lib/state.mjs` / `lib/reconcile.mjs` / `lib/memory.mjs` 删除。升级路径:进度读清单「子变更状态表」与 `git log --grep='^Speccode-Sub: <分支>$'`,在飞 worktree 看 `git worktree list` 或 `/speccode:status`;遗留的两个目录由 `/speccode:reset` 的整体清理或手工删除。
- Changed: **BREAKING** 契约版本 2 → 3(`CONTRACT_VERSION`)——verb 与 tool 集缩小属 prose 可见的不兼容变更。
- Changed: **BREAKING** 命令不再有记忆步骤——12 个 skill 的记忆步骤(入口读 / 出口写 / 长会话主动记忆,以及 `creating-worktree` 的承接、`finishing-worktree` 的清理、`finishing-feature` 的父记忆清理、`status` 的滞留记忆行)删除,lite 锚点段去掉记忆降级行并新增 `resolve-worktree-dir` 的降级(锚点仍逐字一致,9 行)。升级路径:决策、进度与探索结论写进清单文档(概要段、子变更状态表、变更记录),不再有分支记忆。
- Changed: **BREAKING** 编排命令不再依赖 state——`creating-feature` 不登记父实体;`creating-worktree` 的旧式父 feature = 主仓检出的带清单非编号分支,清单行是唯一簿记;`finishing-worktree` 的目标分支由分支名或清单分支列派生(清单里没有行 → 拒绝落地);`finishing-feature` 的门禁 4 条 → 3 条(过渡期 state 门禁随 state 一起消失);`status` 去掉过渡期块、lite 下完整可用;`reset` 的在飞检查改为 worktree 识别并把遗留的 `state/`、`memory/` 目录并入整体清理询问;编排命令入口不再对账(残留 worktree 的可见性由 `status` 总览与 `reset` 承接);`finishing-worktree` 不再有「目标为 trunk」的路径(PR 菜单 / PR 等待 / `onPrOpened` / hook payload 的 `pr_number` 一并删除——子变更只经 feature 的 PR 上 trunk,`onPrOpened` 自此只由 `finishing-feature` 触发);`status` 与 `testing` 的位置判定先看清单分支列、再看清单路径(单子变更沿用父标题,它的 worktree 带着父清单的副本,按路径会把它误判成 feature)。
"""
marker = '## [Unreleased]\n\n'
if C.count(marker) != 1: raise SystemExit('CHANGELOG marker not found')
open(os.path.join(root, 'CHANGELOG.md'), 'w', encoding='utf-8').write(C.replace(marker, marker + new_entries, 1))
print('docs ok')
`````


Run: `python3 /tmp/rsm-docs.py . && node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '`
Expected: `docs ok`;`tests 248`、`fail 0`、`pass 248`。

- [x] **Step 2: 提交**

```bash
git add AGENTS.md CHANGELOG.md package.json .claude-plugin/plugin.json .codex-plugin/plugin.json .kimi-plugin/plugin.json
git commit -m "docs: AGENTS.md and CHANGELOG describe the state-less engine (12 lib modules, 14 verbs, 13 tools, contract 3); manifests drop the memory keyword" -- AGENTS.md CHANGELOG.md package.json .claude-plugin/plugin.json .codex-plugin/plugin.json .kimi-plugin/plugin.json
```

---

### Task 8: 提交树复核与清扫

- [x] **Step 1: 提交树复核**

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only --diff-filter=D a6557a3..HEAD | sort`
Expected: 恰好 6 个:`lib/memory.mjs`、`lib/reconcile.mjs`、`lib/state.mjs`、`tests/memory.test.mjs`、`tests/reconcile.test.mjs`、`tests/state.test.mjs`。

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only a6557a3..HEAD -- package.json .claude-plugin .codex-plugin .kimi-plugin .zcode-plugin .opencode .pi | sort; grep -c memory package.json .claude-plugin/plugin.json .codex-plugin/plugin.json .kimi-plugin/plugin.json`
Expected: 恰好 4 个文件(`package.json` 与三个 `plugin.json`);四个 `0`。

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only a6557a3..HEAD -- skills | wc -l; GIT_OPTIONAL_LOCKS=0 git diff --name-only a6557a3..HEAD -- speccode/spec | wc -l; GIT_OPTIONAL_LOCKS=0 git diff --name-only a6557a3..HEAD -- bin hooks references | wc -l`
Expected: `21`(两个无引擎调用的 skill 不动);`0`(`speccode/spec/` 由 syncing 改,本计划不改);`0`。

Run: `node bin/speccode.mjs contract-version --cwd . && node bin/speccode.mjs write-state --cwd . --branch x --json-stdin <<< '{}'; echo "exit=$?"`
Expected: 输出含 `"contractVersion":3`;第二条输出 `{"ok":false,"error":"unknown verb: write-state"}`、`exit=1`。

- [x] **Step 2: 全量与清扫**

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '`
Expected: `tests 248`、`pass 248`、`fail 0`。

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs 2>&1 | grep -E '^ℹ (pass|fail) '`
Expected: PASS,9 / 0。

Run: `find "$TMPDIR" -maxdepth 1 -name 'speccode-repo-*' -mmin +1 -exec rm -rf {} +; rm -f /tmp/rsm-tests.py /tmp/rsm-tests2.py /tmp/rsm-tests3.py /tmp/rsm-engine.py /tmp/rsm-skills.py /tmp/rsm-docs.py`
Expected: 无输出。

把 Step 1–2 的实际输出写入任务完成注记;任一项不符预期即停下报告,不自行扩大改动范围。
