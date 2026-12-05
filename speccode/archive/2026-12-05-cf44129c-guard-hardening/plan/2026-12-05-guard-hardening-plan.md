# guard-hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `finishing-feature`「PR 阶段的修正」一节的任何一句被增、删、改写、挪位都让全量变红;在真实仓库里跑的用例不再读开发机的 git 系统级 / 全局配置;`runVerb` 对任何输入都按规格返回 `{ok:false, error}`;四个小项改准。

**Architecture:** 钉子从「整句存在」改成「逐块重建相等」——复用 #85 给第 2 步做的机制(钉子按读序拼接后与正文切片 `assert.equal`),推广到整节的 12 个块。git 配置的隔离放在共享 helper(`tests/helpers/tmprepo.mjs` 导出 `GIT_ENV`),三条真实仓库用例与它们的局部封装接入,并用「敌意」全局文件做对照的回归守卫钉住。每个任务的改动以补丁给出(全部在一次性副本里验证过):实现者把补丁逐字落成文件后 `git apply`,再用探针脚本确认变异被杀死、全局 `pull.twohead=octopus` 下全绿。

**Tech Stack:** Node >= 24(只用 `node:` 内置模块,零第三方依赖),`node --test`;git。

## Global Constraints

- 本仓零依赖、纯 ESM:不引入任何第三方包,不新增 lint / build 步骤;全量测试命令固定为 `node --test ./tests/*.test.mjs`(裸 `node --test tests/` 在 Node v24 会报 MODULE_NOT_FOUND,不要用)。基线 286 / 286;每个任务结束时全量 MUST 全绿,用例总数只增不减。
- 只动本任务 Files 列出的文件。MUST NOT 改 `skills/`、`bin/`、`hooks/`、`CONTRACT_VERSION`;MUST NOT 改 `AGENTS.md` 里关于 `runVerb` 的说法、规格主档、CHANGELOG 的既有版本段。
- 测试里起 git 的调用点 MUST 把 `GIT_ENV` 作为 `env` 传入(`tests/helpers/tmprepo.mjs` 导出);D.6 清单里其余不带隔离的调用点不在本次范围,不要顺手去改。
- 新建的文件(`git apply` 之后是未跟踪的)MUST 在本任务的提交命令里显式 `git add`;提交 MUST 带路径限定(`git commit -m … -- <paths>`),每个任务恰好一个提交,提交信息用简报给的那一行。
- 每条 shell 命令写成 `cd <worktree 根> && { … }`;向 git 传路径一律 `git -C <worktree 根> …`。MUST NOT 在主仓检出(`/Users/game-netease/workspaces/plugin/speccode-development`)里提交或改动任何文件。
- 禁止调用 speccode 引擎的任何写 verb(`write-config`、`run-hook` 等),不论经 CLI 还是 MCP、带不带 `--cwd`;运行测试套件是安全的(测试自己在临时仓库里调引擎)。
- 补丁文件由本计划的代码块**逐字**落成(含行首的空格),写到 SDD 工作区 `<workspace>`(不进 git),用 `git -C <worktree 根> apply --check --whitespace=error-all <补丁> && git -C <worktree 根> apply --whitespace=error-all <补丁>` 施加;落成后先 `--check`,不过就停下报告,不要手改补丁去凑。
- 变异验证一律用探针脚本在一次性副本里做(worktree 本身不会被碰),MUST NOT 在 worktree 里施加变异。探针在副本里用的是**不加任何覆盖的普通环境**——不要自己给探针预设 `GIT_CONFIG_*`。
- 提交信息用英文、一行说清做了什么。

---

### Task 1: 「PR 阶段的修正」整节逐块重建

**Files:**
- Modify: `tests/cli.test.mjs`
- Create(不进 git,放在 SDD 工作区): `<workspace>/A-probe.mjs`、`<workspace>/A-task1.patch`

**Interfaces:**
- Consumes: 无(第一个任务)。`<workspace>` = `node skills/subagent-driven-development/scripts/sdd-workspace.mjs <PLAN_FILE>` 输出的 `dir`。
- Produces: 用例 `finishing-feature carries the PR-stage fix path; …` 内部的局部 helper `rebuilt(where, from, upTo, pins, glue = '', tail = '\n')`(切片 → `pins.join(glue) + tail` → `assert.equal`,失败信息 `<块名> is exactly its pinned sentences, in order, nothing else`);命名数组 `INTRO_PINS`、`BOUNDARY_CONDITIONS`、`BOUNDARY_REST_PINS`、`STEP1_PINS`、`STEP3_PINS` … `STEP7_PINS`(`STEP2_PINS` 原名不动)。探针脚本 `<workspace>/A-probe.mjs`(Task 2、3 复用):`node A-probe.mjs <worktree 根> suite | suite-octopus | mutate <name> [...]`。

- [x] **Step 1: 写出探针脚本**

把下面这段代码逐字写到 `<workspace>/A-probe.mjs`(它把工作区的现状复制到一次性副本里,在副本里跑全量或施加变异;worktree 本身不会被碰):

```js
// A-probe.mjs — working-tree probe for the guard-hardening plan.
// usage: node A-probe.mjs <worktree root> suite            (the full suite in a copy of the working tree)
//        node A-probe.mjs <worktree root> suite-octopus    (the same, with a hostile global git config)
//        node A-probe.mjs <worktree root> mutate <name> [...]   (one named mutation per run, focused tests)
// Every command copies the working tree of <worktree root> as it stands — uncommitted edits included, one copy per
// tracked or untracked path — into one throwaway copy (git init → git add → commit) and works there; <worktree root> is never
// touched and the copy is removed at the end. The probe is called before the task's commit, so `git archive HEAD`
// would show the tree without the task's edits.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const [worktree, command, ...names] = process.argv.slice(2);
if (!worktree || !command) throw new Error('usage: node A-probe.mjs <worktree root> suite | suite-octopus | mutate <name> [...]');
const run = (cmd, args, cwd, env) => spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });
const gitOk = (args, cwd) => { const r = run('git', args, cwd); if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${r.stderr}`); return r.stdout; };

