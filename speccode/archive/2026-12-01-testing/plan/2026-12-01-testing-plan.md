# testing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增 `/speccode:testing`——在子变更落地之前,把在飞的子变更以 `merge --no-ff` 真实合并进基于 trunk、可丢弃、可随时重建的测试分支 `test/<default-branch>`(检出在 `<worktree_dir>/test/` 的专用 worktree),按清单记录的测试来源(本地运行 / 推送后 CI / 人工测试)做集成测试;测试来源与命令问一次记进清单「约定」段;合入后清单行翻成 `testing`;冲突即 `merge --abort` 停止。

**Architecture:** 新 skill 一个(纯 prose + 纯 git,不写 state、不写记忆);引擎只动两处——对账的孤儿规则排除 `<worktree_dir>/test/`(否则每个入口的对账都把测试 worktree 报成孤儿),hooks 事件枚举 14 → 16(`onTestMerged`、`onTested`)。清单模板的「约定」段加两条占位(测试来源 / 测试命令),由 testing 首次运行时填写;补上仓库里原本不存在的测试命令探测表(`finishing-worktree` 写的「既有探测表」改为指向它)。验证 = 文本守卫(按处计数 + 整行钉)+ 真实临时仓库演练(真实合并保留原始提交 → 追加提交后再合并不冲突 → 对照两次 squash 冲突 → 冲突子变更 `merge --abort` 后测试分支不变 → 落地后再合 feature 不冲突 → 重建后重合 → 对账不报测试 worktree → 清理)。

**Tech Stack:** Node ≥ 24 内置模块(`node:test` / `node:assert`),真实 git 临时仓库(`tests/helpers/tmprepo.mjs`),引擎经 CLI。

## Global Constraints