const copy = mkdtempSync(join(tmpdir(), 'speccode-aprobe-'));
const pristine = mkdtempSync(join(tmpdir(), 'speccode-aprobe-pristine-'));
try {
  const tracked = gitOk(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], worktree).split('\0').filter(Boolean);
  const snapshot = (rel) => join(pristine, rel);
  for (const rel of tracked) {
    mkdirSync(dirname(join(copy, rel)), { recursive: true });
    copyFileSync(join(worktree, rel), join(copy, rel));
    mkdirSync(dirname(snapshot(rel)), { recursive: true });
    copyFileSync(join(worktree, rel), snapshot(rel));
  }
  gitOk(['init', '-q'], copy);
  gitOk(['add', '-A'], copy);
  gitOk(['-c', 'user.name=probe', '-c', 'user.email=probe@example.com', 'commit', '-q', '-m', 'probe base'], copy);
  const restore = () => { for (const rel of tracked) copyFileSync(snapshot(rel), join(copy, rel)); };

  const NOISE = /^\s+at |generatedMessage|^\s+(code|name|operator|actual|expected|stack):|^\s*[\[\]{}]+\s*$|^\s*[+-]\s*[\[\]]\s*$|^\s*$/;
  const report = (label, r) => {
    const out = r.stdout;
    const tests = Number((out.match(/^ℹ tests (\d+)$/m) || [])[1] ?? '?');
    const pass = Number((out.match(/^ℹ pass (\d+)$/m) || [])[1] ?? '?');
    const fail = Number((out.match(/^ℹ fail (\d+)$/m) || [])[1] ?? '?');
    console.log(`[${label}] exit ${r.status} | tests ${tests}, pass ${pass}, fail ${fail}`);
    const blocks = out.slice(out.indexOf('✖ failing tests:')).split(/^test at /m).slice(1);
    for (const b of blocks) {
      const lines = b.split('\n');
      console.log(`    ✖ ${(lines[1] ?? '').replace(/^✖ /, '').replace(/ \(\d+(\.\d+)?ms\)$/, '').slice(0, 200)}`);
      console.log(`        ${(lines[0] ?? '').slice(0, 160)}`);
      const detail = lines.slice(2).filter((l) => !NOISE.test(l)).map((l) => l.trim().replace(/^AssertionError \[ERR_ASSERTION\]: /, '').replace(/^(TypeError|Error|ReferenceError): /, '')).filter(Boolean);
      for (const l of detail.slice(0, 2)) console.log(`          ${l.slice(0, 260)}`);
    }
    return { tests, pass, fail };
  };

  if (command === 'suite' || command === 'suite-octopus') {
    let env = { ...process.env };
    if (command === 'suite-octopus') {
      const hostile = join(copy, 'hostile-gitconfig');
      writeFileSync(hostile, '[pull]\n\ttwohead = octopus\n');
      env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: hostile };
    }
    report(command, run('node', ['--test', './tests/*.test.mjs'], copy, env));
  } else if (command === 'mutate') {
    const SKILL = 'skills/finishing-feature/SKILL.md';
    const MOVED = '本机全量失败 → 继续修(测试通过后修正按第 4 步提交),或按界限停下;不推送。';
    const END7 = '由「单 PR 流程」的菜单接手。';
    const FIX_PATH = ['tests/cli.test.mjs', '--test-name-pattern=finishing-feature carries the PR-stage fix path'];
    const MUTATIONS = {
      // the PR-stage fix path: three mutations that whole-sentence includes used to let through
      M1: { edits: [[SKILL, '清单里没有对应的行。', '清单里没有对应的行。也可以先单独提交修正,再单独补记录。']], tests: FIX_PATH },
      M2: { edits: [[SKILL, END7, `${END7}\n\n修正的提交 MAY 带 \`Speccode-Sub\` trailer。`]], tests: FIX_PATH },
      M3: { edits: [[SKILL, MOVED, ''], [SKILL, END7, END7 + MOVED]], tests: FIX_PATH },
      M3b: { edits: [[SKILL, MOVED, ''], [SKILL, END7, `${END7}本机全量没过 → 接续修(测试通过后修正按第 4 步提交),或按界限停下;不推送。`]], tests: FIX_PATH },
      // the git-config isolation: each helper's env, and the two keys themselves
      'run-no-env': { edits: [['tests/helpers/tmprepo.mjs', "{ cwd, encoding: 'utf8', env: GIT_ENV }", "{ cwd, encoding: 'utf8' }"]], tests: ['tests/git-env.test.mjs'] },
      'git-env-no-keys': { edits: [['tests/helpers/tmprepo.mjs', "export const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };", 'export const GIT_ENV = { ...process.env };']], tests: ['tests/git-env.test.mjs'] },
      'sh-no-env': { edits: [['tests/cli.test.mjs', "  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });", "  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });"]], tests: ['tests/cli.test.mjs', '--test-name-pattern=the rehearsal helper sh()'] },
      // the small items
      'hostmap-cwd': { edits: [['references/host-mapping/codex.md', '- **`cwd` 语义**:省略时 = 宿主拉起 server 的工作目录(通常即项目根);tools 的 `cwd` 参数可逐调用覆盖。\n', '']], tests: ['tests/host-mapping.test.mjs'] },
      'verbs-unguarded': { edits: [['lib/verbs.mjs', "if (typeof verb !== 'string' || !Object.hasOwn(VERBS, verb)) return { ok: false, error: `unknown verb: ${verbShown(verb)}` };", "if (!Object.hasOwn(VERBS, verb)) return { ok: false, error: `unknown verb: ${verb}` };"]], tests: ['tests/verbs.test.mjs'] },
    };
    for (const name of names) {
      const m = MUTATIONS[name];
      if (m === undefined) throw new Error(`unknown mutation ${name}`);
      restore();
      for (const [rel, from, to] of m.edits) {
        const p = join(copy, rel);
        const t = readFileSync(p, 'utf8');
        if (t.split(from).length - 1 !== 1) throw new Error(`mutation ${name}: 「${from.slice(0, 60)}」 found ${t.split(from).length - 1} times in ${rel}`);
        writeFileSync(p, t.replace(from, to));
      }
      // the plain environment: pre-setting the two switches here would mask a GIT_ENV that merely spreads process.env
      report(name, run('node', ['--test', ...m.tests], copy));
    }
  } else {
    throw new Error(`unknown command ${command}`);
  }
} finally {
  rmSync(copy, { recursive: true, force: true });
  rmSync(pristine, { recursive: true, force: true });
  console.log(`copy removed: ${copy}`);
}
```

- [x] **Step 2: 确认缺口存在**

Run: `node <workspace>/A-probe.mjs <worktree 根> mutate M1 M2 M3`
Expected: 三行都是 `tests 70, pass 70, fail 0`、`exit 0`——往第 4 步行尾追加相反规则(M1)、在第 7 步之后另起一段(M2)、把第 3 步的句子原样挪到第 7 步之后(M3),现有测试全部放行;最后是 `copy removed: …`。

- [x] **Step 3: 写出补丁并施加**

把下面的补丁逐字写到 `<workspace>/A-task1.patch`,然后 `git -C <worktree 根> apply --check --whitespace=error-all <workspace>/A-task1.patch && git -C <worktree 根> apply --whitespace=error-all <workspace>/A-task1.patch`:

````diff
diff --git a/tests/cli.test.mjs b/tests/cli.test.mjs
index b0f38d3..ec60178 100644
--- a/tests/cli.test.mjs
+++ b/tests/cli.test.mjs
@@ -1296,6 +1296,9 @@ test('finishing-feature never instructs a pending_operation write, a state write
 // sentences (the review threshold, the record step, the table row) could be dropped with the suite green. Its
 // second review found seven more load-bearing clauses unpinned. So every normative sentence of the section is
 // pinned whole, a prohibition written twice is counted, and each pointer elsewhere is pinned with its verb.
+// #85's review then showed what whole-sentence pins let through: a sentence appended to the end of a step, a paragraph after
+// step 7, a sentence moved out of its step — each passed with every pinned sentence still present. So the section is also
+// rebuilt block by block from its pins: a block must equal its pins joined in reading order, with nothing between or after them.
 test('finishing-feature carries the PR-stage fix path; the checklist convention, the docs and the repo rules point at it', () => {
   const md = landingSkill('finishing-feature');
   const start = md.indexOf('## PR 阶段的修正(归档之后、合并之前)');
@@ -1303,6 +1306,12 @@ test('finishing-feature carries the PR-stage fix path; the checklist convention,
   assert.ok(md.indexOf('## 单 PR 流程') < start && start < end, 'the section sits between the single-PR flow and the clean-up');
   const section = md.slice(start, end);
   const says = (where, text, kept) => assert.ok(text.includes(kept), `${where} must say: ${kept}`);
+  // a block of the section is exactly its pins joined in reading order, with the separators the text has between them and
+  // the newline that ends it: nothing is added between or after them
+  const rebuilt = (where, from, upTo, pins, glue = '', tail = '\n') => {
+    const block = section.slice(section.indexOf(from), upTo === undefined ? section.length : section.indexOf(upTo));
+    assert.equal(block, pins.join(glue) + tail, `${where} is exactly its pinned sentences, in order, nothing else`);
+  };
 
   // a user's request is not an observed state: it is handled before the table is consulted, and no row carries it
   const REQUEST = '用户在这次调用里明确要求修正(CI 变红 / 评审意见 / 与 trunk 冲突)→ 归档目录存在就不查下表,直接按「PR 阶段的修正」处理;归档目录不存在则告知用户修正路径不适用(清单未归档 → 归档之前的修正走子变更流程;没有清单 → 直接提交到该分支),照常查表。没有用户要求时,命令 MUST NOT 自行进入那条路径。';
@@ -1319,24 +1328,24 @@ test('finishing-feature carries the PR-stage fix path; the checklist convention,
 
   // the boundary: three conditions, conjunctive, each pinned word for word; beyond it, the command stops and the user picks an exit
   const boundary = section.slice(section.indexOf('### 界限'), section.indexOf('### 步骤'));
-  assert.deepEqual(boundary.split('\n').filter((l) => /^\d\. /.test(l)), [
+  const BOUNDARY_CONDITIONS = [
     '1. 修的是已交付内容自身的缺陷(测试竞态、断言写错、文档笔误、CI 环境差异),或只是与 trunk 同步。',
     '2. 不新增行为、能力、命令、verb 或 tool,不改契约版本,不扩大归档提案写的范围。',
     '3. 改动范围一个提交信息说得清,不需要重新走一遍「实现 + 评审」的循环(第 5 步的评审要求不因这一条豁免)。',
-  ], 'the three conditions of the boundary, word for word');
-  for (const kept of [
-    '### 界限(三条都满足才是小修正)',
+  ];
+  assert.deepEqual(boundary.split('\n').filter((l) => /^\d\. /.test(l)), BOUNDARY_CONDITIONS, 'the three conditions of the boundary, word for word');
+  // the rest of the boundary line by line: the two exits are adjacent lines, the other paragraphs are separated by blank lines
+  const BOUNDARY_REST_PINS = [
     '一看就知道「超出」的信号:需要改提案、规格或主规格;需要新增依赖、hook 事件或 config 字段;一轮评审之后仍要大改。',
     '任一条不满足 → MUST NOT 在本 PR 里修:停下,向用户说明超出在哪,请用户决定走哪条出路:',
     '- **先合并,再另开 feature**:PR 能合并时可用——已交付的内容随 PR 合入,超出的部分另开 feature。',
-    '- **暂缓本 PR,按正常子变更流程处理**:撤销归档是用户的手工路径(用户要求时代理可以代跑这些 git 命令),「PR 阶段的修正」MUST NOT 代做',
-    '关闭 PR → `mkdir -p <feature worktree 根>/speccode/features` 与 `git -C <feature worktree 根> mv speccode/archive/<归档日期>-<父 slug>-feature speccode/features/<父 slug>`(路径限定提交,如 `docs(speccode): unarchive feature <父 slug>`)',
-    '→ 此后与归档之前相同:creating-worktree … finishing-worktree 做新的子变更 → 重跑本命令(重新门禁、归档、建 PR)。',
-    '停下时本次修正已有提交(合并提交或修正提交)而用户决定不要它们 → 先 `git -C <feature worktree 根> log --oneline --first-parent <BASE>..HEAD` 让用户看到将退掉的是哪些提交(`<BASE>` 是第 1 步记下的 HEAD;`--first-parent` 不列合并带进来的 trunk 提交),再核对这些提交都还没推送(本轮的提交到第 7 步才推送):`git -C <feature worktree 根> rev-parse --verify --quiet origin/<feature 分支>` 只看退出码——非 0 = 分支从没推过,没有已推送的提交;0 → `git -C <feature worktree 根> log --oneline <BASE>..origin/<feature 分支>` 列出其中已在远端的提交,非空 → MUST NOT 退(那是改写已推送的历史),只能追加提交。核对通过再 `git -C <feature worktree 根> reset --keep <BASE>`:退掉的就是列出的提交,工作区里未提交的无关改动保留在工作区——已暂存的会变成未暂存,内容不丢;MUST NOT `reset --hard`——它会连带丢掉用户其它已跟踪文件的未提交改动。',
-    '被 git 拒绝(`Entry … not uptodate` / `would be overwritten by merge`,什么都不改)= 工作区里有改动了这些提交也改过的文件的未提交改动——先分清是谁的:本次修正自己的半成品 → 按路径另存之后丢弃,或直接丢弃(另存同第 2 步 abort 前的做法;丢弃:编号 feature 的 worktree 里可以 `git -C <feature worktree 根> restore --staged --worktree .`,旧式集成分支只 `git -C <主仓根> restore --staged --worktree -- <那些路径>`,MUST NOT 不带路径地 restore 整个检出;从未 `git add` 的新文件 restore 碰不到,丢弃时一并删掉或另存),用户的改动 → 停下问用户;处理完重跑 `reset --keep <BASE>`。停下时本次修正的改动还在工作区(未提交)→ 同样问用户留还是丢。',
-  ]) says('the boundary', boundary, kept);
-
-  // the fifteen pinned sentences of step 2, in reading order; the step must equal their concatenation (see below)
+    '- **暂缓本 PR,按正常子变更流程处理**:撤销归档是用户的手工路径(用户要求时代理可以代跑这些 git 命令),「PR 阶段的修正」MUST NOT 代做——关闭 PR → `mkdir -p <feature worktree 根>/speccode/features` 与 `git -C <feature worktree 根> mv speccode/archive/<归档日期>-<父 slug>-feature speccode/features/<父 slug>`(路径限定提交,如 `docs(speccode): unarchive feature <父 slug>`)→ 此后与归档之前相同:creating-worktree … finishing-worktree 做新的子变更 → 重跑本命令(重新门禁、归档、建 PR)。',
+    '停下时本次修正已有提交(合并提交或修正提交)而用户决定不要它们 → 先 `git -C <feature worktree 根> log --oneline --first-parent <BASE>..HEAD` 让用户看到将退掉的是哪些提交(`<BASE>` 是第 1 步记下的 HEAD;`--first-parent` 不列合并带进来的 trunk 提交),再核对这些提交都还没推送(本轮的提交到第 7 步才推送):`git -C <feature worktree 根> rev-parse --verify --quiet origin/<feature 分支>` 只看退出码——非 0 = 分支从没推过,没有已推送的提交;0 → `git -C <feature worktree 根> log --oneline <BASE>..origin/<feature 分支>` 列出其中已在远端的提交,非空 → MUST NOT 退(那是改写已推送的历史),只能追加提交。核对通过再 `git -C <feature worktree 根> reset --keep <BASE>`:退掉的就是列出的提交,工作区里未提交的无关改动保留在工作区——已暂存的会变成未暂存,内容不丢;MUST NOT `reset --hard`——它会连带丢掉用户其它已跟踪文件的未提交改动。被 git 拒绝(`Entry … not uptodate` / `would be overwritten by merge`,什么都不改)= 工作区里有改动了这些提交也改过的文件的未提交改动——先分清是谁的:本次修正自己的半成品 → 按路径另存之后丢弃,或直接丢弃(另存同第 2 步 abort 前的做法;丢弃:编号 feature 的 worktree 里可以 `git -C <feature worktree 根> restore --staged --worktree .`,旧式集成分支只 `git -C <主仓根> restore --staged --worktree -- <那些路径>`,MUST NOT 不带路径地 restore 整个检出;从未 `git add` 的新文件 restore 碰不到,丢弃时一并删掉或另存),用户的改动 → 停下问用户;处理完重跑 `reset --keep <BASE>`。停下时本次修正的改动还在工作区(未提交)→ 同样问用户留还是丢。',
+    'MUST NOT 借修正扩大范围。',
+  ];
+  for (const kept of ['### 界限(三条都满足才是小修正)', ...BOUNDARY_REST_PINS]) says('the boundary', boundary, kept);
+
+  // the fifteen pinned sentences of step 2, in reading order; the step must equal its concatenation (rebuilt below, like every other block)
   const STEP2_PINS = [
     '2. **修正**:在 feature worktree 里改。与 trunk 同步时做合并:`git -C <feature worktree 根> pull --no-rebase --no-autostash origin <default-branch>`(显式 `--no-autostash`:用户配置了 autostash 时,合并会先把未提交的改动挪走,与合并重叠时留下带冲突标记的文件和一条 stash)。',
     '`pull` 以非零退出而 `MERGE_HEAD` 不在(`git -C <feature worktree 根> rev-parse --verify --quiet MERGE_HEAD` 退出码非 0)= 这次 pull 没有正常结束(冲突停下时 `MERGE_HEAD` 在、退出码 1;快进与干净合并退出码 0),MUST NOT 当作已同步继续到第 3 步;检出未必原样(例如检出过程中过滤器(如 LFS)失败时会留下半途的改动,重跑还可能再改),以 `git -C <feature worktree 根> status --porcelain` 为准。',
@@ -1354,11 +1363,17 @@ test('finishing-feature carries the PR-stage fix path; the checklist convention,
     '合并开着时停下(冲突解决不了 / 超出界限)→ 先按上面的命令核对索引、无关文件同样先移出,再 `git -C <feature worktree 根> merge --abort`,MUST NOT 在 `MERGE_HEAD` 状态下离开;abort 被拒(`Entry … not uptodate`,什么都不改)= 这些文件上还有没 `git add` 的改动:要留的先用下面的命令另存、再 `git restore` 掉,不要的直接 `git restore` 掉,再 abort;abort 会连同解决冲突与修正的已暂存改动一起丢弃(从未 `git add` 的新文件会留在检出里),要留作新子变更起点的,abort 前先另存(新增的文件先 `git add`,否则不进补丁):`git -C <feature worktree 根> diff --binary HEAD -- <修正涉及的路径> > "$(mktemp -d)"/pr-stage-fix.patch`(补丁放在 worktree 之外的一次性目录里,路径告诉用户)。',
     'MUST NOT rebase 或以任何方式改写已推送的历史,一律追加提交。',
   ];
-  // the seven steps, every load-bearing clause whole
-  for (const kept of [
+
+  // the lead-in and the seven steps, every load-bearing clause whole and in reading order. Each block's pins are one array:
+  // spread into the includes list (the readable failure — which sentence is missing) and rebuilt below (the strict one —
+  // nothing between or after them). The pins carry what the sentences alone did not: the dashes and the colon between two
+  // sentences, and the fence lines of step 6
+  const INTRO_PINS = [
     '清单归档之后、PR 合并之前,CI 变红、评审要求修改或与 trunk 冲突时,按本节处理。',
     '它由用户发起(「CI 红了,修一下」「合一下 main」);命令自己 MUST NOT 因为 PR 开着就进入本节——轮询只管等合并。',
     '本节始终在 feature 的检出里运行。',
+  ];
+  const STEP1_PINS = [
     '1. **前提**:本节在「前置」之后运行(`<主仓根>`、`<feature 分支>`、`<父 slug>`、`<default-branch>` 已绑定)。',
     '`<feature worktree 根>` = `$(git rev-parse --show-toplevel)`;',
     '归档目录 `speccode/archive/<归档日期>-<父 slug>-feature/` 存在(`<归档日期>` = 归档目录名里的日期,即归档那天,按「以 `-<父 slug>-feature` 结尾」找到它,不预设是哪一天),并重跑「归档清单」的后三条核对命令(`<YYYY-MM-DD>` 即 `<归档日期>`):任一条不符 → 归档没有完成,报告并停止,MUST NOT 在没完成的归档上做修正。',
@@ -1366,32 +1381,54 @@ test('finishing-feature carries the PR-stage fix path; the checklist convention,
     '`<PR 号>` 取号同「收尾」第 1 步(`gh pr list --head <feature 分支> --state all` / `glab mr list --source-branch <feature 分支> --all`),取不到则省略。',
     '动手前记下 `<BASE>`(评审与放弃时的起点):`git -C <feature worktree 根> rev-parse HEAD`。',
     '检出有未提交改动 → 报告并停止:编号 feature 查整个 worktree(`git -C <feature worktree 根> status --porcelain` 非空);旧式集成分支查归档目录(`git -C <主仓根> status --porcelain -- speccode/archive/<归档日期>-<父 slug>-feature` 非空——归档之后清单不在 `speccode/features/` 下,「门禁」一节的护栏对它是空检查)。',
-    ...STEP2_PINS,
+  ];
+  const STEP3_PINS = [
     '3. **测试**:全量——',
     '测试命令先读归档清单「约定」段里 `/speccode:testing` 确认写回的「测试命令」与「测试来源」,没有再按标记文件探测(探测表见 `/speccode:testing`,与 finishing-worktree 的测试门禁同一张表;均无 → 询问用户或明确跳过)。',
     '本机全量失败 → 继续修(测试通过后修正按第 4 步提交),或按界限停下;不推送。',
     '与本机平台相关的失败(例如只在 Linux CI 上出现的竞态)本机绿不算数:能在目标平台复现 → 在那里复跑确认;复现不了 → 推送后以 CI 为准,CI 仍红 → 用户再发起,重走本节。',
+  ];
+  const STEP4_PINS = [
     '4. **提交**:不写记录的纯同步第 4 步没有要做的提交(合并提交已在第 2 步结束合并时落地),直接到第 5 步。其余与记录同一次提交——先按第 6 步在归档清单里写好记录,再用第 6 步的提交命令(修正涉及的路径 + 归档清单)提交,MUST NOT 先单独提交修正再补记录;结束合并的提交(`commit --no-edit`,见第 2 步)除外。',
     '提交信息写明是 PR 阶段的修正与原因;',
-    'trailer 的含义是「一个子变更经 finishing-worktree 落地」,清单里没有对应的行。',
+    'MUST NOT 带 `Speccode-Sub` trailer——trailer 的含义是「一个子变更经 finishing-worktree 落地」,清单里没有对应的行。',
+  ];
+  const STEP5_PINS = [
     '5. **评审**:修正动了引擎代码(`lib/`、`bin/`)、命令正文(`skills/`、`references/`)、hook 配置(`hooks/`)或任何用户可见行为 → 推送前 MUST 经 `/speccode:requesting-code-review`(范围 = 修正的提交,BASE 用第 1 步记下的那个;',
     '有合并提交时范围用 `git log --first-parent <BASE>..HEAD` 列出,并让审查者用 `git show --cc <合并提交>` 只看解决冲突的部分——合进来的 trunk 提交不在范围内);',
     '删除、跳过或放宽测试的修正视同改变用户可见行为(改的是 CI 接受什么);其余只动测试与文档 → 不强制,由用户在 PR 里审。',
     '评审要求修补 → 修补再提交一次(同第 6 步的提交命令),记录在那个提交里改准。',
-    '6. **记录(与修正的提交一起落盘,路径限定;合并提交除外)**:第 4 步已随修正提交落盘的记录不重复写;只有修正是合并提交、没有别的修正、且它改动了本 feature 交付的内容时,才在这里单独成一个只改清单的提交(路径限定)。修正改动了本 feature 交付的内容 → 在归档清单的「变更记录」追加一条已确认条目',
+  ];
+  // step 6 runs over five lines: its paragraph, the fenced commit command (the fence lines included), and the closing line
+  const STEP6_PINS = [
+    '6. **记录(与修正的提交一起落盘,路径限定;合并提交除外)**:第 4 步已随修正提交落盘的记录不重复写;只有修正是合并提交、没有别的修正、且它改动了本 feature 交付的内容时,才在这里单独成一个只改清单的提交(路径限定)。修正改动了本 feature 交付的内容 → 在归档清单的「变更记录」追加一条已确认条目——',
     '`- [x] (<子 slug>) <YYYY-MM-DD> PR 阶段的修正:<改了什么、为什么、影响谁>(PR #<号>)`(`<YYYY-MM-DD>` 是写记录的当天;`<PR 号>` 未知时省略括号,提交信息里连同 `for #<PR 号>`),修的是某个子变更交付的内容就带该子变更的标签,否则不带标签(feature 级);',
     '条目直接写 `- [x]`——它表示修正由用户发起,不是逐条确认。',
     '只与 trunk 同步、没有改本 feature 交付的内容(包括只解决冲突)时不写。',
     '修正不止一个提交时记录随最后一个落盘;修正是合并提交时(同步 trunk 出现冲突)合并提交本身不带记录,记录落在它之后的最后一个修正提交里。',
     '`CHANGELOG.md` 里本 feature 的条目若因修正变得不准确,在同一个提交里改准。',
-    'git -C <feature worktree 根> commit -m "<fix|refactor|docs|test|chore>: <一句话>(PR-stage fix for #<PR 号>)" -- <修正涉及的路径> speccode/archive/<归档日期>-<父 slug>-feature/feature.md',
     '提交命令(新增的文件先 `git -C <feature worktree 根> add <新文件>`——路径限定提交不收未跟踪文件,会报 `pathspec … did not match any file(s) known to git`):',
+    '\n   ```bash\n   ',
+    'git -C <feature worktree 根> commit -m "<fix|refactor|docs|test|chore>: <一句话>(PR-stage fix for #<PR 号>)" -- <修正涉及的路径> speccode/archive/<归档日期>-<父 slug>-feature/feature.md',
+    '\n   ```\n   ',
     '只写记录(没有别的修正)时 `<修正涉及的路径>` 留空。',
+  ];
+  const STEP7_PINS = [
     '7. **推送与回到等待**:推送前把修正的提交(范围)与记录条目呈给用户过目——用户发起的是「修一下」,不是「推这个」。',
-    '`git -C <主仓根> push origin <feature 分支>`(PR 尚未建 → 不推送,推不推由「单 PR 流程」的菜单决定);PR 正文需要时补充说明;然后重跑本命令(`--resume` 同)',
+    '`git -C <主仓根> push origin <feature 分支>`(PR 尚未建 → 不推送,推不推由「单 PR 流程」的菜单决定);PR 正文需要时补充说明;然后重跑本命令(`--resume` 同):',
     'PR 仍开 → 按 head 查 PR 时推送后 GitHub 的 mergeability 要隔几秒才重算,`CONFLICTING` 时隔几秒重查 2–3 次再判定,回到「单 PR 流程」第 5 项的轮询;',
     'PR 已关闭 → 推送后提示用户重开 PR(或另建)再重跑,免得用户以为修正失败了;',
     'PR 尚未建 → 由「单 PR 流程」的菜单接手。',
+  ];
+  for (const kept of [
+    ...INTRO_PINS,
+    ...STEP1_PINS,
+    ...STEP2_PINS,
+    ...STEP3_PINS,
+    ...STEP4_PINS,
+    ...STEP5_PINS,
+    ...STEP6_PINS,
+    ...STEP7_PINS,
   ]) says('the fix path', section, kept);
   assert.equal(section.split('\n').filter((l) => /^\d\. \*\*/.test(l)).length, 7, 'the fix path has seven steps');
   // step 2 in order: conflicts are resolved in the worktree, the merge result is defined (AUTO_MERGE, --no-renames),
@@ -1405,28 +1442,43 @@ test('finishing-feature carries the PR-stage fix path; the checklist convention,
   for (const m of marks) assert.equal(step2.split(m).length - 1, 1, `exactly once in step 2: ${m}`);
   assert.deepEqual(at, [...at].sort((a, b) => a - b), 'step 2 defines the merge result before it compares the index, takes unrelated files out before it concludes the merge, and checks again before it aborts');
   assert.ok(!step2.includes('测试失败'), 'test failures come after the merge was concluded, so step 2 never aborts for them');
-  // step 2 is exactly its fifteen pinned sentences, in this order, with nothing added between or after them —
-  // not even a continuation line or a paragraph under the step: everything from the step's first line up to step 3
-  // must equal the concatenation. A sentence that is added, dropped or reworded — a config write in any spelling,
-  // a rebase, a retry loop, "treat it as synced" — turns the suite red. (The first review round found that two
-  // negative assertions let a config write through in another spelling or at the end of the step, and that
-  // whole-sentence pins alone let a contrary sentence stand next to the one it contradicts.)
+  // step 2, the first block rebuilt (#85): it is exactly its fifteen pinned sentences, in this order, with nothing added
+  // between or after them — not even a continuation line or a paragraph under the step. A sentence that is added, dropped or
+  // reworded — a config write in any spelling, a rebase, a retry loop, "treat it as synced" — turns the suite red. (The first
+  // review round found that two negative assertions let a config write through in another spelling or at the end of the step,
+  // and that whole-sentence pins alone let a contrary sentence stand next to the one it contradicts.)
   const step2Block = section.slice(section.indexOf('2. **修正**'), section.indexOf('3. **测试**'));
   assert.equal(step2Block, STEP2_PINS.join('') + '\n', 'step 2 is exactly its pinned sentences, in order, nothing else');
+  // every other block the same way: the lead-in, the three conditions and the four paragraphs of the boundary, steps 1 and
+  // 3–7. Step 7 runs to the end of the section, so a paragraph after it is seen
+  rebuilt('the lead-in of the section', '清单归档之后', '### 界限', INTRO_PINS, '', '\n\n');
+  rebuilt('the three conditions of the boundary', '1. 修的是已交付内容', '\n\n一看就知道', BOUNDARY_CONDITIONS, '\n', '');
+  rebuilt('the signals and the stop of the boundary', '一看就知道', '- **先合并', BOUNDARY_REST_PINS.slice(0, 2), '\n\n', '\n\n');
+  rebuilt('the two exits of the boundary', '- **先合并', '停下时本次修正已有提交', BOUNDARY_REST_PINS.slice(2, 4), '\n', '\n\n');
+  rebuilt('the way back of the boundary', '停下时本次修正已有提交', 'MUST NOT 借修正扩大范围。', BOUNDARY_REST_PINS.slice(4, 5), '', '\n\n');
+  rebuilt('the closing prohibition of the boundary', 'MUST NOT 借修正扩大范围。', '### 步骤', BOUNDARY_REST_PINS.slice(5, 6), '', '\n\n');
+  rebuilt('step 1', '1. **前提**', '2. **修正**', STEP1_PINS);
+  rebuilt('step 3', '3. **测试**', '4. **提交**', STEP3_PINS);
+  rebuilt('step 4', '4. **提交**', '5. **评审**', STEP4_PINS);
+  rebuilt('step 5', '5. **评审**', '6. **记录', STEP5_PINS);
+  rebuilt('step 6', '6. **记录', '7. **推送', STEP6_PINS);
+  rebuilt('step 7 to the end of the section', '7. **推送', undefined, STEP7_PINS, '', '\n\n');
   // the exits of the sync pull in reading order: the pull command; the refused pull (non-zero exit and no
   // MERGE_HEAD — not synced: rerun under octopus, otherwise report) with its probe, its config probe, its rerun
-  // and its fallback; only then the stopped merge (MERGE_HEAD still there)
+  // and its fallback; only then the stopped merge (MERGE_HEAD still there). The rebuild of step 2 holds the same order:
+  // its pins are in reading order
   const exits = ['(显式 `--no-autostash`', '`pull` 以非零退出而 `MERGE_HEAD` 不在(', 'rev-parse --verify --quiet MERGE_HEAD` 退出码非 0', 'config --get pull.twohead` 输出 `octopus`', '-c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`', 'MUST NOT 改用户的配置', '停下请用户处理(', '`pull` 之后 `MERGE_HEAD` 还在('].map((m) => step2.indexOf(m));
   assert.ok(exits.every((i) => i !== -1), 'step 2 names the refused pull, its probe, the config probe, the rerun and the fallback, before the stopped merge');
   assert.deepEqual(exits, [...exits].sort((a, b) => a - b), 'in reading order: the pull, the refused pull (probe, config probe, rerun, fallback), then the stopped merge');
-  // pull.twohead appears in the skill only as the probe (a read) and the one-command override — never a config
-  // write, in step 2 or anywhere else: the other steps are pinned by whole sentences, which let a sentence appended
-  // at the end of a step through, so the key is whitelisted over the whole file
+  // pull.twohead appears in the skill only as the probe (a read) and the one-command override — never a config write. The
+  // rebuilds cover the fix-path section; this whitelist covers the whole file: the guardrails and the other sections are
+  // pinned by whole sentences, which would let a sentence appended to them through
   const twohead = [...md.matchAll(/pull\.twohead[^`]*`/g)].map((m) => m[0]);
   assert.deepEqual(twohead, ['pull.twohead`', 'pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`'], 'pull.twohead is read and overridden for one command, never written — anywhere in the skill');
   assert.equal(countIn(section, 'merge --abort'), 2, 'merge --abort is named once as the prohibition against aborting to clean the index and once as the exit for an open merge that cannot be concluded — never as a way out of a test failure elsewhere');
 
-  // three prohibitions are written in the section and again in the guardrails: both copies must stay
+  // three prohibitions are written in the section and again in the guardrails: both copies must stay (the section's copy is
+  // one of the rebuilt pins, so a contrary copy cannot be added beside it)
   for (const twice of ['MUST NOT 带 `Speccode-Sub` trailer', 'MUST NOT rebase 或以任何方式改写已推送的历史', 'MUST NOT 借修正扩大范围']) {
     assert.equal(countIn(section, twice), 1, `one copy in the section: ${twice}`);
     assert.equal(countIn(md, twice), 2, `written in the section and again in the guardrails: ${twice}`);
````

- [x] **Step 4: 运行确认通过**

Run: `node <workspace>/A-probe.mjs <worktree 根> mutate M1 M2 M3 M3b`
Expected(每行 `[变异] exit 1 | tests 70, pass 69, fail 1`,失败的用例都是 `finishing-feature carries the PR-stage fix path; …`):

| 变异 | 失败消息 |
|---|---|
| `M1` | `step 4 is exactly its pinned sentences, in order, nothing else` |
| `M2` | `step 7 to the end of the section is exactly its pinned sentences, in order, nothing else` |
| `M3` | `step 3 is exactly its pinned sentences, in order, nothing else` |
| `M3b`(换个说法的同义句——原来就靠整句 `includes` 抓住) | `the fix path must say: 本机全量失败 → 继续修(测试通过后修正按第 4 步提交),或按界限停下;不推送。` |

- [x] **Step 5: 全量**

Run: `cd <worktree 根> && { node --test ./tests/*.test.mjs; }`
Expected: 286 / 286(没有新增用例,只是钉法变了)。

- [x] **Step 6: 提交**

```bash
git -C <worktree 根> add tests/cli.test.mjs && git -C <worktree 根> commit -m "test: rebuild every block of the PR-stage fix path from its pins" -- tests/cli.test.mjs
```

---

### Task 2: 真实仓库用例隔离开发机的 git 配置

**Files:**
- Modify: `tests/cli.test.mjs`、`tests/conflict-markers.test.mjs`、`tests/helpers/tmprepo.mjs`
- Create(进 git): `tests/git-env.test.mjs`
- Create(不进 git): `<workspace>/A-task2.patch`

**Interfaces:**
- Consumes: Task 1 的探针脚本 `<workspace>/A-probe.mjs`。
- Produces: `tests/helpers/tmprepo.mjs` 导出 `GIT_ENV`(`{ ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' }`);`landingRepo(t)` / `testingRepo(t)` 改为接收 `t` 并登记清理(调用方已随补丁改签名)。两条新用例:`the shared helpers start git with the system and the global git config switched off (GIT_ENV)`(新文件)与 `the rehearsal helper sh() starts git with the system and the global git config switched off`(`tests/cli.test.mjs`)。

- [x] **Step 1: 确认缺口存在**

Run: `node <workspace>/A-probe.mjs <worktree 根> suite-octopus`
Expected: `[suite-octopus] exit 1 | tests 286, pass 283, fail 3`,恰好这三条失败:
- `the archive step of finishing-feature carries the checklist into the commit under both entry states; …` → `git merge --no-commit --no-ff master failed: Merge with strategy octopus failed.`
- `the test-branch loop in a real repo: …` → `The input did not match the regular expression /a\.txt/. Input:` / `''`
- `markersUnder names a path caught in an unresolved merge once, not once per stage` → `both sides of the conflict are in the file`

- [x] **Step 2: 写出补丁并施加**

把下面的补丁逐字写到 `<workspace>/A-task2.patch`,然后 `git -C <worktree 根> apply --check --whitespace=error-all <workspace>/A-task2.patch && git -C <worktree 根> apply --whitespace=error-all <workspace>/A-task2.patch`。它会新建 `tests/git-env.test.mjs`(此时是未跟踪文件,Step 6 的提交命令会显式 `git add` 它):

````diff
diff --git a/tests/cli.test.mjs b/tests/cli.test.mjs
index ec60178..05b8f5c 100644
--- a/tests/cli.test.mjs
+++ b/tests/cli.test.mjs
@@ -5,7 +5,7 @@ import { tmpdir } from 'node:os';
 import { join, dirname, sep } from 'node:path';
 import { fileURLToPath } from 'node:url';
 import { spawn, spawnSync } from 'node:child_process';
-import { makeRepo, commitFile } from './helpers/tmprepo.mjs';
+import { makeRepo, commitFile, GIT_ENV } from './helpers/tmprepo.mjs';
 import { writeJsonAtomic } from '../lib/atomic.mjs';
 import { validateConfigShape } from '../lib/config.mjs';
 import { parseArgs } from '../bin/speccode.mjs';
@@ -294,7 +294,7 @@ test('new-branch-id returns a well-formed id via the CLI', () => {
     ['branch', 'worktree/0000000b-cart'],
     ['update-ref', 'refs/remotes/origin/feature/0000000c-pay', 'HEAD'],
   ]) {
-    const g = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
+    const g = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: GIT_ENV });
     assert.equal(g.status, 0, g.stderr);
   }
   const ids = new Set();
@@ -685,13 +685,43 @@ test('creation commands anchor every git call that takes a path', () => {
 // End-to-end rehearsals against a real temporary repository and the real engine. They verify
 // what results when the skills' steps are carried out (worktrees, checklist rows): the verb calls are real; the git commands are the rehearsals' own (absolute
 // worktree_dir, plain add), not read from the skill text — the anchoring rule (-C <主仓根>) is
-// rehearsed separately by the two "relative worktree_dir" cases at the end.
+// rehearsed separately by the two "relative worktree_dir" cases at the end. Every git process sh() starts runs with the
+// system and the global git config switched off (GIT_ENV from the helpers).
 function sh(cwd, ...args) {
-  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
+  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
   assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
   return r.stdout.trim();
 }
 
+// sh() starts git the way the shared helpers do (GIT_ENV in helpers/tmprepo.mjs): with the system and the global git
+// config switched off. The hostile global file below is handed to this process the way a developer's ~/.gitconfig is; a
+// repository sh() starts must not follow it
+test('the rehearsal helper sh() starts git with the system and the global git config switched off', (t) => {
+  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'speccode-gitenv-')));
+  t.after(() => rmSync(dir, { recursive: true, force: true }));
+  const hostile = join(dir, 'gitconfig');
+  writeFileSync(hostile, '[init]\n\tdefaultBranch = gitenv-probe\n');
+  const saved = { nosystem: process.env.GIT_CONFIG_NOSYSTEM, global: process.env.GIT_CONFIG_GLOBAL };
+  process.env.GIT_CONFIG_NOSYSTEM = '1';
+  process.env.GIT_CONFIG_GLOBAL = hostile;
+  try {
+    // control: an ordinary process of this test process does follow the hostile file, so the check below is not vacuous
+    const plain = join(dir, 'plain');
+    const init = spawnSync('git', ['init', '-q', plain], { encoding: 'utf8' });
+    assert.equal(init.status, 0, init.stderr);
+    const branch = spawnSync('git', ['symbolic-ref', '--short', 'HEAD'], { cwd: plain, encoding: 'utf8' });
+    assert.equal(branch.stdout, 'gitenv-probe\n', 'control: without GIT_ENV a new repository follows the hostile global file');
+    // through sh(): a new repository gets git's own default branch name, not the probe
+    const via = join(dir, 'via-sh');
+    mkdirSync(via);
+    sh(via, 'init', '-q');
+    assert.notEqual(sh(via, 'symbolic-ref', '--short', 'HEAD'), 'gitenv-probe', 'sh() starts git with the system and global git config switched off');
+  } finally {
+    if (saved.nosystem === undefined) delete process.env.GIT_CONFIG_NOSYSTEM; else process.env.GIT_CONFIG_NOSYSTEM = saved.nosystem;
+    if (saved.global === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = saved.global;
+  }
+});
+
 test('the numbered site of creating-worktree keeps the sub-change inside the managed directory from a subdirectory of the feature worktree', () => {
   // Regression guard for creating-worktree's own anchoring. Without -C <主仓根>, run from inside
   // the feature worktree with a relative worktree_dir, the sub-change worktree is nested INSIDE
@@ -828,7 +858,7 @@ test('the archive step of finishing-feature carries the checklist into the commi
   const old = 'speccode/features/x';
   const arc = 'speccode/archive/2026-11-30-x-feature';
   const subject = 'docs(speccode): archive feature x';
-  const git = (repo, ...args) => { const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8' }); return { status: r.status, out: r.stdout.trim(), err: r.stderr.trim() }; };
+  const git = (repo, ...args) => { const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: GIT_ENV }); return { status: r.status, out: r.stdout.trim(), err: r.stderr.trim() }; };
   const tree = (repo, path) => sh(repo, 'ls-tree', '-r', '--name-only', 'HEAD', '--', path).split('\n').filter(Boolean).map((p) => p.slice(path.length + 1)).sort();
   const checks = (repo) => [sh(repo, 'ls-tree', 'HEAD', `${arc}/feature.md`), sh(repo, 'ls-tree', 'HEAD', old), sh(repo, 'status', '--porcelain', '--untracked-files=all', '--', old, arc).trim()];
   const passes = (repo) => { const [atNew, atOld, left] = checks(repo); return atNew.includes(`${arc}/feature.md`) && atOld === '' && left === ''; };
@@ -1602,11 +1632,9 @@ test('the sync pull of the PR-stage fix path: octopus refuses it without leaving
     'git -C <feature worktree 根> status --porcelain',
   ], 'the commands of the refused pull, as the section lists them');
   const [PROBE, , CONFIG, RERUN, STATUS] = commands;
-  // every git process of this rehearsal runs with the system and global git config switched off, unless a scenario
-  // brings its own global file: what a scenario is about must not depend on the developer's own pull.twohead,
-  // pull.rebase or init.defaultBranch
-  const NO_GLOBAL = { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
-  const GIT_ENV = { ...process.env, ...NO_GLOBAL };
+  // every git process of this rehearsal runs with the system and global git config switched off (GIT_ENV from the shared
+  // helpers), unless a scenario brings its own global file: what a scenario is about must not depend on the developer's
+  // own pull.twohead, pull.rebase or init.defaultBranch
   // a command of the section with its placeholders bound: exit status and output (stdout and stderr, not trimmed)
   const text = (repo, cmd, env = {}) => {
     const bound = cmd.replaceAll('<feature worktree 根>', repo).replaceAll('<default-branch>', 'main');
@@ -1800,9 +1828,11 @@ test('the sync pull of the PR-stage fix path: octopus refuses it without leaving
   status(c, 'merge', '--abort');
 });
 
-function landingRepo() {
+function landingRepo(t) {
   // main checkout on trunk + a numbered feature worktree with a checklist + a sub-change worktree
   const repo = realpathSync(makeRepo());
+  // removed when the test ends, also when an assertion fails
+  t.after(() => rmSync(repo, { recursive: true, force: true }));
   const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
   const mainRoot = dirname(sh(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
   assert.equal(mainRoot, repo);
@@ -1830,8 +1860,8 @@ function landingRepo() {
   return { repo, trunk, mainRoot, feature, sub, slug, subSlug, featureWt, subWt };
 }
 
-test('landing a sub-change: squash with the Speccode-Sub trailer inside the feature worktree, then exact detection and the checklist write-back', () => {
-  const { repo, trunk, mainRoot, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo();
+test('landing a sub-change: squash with the Speccode-Sub trailer inside the feature worktree, then exact detection and the checklist write-back', (t) => {
+  const { repo, trunk, mainRoot, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo(t);
   const landed = (ref) => sh(ref, 'log', `--grep=^Speccode-Sub: ${sub}$`, '--format=%h');
   // before: no trailer on the feature branch; the sub-change branch is an ancestor (not landed)
   assert.equal(landed(featureWt), '', 'nothing landed yet');
@@ -1872,11 +1902,10 @@ test('landing a sub-change: squash with the Speccode-Sub trailer inside the feat
   assert.ok(!existsSync(subWt), 'the sub-change worktree is gone');
   assert.ok(existsSync(featureWt), 'the feature worktree stays');
   sh(repo, 'worktree', 'remove', '--force', featureWt); sh(repo, 'branch', '-D', feature);
-  rmSync(repo, { recursive: true, force: true });
 });
 
-test('the old landing form is refused by git when the feature is checked out in its own worktree', () => {
-  const { repo, trunk, feature, featureWt } = landingRepo();
+test('the old landing form is refused by git when the feature is checked out in its own worktree', (t) => {
+  const { repo, trunk, feature, featureWt } = landingRepo(t);
   const r = spawnSync('git', ['checkout', feature], { cwd: repo, encoding: 'utf8' });
   assert.notEqual(r.status, 0, 'git refuses to check out a branch that is held by another worktree');
   assert.match(r.stderr, /already (?:checked out|used by worktree) at/,
@@ -1884,11 +1913,10 @@ test('the old landing form is refused by git when the feature is checked out in
   assert.equal(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), trunk, 'the main checkout is unchanged');
   sh(repo, 'worktree', 'remove', '--force', join(repo, '.speccode', 'worktrees', 'worktree', 'a1b2c3d4-cart'));
   sh(repo, 'worktree', 'remove', '--force', featureWt); sh(repo, 'branch', '-D', feature); sh(repo, 'branch', '-D', 'worktree/a1b2c3d4-cart');
-  rmSync(repo, { recursive: true, force: true });
 });
 
-test('the finishing-feature gate: every row done or cancelled, every done row with its trailer; the four cases and the empty table', () => {
-  const { repo, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo();
+test('the finishing-feature gate: every row done or cancelled, every done row with its trailer; the four cases and the empty table', (t) => {
+  const { repo, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo(t);
   const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
   const sibling = 'worktree/a1b2c3d4-cart2';
   const siblingSlug = 'a1b2c3d4-cart2';
@@ -1985,7 +2013,6 @@ test('the finishing-feature gate: every row done or cancelled, every done row wi
   assert.equal(sh(featureWt, 'status', '--porcelain', '--untracked-files=all', '--', `speccode/features/${slug}`, `speccode/archive/2026-11-30-${slug}-feature`), '', 'nothing is left under the two paths');
   sh(repo, 'worktree', 'remove', '--force', subWt); sh(repo, 'worktree', 'remove', '--force', featureWt);
   sh(repo, 'branch', '-D', feature); sh(repo, 'branch', '-D', sub);
-  rmSync(repo, { recursive: true, force: true });
 });
 
 // ---- testing: the test-branch loop (prose guards + a rehearsal in a real repo) ----
@@ -1997,8 +2024,10 @@ function testingSkill() {
 // the git and engine behaviour the testing command prescribes, modelled on a real repo:
 // main checkout on trunk + a numbered feature worktree (checklist only, no registry) + two
 // sub-change worktrees with one commit each; everything lives under the default worktree_dir
-function testingRepo() {
+function testingRepo(t) {
   const repo = realpathSync(makeRepo());
+  // removed when the test ends, also when an assertion fails
+  t.after(() => rmSync(repo, { recursive: true, force: true }));
   const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
   const wtDir = join(repo, '.speccode', 'worktrees');
   const feature = 'feature/a1b2c3d4-checkout-flow';
@@ -2279,10 +2308,10 @@ test('the checklist template pre-seeds the test conventions and the finishing ro
   assert.ok(changelog.includes('/speccode:testing') && changelog.includes('onTestMerged'), 'CHANGELOG announces testing and its events in the sections newer than 0.8.0');
 });
 
-test('the test-branch loop in a real repo: real merges keep history, a re-merge after a fix is clean, a conflict aborts cleanly, rebuild and clean', () => {
-  const r = testingRepo();
+test('the test-branch loop in a real repo: real merges keep history, a re-merge after a fix is clean, a conflict aborts cleanly, rebuild and clean', (t) => {
+  const r = testingRepo(t);
   const { repo, trunk, wtDir, feature, cart, pay, cartWt, featureWt } = r;
-  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
+  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
   const testBranch = `test/${trunk}`;
   const testWt = join(wtDir, 'test');
   // the test worktree is created with the anchored form, on top of trunk, never registered in state
@@ -2394,7 +2423,6 @@ test('the test-branch loop in a real repo: real merges keep history, a re-merge
   assert.notEqual(run(repo, 'rev-parse', '--verify', '--quiet', testBranch).status, 0, 'the test branch is gone');
   for (const w of [cartWt, r.payWt, giftWt, giftBWt, featureWt]) sh(repo, 'worktree', 'remove', '--force', w);
   for (const b of [cart, pay, gift, giftB, feature]) sh(repo, 'branch', '-D', b);
-  rmSync(repo, { recursive: true, force: true });
 });
 
 // ---- checklist-status: change records, confirmation gates and the location-aware status (guards + rehearsals) ----
@@ -2618,7 +2646,7 @@ test('testing guides the feature-only path by the remaining planned rows, exactl
 
 test('change records in a real repo: entries are read from the 变更记录 section only, attributed by their bracket tag, and the two gates block or pass accordingly', () => {
   const repo = realpathSync(makeRepo());
-  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
+  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
   const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
   const wtDir = join(repo, '.speccode', 'worktrees');
   const feature = 'feature/a1b2c3d4-checkout-flow';
@@ -2698,7 +2726,7 @@ test('change records in a real repo: entries are read from the 变更记录 sect
 
 test('in-flight features are the local branches that carry a checklist, wherever status runs: discovery, progress and the position rule', () => {
   const repo = realpathSync(makeRepo());
-  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
+  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
   const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
   const wtDir = join(repo, '.speccode', 'worktrees');
   const A = 'feature/a1b2c3d4-checkout-flow';
diff --git a/tests/conflict-markers.test.mjs b/tests/conflict-markers.test.mjs
index 6177311..4e6985e 100644
--- a/tests/conflict-markers.test.mjs
+++ b/tests/conflict-markers.test.mjs
@@ -10,7 +10,7 @@ import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync,
 import { tmpdir } from 'node:os';
 import { join, dirname } from 'node:path';
 import { fileURLToPath } from 'node:url';
-import { commitFile, makeRepo } from './helpers/tmprepo.mjs';
+import { commitFile, makeRepo, GIT_ENV } from './helpers/tmprepo.mjs';
 
 const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
 
@@ -22,6 +22,9 @@ const MARKER_LINE = /^(?:<<<<<<<|>>>>>>>)(?=[ \t]|\r?$)/;
 // the 1-based line numbers of the marker lines
 const conflictMarkers = (text) => text.split('\n').flatMap((line, i) => (MARKER_LINE.test(line) ? [i + 1] : []));
 
+// The git processes below that read the repository, its index or a merge run with the system and the global git config
+// switched off (GIT_ENV from the helpers): a developer's own merge or hook settings must not decide what this guard reports.
+//
 // What a commit would carry for a tracked file: the working-tree copy or, when that was deleted without staging
 // the deletion, the copy in the index. A working-tree copy that merely differs from the index is read as the
 // working tree has it, like every other test in this suite. The index copy is read for a path the index listed,
@@ -30,14 +33,14 @@ const conflictMarkers = (text) => text.split('\n').flatMap((line, i) => (MARKER_
 const trackedText = (root, rel) => {
   const file = join(root, rel);
   if (existsSync(file)) return readFileSync(file, 'utf8');
-  const shown = spawnSync('git', ['show', `:${rel}`], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
+  const shown = spawnSync('git', ['show', `:${rel}`], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: GIT_ENV });
   if (shown.status !== 0) throw new Error(`cannot read the index copy of ${rel}: ${shown.error || shown.stderr.trim()}`);
   return shown.stdout;
 };
 
 // The top level of the repository root sits in, normalised like ROOT is, or null outside every repository.
 const checkoutTop = (root) => {
-  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8' });
+  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8', env: GIT_ENV });
   return top.status === 0 ? realpathSync(top.stdout.trim()) : null;
 };
 
@@ -50,7 +53,7 @@ const requireCheckout = (root) => {
   const top = checkoutTop(root);
   if (top === null) throw new Error('this guard needs a git checkout: the directory is not inside a repository');
   if (top !== realpathSync(root)) throw new Error('this guard needs a git checkout: the directory is not the top level of a repository');
-  if (execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8' }).length === 0) {
+  if (execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8', env: GIT_ENV }).length === 0) {
     throw new Error('this guard needs a git checkout with its files staged (git init, then git add -A): the index holds no Markdown file');
   }
 };
@@ -61,7 +64,7 @@ const requireCheckout = (root) => {
 // name outside ASCII, a quote or a backslash comes back escaped).
 const markersUnder = (root) => {
   requireCheckout(root);
-  return [...new Set(execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean))]
+  return [...new Set(execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8', env: GIT_ENV }).split('\0').filter(Boolean))]
     .flatMap((rel) => conflictMarkers(trackedText(root, rel)).map((line) => `${rel}:${line}`));
 };
 
@@ -145,12 +148,12 @@ test('markersUnder names a path caught in an unresolved merge once, not once per
   const repo = makeRepo();
   t.after(() => rmSync(repo, { recursive: true, force: true }));
   commitFile(repo, 'CHANGELOG.md', '# log\n\n- base\n', 'base');
-  const git = (...args) => assert.equal(spawnSync('git', args, { cwd: repo }).status, 0, `git ${args.join(' ')}`);
+  const git = (...args) => assert.equal(spawnSync('git', args, { cwd: repo, env: GIT_ENV }).status, 0, `git ${args.join(' ')}`);
   git('checkout', '-b', 'side');
   commitFile(repo, 'CHANGELOG.md', '# log\n\n- base\n- side\n', 'side');
   git('checkout', 'master');
   commitFile(repo, 'CHANGELOG.md', '# log\n\n- base\n- main\n', 'main');
-  assert.notEqual(spawnSync('git', ['merge', 'side'], { cwd: repo }).status, 0, 'the merge must conflict');
+  assert.notEqual(spawnSync('git', ['merge', 'side'], { cwd: repo, env: GIT_ENV }).status, 0, 'the merge must conflict');
   // the conflicted path is in the index three times (one stage per side and the base); it is reported once
   const lines = conflictMarkers(readFileSync(join(repo, 'CHANGELOG.md'), 'utf8'));
   assert.equal(lines.length, 2, 'both sides of the conflict are in the file');
diff --git a/tests/git-env.test.mjs b/tests/git-env.test.mjs
new file mode 100644
index 0000000..59f4f9b
--- /dev/null
+++ b/tests/git-env.test.mjs
@@ -0,0 +1,52 @@
+// git-env.test.mjs — the suite's shared helpers start every git process with the system and the global git config switched
+// off (GIT_ENV in helpers/tmprepo.mjs; the rule #85 gave its octopus rehearsal). Without it a developer's own
+// pull.twohead=octopus turns real-repository tests red (seen in #85's review), and so would a core.hooksPath or a
+// commit.gpgsign in the global file. This file pins the object and proves, against a hostile global file, that the helpers'
+// own git processes never read it — with the hostile file handed to this very process, the way a developer's ~/.gitconfig is.
+import { test } from 'node:test';
+import assert from 'node:assert/strict';
+import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
+import { tmpdir } from 'node:os';
+import { join } from 'node:path';
+import { spawnSync } from 'node:child_process';
+import { GIT_ENV, makeRepo, commitFile } from './helpers/tmprepo.mjs';
+
+test('the shared helpers start git with the system and the global git config switched off (GIT_ENV)', (t) => {
+  // the object: the two switches, exactly; the rest of the environment is kept (git must still be found)
+  assert.equal(GIT_ENV.GIT_CONFIG_NOSYSTEM, '1', 'GIT_ENV switches the system config off');
+  assert.equal(GIT_ENV.GIT_CONFIG_GLOBAL, '/dev/null', 'GIT_ENV replaces the global config with an empty file');
+  assert.equal(GIT_ENV.PATH, process.env.PATH, 'GIT_ENV keeps the rest of the environment');
+  // a hostile global file: it names the initial branch, and points core.hooksPath at a directory whose pre-commit hook
+  // refuses every commit
+  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'speccode-gitenv-')));
+  t.after(() => rmSync(dir, { recursive: true, force: true }));
+  const hooks = join(dir, 'hooks');
+  mkdirSync(hooks);
+  const hook = join(hooks, 'pre-commit');
+  writeFileSync(hook, '#!/bin/sh\necho "refused by the hostile global config" >&2\nexit 1\n');
+  chmodSync(hook, 0o755);
+  const hostile = join(dir, 'gitconfig');
+  writeFileSync(hostile, `[init]\n\tdefaultBranch = gitenv-probe\n[core]\n\thooksPath = ${JSON.stringify(hooks)}\n`);
+  // handed to this process the way a developer's ~/.gitconfig is, for the length of the test
+  const saved = { nosystem: process.env.GIT_CONFIG_NOSYSTEM, global: process.env.GIT_CONFIG_GLOBAL };
+  process.env.GIT_CONFIG_NOSYSTEM = '1';
+  process.env.GIT_CONFIG_GLOBAL = hostile;
+  let repo;
+  t.after(() => { if (repo) rmSync(repo, { recursive: true, force: true }); });
+  try {
+    // control: an ordinary process of this test process does read the hostile file — so the checks below are not vacuous
+    const plain = spawnSync('git', ['config', '--get', 'init.defaultBranch'], { cwd: dir, encoding: 'utf8' });
+    assert.equal(plain.stdout, 'gitenv-probe\n', 'control: a git process started without GIT_ENV reads the hostile global file');
+    // through GIT_ENV the same command does not
+    const isolated = spawnSync('git', ['config', '--get', 'init.defaultBranch'], { cwd: dir, encoding: 'utf8', env: GIT_ENV });
+    assert.equal(isolated.status, 1, 'through GIT_ENV the hostile global file is not read');
+    // the helpers themselves: makeRepo and commitFile commit, and the hostile hook would refuse both
+    repo = realpathSync(makeRepo());
+    commitFile(repo, 'probe.txt', 'probe\n', 'probe commit');
+    const last = spawnSync('git', ['log', '-1', '--format=%s'], { cwd: repo, encoding: 'utf8', env: GIT_ENV });
+    assert.equal(last.stdout, 'probe commit\n', "the helpers' git processes never see the hostile global file");
+  } finally {
+    if (saved.nosystem === undefined) delete process.env.GIT_CONFIG_NOSYSTEM; else process.env.GIT_CONFIG_NOSYSTEM = saved.nosystem;
+    if (saved.global === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = saved.global;
+  }
+});
diff --git a/tests/helpers/tmprepo.mjs b/tests/helpers/tmprepo.mjs
index e8e3574..330ee90 100644
--- a/tests/helpers/tmprepo.mjs
+++ b/tests/helpers/tmprepo.mjs
@@ -1,22 +1,35 @@
-import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
+import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
 import { tmpdir } from 'node:os';
 import { join, dirname } from 'node:path';
 import { spawnSync } from 'node:child_process';
 
+// Every git process the helpers start runs with the system and the global git config switched off (the rule #85 gave its
+// octopus rehearsal, now the suite's): what a test is about must not depend on the developer's own pull.twohead,
+// merge.autostash, commit.gpgsign, core.hooksPath or init.defaultBranch — simulated on this suite, a global
+// pull.twohead=octopus turned three real-repository tests red. Tests that start git themselves pass this object as env
+// (tests/git-env.test.mjs guards it).
+export const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
+
 function run(cwd, ...args) {
-  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
+  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
   if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
   return r.stdout;
 }
 
 export function makeRepo() {
   const dir = mkdtempSync(join(tmpdir(), 'speccode-repo-'));
-  run(dir, 'init', '-b', 'master');
-  run(dir, 'config', 'user.email', 'test@local');
-  run(dir, 'config', 'user.name', 'test');
-  writeFileSync(join(dir, 'README.md'), '# test\n');
-  run(dir, 'add', '.');
-  run(dir, 'commit', '-m', 'init');
+  try {
+    run(dir, 'init', '-b', 'master');
+    run(dir, 'config', 'user.email', 'test@local');
+    run(dir, 'config', 'user.name', 'test');
+    writeFileSync(join(dir, 'README.md'), '# test\n');
+    run(dir, 'add', '.');
+    run(dir, 'commit', '-m', 'init');
+  } catch (err) {
+    // a repository that could not be built is not left behind
+    rmSync(dir, { recursive: true, force: true });
+    throw err;
+  }
   return dir;
 }
 
````

- [x] **Step 3: 运行确认通过**

Run: `node <workspace>/A-probe.mjs <worktree 根> suite-octopus && node <workspace>/A-probe.mjs <worktree 根> suite`
Expected: `[suite-octopus] exit 0 | tests 288, pass 288, fail 0` 与 `[suite] exit 0 | tests 288, pass 288, fail 0`(286 + 两条回归守卫)。

Run: `node <workspace>/A-probe.mjs <worktree 根> mutate run-no-env git-env-no-keys sh-no-env`
Expected(每条恰好一条失败):

| 变异 | 结果 | 失败消息 |
|---|---|---|
| `run-no-env`(`tmprepo.run` 去掉 `env`) | `tests 1, pass 0, fail 1` | `git commit -m init failed: refused by the hostile global config` |
| `git-env-no-keys`(`GIT_ENV` 去掉两个键) | `tests 1, pass 0, fail 1` | `GIT_ENV switches the system config off` / `undefined !== '1'` |
| `sh-no-env`(`sh()` 去掉 `env`) | `tests 71, pass 70, fail 1` | `sh() starts git with system and global config switched off` |

- [x] **Step 4: 全量**

Run: `cd <worktree 根> && { node --test ./tests/*.test.mjs; }`
Expected: 288 / 288。

- [x] **Step 5: 提交**

```bash
git -C <worktree 根> add tests/cli.test.mjs tests/conflict-markers.test.mjs tests/helpers/tmprepo.mjs tests/git-env.test.mjs && git -C <worktree 根> commit -m "test: every git process of the real-repository tests runs with the system and the global config switched off" -- tests/cli.test.mjs tests/conflict-markers.test.mjs tests/helpers/tmprepo.mjs tests/git-env.test.mjs
```

- [x] **Step 6: 核对提交**

Run: `cd <worktree 根> && { git show --stat --format='%h %s' HEAD && git status --short; }`
Expected: 四个文件都在这个提交里(含新建的 `tests/git-env.test.mjs`);`git status --short` 没有输出。

---

### Task 3: 四个小项

**Files:**
- Modify: `lib/verbs.mjs`、`lib/mcp.mjs`、`tests/verbs.test.mjs`、`tests/host-mapping.test.mjs`、`tests/cli.test.mjs`
- Create(不进 git): `<workspace>/A-task3.patch`

**Interfaces:**
- Consumes: Task 1 的钉子(Task 3 只往 #85 的演练用例追加第 13 组场景,不碰钉子块)。
- Produces: `lib/verbs.mjs` 模块内部的 `verbShown(verb)`(不导出);`runVerb` 的未知 verb 分支多一个 `typeof verb !== 'string'` 判定。一条新用例:`runVerb answers unknown verb for any verb that is not a string, whatever coercion would do with it`。

- [x] **Step 1: 写出补丁并施加**

把下面的补丁逐字写到 `<workspace>/A-task3.patch`,然后 `git -C <worktree 根> apply --check --whitespace=error-all <workspace>/A-task3.patch && git -C <worktree 根> apply --whitespace=error-all <workspace>/A-task3.patch`:

````diff
diff --git a/lib/mcp.mjs b/lib/mcp.mjs
index 814ed97..7cb35bc 100644
--- a/lib/mcp.mjs
+++ b/lib/mcp.mjs
@@ -6,8 +6,9 @@
 import { STDIN_MODE } from './verbs.mjs';
 import { CONTRACT_VERSION, MCP_PROTOCOL_VERSIONS } from './contract.mjs';
 
-// plugin-root resolves to the engine package root, which is not the host
-// plugin root once the engine ships through npm — misleading over MCP.
+// plugin-root resolves to the engine package root (anchored on this package's own files). Run from the plugin checkout
+// that is the host plugin root too; installed through npm — how the engine ships — it is the package's directory
+// instead: misleading over MCP, so the verb is not offered as a tool.
 export const EXCLUDED_VERBS = ['plugin-root'];
 
 const CWD = {
diff --git a/lib/verbs.mjs b/lib/verbs.mjs
index f462e89..b152f26 100644
--- a/lib/verbs.mjs
+++ b/lib/verbs.mjs
@@ -153,9 +153,23 @@ export const VERBS = {
   },
 };
 
+// The verb as the unknown-verb error names it. A verb that is not a string is no verb either, whatever coercion would do
+// with it: an array or an object whose toString names a real verb is not dispatched, and a Symbol or an object without a
+// toString does not throw. Objects and arrays take their JSON form (String() throws on an object whose toString is not
+// callable), every other type keeps the text String() gives it, and a value JSON cannot represent gets a fixed wording —
+// the same rule as callTool in lib/mcp.mjs.
+function verbShown(verb) {
+  if (typeof verb === 'string') return verb;
+  if (verb !== null && typeof verb === 'object') {
+    try { return JSON.stringify(verb) ?? String(verb); } catch { return '[unserializable verb]'; }
+  }
+  return String(verb);
+}
+
 export function runVerb(verb, flags = {}) {
-  // own keys only: a bare lookup resolves 'toString' and its siblings from Object.prototype
-  if (!Object.hasOwn(VERBS, verb)) return { ok: false, error: `unknown verb: ${verb}` };
+  // own keys only: a bare lookup resolves 'toString' and its siblings from Object.prototype; a verb that is not a string
+  // is unknown
+  if (typeof verb !== 'string' || !Object.hasOwn(VERBS, verb)) return { ok: false, error: `unknown verb: ${verbShown(verb)}` };
   const handler = VERBS[verb];
   if (STDIN_MODE[verb] === 'payload' && flags['json-stdin']
       && (flags.payload === null || typeof flags.payload !== 'object')) {
diff --git a/tests/cli.test.mjs b/tests/cli.test.mjs
index 05b8f5c..771690c 100644
--- a/tests/cli.test.mjs
+++ b/tests/cli.test.mjs
@@ -1826,6 +1826,18 @@ test('the sync pull of the PR-stage fix path: octopus refuses it without leaving
   assert.equal(text(c, PROBE).status, 0, 'a merge is open, not a rebase');
   assert.equal(raw(c, 'status', '--porcelain'), 'UU a.txt\n');
   status(c, 'merge', '--abort');
+  // 13. pull.rebase=true under octopus: the sync pull is refused; the rerun — its own --no-rebase beats the configured
+  //     rebase — stops on the merge conflict with MERGE_HEAD there, not inside a rebase
+  s = site(true); c = s.c; feat(c, 'feat 1', 'line 10'); status(c, 'config', 'pull.rebase', 'true');
+  r = text(c, PULL);
+  assert.equal(r.status, 2);
+  assert.equal(text(c, CONFIG).out, 'octopus\n');
+  r = text(c, RERUN);
+  assert.equal(r.status, 1, 'the rerun stops on the merge conflict');
+  assert.equal(text(c, PROBE).status, 0, 'a merge is open, not a rebase');
+  assert.ok(!existsSync(status(c, 'rev-parse', '--path-format=absolute', '--git-path', 'rebase-merge')), 'no rebase is in progress');
+  assert.equal(raw(c, 'status', '--porcelain'), 'UU a.txt\n');
+  status(c, 'merge', '--abort');
 });
 
 function landingRepo(t) {
diff --git a/tests/host-mapping.test.mjs b/tests/host-mapping.test.mjs
index 1c88b81..2f7862e 100644
--- a/tests/host-mapping.test.mjs
+++ b/tests/host-mapping.test.mjs
@@ -7,12 +7,22 @@ import { fileURLToPath } from 'node:url';
 const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'references', 'host-mapping');
 const HOSTS = ['codex', 'kimi-code', 'zcode', 'opencode', 'pi'];
 
+// the text of a `## ` section: from its heading up to the next `## ` heading
+const sectionOf = (md, heading) => {
+  const rest = md.slice(md.indexOf(heading));
+  const end = rest.indexOf('\n## ');
+  return end === -1 ? rest : rest.slice(0, end);
+};
+
 test('each host doc has an MCP registration section with the standard shape', () => {
   for (const h of HOSTS) {
     const md = readFileSync(join(dir, `${h}.md`), 'utf8');
     assert.ok(md.includes('## MCP 注册'), `${h}.md lacks the MCP section`);
+    // the tokens are looked for in the MCP section itself, not anywhere in the document: `cwd` also occurs in the install
+    // step's `--cwd .`, and mcpServers in zcode.md's manifest note
+    const mcp = sectionOf(md, '## MCP 注册');
     for (const tok of ['npx -y -p speccode speccode-mcp', 'speccode-mcp', 'cwd', '正交', 'mcpServers']) {
-      assert.ok(md.includes(tok), `${h}.md MCP section missing: ${tok}`);
+      assert.ok(mcp.includes(tok), `${h}.md MCP section missing: ${tok}`);
     }
     assert.ok(md.includes('## 安装') && md.includes('## 工具映射') && md.includes('## 宿主注意'), `${h}.md four-section shape`);
   }
diff --git a/tests/verbs.test.mjs b/tests/verbs.test.mjs
index a2762b5..686583f 100644
--- a/tests/verbs.test.mjs
+++ b/tests/verbs.test.mjs
@@ -35,6 +35,23 @@ test('runVerb rejects names inherited from Object.prototype as unknown verbs', (
   }
 });
 
+// A verb that is not a string is no verb either, whatever coercion would do with it (tools/call got the same rule in #80):
+// it answers unknown verb like a string that names no verb, and it is never dispatched — an array or an object whose
+// toString names a real verb included. Before the guard the two coercible shapes ran that verb, and a Symbol, an object
+// without a toString and an object whose toString throws escaped as exceptions
+test('runVerb answers unknown verb for any verb that is not a string, whatever coercion would do with it', () => {
+  const circular = {}; circular.self = circular;
+  for (const [verb, shown] of [
+    [42, '42'], [null, 'null'], [undefined, 'undefined'], [true, 'true'], [1n, '1'],
+    [Symbol('x'), 'Symbol(x)'],
+    [Object.create(null), '{}'], [{ toString() { throw new Error('x'); } }, '{}'],
+    [[1, 2], '[1,2]'], [{ toString: 1 }, '{"toString":1}'], [circular, '[unserializable verb]'],
+    // shapes that coerce to the name of a real verb: unknown verb all the same, that verb does not run
+    [['contract-version'], '["contract-version"]'], [{ toString() { return 'contract-version'; } }, '{}'],
+  ]) {
+    assert.deepEqual(runVerb(verb, {}), { ok: false, error: `unknown verb: ${shown}` }, `the verb ${shown}`);
+  }
+});
 test('runVerb guards payload verbs against a non-object payload', () => {
   for (const payload of ['str', null, 42]) {
     assert.deepEqual(
````

- [x] **Step 2: 运行确认通过**

Run: `node <workspace>/A-probe.mjs <worktree 根> mutate verbs-unguarded hostmap-cwd M1 M2 M3`
Expected(每条恰好一条失败):

| 变异 | 结果 | 失败消息 |
|---|---|---|
| `verbs-unguarded`(`runVerb` 去掉类型守卫) | `tests 22, pass 21, fail 1` | `runVerb answers unknown verb for any verb that is not a string, …` → `Cannot convert a Symbol value to a string` |
| `hostmap-cwd`(删掉 `codex.md` MCP 节里的 `cwd` 语义句) | `tests 5, pass 4, fail 1` | `codex.md MCP section missing: cwd` |
| `M1`、`M2`、`M3` | `tests 71, pass 70, fail 1` | 与 Task 1 相同的三条重建消息(Task 2 之后 `tests/cli.test.mjs` 是 71 条) |

- [x] **Step 3: 全量**

Run: `cd <worktree 根> && { node --test ./tests/*.test.mjs; }`
Expected: 289 / 289(288 + 1)。

- [x] **Step 4: 提交**

```bash
git -C <worktree 根> add lib/verbs.mjs lib/mcp.mjs tests/verbs.test.mjs tests/host-mapping.test.mjs tests/cli.test.mjs && git -C <worktree 根> commit -m "fix: runVerb answers unknown verb for any verb that is not a string; three small test corrections" -- lib/verbs.mjs lib/mcp.mjs tests/verbs.test.mjs tests/host-mapping.test.mjs tests/cli.test.mjs
```

---

### Task 4: AGENTS.md 与 CHANGELOG

**Files:**
- Modify: `AGENTS.md`(「测试约定」末尾新增一条)、`CHANGELOG.md`(顶部新开 `[Unreleased]` 段)
- Create(不进 git): `<workspace>/A-task4.patch`

**Interfaces:**
- Consumes: Task 1–3 的全部(CHANGELOG 条目描述它们)。
- Produces: 无后续任务依赖。

- [x] **Step 1: 写出补丁并施加**

把下面的补丁逐字写到 `<workspace>/A-task4.patch`,然后 `git -C <worktree 根> apply --check --whitespace=error-all <workspace>/A-task4.patch && git -C <worktree 根> apply --whitespace=error-all <workspace>/A-task4.patch`:

````diff
diff --git a/AGENTS.md b/AGENTS.md
index 5c77a1f..217d43c 100644
--- a/AGENTS.md
+++ b/AGENTS.md
@@ -93,6 +93,7 @@ speccode 编排的分支拓扑是**双层**:feature 分支(每个需求一个,`c
 - PR/等待类逻辑(`prtool`)与 hook 执行(`hooks`)通过**依赖注入**(`prtool` 注入 `run`,`hooks` 注入 `spawn`)做单测,不依赖真实 `gh`/`glab`、真实 hook 进程或真实等待。
 - CLI verb 在 `tests/cli.test.mjs` 用 `spawnSync('node', [BIN, ...])` 端到端测(写 verb 用 `input` 传 stdin),`BIN` 已用 `import.meta.url` 定位,与 cwd 无关。
 - 测试中比对 git 解析出的路径时,先用 `realpathSync` 归一:macOS 上 `git rev-parse --show-toplevel` 会把 `/var` 解析为 `/private/var`,而 `os.tmpdir()` 不解析符号链接,两边直接相等断言必挂。
+- 测试里起的每个 git 进程都关掉系统级与全局配置:`tests/helpers/tmprepo.mjs` 导出的 `GIT_ENV`(`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=/dev/null`),`makeRepo()` / `commitFile()` 已带上;测试自己起 git 时把它作为 `env` 传入(`sh()` 这类封装同理)。用例断言什么不能取决于开发机自己的 `pull.twohead`、`merge.autostash`、`commit.gpgsign` 等配置——实测全局 `pull.twohead=octopus` 时有三条真实仓库用例变红;`tests/git-env.test.mjs` 钉住这一点。
 
 <!-- codemap:start -->
 ## Codemap MCP
diff --git a/CHANGELOG.md b/CHANGELOG.md
index 244893a..4e2c87d 100644
--- a/CHANGELOG.md
+++ b/CHANGELOG.md
@@ -1,3 +1,9 @@
+## [Unreleased]
+
+> EN: guard hardening — the whole "PR-stage fix" section of `finishing-feature` is now rebuilt from its pins sentence by sentence (whole-sentence pins let a contrary sentence appended to a step, a paragraph added after the last step, or a sentence moved verbatim to another step through); the real-repository tests start every git process with the system and the global git config switched off, so a developer's own `pull.twohead=octopus` no longer turns three of them red, and two guards keep that isolation in place; `runVerb` answers `unknown verb` for any verb that is not a string instead of throwing or dispatching a value that coerces to a real verb name; plus three small corrections (a stale comment, an assertion message that overclaimed, a rehearsal scenario for `--no-rebase` under `pull.rebase=true`); no contract bump (still 4), no BREAKING change.
+
+- Changed: 守卫加固——`tests/cli.test.mjs` 里 `finishing-feature`「PR 阶段的修正」一节原来只有第 2 步由钉子逐字重建,其余各步与「界限」段只钉整句存在:实测往第 4 步行尾追加一句相反规则、在第 7 步之后另起一段、把第 3 步的句子原样挪到别处,三个变异对全量存活。现在整节按块(引言、界限的三条与其余、七个步骤)由钉子重建相等,钉子只搬不抄并补齐四处片段缺口;同样的三个变异都被杀死。真实仓库用例不再读开发机的 git 配置:`tests/helpers/tmprepo.mjs` 导出 `GIT_ENV`(关掉系统级与全局配置),`makeRepo()` / `commitFile()`、`tests/cli.test.mjs` 的 `sh()` 与三条在真实仓库里跑的用例(归档清单的提交步骤、测试分支循环、冲突标记守卫)都带上它——此前全局配置 `pull.twohead=octopus` 时这三条会变红(此前记录的键名 `merge.strategy` 是误记,git 不读它)。新增 `tests/git-env.test.mjs` 两条守卫钉住隔离;`makeRepo()` 失败时不再留下建到一半的目录,测试分支循环与落地系列的用例改用 `t.after` 清理(断言失败时不再泄漏临时仓库)。`runVerb` 对非字符串的 verb 一律按未知 verb 返回 `{ok:false, error}`(文案与 MCP 侧 `callTool` 同一口径),不再抛错,也不再把能强转成合法名字的数组或对象分派出去;规格 `mcp-frontend`「双前端共享 verb 表」补一个 scenario。另有三处小修正:`lib/mcp.mjs` 一处写成将来时的注释改为现状;`tests/host-mapping.test.mjs` 的断言改为真的只看「MCP 注册」一节(信息如实);#85 的 octopus 演练补第 13 组场景(`--no-rebase` 压过已配置的 `pull.rebase=true`)。
+
 ## [0.9.2] - 2026-12-04
 
 > EN: the refused sync pull gets a next step — when `git pull --no-rebase --no-autostash origin <default-branch>` exits non-zero with no `MERGE_HEAD` (a user with `pull.twohead=octopus` hits this whenever trunk and the feature branch touched the same file), the PR-stage fix path of `finishing-feature` no longer reads it as synced: it probes `pull.twohead`, reruns once with the named strategy (`git -c pull.twohead=recursive pull …`, the user's config untouched) under octopus, and otherwise reports the pull's output and `git status --porcelain` and stops; the main spec carries the same clause and scenario; no contract bump (still 4), no BREAKING change.
````

- [x] **Step 2: 核对**

Run: `cd <worktree 根> && { head -1 CHANGELOG.md && grep -n '^\[Unreleased\]:' CHANGELOG.md && git diff --stat; }`
Expected: 第一行是 `## [Unreleased]`;文末的引用是 `[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.2...HEAD`;`git diff --stat` 是 `AGENTS.md | 1 +`、`CHANGELOG.md | 6 +`。

- [x] **Step 3: 全量,两种环境**

Run: `node <workspace>/A-probe.mjs <worktree 根> suite && node <workspace>/A-probe.mjs <worktree 根> suite-octopus`
Expected: 两次都是 `tests 289, pass 289, fail 0`——全局 `pull.twohead=octopus` 下不再有用例变红。

- [x] **Step 4: 提交**

```bash
git -C <worktree 根> add AGENTS.md CHANGELOG.md && git -C <worktree 根> commit -m "docs(speccode): record the git-config isolation in AGENTS.md and the CHANGELOG" -- AGENTS.md CHANGELOG.md
```