- **引擎只动两处**:`lib/reconcile.mjs`(孤儿规则 ② 的路径排除)与 `lib/hooks.mjs`(事件枚举 +2、一处注释);`bin/`、其余 `lib/*.mjs` MUST NOT 有 diff;`CONTRACT_VERSION` 保持 2;不新增 verb。testing 命令本身不写 state、不写记忆。
- **lite 锚点段逐字不动**:新 skill 的「引擎可用性」锚点段(10 行,以 `> **引擎可用性(lite 探测)**` 开头,位于第 6–15 行)MUST 与其余 skill 逐字节一致(`tests/lite.test.mjs` 钉死)。frontmatter 的 `---` 之后空一行再接锚点,锚点之后空一行再接正文。本计划用 `@@ANCHOR@@` 指代这 10 行——落盘时从 `skills/proposing/SKILL.md` 第 6–15 行原样复制, MUST NOT 手打。
- **锚点段 MUST 保留**:testing 含带 `speccode ` 前缀的引擎调用(`read-config` / `reconcile` / `resolve-worktree-dir` / `default-branch` / `run-hook`),所以必须带锚点段。
- **frontmatter 键集恰为 `{name, description}`**;`name` 等于目录名 `testing`;`description` 不超过 1024 字符;第 1 行 `---`、第 2 行 `name: testing`、第 3 行以 `description: ` 开头。
- **skills 与 references MUST NOT 出现**:宿主专用的提问工具名(如 AskUserQuestion)、`CLAUDE_PLUGIN_ROOT`、`general-purpose`、`subagent_type`、`TodoWrite`、`speccode.mjs <verb>` 形态、`config.trunk`、`code_intel_tools`、`知识库工具咨询`、`/全程用?中文/`。
- **测试分支的形状固定**:分支 `test/<default-branch>`(不带编号、不登记 state、靠路径识别),worktree `<worktree_dir>/test/`(`worktree_dir` 相对时是 `<主仓根>/<worktree_dir>/test/`,绝对时是 `<worktree_dir>/test/`);合入命令固定 `git -C <测试 worktree> merge --no-ff --no-edit <分支>`;正文 MUST NOT 出现任何针对测试分支的 `--squash` 命令(禁止句里的 `merge --squash` 字样可以)。
- **路径锚定**:所有 `git worktree` 操作 `git -C <主仓根> …`;清单回写 `git -C <写回位置> …` 且 MUST 带路径限定;`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;绝不在子变更 worktree 内改清单。
- **shell 的 cwd MUST NOT 切进测试 worktree**:本地测试命令写成子 shell `(cd <测试 worktree> && <测试命令>)`;正文 MUST NOT 出现裸的 `` `cd <测试 worktree>…` ``。
- **hooks 事件枚举 16 个**:原 14 个 + `onTestMerged`(合入完成)+ `onTested`(每个测试来源出结果);`lib/hooks.mjs`、`tests/hooks.test.mjs`、`skills/init/SKILL.md`(事件清单)三处一致。
- **清单模板仍是五段**:`概要` / `约定` / `子变更状态表` / `留给 proposing 的细节` / `变更记录`(既有守卫钉死);测试来源与测试命令两条占位放在「约定」段内,不新开二级段落。
- **路由文案不自动衔接**:`subagent-driven-development`(两处)与 `executing-plans`(一处)在 archiving 与 finishing-worktree 之间插入可选的 `/speccode:testing`,三处都写明 MUST NOT 自动衔接执行。
- 全量测试命令:`node --test ./tests/*.test.mjs`(MUST 用 glob 形式)。基线 318;本计划完成后 324(`tests/cli.test.mjs` 从 101 增到 106,`tests/reconcile.test.mjs` 从 9 增到 10,`tests/hooks.test.mjs` 数量不变)。
- 文案规则:skill 正文用中文叙述 + MUST / MUST NOT / SHALL,与现有 skill 一致;错误消息、分支名、路径、verb 名保持原文。
- **测试里的临时仓库路径取真实路径**(`realpathSync(makeRepo())`);所有 worktree 都用 `git -C <仓库根> worktree add …` 创建(相对路径按当前目录解析)。

---

### Task 1: 失败测试先行

**Files:**
- Modify: `tests/reconcile.test.mjs`(文件末尾追加 1 个用例)
- Modify: `tests/hooks.test.mjs`(改第 1 个用例:14 → 16)
- Test: `tests/cli.test.mjs`(文件末尾追加 5 个用例:4 个文本守卫 + 1 个真实仓库演练)

**Interfaces:**
- Consumes: 无(本任务只写测试)。
- Produces: `tests/cli.test.mjs` 里的 `testingSkill()`(读 `skills/testing/SKILL.md`)与 `testingRepo()`(真实临时仓库:trunk 主检出 + 编号 feature worktree + 两个各有一个提交的子变更 worktree,全部在缺省 `worktree_dir` 下,父实体与子分支 state 已登记)——Task 3、Task 4 的守卫靠它们转绿。

- [x] **Step 1: 写失败测试**

(a) `tests/reconcile.test.mjs`:在文件末尾追加(空一行后):

````js
test('v3 reconcile: the test worktree under worktreeDir/test is not an orphan, a stray sibling still is', () => {
  // `testing` creates <worktree_dir>/test/ on purpose and never registers it in
  // state; it is recognised by path (the branch name plays no part)
  const repo = realpathSync(makeRepo());
  const sc = join(repo, '.speccode');
  const wtdir = join(repo, 'wts');
  mkdirSync(wtdir, { recursive: true });
  addWorktree(repo, join(wtdir, 'test'), 'feature/looks-registered');   // the path decides, not the branch name
  addWorktree(repo, join(wtdir, 'elsewhere'), 'test/master');            // the branch name does not decide
  addWorktree(repo, join(wtdir, 'test-x'), 'feature/prefix-sibling');    // a prefix sibling is not "under test/"
  addWorktree(repo, join(wtdir, 'stray'), 'feature/stray');
  addWorktree(repo, join(wtdir, 'test', 'nested'), 'feature/nested');      // "之下": a worktree nested under test/ is excluded too
  const res = reconcile(sc, { cwd: repo, worktreeDir: wtdir });
  assert.deepEqual(res.orphans.map((p) => p.slice(wtdir.length + 1)).sort(), ['elsewhere', 'stray', 'test-x'],
    'only the worktrees outside <worktree_dir>/test/ are orphans');
  rmSync(repo, { recursive: true, force: true });
});
````

(b) `tests/hooks.test.mjs`:把第 1 个用例整块替换。旧块:

````js
test('HOOK_EVENTS has exactly the 14 fixed events', () => {
  assert.equal(HOOK_EVENTS.length, 14);
  assert.ok(HOOK_EVENTS.includes('onTaskCompleted'));
  assert.ok(HOOK_EVENTS.includes('onSynced'));
  assert.ok(HOOK_EVENTS.includes('onArchived'));
});
````

新块:

````js
test('HOOK_EVENTS has exactly the 16 fixed events', () => {
  assert.deepEqual([...HOOK_EVENTS].sort(), [
    'onExplored', 'onFeatureCreated', 'onWorktreeCreated', 'onProposed', 'onBrainstormed', 'onPlanned', 'onTaskCompleted',
    'onCodeReviewRequested', 'onCodeReviewCompleted', 'onWorktreeFinished', 'onFeatureFinished', 'onPrOpened', 'onSynced', 'onArchived',
    // testing: one notification when the real merges are done, one per test-source result
    'onTestMerged', 'onTested',
  ].sort());
});
````

(c) `tests/cli.test.mjs`:在文件末尾追加(空一行后):

````js
// ---- testing: the test-branch loop (prose guards + a rehearsal in a real repo) ----

function testingSkill() {
  return readFileSync(join(__dirname, '..', 'skills', 'testing', 'SKILL.md'), 'utf8');
}

// the git and engine behaviour the testing command prescribes, modelled on a real repo:
// main checkout on trunk + a numbered feature worktree (checklist + parent state) + two
// sub-change worktrees with one commit each; everything lives under the default worktree_dir
function testingRepo() {
  const repo = realpathSync(makeRepo());
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const wtDir = join(repo, '.speccode', 'worktrees');
  const feature = 'feature/a1b2c3d4-checkout-flow';
  const slug = 'a1b2c3d4-checkout-flow';
  const cart = 'worktree/a1b2c3d4-cart';
  const pay = 'worktree/a1b2c3d4-pay';
  sh(repo, 'worktree', 'add', join(wtDir, feature), '-b', feature, trunk);
  const featureWt = join(wtDir, feature);
  mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
  writeFileSync(join(featureWt, 'speccode', 'features', slug, 'feature.md'), [
    `# feature/${slug} — 清单文档`, '', '## 概要', '', '## 约定', '',
    '- **测试来源**:(待填写——首次 `/speccode:testing` 时询问)',
    '- **测试命令**:(待填写——首次 `/speccode:testing` 时确认)', '',
    '## 子变更状态表', '', '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|',
    `| a1b2c3d4-cart | ${cart} | — | in_progress | 购物车 |`,
    `| a1b2c3d4-pay | ${pay} | cart | in_progress | 支付 |`, '',
  ].join('\n'));
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): feature ${slug} - checklist`);
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', feature, '--json-stdin', JSON.stringify({
    branch: feature, type: 'feature', kind: 'integration', children: [], status: 'in_progress',
    created_at: '2026-12-01T03:00:00.000Z', initial_branch: trunk,
  })).code, 0);
  const subs = {};
  for (const [branch, file, content] of [[cart, 'a.txt', 'l1\nl2\nl3\n'], [pay, 'b.txt', 'b\n']]) {
    sh(repo, 'worktree', 'add', join(wtDir, branch), '-b', branch, feature);
    const w = join(wtDir, branch);
    writeFileSync(join(w, file), content);
    sh(w, 'add', file);
    sh(w, 'commit', '-m', `add ${file}`);
    assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', branch, '--json-stdin', JSON.stringify({
      branch, type: 'worktree', worktree: w, merge_target: feature, status: 'in_progress',
      created_at: '2026-12-01T03:00:00.000Z', initial_branch: feature,
    })).code, 0);
    subs[branch] = w;
  }
  return { repo, trunk, wtDir, feature, slug, cart, pay, cartWt: subs[cart], payWt: subs[pay], featureWt };
}

test('testing real-merges in-flight sub-changes into a disposable test branch based on trunk and never squashes', () => {
  const md = testingSkill();
  for (const kept of [
    '`git -C <测试 worktree> merge --no-ff --no-edit <分支>`',
    'MUST NOT 对测试分支 `merge --squash`',
    '`git -C <测试 worktree> merge --abort`',
    '先经 `/speccode:finishing-worktree` 落地其中一个子变更',
    "git -C <主仓根> log <feature 分支> --grep='^Speccode-Sub: <分支>$' --format=%h",
    '`<测试分支>` = `test/<default-branch>`',
    '`worktree_dir` 相对时是 `<主仓根>/<worktree_dir>/test/`,绝对时是 `<worktree_dir>/test/`',
    'git -C <主仓根> worktree add <测试 worktree> -b <测试分支> <trunk tip>',
    'git -C <主仓根> worktree add <测试 worktree> <测试分支>',
    'git -C <测试 worktree> reset --hard <trunk tip>',
    'git -C <测试 worktree> clean -fd',
    '不带编号、不登记 state',
    '状态 ∉ {`done`, `cancelled`}',
    'MUST NOT 用 `--fixed-strings`',
    // spec-level sentences pinned whole (Task 1 review): conflict policy, rebuild prompt, cleanup steps
    'MUST NOT 在测试分支上解决冲突并提交',
    '报告冲突的子变更与文件并停止',
    '`git -C <测试 worktree> status --porcelain` 非空 → 提示这些改动将被丢弃',
    '`git -C <主仓根> branch -D <测试分支>`',
    '询问是否删远端分支(用户同意才 `git -C <主仓根> push origin --delete <测试分支>`)',
    // the test worktree: reuse, first creation on trunk's tip (fetch + fallback), never a second one
    '里有路径等于 `<测试 worktree>` 的条目 → 复用;否则:目录已残留在工作区 → 报错并提示手工处理(MUST NOT 自动删除);`<测试分支>` 已存在 → `git -C <主仓根> worktree add <测试 worktree> <测试分支>`;不存在 → 先 `git -C <主仓根> fetch origin <default-branch>`(无远端或失败 → 说明并改用本地 `<default-branch>`),`<trunk tip>` = `origin/<default-branch>`(或本地 `<default-branch>`),再 `git -C <主仓根> worktree add <测试 worktree> -b <测试分支> <trunk tip>`。',
    // the conflict report lists the files, then aborts; the suggestion ends with re-running
    '先记下冲突文件(`git -C <测试 worktree> diff --name-only --diff-filter=U`),再 `git -C <测试 worktree> merge --abort`',
    '再重跑本命令',
    // uncommitted changes in a sub-change worktree are announced, not blocking; --clean ends with prune
    '提示「其未提交改动未包含在测试里」,不阻断',
    '`git -C <主仓根> worktree prune`。',   // the cleanup sentence's tail (the prune-before-reuse clause names the same command)
    // Task 3 review: the feature branch is merged first; a refused merge is not a conflict; rebuild after the
    // test worktree exists; prune + realpath before reuse; a sub-change without merge_target
    '测试分支 = trunk + `<feature 分支>`(全部已落地子变更)+ 所选在飞子变更',
    '先合入 feature 分支:`git -C <测试 worktree> merge --no-ff --no-edit <feature 分支>`(「Already up to date」即已包含,继续)。',
    '(重跑会先合入 feature 分支,刚落地的内容随之进入测试分支;',
    '退出非零但 `git -C <测试 worktree> diff --name-only --diff-filter=U` 为空(不是冲突——通常是测试 worktree 里的未提交改动挡住了合并)→ 报告并建议改选第 3 项(重建会丢弃它们),MUST NOT `merge --abort`;',
    '本节 MUST 在「测试 worktree」与「合入对象」两节之后执行(菜单第 3 项的「先重建」指先于「合入」,不是先于测试 worktree 的创建/复用)',
    'MUST NOT 对不存在的目录执行 `git -C <测试 worktree>`',
    '先 `git -C <主仓根> worktree prune`(目录被手工删掉的条目会残留为 prunable,不该复用)',
    '(该条目没有 `merge_target` = 直接以 trunk 为目标的子变更 → 报错「该子变更没有 feature,不适用本命令」并退出)',
    '询问是否只测 `<feature 分支>` 现状(发 PR 前的集成测试)',
    // Task 3 re-review: the feature-branch merge step has its own conflict handling (rebuild, not "land a sub-change")
    '报告「`<feature 分支>` 合入测试分支冲突」与文件并停止,建议改选第 3 项',
    '这一步 MUST NOT 给出落地子变更的建议(它解决不了,在飞为空时也无从落地)',
    '重建后仍冲突 → 先把 `<default-branch>` 合进 `<feature 分支>` 或 rebase 再重跑',
  ]) assert.ok(md.includes(kept), `testing must say: ${kept}`);
  // both conflict sites abort: the feature-branch merge step and the sub-change step (a presence-only pin would
  // let one of them regress)
  assert.equal(countIn(md, '`git -C <测试 worktree> merge --abort`'), 2, 'both conflict sites abort with merge --abort');
  // …and each records its conflict files first (a presence-only pin is satisfied by the other site)
  assert.equal(countIn(md, '先记下冲突文件(`git -C <测试 worktree> diff --name-only --diff-filter=U`),再 `git -C <测试 worktree> merge --abort`'), 2, 'both conflict sites record their files before the abort');
  // no squash command against the test branch, whatever the flag order
  const againstTest = (md.match(/`git -C <测试 worktree>[^`\n]*`/g) || []).join('\n');
  assert.ok(!againstTest.includes('--squash'), 'no `git -C <测试 worktree> … --squash` command');
  // the only --squash in the skill is the prohibition itself (a subshell form would evade the scan above)
  assert.equal(countIn(md, '--squash'), 1, 'the only --squash mention is the prohibition');
  // per-site, like the finishing-worktree guard: every --grep is one inline code span and the anchored form
  const grepSites = [...md.matchAll(/`([^`\n]*--grep[^`\n]*)`/g)].map((m) => m[1]);
  assert.equal(grepSites.length, countIn(md, '--grep'), 'every --grep sits inside one inline code span');
  for (const site of grepSites) {
    assert.ok(!site.includes('--fixed-strings'), `no detection site uses --fixed-strings, got: ${site}`);
    for (const arg of site.match(/--grep='[^']*'/g) || []) {
      assert.ok(/^--grep='\^Speccode-Sub: [^`'$]+\$'$/.test(arg), `every detection site is the anchored form, got: ${arg}`);
    }
  }
  // final review: polarity, the confirm/decline mapping of the empty-set question, and the cross-reference
  // of the feature-step rule (each survived every earlier pin)
  for (const kept of [
    '用户确认 → 「合入」只合入 `<feature 分支>`,再按「测试约定」执行;否则退出。',
    '清单「子变更状态表」里同时满足的行',
    "--grep='^Speccode-Sub: <分支>$' --format=%h` 为空——",
    '没有未合并文件 → 同下(改选第 3 项);',
    '`orphans` 非空 → 告知用户,不阻断', '`conflicts` 非空 → 报告并退出',
    '当前检出的分支在返回的 `features` 里的条目 `kind:"integration"` → `<feature 分支>` = 当前分支',
    '列出候选(`kind:"integration"` 的条目)让用户选',
  ]) assert.ok(md.includes(kept), `testing must say: ${kept}`);
  // order of individually pinned steps (includes-pins are order-blind): the discard prompt precedes the
  // reset it warns about; cleanup runs remove → branch -D → ask remote → prune
  const section = (heading) => md.slice(md.indexOf(heading)).split('\n## ')[0];
  const rebuild = section('## 重建');
  const prompt = rebuild.indexOf('`git -C <测试 worktree> status --porcelain` 非空 → 提示这些改动将被丢弃');
  assert.ok(prompt !== -1 && prompt < rebuild.indexOf('`git -C <测试 worktree> reset --hard <trunk tip>`'), 'the discard prompt precedes reset --hard');
  const clean = section('## 清理');
  const order = ['worktree remove --force <测试 worktree>', 'branch -D <测试分支>', '询问是否删远端分支', 'worktree prune'].map((x) => clean.indexOf(x));
  assert.ok(order.every((i) => i !== -1) && order.every((v, k) => k === 0 || v > order[k - 1]), 'cleanup runs remove → branch -D → ask remote → prune in that order');
  // the write-back checks for dirt before it edits the checklist
  const writeBack = section('## 状态回写');
  const dirt = writeBack.indexOf('status --porcelain -- speccode/features/<父 slug>` 非空');
  assert.ok(dirt !== -1 && dirt < writeBack.indexOf('行翻成 `testing`'), 'the dirty check precedes the checklist edit');
  // every worktree add/remove is anchored at the main repo root (three adds: the feature-rebuild
  // hint in 前置 5 and the two test-worktree forms)
  assert.equal(countIn(md, 'git -C <主仓根> worktree add'), 3, 'the rebuild hint and both test-worktree additions are anchored');
  assert.equal(countIn(md, 'git -C <主仓根> worktree remove'), 1, 'the worktree removal is anchored');
  assert.ok(!md.includes('`git worktree add') && !md.includes('`git worktree remove'), 'no un-anchored worktree add/remove');
});

test('testing asks the test sources once, records them in the checklist, flips rows to testing, and never polls CI', () => {
  const md = testingSkill();
  for (const kept of [
    '「待填写」', '--ask', '本地运行 / 推送后 CI / 人工测试',
    // the detection table, row by row (marker → command, in order)
    // the detection table, row by row IN ORDER (first match wins: `npm test` must precede the node --test row)
    '| `package.json` 且 `scripts.test` 存在 | `npm test` |\n| `package.json` 且存在 `tests/*.test.mjs` | `node --test ./tests/*.test.mjs` |\n| `Cargo.toml` | `cargo test` |\n| `go.mod` | `go test ./...` |\n| `pyproject.toml` / `pytest.ini` / `setup.cfg` | `pytest` |\n| `pom.xml` | `mvn test` |\n| `build.gradle` / `build.gradle.kts` | `./gradlew test` |',
    'docs(speccode): checklist <父 slug> - test conventions',
    'docs(speccode): checklist <父 slug> - testing <子 slug 列表>',
    '翻成 `testing`',
    '-- speccode/features/<父 slug>/feature.md',
    '(本轮重建过 → 加 `--force-with-lease`)', '不轮询', 'MUST NOT 推送测试分支',
    'speccode run-hook --cwd . --event onTestMerged', 'speccode run-hook --cwd . --event onTested',
    '"source":"local","result":"pass"',
    'MUST NOT 写进清单', 'MUST NOT 被其他命令自动衔接执行',
    '绝不在子变更 worktree 内改清单',
    // both sentences that keep test results out of the checklist, pinned whole (a twin sentence must
    // not satisfy the pin for a flipped one)
    '结果只报告,MUST NOT 写进清单。', '测试结果 MUST NOT 写进清单;',
    // spec-level sentences pinned whole (Task 1 review)
    '展示失败摘要(输出的最后若干行),`result:"fail"`,停止',
    '请用户在 `<测试 worktree>` 里测试并回报结果',
    '打印查看方式(`gh run list --branch <测试分支>` / GitLab 流水线页),请用户回报结果',
    '"worktree_branches":["<分支1>","<分支2>"],"test_branch":"<测试分支>"',
    '"test_branch":"<测试分支>","source":"local","result":"pass"',
    '引导对每个子变更执行 `/speccode:finishing-worktree`',
    '回写失败 MUST NOT 回滚合并',
    // the remaining load-bearing clauses: sources, ordering, write-back discipline, defaults
    ';都不选 → 「只合并不测试」(第 2 项下直接结束)',
    'git -C <主仓根> fetch origin <default-branch>`(同上降级)取 `<trunk tip>`',
    '`source` ∈ `local` / `ci` / `manual`',
    'git -C <主仓根> push -u origin <测试分支>',
    '对每个所选子变更,按清单行顺序:',
    '分支列不是 `—` 且分支存在(`git -C <主仓根> rev-parse --verify --quiet <分支>` 成功)',
    '`git -C <测试 worktree> clean -fd`(默认否)',
    '(已是 `testing` 的不动;',
    '全部合入后触发 onTestMerged 钩子(失败仅警告,不阻断)',
    '向用户呈现,默认第 1 项:',
    '在 `<写回位置>` 里把每个被合入子变更的行翻成 `testing`',
    '回写前 `git -C <写回位置> status --porcelain -- speccode/features/<父 slug>` 非空 → 报告并请用户先处理',
    '该提交 MUST NOT 写进清单的变更记录',
    '有条目但不是父实体(在子变更 worktree 里)→ `<feature 分支>` = 该条目的 `merge_target`',
    '按清单行顺序列出,默认全部;用户可指定子集。',
    'MUST NOT 把它当事实来源',
    // the three menu items, whole
    '1. **合入并测试**:按「合入对象」合入所选子变更,再按「测试约定」执行测试来源。',
    '2. **只重跑测试**:不合并;测试 worktree 不存在 → 报错并提示改选第 1 或第 3 项。',
    '3. **重建后合入并测试**:先按「重建」把测试分支重置到 trunk 最新,再同第 1 项。',
    // the conventions: asked once (first run or --ask), multi-select, confirmed command, first match wins, ask when nothing matches
    '清单「约定」段的「测试来源」与「测试命令」,任一条的值含「待填写」,或带 `--ask` → 询问,否则直接使用:',
    '- **测试来源**:多选,至少一项——本地运行 / 推送后 CI / 人工测试;都不选 → 「只合并不测试」(第 2 项下直接结束)。',
    '- **测试命令**:在 `<测试 worktree>` 根按标记文件探测(先命中先用),请用户确认或改写;均无匹配 → 询问用户:',
    '询问后把两条写回 `<写回位置>` 的清单(同一回写纪律;提交 `docs(speccode): checklist <父 slug> - test conventions`)',
    // write-back: anchored, path-limited
    'git -C <写回位置> commit -m "docs(speccode): checklist <父 slug> - testing <子 slug 列表>" -- speccode/features/<父 slug>/feature.md',
    // results: the pass report, per-source onTested, the enumerations
    '全部通过 → 报告「测试通过」并列出被合入的子变更,引导对每个子变更执行 `/speccode:finishing-worktree`。',
    '按记录的来源逐项执行;每项出结果时触发 onTested 钩子(失败仅警告,不阻断),`source` ∈ `local` / `ci` / `manual`,`result` ∈ `pass` / `fail`:',
    // Task 3 review: absent convention lines, none-selected sources, no-op write-back, CI retry, fixed order, option 2
    '(两条缺失不报错,留给「测试约定」处理)',
    '「测试来源」与「测试命令」两条在「约定」段里缺失(模板加占位之前建立的清单,如旧式 feature)→ 视同占位,走下面的询问,写回时在「约定」段末尾补上这两条。',
    '来源一个都不选时不询问测试命令、不写回清单(占位保留,下次仍询问)。',
    '本轮没有行被翻转(被合入的行都已是 `testing`)→ 跳过本节余下步骤。',
    '有行被翻转才提交(无变化的路径限定提交会以 nothing to commit 退出非零,那不是回写失败)',
    '普通推送被拒(non-fast-forward——远端还是此前某轮重建前的历史)→ 加 `--force-with-lease` 重推一次',
    '执行顺序固定为下面三条的顺序(本地运行 → 推送后 CI → 人工测试)',
    '第 2 项没有本轮合入:「被合入的子变更」取测试分支上已包含的子变更分支——清单「子变更状态表」分支列里的分支中,`git -C <测试 worktree> branch --merged <测试分支>` 列出的那些(该列表还含 `<测试分支>` 自身与 `<default-branch>`、`<feature 分支>` 等恰好是祖先的无关分支,一律不算),并说明它们在本轮未重新合入;有新提交的子变更分支不在列表里,那些提交不在被测内容里。',
    // final review minors: the remaining prose clauses
    '比较路径前对 `<测试 worktree>` 取 realpath', '写回失败 → 报告并继续(本次按用户的回答执行)', '推送失败 → 报告,`result:"fail"`,停止',
    '(只读,从 feature 分支上读)', '`<父 slug>` = `<feature 分支>` 的 slug 段', '`--ask`:与任一项组合,进入「测试约定」时重新询问。',
    '任一项失败或用户中止 → 报告「测试未通过」并停止(清单行保持 `testing`;', '(检查先于改文件)', '复用的测试分支里还留着先合入的那个子变更的原始提交,不重建会在合入 feature 分支这一步再次冲突', '落地后改选第 3 项(重建)再重跑本命令',
    '只合入了 `<feature 分支>` 的路径(在飞为空)没有子变更可列:通过 → 引导 `/speccode:finishing-feature`;未通过 → 引导经 `/speccode:creating-worktree` 开修复子变更(feature 分支不做实现)。',
    '两条与清单里已有的完全相同 → 不提交,直接继续',
  ]) assert.ok(md.includes(kept), `testing must say: ${kept}`);
  // both hook lines are real JSON with exactly the fields the spec requires (command + the event context)
  const hookLines = md.split('\n').filter((l) => /speccode run-hook --cwd \. --event on(TestMerged|Tested)/.test(l));
  assert.equal(hookLines.length, 2, 'exactly two hook invocations');
  const payloads = hookLines.map((l) => JSON.parse(l.match(/^echo '(.*)' \| speccode run-hook/)[1]));
  assert.deepEqual(payloads.map((p) => Object.keys(p)), [
    ['command', 'feature_branch', 'worktree_branches', 'test_branch'],
    ['command', 'feature_branch', 'test_branch', 'source', 'result'],
  ], 'onTestMerged carries command/feature_branch/worktree_branches/test_branch; onTested carries command/feature_branch/test_branch/source/result');
  assert.deepEqual(payloads.map((p) => p.command), ['testing', 'testing']);
  assert.ok(!/追加到清单/.test(md), 'test results are never appended to the checklist');
  // the menu is exactly three items, each named once; cleanup is a flag, not a menu item
  for (const item of ['**合入并测试**', '**只重跑测试**', '**重建后合入并测试**']) {
    assert.equal(countIn(md, item), 1, `menu item named exactly once: ${item}`);
  }
  // the menu section lists exactly three numbered items, bold or not (cleanup must not sneak in as a fourth)
  const at = md.indexOf('## 菜单');
  assert.ok(at !== -1, 'the menu section exists');
  const menu = md.slice(at).split('\n## ')[0];
  assert.equal(menu.split('\n').filter((l) => /^\d+\. /.test(l)).length, 3, 'the menu has exactly three items');
  assert.ok(md.includes('`--clean`:跳过菜单与前置第 2、4、5 步,只执行「清理」后结束'), 'cleanup is reached through --clean only and skips the checklist pre-steps');
  assert.ok(!/每 30s|query-pr/.test(md), 'testing never polls');
});

test('testing keeps the shell out of the test worktree, anchors every path, and reads the checklist from the feature branch', () => {
  const md = testingSkill();
  const body = md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');   // frontmatter + anchor dropped
  for (const kept of [
    '(cd <测试 worktree> && <测试命令>)',
    'MUST NOT 把 shell 的 cwd 切进测试 worktree',
    '其他 speccode 命令 MUST NOT 在测试 worktree 里运行',
    'git -C <主仓根> show <feature 分支>:speccode/features/<父 slug>/feature.md',
    '分支名等于 `<feature 分支>` 的那一行 → `<写回位置>` = 该 worktree 的路径',
    'speccode reconcile --cwd . --advance-pr', 'speccode resolve-worktree-dir --cwd .',
    'speccode default-branch --cwd .', 'speccode read-config --cwd .',
    'MUST NOT 自动删除',
    // the repo-root definition is the engine's (git-common-dir), so it is right from a linked worktree too
    '`$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`',
  ]) assert.ok(body.includes(kept), `testing must say: ${kept}`);
  // the test branch name is never fed to parse-branch (not a numbered name; parse-branch rejects it)
  assert.ok(!/parse-branch/.test(md), 'testing never depends on parse-branch for the test branch');
  // every cd in the skill sits inside a subshell — a bare cd would leave the shell in another checkout
  for (const m of body.matchAll(/`(\(?cd [^`\n]*)`/g)) assert.ok(m[1].startsWith('(cd '), `bare cd: ${m[1]}`);
  // testing writes no state and no memory
  assert.ok(!/write-state|write-memory|delete-state|purge-memory|rename-memory/.test(body), 'testing writes no state and no memory');
});

test('the checklist template pre-seeds the test conventions and the finishing route offers testing as an optional step', async () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const tpl = readFileSync(join(skillsDir, 'creating-feature', 'feature-template.md'), 'utf8');
  for (const kept of ['- **测试来源**:(待填写', '- **测试命令**:(待填写']) assert.ok(tpl.includes(kept), `template must pre-seed: ${kept}`);
  assert.equal(tpl.split('\n').filter((l) => l.startsWith('## ')).length, 5, 'the template keeps its five sections (the test conventions live inside 约定)');
  for (const [name, pin] of [
    ['executing-plans', '`/speccode:archiving` →(`/speccode:testing`,可选——需用户在场,auto 模式 MUST NOT 自动衔接执行 `/speccode:testing`)→ `/speccode:finishing-worktree`'],
    ['subagent-driven-development', '`/speccode:archiving` →(`/speccode:testing`,可选——需用户在场,auto 模式 MUST NOT 自动衔接执行 `/speccode:testing`)→ `/speccode:finishing-worktree`'],
    ['subagent-driven-development', '再(可选:/speccode:testing,需用户在场,MUST NOT 自动衔接执行 `/speccode:testing`)→ /speccode:finishing-worktree'],
  ]) {
    const md = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    assert.ok(md.includes(pin), `${name} must route through the optional testing step: ${pin}`);
    assert.ok(md.includes('MUST NOT 自动衔接执行 `/speccode:testing`'), `${name}: testing is never auto-chained`);
  }
  const fw = readFileSync(join(skillsDir, 'finishing-worktree', 'SKILL.md'), 'utf8');
  assert.ok(fw.includes('(探测表见 `/speccode:testing`)——表在该命令「测试约定」节的「测试命令」条下,只读引用、MUST NOT 为此执行 testing') && !fw.includes('既有探测表'), 'finishing-worktree points at the testing detection table (read-only reference)');
  const init = readFileSync(join(skillsDir, 'init', 'SKILL.md'), 'utf8');
  const { HOOK_EVENTS } = await import('../lib/hooks.mjs');
  const initList = init.match(/事件名固定 (\d+) 个:([^。]+)。/);
  assert.ok(initList, 'init enumerates the hook events');
  assert.equal(Number(initList[1]), HOOK_EVENTS.length, 'init states the engine event count');
  assert.deepEqual(initList[2].split(' / '), HOOK_EVENTS, 'init lists exactly the engine events, in engine order');
  // AGENTS.md: the count AND the cross-file invariants of the test-branch loop (reconcile exception, naming, the loop itself)
  const agents = readFileSync(join(__dirname, '..', 'AGENTS.md'), 'utf8');
  assert.ok(agents.includes('23 个 slash 命令') && !agents.includes('22 个 slash 命令'), 'AGENTS.md counts 23 commands');
  for (const kept of ['**测试分支循环(`testing`,可选)**', '`<worktree_dir>/test/` 下的测试 worktree 除外', 'creating-worktree / finishing-worktree / finishing-feature / testing / status 等', 'MUST NOT squash,反复 squash 会 add/add 冲突', '清单行合入即翻 `testing`、落地才翻 `done`']) {
    assert.ok(agents.includes(kept), `AGENTS.md must say: ${kept}`);
  }
  const changelog = readFileSync(join(__dirname, '..', 'CHANGELOG.md'), 'utf8').split('## [0.8.0]')[0];
  assert.ok(changelog.includes('/speccode:testing') && changelog.includes('onTestMerged'), 'CHANGELOG announces testing and its events under [Unreleased]');
});

test('the test-branch loop in a real repo: real merges keep history, a re-merge after a fix is clean, a conflict aborts cleanly, rebuild and clean', () => {
  const r = testingRepo();
  const { repo, trunk, wtDir, feature, cart, pay, cartWt, featureWt } = r;
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  const testBranch = `test/${trunk}`;
  const testWt = join(wtDir, 'test');
  // the test worktree is created with the anchored form, on top of trunk, never registered in state
  sh(repo, 'worktree', 'add', testWt, '-b', testBranch, trunk);
  assert.equal(sh(testWt, 'rev-parse', '--abbrev-ref', 'HEAD'), testBranch);
  // the feature branch is real-merged FIRST (so sub-changes landed after a sub-change's cut point are
  // in the tested tree), then the sub-changes: original commits kept, one merge commit each
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', feature).status, 0);
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', cart).status, 0);
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', pay).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '6');   // checklist + add a.txt + add b.txt + 3 merges
  assert.equal(sh(testWt, 'rev-list', '--merges', '--count', `${trunk}..${testBranch}`), '3');
  assert.deepEqual(sh(testWt, 'log', '--no-merges', '--format=%s', `${trunk}..${testBranch}`).split('\n').sort(),   // git log, not rev-list: rev-list prints a `commit <sha>` header per entry
    ['add a.txt', 'add b.txt', `docs(speccode): feature ${r.slug} - checklist`].sort(), 'the three original commits ride along');
  // re-merging an unmoved feature branch is a no-op
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', feature).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '6');
  // a fix in the sub-change worktree that touches its own added line re-merges cleanly
  writeFileSync(join(cartWt, 'a.txt'), 'l1\nL2-fixed\nl3\n');
  sh(cartWt, 'commit', '-am', 'cart: fix own line');
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', cart).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '8');   // + the fix and its merge commit
  assert.equal(readFileSync(join(testWt, 'a.txt'), 'utf8'), 'l1\nL2-fixed\nl3\n');
  // control: the same second round done with squash conflicts on the file the sub-change itself added
  const squashWt = join(wtDir, 'squash-control');
  sh(repo, 'worktree', 'add', squashWt, '-b', 'test/control', trunk);
  run(squashWt, 'merge', '--squash', `${cart}~1`);
  sh(squashWt, 'commit', '-m', 'squash round 1');
  assert.notEqual(run(squashWt, 'merge', '--squash', cart).status, 0, 'a second squash merge of the same sub-change conflicts');
  assert.match(sh(squashWt, 'diff', '--name-only', '--diff-filter=U'), /a\.txt/);
  run(squashWt, 'reset', '--hard');
  assert.equal(sh(squashWt, 'status', '--porcelain'), '', 'reset --hard cleans up a conflicted squash (merge --abort needs MERGE_HEAD)');
  sh(repo, 'worktree', 'remove', '--force', squashWt);
  sh(repo, 'branch', '-D', 'test/control');
  // a conflicting sibling sub-change: the merge is aborted and the test branch is untouched
  const gift = 'worktree/a1b2c3d4-gift';
  sh(repo, 'worktree', 'add', join(wtDir, gift), '-b', gift, feature);
  const giftWt = join(wtDir, gift);
  writeFileSync(join(giftWt, 'a.txt'), 'totally different\n');
  sh(giftWt, 'add', 'a.txt');
  sh(giftWt, 'commit', '-m', 'gift: conflicting a');
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', gift, '--json-stdin', JSON.stringify({
    branch: gift, type: 'worktree', worktree: giftWt, merge_target: feature, status: 'in_progress',
    created_at: '2026-12-01T03:00:00.000Z', initial_branch: feature,
  })).code, 0);
  const tipBefore = sh(testWt, 'rev-parse', 'HEAD');
  assert.notEqual(run(testWt, 'merge', '--no-ff', '--no-edit', gift).status, 0);
  assert.equal(sh(testWt, 'diff', '--name-only', '--diff-filter=U'), 'a.txt');
  assert.equal(run(testWt, 'merge', '--abort').status, 0);
  assert.equal(sh(testWt, 'status', '--porcelain'), '');
  assert.equal(sh(testWt, 'rev-parse', 'HEAD'), tipBefore);
  // a merge refused for a NON-conflict reason (a dirty tracked file the merge would touch): no unmerged
  // paths and no MERGE_HEAD — the command must not treat this as a conflict (no merge --abort)
  writeFileSync(join(testWt, 'a.txt'), 'dirty in the test worktree\n');
  const refused = run(testWt, 'merge', '--no-ff', '--no-edit', gift);
  assert.notEqual(refused.status, 0, 'git refuses a merge that would overwrite a dirty tracked file');
  assert.equal(sh(testWt, 'diff', '--name-only', '--diff-filter=U'), '', 'nothing is unmerged: not a conflict');
  assert.notEqual(run(testWt, 'rev-parse', '--verify', '--quiet', 'MERGE_HEAD').status, 0, 'no merge is in progress');
  assert.equal(run(testWt, 'reset', '--hard').status, 0);
  assert.equal(sh(testWt, 'status', '--porcelain'), '');
  // once cart is landed on the feature branch by squash, the feature branch merges cleanly into the test branch
  sh(featureWt, 'merge', '--squash', cart);
  sh(featureWt, 'commit', '-m', `feat: add cart (${cart})\n\nSub-change of ${feature}, squashed from ${cart}.\n\nSpeccode-Sub: ${cart}`);
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', feature).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '10');   // + the squash landing and its merge commit
  // S2: a sibling that conflicts with an IN-FLIGHT sub-change (pay) lands on the feature branch; on the reused
  // test branch (which still holds pay's original commit) the FEATURE-branch merge now conflicts — the advice
  // for this step is a rebuild (option 3), never "land a sub-change"
  const giftB = 'worktree/a1b2c3d4-gift-b';
  sh(repo, 'worktree', 'add', join(wtDir, giftB), '-b', giftB, feature);
  const giftBWt = join(wtDir, giftB);
  writeFileSync(join(giftBWt, 'b.txt'), 'gift b\n');
  sh(giftBWt, 'add', 'b.txt');
  sh(giftBWt, 'commit', '-m', 'gift-b: conflicting b');
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', giftB, '--json-stdin', JSON.stringify({
    branch: giftB, type: 'worktree', worktree: giftBWt, merge_target: feature, status: 'in_progress',
    created_at: '2026-12-01T03:00:00.000Z', initial_branch: feature,
  })).code, 0);
  // it lands cleanly (the feature branch has no pay yet)
  sh(featureWt, 'merge', '--squash', giftB);
  sh(featureWt, 'commit', '-m', `feat: gift b (${giftB})\n\nSub-change of ${feature}, squashed from ${giftB}.\n\nSpeccode-Sub: ${giftB}`);
  const beforeStale = sh(testWt, 'rev-parse', 'HEAD');
  const stale = run(testWt, 'merge', '--no-ff', '--no-edit', feature);
  assert.notEqual(stale.status, 0, 'the feature-branch merge conflicts on the reused test branch (pay original vs the landed gift-b)');
  assert.equal(sh(testWt, 'diff', '--name-only', '--diff-filter=U'), 'b.txt');
  assert.equal(run(testWt, 'merge', '--abort').status, 0);
  assert.equal(sh(testWt, 'rev-parse', 'HEAD'), beforeStale);
  // rebuild: the test branch is reset to trunk and the feature branch + sub-changes merge cleanly again
  const trunkTip = sh(repo, 'rev-parse', trunk);
  assert.equal(run(testWt, 'reset', '--hard', trunk).status, 0);
  assert.equal(sh(testWt, 'rev-parse', 'HEAD'), trunkTip);
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', feature).status, 0);   // the rebuilt branch takes the feature branch cleanly (S2 is over)
  assert.equal(run(testWt, 'merge', '--no-ff', '--no-edit', cart).status, 0);
  assert.equal(sh(testWt, 'rev-list', '--count', `${trunk}..${testBranch}`), '7');   // feature (checklist + 2 squash landings) + cart (add, fix) + 2 merge commits
  // now the in-flight pay conflicts with the LANDED gift-b: the legitimate "in-flight vs landed" conflict — abort, land pay first
  assert.notEqual(run(testWt, 'merge', '--no-ff', '--no-edit', pay).status, 0);
  assert.equal(sh(testWt, 'diff', '--name-only', '--diff-filter=U'), 'b.txt');
  assert.equal(run(testWt, 'merge', '--abort').status, 0);
  // reconcile must not report the unregistered test worktree, while a stray sibling still is an orphan
  let rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, [], 'the test worktree is recognised by path, not reported as an orphan');
  const stray = join(wtDir, 'stray');
  sh(repo, 'worktree', 'add', stray, '-b', 'feature/stray', trunk);
  rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.equal(rec.orphans.length, 1, `only the stray worktree is an orphan, got ${JSON.stringify(rec.orphans)}`);
  assert.ok(rec.orphans[0].includes('stray'));
  // clean: the worktree and the branch are gone
  sh(repo, 'worktree', 'remove', '--force', stray);
  sh(repo, 'branch', '-D', 'feature/stray');
  sh(repo, 'worktree', 'remove', '--force', testWt);
  sh(repo, 'branch', '-D', testBranch);
  sh(repo, 'worktree', 'prune');
  assert.equal(sh(repo, 'worktree', 'list', '--porcelain').includes(join('.speccode', 'worktrees', 'test')), false, 'the test worktree is gone');
  assert.notEqual(run(repo, 'rev-parse', '--verify', '--quiet', testBranch).status, 0, 'the test branch is gone');
  for (const w of [cartWt, r.payWt, giftWt, giftBWt, featureWt]) sh(repo, 'worktree', 'remove', '--force', w);
  for (const b of [cart, pay, gift, giftB, feature]) sh(repo, 'branch', '-D', b);
  rmSync(repo, { recursive: true, force: true });
});
````

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/reconcile.test.mjs tests/hooks.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: 各失败 1 个——`v3 reconcile: the test worktree under worktreeDir/test is not an orphan, a stray sibling still is`(对账把测试 worktree 报成了孤儿:actual 是 `['elsewhere', 'stray', 'test', 'test-x', 'test/nested']`,多出 `'test'` 与 `'test/nested'`)与 `HOOK_EVENTS has exactly the 16 fixed events`(deepEqual:实际 14 个、期望 16 个)。

Run: `node --test --test-name-pattern="testing |test-branch loop|template pre-seeds" tests/cli.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: FAIL,5 个全部失败——三个 testing 守卫在 `readFileSync(…/skills/testing/SKILL.md)` 处抛 `ENOENT`;模板/路由守卫失败于 `template must pre-seed: - **测试来源**:(待填写`;演练失败于 `the test worktree is recognised by path, not reported as an orphan`(对账还没排除)。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '`
Expected: `tests 324`、`fail 7`、`pass 317`。

Run: `find "$TMPDIR" -maxdepth 1 -name 'speccode-repo-*' -mmin +1 -exec rm -rf {} +`
(演练在断言失败处退出时会留下临时仓库;清掉。)

- [x] **Step 3: 提交**

```bash
git commit -m "test(engine): failing tests for the testing command, the test worktree reconcile exclusion and the two new hook events" -- tests/reconcile.test.mjs tests/hooks.test.mjs tests/cli.test.mjs
```

---

### Task 2: 引擎两处小改

**Files:**
- Modify: `lib/reconcile.mjs`(孤儿规则 ②:排除 `<worktree_dir>/test/` 下的 worktree)
- Modify: `lib/hooks.mjs`(`HOOK_EVENTS` +2;一处注释补上新字段)
- Test: `tests/reconcile.test.mjs`、`tests/hooks.test.mjs`(Task 1 已写)

**Interfaces:**
- Consumes: Task 1 的两个失败用例。
- Produces: `reconcile()` 不再把路径在 `<worktree_dir>/test/` 之下的 worktree 计入 `orphans`(返回形状不变);`HOOK_EVENTS` 含 `'onTestMerged'`、`'onTested'`(共 16 个)——Task 3 的 testing 命令与 Task 4 的 init 文案依赖这两个事件名。

- [x] **Step 1: 最小实现**

`lib/reconcile.mjs`:把孤儿规则 ② 整段替换。旧段:

````js
  // 2) unregistered managed worktrees (half-created) are orphans
  for (const w of managed) {
    if (!byBranch.has(w.branch)) orphans.push(w.path);
  }
````

新段(`join` 与 `isPathInside` 该文件已 import):

````js
  // 2) unregistered managed worktrees (half-created) are orphans — except the
  // test worktree (<worktree_dir>/test/): `testing` creates and reuses it on
  // purpose and it is never registered in state, so it is recognised by path
  // like everything else here
  const testRoot = join(root, 'test');
  for (const w of managed) {
    if (byBranch.has(w.branch)) continue;
    if (isPathInside(testRoot, w.path)) continue;
    orphans.push(w.path);
  }
````

`lib/hooks.mjs`:两处。其一,事件枚举的末行。旧:

````js
  'onPrOpened', 'onSynced', 'onArchived',
];
````

新:

````js
  'onPrOpened', 'onSynced', 'onArchived',
  // testing: one notification when the real merges are done, one per test-source result
  'onTestMerged', 'onTested',
];
````

其二,紧随其后的注释(第 2–5 行;Task 2 审查后整段重排)。旧:

````js
// --git-common-dir) and cwd. Event context fields (command, feature_branch,
// worktree_branch, pr_number, task) come from the caller via `fields`. The
// engine's four envelope fields spread last: they are authoritative and a
// caller fragment can never override them.
````

新:

````js
// --git-common-dir) and cwd. Event context fields (command, feature_branch,
// worktree_branch, pr_number, task, worktree_branches, test_branch, source,
// result) come from the caller via `fields`. The engine's four envelope
// fields spread last: they are authoritative and a caller fragment can never
// override them.
````

- [x] **Step 2: 运行确认通过**

Run: `node --test tests/reconcile.test.mjs tests/hooks.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: PASS(`reconcile` 10 个全过,`hooks` 全过)。

Run: `node --test --test-name-pattern="test-branch loop" tests/cli.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: PASS,1 个(演练转绿:对账不再报测试 worktree)。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) |^✖ [A-Za-z]' | sort -u`
Expected: `tests 324`、`fail 4`、`pass 320`;仅剩 4 个失败——testing 的三个文本守卫(skill 还不存在)与模板/路由守卫(Task 4)。MUST NOT 为了让它们通过而提前创建 skill 或改模板。

Run: `find "$TMPDIR" -maxdepth 1 -name 'speccode-repo-*' -mmin +1 -exec rm -rf {} +`

- [x] **Step 3: 提交**

```bash
git commit -m "feat(engine): reconcile ignores the test worktree; hooks gain onTestMerged and onTested" -- lib/reconcile.mjs lib/hooks.mjs
```

---

### Task 3: 新 skill `testing`

**Files:**
- Create: `skills/testing/SKILL.md`(整文件;第 6–15 行是锚点段,以 `@@ANCHOR@@` 指代——从 `skills/proposing/SKILL.md` 第 6–15 行原样复制,与其余 skill 逐字节相同)
- Test: `tests/cli.test.mjs`(Task 1 已写:三个 testing 守卫)、`tests/lite.test.mjs`、`tests/skill-frontmatter.test.mjs`

**Interfaces:**
- Consumes: verb `read-config`、`reconcile --advance-pr`、`resolve-worktree-dir`(`dir` 字段)、`default-branch`(`branch` 字段)、`run-hook --event onTestMerged|onTested`(Task 2);清单「约定」段的「测试来源」「测试命令」两条(Task 4 预置占位)。
- Produces: `/speccode:testing` 命令。Task 4 的路由文案指向它;`finishing-worktree` 的测试命令探测指向它的探测表。

- [x] **Step 1: 创建文件**

把 `skills/testing/SKILL.md` 的内容整文件写为下面的内容(`@@ANCHOR@@` 处换成锚点段 10 行):

````markdown
---
name: testing
description: "Test in-flight sub-changes together before they land: real-merge their branches into a disposable test branch based on trunk and run the recorded test sources in a dedicated test worktree (测试分支循环) Interact in the user's language; ask when it cannot be determined."
---

> **引擎可用性(lite 探测)**:命令开始时运行 `command -v speccode`——在场则一切照本命令正文调用引擎;不在场(lite 模式)则本命令内的 `speccode <verb>` 调用按下列降级表替换,其余步骤照常执行:
>
> - `read-config` → `cat "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.speccode/config.json"`(主仓根定位;文件缺失 = 未初始化,按各命令的未初始化分支处理)
> - `read-memory --branch <F>` / `list-memory` → `cat` / `ls` 记忆文件(分支键 `<type>/<slug>` 编码为文件名 `<type>__<slug>.md`;分支记忆位于其 worktree 的 `.speccode/memory/`,保留键与 `_exploring__<topic>` 位于主仓 `.speccode/memory/`)
> - `write-memory` → 手动编辑对应文件(单分支假设;append 语义 = 文件末尾补一行)
> - `write-config` → 仅 init:手写最小 config(JSON 数行,可 review);其余写类 verb 不可用
> - `plugin-root` → 本 skill 目录的上两级(`<skill base>/../..`;宿主加载 skill 时报告的 base directory)
> - `default-branch` → `git symbolic-ref --short refs/remotes/origin/HEAD`(剥 `origin/` 前缀),失败则依次 `git rev-parse --verify -q refs/heads/main`、`refs/heads/master`,全败兜底 `main`
> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)
> - `reconcile` / state 读写 / PR / 清理 → **编排不可用**:lite 模式不支持并行编排;依赖之的命令中止并提示安装引擎(`npm i -g speccode` 或宿主 PATH shim)后重跑

把在飞的子变更**真实合并**进一个基于 trunk、可丢弃、可随时重建的测试分支,在 speccode 自管的测试 worktree 里按清单记录的测试来源做集成测试。位于 archiving 与 finishing-worktree 之间,可选;测试通过后再逐个 `/speccode:finishing-worktree`。参数:`--ask`(重新询问测试来源与命令)、`--clean`(只移除测试 worktree 与分支)。测试分支永远不是事实来源——冲突与修复回到子变更 worktree 与 feature 分支解决。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;lite 模式下本命令照常运行(核心是纯 git):`reconcile` 不可用时跳过第 2 步的对账、按该步的 lite 说明判定 feature,`<worktree_dir>` 直接取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. **判定 feature**:`speccode reconcile --cwd . --advance-pr`;`conflicts` 非空 → 报告并退出;`orphans` 非空 → 告知用户,不阻断。当前检出的分支在返回的 `features` 里的条目 `kind:"integration"` → `<feature 分支>` = 当前分支;有条目但不是父实体(在子变更 worktree 里)→ `<feature 分支>` = 该条目的 `merge_target`(该条目没有 `merge_target` = 直接以 trunk 为目标的子变更 → 报错「该子变更没有 feature,不适用本命令」并退出);没有条目,或当前在 trunk → 列出候选(`kind:"integration"` 的条目)让用户选,没有候选 → 报错「没有在飞的 feature」并退出。lite 模式(无 reconcile):在 feature 分支的检出里运行,否则向用户询问 feature 分支名。
3. 取主仓根与 worktree 根:`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`speccode resolve-worktree-dir --cwd .` 取 `dir` 记作 `<worktree_dir>`(约定相对**仓库根**;git 把相对路径解析到当前工作目录,所以下文凡向 git 传路径一律 `git -C <主仓根>` 与绝对路径);`speccode default-branch --cwd .` 取 `branch` 记作 `<default-branch>`。`<测试 worktree>` = `<worktree_dir>/test/` 的绝对路径(`worktree_dir` 相对时是 `<主仓根>/<worktree_dir>/test/`,绝对时是 `<worktree_dir>/test/`);`<测试分支>` = `test/<default-branch>`。
4. **读清单**(只读,从 feature 分支上读):`<父 slug>` = `<feature 分支>` 的 slug 段;`git -C <主仓根> show <feature 分支>:speccode/features/<父 slug>/feature.md`。文件不存在 → 报错「该 feature 没有清单文档,请先在 feature 分支上建立」并退出。解析出「子变更状态表」与「约定」段的「测试来源」「测试命令」两条(两条缺失不报错,留给「测试约定」处理)。
5. **写回位置**(回写清单时用):`git -C <主仓根> worktree list --porcelain` 里分支名等于 `<feature 分支>` 的那一行 → `<写回位置>` = 该 worktree 的路径(旧式集成分支就是主仓检出本身);没有 → 报错「feature 分支没有检出,无法回写清单」并打印 `git -C <主仓根> worktree add <worktree_dir>/<feature 分支> <feature 分支>`,退出。

## 菜单(恰好三项)

向用户呈现,默认第 1 项:

1. **合入并测试**:按「合入对象」合入所选子变更,再按「测试约定」执行测试来源。
2. **只重跑测试**:不合并;测试 worktree 不存在 → 报错并提示改选第 1 或第 3 项。
3. **重建后合入并测试**:先按「重建」把测试分支重置到 trunk 最新,再同第 1 项。

`--clean`:跳过菜单与前置第 2、4、5 步,只执行「清理」后结束。`--ask`:与任一项组合,进入「测试约定」时重新询问。

## 测试 worktree(第 1、3 项;第 2 项要求它已存在)

先 `git -C <主仓根> worktree prune`(目录被手工删掉的条目会残留为 prunable,不该复用);比较路径前对 `<测试 worktree>` 取 realpath。`git -C <主仓根> worktree list --porcelain` 里有路径等于 `<测试 worktree>` 的条目 → 复用;否则:目录已残留在工作区 → 报错并提示手工处理(MUST NOT 自动删除);`<测试分支>` 已存在 → `git -C <主仓根> worktree add <测试 worktree> <测试分支>`;不存在 → 先 `git -C <主仓根> fetch origin <default-branch>`(无远端或失败 → 说明并改用本地 `<default-branch>`),`<trunk tip>` = `origin/<default-branch>`(或本地 `<default-branch>`),再 `git -C <主仓根> worktree add <测试 worktree> -b <测试分支> <trunk tip>`。测试分支不带编号、不登记 state,靠路径识别。

## 合入对象(第 1、3 项)

测试分支 = trunk + `<feature 分支>`(全部已落地子变更)+ 所选在飞子变更——「合入」会先合入 feature 分支,这样切出点之后落地的兄弟子变更也在被测内容里。清单「子变更状态表」里同时满足的行(下文把行里的分支名记作 `<分支>`):状态 ∉ {`done`, `cancelled`};分支列不是 `—` 且分支存在(`git -C <主仓根> rev-parse --verify --quiet <分支>` 成功);feature 分支上没有它的落地 trailer(`git -C <主仓根> log <feature 分支> --grep='^Speccode-Sub: <分支>$' --format=%h` 为空——行首行尾锚定的正则,MUST NOT 用 `--fixed-strings`,那仍是子串匹配)。分支列是 `—` 或分支不存在的行跳过并说明「尚未开工」。按清单行顺序列出,默认全部;用户可指定子集。为空 → 报告「没有在飞的子变更」;询问是否只测 `<feature 分支>` 现状(发 PR 前的集成测试),用户确认 → 「合入」只合入 `<feature 分支>`,再按「测试约定」执行;否则退出。被选子变更的 worktree(`git -C <主仓根> worktree list --porcelain` 里该分支的那一行)有未提交改动 → 提示「其未提交改动未包含在测试里」,不阻断。

## 重建(第 3 项)

本节 MUST 在「测试 worktree」与「合入对象」两节之后执行(菜单第 3 项的「先重建」指先于「合入」,不是先于测试 worktree 的创建/复用):测试 worktree 本轮刚按「测试 worktree」节首次创建时已在 `<trunk tip>` 上——视同重建,下面的 status / reset 照做是空操作;MUST NOT 对不存在的目录执行 `git -C <测试 worktree>`。`git -C <主仓根> fetch origin <default-branch>`(同上降级)取 `<trunk tip>`;`git -C <测试 worktree> status --porcelain` 非空 → 提示这些改动将被丢弃;`git -C <测试 worktree> reset --hard <trunk tip>`;询问是否 `git -C <测试 worktree> clean -fd`(默认否)。

## 合入(第 1、3 项)

先合入 feature 分支:`git -C <测试 worktree> merge --no-ff --no-edit <feature 分支>`(「Already up to date」即已包含,继续)。这一步(feature 分支)退出非零:没有未合并文件 → 同下(改选第 3 项);有未合并文件 → 先记下冲突文件(`git -C <测试 worktree> diff --name-only --diff-filter=U`),再 `git -C <测试 worktree> merge --abort`,报告「`<feature 分支>` 合入测试分支冲突」与文件并停止,建议改选第 3 项——冲突的另一方要么是复用的旧测试分支里残留的、其后已落地(或本轮先合入)的子变更原始提交(重建即消失),要么是 trunk 的最新提交(feature 分支落后于 trunk;重建后仍冲突 → 先把 `<default-branch>` 合进 `<feature 分支>` 或 rebase 再重跑);这一步 MUST NOT 给出落地子变更的建议(它解决不了,在飞为空时也无从落地)。再对每个所选子变更,按清单行顺序:`git -C <测试 worktree> merge --no-ff --no-edit <分支>`。退出非零但 `git -C <测试 worktree> diff --name-only --diff-filter=U` 为空(不是冲突——通常是测试 worktree 里的未提交改动挡住了合并)→ 报告并建议改选第 3 项(重建会丢弃它们),MUST NOT `merge --abort`;退出非零 → 先记下冲突文件(`git -C <测试 worktree> diff --name-only --diff-filter=U`),再 `git -C <测试 worktree> merge --abort`,报告冲突的子变更与文件并停止;建议「先经 `/speccode:finishing-worktree` 落地其中一个子变更(落地时的 squash 会在 feature 分支上真正解决冲突),落地后改选第 3 项(重建)再重跑本命令」(重跑会先合入 feature 分支,刚落地的内容随之进入测试分支;复用的测试分支里还留着先合入的那个子变更的原始提交,不重建会在合入 feature 分支这一步再次冲突)。MUST NOT 在测试分支上解决冲突并提交。

全部合入后触发 onTestMerged 钩子(失败仅警告,不阻断):

```bash
echo '{"command":"testing","feature_branch":"<feature 分支>","worktree_branches":["<分支1>","<分支2>"],"test_branch":"<测试分支>"}' | speccode run-hook --cwd . --event onTestMerged
```

## 状态回写(合入之后)

回写前 `git -C <写回位置> status --porcelain -- speccode/features/<父 slug>` 非空 → 报告并请用户先处理(检查先于改文件)。在 `<写回位置>` 里把每个被合入子变更的行翻成 `testing`(已是 `testing` 的不动;`子变更` 列 = `<父编号>-<子标题>`,旧式的写 `<子 slug>`)。本轮没有行被翻转(被合入的行都已是 `testing`)→ 跳过本节余下步骤。有行被翻转才提交(无变化的路径限定提交会以 nothing to commit 退出非零,那不是回写失败),带路径限定:

```bash
git -C <写回位置> add speccode/features/<父 slug>/feature.md
git -C <写回位置> commit -m "docs(speccode): checklist <父 slug> - testing <子 slug 列表>" -- speccode/features/<父 slug>/feature.md
```

回写失败 MUST NOT 回滚合并:报告并提示手工补行。该提交 MUST NOT 写进清单的变更记录。

## 测试约定(三项都要经过)

「测试来源」与「测试命令」两条在「约定」段里缺失(模板加占位之前建立的清单,如旧式 feature)→ 视同占位,走下面的询问,写回时在「约定」段末尾补上这两条。清单「约定」段的「测试来源」与「测试命令」,任一条的值含「待填写」,或带 `--ask` → 询问,否则直接使用:

- **测试来源**:多选,至少一项——本地运行 / 推送后 CI / 人工测试;都不选 → 「只合并不测试」(第 2 项下直接结束)。来源一个都不选时不询问测试命令、不写回清单(占位保留,下次仍询问)。
- **测试命令**:在 `<测试 worktree>` 根按标记文件探测(先命中先用),请用户确认或改写;均无匹配 → 询问用户:

| 标记 | 命令 |
|---|---|
| `package.json` 且 `scripts.test` 存在 | `npm test` |
| `package.json` 且存在 `tests/*.test.mjs` | `node --test ./tests/*.test.mjs` |
| `Cargo.toml` | `cargo test` |
| `go.mod` | `go test ./...` |
| `pyproject.toml` / `pytest.ini` / `setup.cfg` | `pytest` |
| `pom.xml` | `mvn test` |
| `build.gradle` / `build.gradle.kts` | `./gradlew test` |

询问后把两条写回 `<写回位置>` 的清单(同一回写纪律;提交 `docs(speccode): checklist <父 slug> - test conventions`);两条与清单里已有的完全相同 → 不提交,直接继续;写回失败 → 报告并继续(本次按用户的回答执行)。

## 执行测试

执行顺序固定为下面三条的顺序(本地运行 → 推送后 CI → 人工测试),清单里的记录顺序不参与——本地失败不推送的护栏依赖它。按记录的来源逐项执行;每项出结果时触发 onTested 钩子(失败仅警告,不阻断),`source` ∈ `local` / `ci` / `manual`,`result` ∈ `pass` / `fail`:

```bash
echo '{"command":"testing","feature_branch":"<feature 分支>","test_branch":"<测试分支>","source":"local","result":"pass"}' | speccode run-hook --cwd . --event onTested
```

- **本地运行**:`(cd <测试 worktree> && <测试命令>)`——括号让 cwd 只在子 shell 里切换;退出非零 → 展示失败摘要(输出的最后若干行),`result:"fail"`,停止,MUST NOT 推送测试分支;通过 → `result:"pass"`。
- **推送后 CI**:`git -C <主仓根> push -u origin <测试分支>`(本轮重建过 → 加 `--force-with-lease`);普通推送被拒(non-fast-forward——远端还是此前某轮重建前的历史)→ 加 `--force-with-lease` 重推一次(测试分支可丢弃,远端副本不作数),仍失败才按下面报告;不轮询——打印查看方式(`gh run list --branch <测试分支>` / GitLab 流水线页),请用户回报结果;推送失败 → 报告,`result:"fail"`,停止。
- **人工测试**:请用户在 `<测试 worktree>` 里测试并回报结果。

任一项失败或用户中止 → 报告「测试未通过」并停止(清单行保持 `testing`;修复在子变更 worktree 里做,提交后重跑本命令——真实合并只带入新提交)。全部通过 → 报告「测试通过」并列出被合入的子变更,引导对每个子变更执行 `/speccode:finishing-worktree`。只合入了 `<feature 分支>` 的路径(在飞为空)没有子变更可列:通过 → 引导 `/speccode:finishing-feature`;未通过 → 引导经 `/speccode:creating-worktree` 开修复子变更(feature 分支不做实现)。第 2 项没有本轮合入:「被合入的子变更」取测试分支上已包含的子变更分支——清单「子变更状态表」分支列里的分支中,`git -C <测试 worktree> branch --merged <测试分支>` 列出的那些(该列表还含 `<测试分支>` 自身与 `<default-branch>`、`<feature 分支>` 等恰好是祖先的无关分支,一律不算),并说明它们在本轮未重新合入;有新提交的子变更分支不在列表里,那些提交不在被测内容里。结果只报告,MUST NOT 写进清单。

## 清理(`--clean`)

`git -C <主仓根> worktree list --porcelain` 里有 `<测试 worktree>` → `git -C <主仓根> worktree remove --force <测试 worktree>`(没有则跳过);`git -C <主仓根> branch -D <测试分支>`(已不存在则跳过);`git -C <主仓根> rev-parse --verify --quiet origin/<测试分支>` 成功 → 询问是否删远端分支(用户同意才 `git -C <主仓根> push origin --delete <测试分支>`);`git -C <主仓根> worktree prune`。

## 护栏

- MUST NOT 对测试分支 `merge --squash`(反复 squash 会 add/add 冲突,真实合并只带入新提交);MUST NOT 在测试分支上提交冲突解决;冲突 → `merge --abort` 后停止。
- 测试分支可丢弃:MUST NOT 把它当事实来源;其他 speccode 命令 MUST NOT 在测试 worktree 里运行;本地测试用 `(cd <测试 worktree> && …)`,其余步骤 MUST NOT 把 shell 的 cwd 切进测试 worktree。
- 所有 `git worktree` 操作 `git -C <主仓根> …`;清单回写 MUST 带路径限定,绝不在子变更 worktree 内改清单。
- 本地测试失败 MUST NOT 推送测试分支;CI 结果 MUST NOT 轮询等待。
- 测试结果 MUST NOT 写进清单;本命令 MUST NOT 被其他命令自动衔接执行。
````

- [x] **Step 2: 运行确认通过(本任务范围)**

Run: `node --check` 不适用(markdown);改为逐字节核对锚点:`sed -n '6,15p' skills/testing/SKILL.md | diff - <(sed -n '6,15p' skills/proposing/SKILL.md)`
Expected: 无输出。

Run: `node --test --test-name-pattern="^testing " tests/cli.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: PASS,3 个 testing 守卫全部通过。

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: PASS,9 个(新 skill 被自动纳入:锚点逐字节一致、frontmatter 合规)。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) |^✖ [A-Za-z]' | sort -u`
Expected: `tests 324`、`fail 1`、`pass 323`;唯一的失败是模板/路由守卫(`the checklist template pre-seeds …`,Task 4 落地才转绿)。MUST NOT 为了让它通过而提前改模板或路由文案。

- [x] **Step 3: 提交**

```bash
git commit -m "feat(skills): add the testing command - real-merge in-flight sub-changes into a disposable test branch and run the recorded test sources" -- skills/testing/SKILL.md
```

---

### Task 4: 模板、路由、探测表指向与文档

**Files:**
- Modify: `skills/creating-feature/feature-template.md`(「约定」段 +2 行占位)
- Modify: `skills/executing-plans/SKILL.md`(收尾路由 1 处)、`skills/subagent-driven-development/SKILL.md`(收尾路由 2 处)
- Modify: `skills/finishing-worktree/SKILL.md`(「全量测试门禁」第 1 句的探测表指向)
- Modify: `skills/init/SKILL.md`(hooks 事件清单 14 → 16)
- Modify: `AGENTS.md`(第 54 行 22 → 23)、`CHANGELOG.md`(`[Unreleased]` 加 1 条 Added)
- Test: `tests/cli.test.mjs`(Task 1 的模板/路由守卫)

**Interfaces:**
- Consumes: Task 2 的事件名 `onTestMerged`、`onTested`;Task 3 的命令 `/speccode:testing` 及其探测表。
- Produces: 文档与路由和命令一致;全量 324/324。

- [x] **Step 1: 八处改动(都按内容定位,不按行号)**

(1) `skills/creating-feature/feature-template.md`:在「约定」段最后一条(以 `- **子变更状态表**由 creating-feature 在创建时预填` 开头)之后追加两行:

````markdown
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
````

(2) `skills/executing-plans/SKILL.md`:把片段

````markdown
随后依次 `/speccode:archiving` → `/speccode:finishing-worktree`(顺序硬约束:syncing/archiving 需在开发分支
````

替换为

````markdown
随后依次 `/speccode:archiving` →(`/speccode:testing`,可选——需用户在场,auto 模式 MUST NOT 自动衔接执行 `/speccode:testing`)→ `/speccode:finishing-worktree`(顺序硬约束:syncing/archiving 需在开发分支
````

(3) `skills/subagent-driven-development/SKILL.md`,第一处:把片段

````markdown
随后依次执行 `/speccode:archiving` → `/speccode:finishing-worktree`(顺序硬约束:
````

替换为

````markdown
随后依次执行 `/speccode:archiving` →(`/speccode:testing`,可选——需用户在场,auto 模式 MUST NOT 自动衔接执行 `/speccode:testing`)→ `/speccode:finishing-worktree`(顺序硬约束:
````

(4) 同文件,第二处(「完成!」那一行):把

````markdown
完成!若有落地文档,先 /speccode:syncing → /speccode:archiving,再 /speccode:finishing-worktree;否则直接 /speccode:finishing-worktree。
````

替换为

````markdown
完成!若有落地文档,先 /speccode:syncing → /speccode:archiving,再(可选:/speccode:testing,需用户在场,MUST NOT 自动衔接执行 `/speccode:testing`)→ /speccode:finishing-worktree;否则直接 /speccode:finishing-worktree。
````

(5) `skills/finishing-worktree/SKILL.md`:把

````markdown
按标记文件探测测试命令(既有探测表);均无 → 询问用户或明确跳过。
````

替换为

````markdown
按标记文件探测测试命令(探测表见 `/speccode:testing`)——表在该命令「测试约定」节的「测试命令」条下,只读引用、MUST NOT 为此执行 testing;均无 → 询问用户或明确跳过。
````

(6) `skills/init/SKILL.md`:把

````markdown
事件名固定 14 个:onExplored / onFeatureCreated / onWorktreeCreated / onProposed / onBrainstormed / onPlanned / onTaskCompleted / onCodeReviewRequested / onCodeReviewCompleted / onWorktreeFinished / onFeatureFinished / onPrOpened / onSynced / onArchived。
````

替换为

````markdown
事件名固定 16 个:onExplored / onFeatureCreated / onWorktreeCreated / onProposed / onBrainstormed / onPlanned / onTaskCompleted / onCodeReviewRequested / onCodeReviewCompleted / onWorktreeFinished / onFeatureFinished / onPrOpened / onSynced / onArchived / onTestMerged / onTested。
````

(7) `AGENTS.md`,三处:
(7a) 把 `22 个 slash 命令的 prose 指令` 替换为 `23 个 slash 命令的 prose 指令`;
(7b) 把片段

````markdown
每个涉及 worktree 的命令(creating-worktree / finishing-worktree / finishing-feature / status 等)
````

替换为

````markdown
每个涉及 worktree 的命令(creating-worktree / finishing-worktree / finishing-feature / testing / status 等)
````

并把片段

````markdown
worktree_dir 下存在未登记 worktree / `merge_target` 指向分支不存在;
````

替换为

````markdown
worktree_dir 下存在未登记 worktree(`<worktree_dir>/test/` 下的测试 worktree 除外,见下方「测试分支循环」) / `merge_target` 指向分支不存在;
````

(7c) 在「命名规则」那一条(以 `- **命名规则**:` 开头的整行)之后插入一行(前空一行,与列表其余条目一致):

````markdown
- **测试分支循环(`testing`,可选)**:测试 worktree 固定 `<worktree_dir>/test/`、分支固定 `test/<default-branch>`——不带编号、不登记 state、`parse-branch` 拒绝它,归属只靠路径:对账按路径把它排除在 orphan 之外(`lib/reconcile.mjs` 规则 ②),`reset` 按现行路径规则一并清理。合入只用 `merge --no-ff --no-edit`(先 feature 分支、再所选在飞子变更;MUST NOT squash,反复 squash 会 add/add 冲突),冲突 `merge --abort` 即停、修复回子变更 worktree;清单行合入即翻 `testing`、落地才翻 `done`(`finishing-feature` 门禁只认 `done`/`cancelled`);测试来源与命令问一次记进清单「约定」段(模板预置占位);hooks 事件 `onTestMerged` / `onTested`(枚举共 16 个)。
````

(8) `CHANGELOG.md`:在 `[Unreleased]` 小节里以 `- Added: 编号分支命名` 开头的那一条之前插入下面一行(与前后条目之间不空行):

````markdown
- Added: `/speccode:testing`——测试分支循环:先把 feature 分支、再将在飞的子变更以 `merge --no-ff` 真实合并进基于 trunk 的测试分支 `test/<default-branch>`(被测内容 = trunk + feature 分支的全部已落地内容 + 在飞子变更;检出在 `<worktree_dir>/test/` 的专用 worktree,不带编号、不登记 state、可随时重建、永远不是事实来源),按清单记录的测试来源(本地运行 / 推送后 CI / 人工测试)做集成测试;测试来源与命令问一次记进清单「约定」段;合入后清单行翻成 `testing`;冲突即 `merge --abort` 停止。同时:对账不再把 `<worktree_dir>/test/` 下的测试 worktree 报成孤儿;hooks 事件 14 → 16(新增 `onTestMerged`、`onTested`);收尾路由在 archiving 与 finishing-worktree 之间提示可选的 testing(不自动衔接)。
````

- [x] **Step 2: 运行确认通过**

Run: `node --test --test-name-pattern="template pre-seeds" tests/cli.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: PASS,1 个。

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs 2>&1 | grep -E '^ℹ (pass|fail) '`
Expected: PASS,9 / 0。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) |^✖ [A-Za-z]' | sort -u`
Expected: `tests 324`、`pass 324`、`fail 0`。

Run: `find "$TMPDIR" -maxdepth 1 -name 'speccode-repo-*' -mmin +1 -exec rm -rf {} +`

- [x] **Step 3: 提交**

```bash
git commit -m "docs: wire testing into the checklist template, the finishing route, init, AGENTS.md and CHANGELOG" -- skills/creating-feature/feature-template.md skills/executing-plans/SKILL.md skills/subagent-driven-development/SKILL.md skills/finishing-worktree/SKILL.md skills/init/SKILL.md AGENTS.md CHANGELOG.md
```

- [x] **Step 4: 提交树复核**

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only f94ca82..HEAD -- lib bin`
Expected: 恰好两行:`lib/hooks.mjs`、`lib/reconcile.mjs`(没有 `bin/`)。

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only f94ca82..HEAD -- skills`
Expected: 恰好 6 个文件:`skills/creating-feature/feature-template.md`、`skills/executing-plans/SKILL.md`、`skills/finishing-worktree/SKILL.md`、`skills/init/SKILL.md`、`skills/subagent-driven-development/SKILL.md`、`skills/testing/SKILL.md`。

Run: `node bin/speccode.mjs contract-version --cwd .`
Expected: 输出含 `"contractVersion":2`。

把 Step 2–4 的实际输出写入任务完成注记;任一项不符预期即停下报告,不自行扩大改动范围。
