# landing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让编号 feature 的子变更能收尾——squash 在 feature worktree 里做、落地提交带 `Speccode-Sub` trailer、清单行翻成 `done`;`--resume` 从 git 推导进度(不读写 `pending_operation`);finishing-feature 以「清单 + trailer」做门禁、归档清单、一次 PR 回 trunk。

**Architecture:** 纯 prose + 文档变更:`finishing-worktree` 与 `finishing-feature` 整文件重写。落地检测是纯 git(`git log --grep='^Speccode-Sub: <分支>$'`,行首行尾锚定的正则——`--fixed-strings` 只是关掉正则,仍是子串匹配,会把标题互为前缀的子变更弄混),不新增 verb;`query-pr --number <位置>` 接受分支名(底层是 `gh pr view <ref>` / `glab mr view <ref>`),所以「按 head 查 PR」零引擎改动。验证 = 文本守卫(按处计数 + 整行钉)+ 真实临时仓库里的演练,全部放在 `tests/cli.test.mjs`。

**Tech Stack:** Node ≥ 24 内置模块(`node:test` / `node:assert`),真实 git 临时仓库(`tests/helpers/tmprepo.mjs`),引擎经 CLI。

## Global Constraints

- **引擎零改动**:`lib/`、`bin/` MUST NOT 有任何 diff;`CONTRACT_VERSION` 保持 2。不新增 verb。
- **lite 锚点段逐字不动**:两个 skill 的「引擎可用性」锚点段(10 行,以 `> **引擎可用性(lite 探测)**` 开头,位于第 6–15 行)MUST 与其余 skill 逐字节一致(`tests/lite.test.mjs` 钉死)。frontmatter 的 `---` 之后空一行再接锚点,锚点之后空一行再接正文。
- **锚点段 MUST 保留**:两个 skill 仍含带 `speccode ` 前缀的引擎调用(finishing-worktree:`reconcile` / `default-branch` / `parse-branch` / `read-memory` / `purge-memory` / `write-state` / `query-pr` / `repo-merge-config` / `feature-progress` / `run-hook`;finishing-feature:`read-config` / `parse-branch` / `reconcile` / `query-pr` / `repo-merge-config` / `run-hook` / `delete-state` / `purge-memory`)。
- **frontmatter 键集恰为 `{name, description}`**;`name` 等于目录名;`description` 不超过 1024 字符;第 1 行 `---`、第 2 行 `name: …`、第 3 行以 `description: ` 开头。
- **skills 与 references MUST NOT 出现**:宿主专用的提问工具名(如 AskUserQuestion)、`CLAUDE_PLUGIN_ROOT`、`general-purpose`、`subagent_type`、`TodoWrite`、`speccode.mjs <verb>` 形态、`config.trunk`、`code_intel_tools`、`知识库工具咨询`、`/全程用?中文/`。
- **既有守卫 MUST 继续通过**:`tests/cli.test.mjs:1140-1150` 要求 finishing-worktree 正文里 `purge-memory` 的首次出现位置早于 `worktree remove`——正文里任何 `worktree remove` 字面量(含兜底段的临时检出清理)都必须排在 purge 之后。
- **过渡期 state 步骤原样保留**:子分支 state 置 `completed`、父实体 children 门禁、reconcile 入口、purge-memory——由 remove-state-memory 统一移除;本计划 MUST NOT 删除它们。`pending_operation` 相关的读写 MUST 删除(字段本身留在形状契约里)。
- **路径锚定**:所有 `git worktree` 操作 `git -C <主仓根> …`;squash 与清单回写 `git -C <落点> …`;文档提交带路径限定;`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`。
- **trailer 格式固定**:代码块里的 trailer 行 MUST 恰为 `Speccode-Sub: <当前分支>`(单行、不带引号与句号),检测命令 MUST 用行首行尾锚定的正则 `git log --grep='^Speccode-Sub: <分支>$'`(MUST NOT 用 `--fixed-strings`:那仍是子串匹配,`…-cart` 会命中 `…-cart2` 的落地提交;分支名只含 `[a-z0-9/-]`,无正则元字符)。
- **文档提交一律带路径限定**(`git commit -m "…" -- <paths>`:清单回写、清单归档、trailer 补记);**落地提交(squash)MUST NOT 带路径限定**——`merge --squash` 之后不带路径的 `commit` 只提交索引,`-- .` 会把落点里与合并无关的未暂存改动一并带进落地提交并随 feature 上 trunk(终审在临时仓库复现);不 `git add -A`。
- 全量测试命令:`node --test ./tests/*.test.mjs`(MUST 用 glob 形式)。基线 311;本计划完成后 318(`tests/cli.test.mjs` 从 94 增到 101)。
- 文案规则:skill 正文用中文叙述 + MUST / MUST NOT / SHALL,与现有 skill 一致;错误消息、分支名、路径、verb 名保持原文。
- **测试里的临时仓库路径取真实路径**(`realpathSync(makeRepo())`);在 worktree 里用相对路径 `git worktree add` 时,相对路径按当前目录解析——建子变更 worktree 要用 `git -C <主仓根> worktree add …`(本计划的演练 fixture 已这样做)。

---

### Task 1: 守卫与演练(先写测试)

**Files:**
- Test: `tests/cli.test.mjs`(文件末尾追加 7 个用例:4 条文本守卫 + 3 条端到端演练)

**Interfaces:**
- Consumes: 既有的 `proseOf(md)` 辅助函数(文件末尾已有,Task 1 不重新定义)、`runCli` / `runCliStdin` / `makeRepo` / `sh`(`sh` 也已在文件里)。
- Produces: 7 个新用例。Task 2 落地 finishing-worktree 后,其中 2 个文本守卫转绿;Task 3 落地 finishing-feature 后,其余 2 个文本守卫转绿;3 个端到端演练在实现前就通过(验证 git 行为,回归保护)。`landingRepo()` 是演练的 fixture(主仓在 trunk + 编号 feature worktree 带清单 + 子变更 worktree 带两个提交)。

- [x] **Step 1: 写失败测试**

在 `tests/cli.test.mjs` 文件末尾(最后一个 `test(…)` 之后)追加下面这段:

````js

// Prose guards for the landing commands: presence of the load-bearing sentences, and per-site
// counts where a single command site regressing must not stay green.
function landingSkill(name) {
  return readFileSync(join(__dirname, '..', 'skills', name, 'SKILL.md'), 'utf8');
}
const countIn = (md, s) => md.split(s).length - 1;

test('finishing-worktree squashes onto the feature branch with a Speccode-Sub trailer and derives progress from git', () => {
  const md = landingSkill('finishing-worktree');
  for (const kept of [
    'Speccode-Sub: <当前分支>',                                   // the trailer line, verbatim
    "git -C <落点> log --grep='^Speccode-Sub: <当前分支>$' --format=%h", // landed = trailer on the target; ^…$ anchored (fixed-strings would still be a substring match)
    'MUST NOT 读写 state 的 `pending_operation`',                  // stateless resume
    '`--resume` 与不带参数的运行 MUST 走同一张表',
    'MUST NOT 在主仓检出上 `git checkout` 编号 feature 分支',
    '状态改成 `done`',                                            // checklist write-back
    '-- speccode/features/<父 slug>/feature.md',                  // path-limited write-back commit
    'MUST NOT 在用户不知情的情况下 stash',
    'git -C <主仓根> worktree add --detach <临时目录> <目标分支>',  // fallback B, anchored
    'merge --ff-only --autostash <落地提交>',
    "speccode query-pr --cwd . --number <当前分支>",            // resume by head
    'MUST NOT 写 `pending_operation`',
  ]) assert.ok(md.includes(kept), `finishing-worktree must say: ${kept}`);
  // every worktree removal goes through the main repo root
  assert.equal(countIn(md, 'git -C <主仓根> worktree remove'), 2, 'both worktree removals (sub-change, temp checkout) are anchored at the main repo root');
  assert.ok(!md.includes('`git worktree remove') && !md.includes('`worktree remove'), 'no un-anchored worktree remove');
  assert.equal(countIn(md, 'git -C <主仓根> worktree add'), 2, 'both worktree additions (rebuild hint, temp checkout) are anchored at the main repo root');
  assert.ok(!md.includes('`git worktree add'), 'no un-anchored worktree add');
  assert.equal(countIn(md, 'git -C <落点> merge --squash <当前分支>'), 1, 'the squash is run in the landing checkout');
  // every --grep sits inside one inline code span, and every such command is the anchored form without
  // --fixed-strings (that flag only turns the regex off; the match is still a substring match)
  const sites = [...md.matchAll(/`([^`\n]*--grep[^`\n]*)`/g)].map((m) => m[1]);
  assert.equal(sites.length, md.split('--grep').length - 1, 'every --grep occurrence sits inside one inline code span');
  for (const site of sites) {
    assert.ok(!site.includes('--fixed-strings'), `no detection command uses --fixed-strings (substring match), got: ${site}`);
    const args = site.match(/--grep='[^']*'/g) || [];
    assert.equal(args.length, site.split('--grep').length - 1, `every --grep takes a quoted pattern, got: ${site}`);
    for (const arg of args) {
      assert.ok(/^--grep='\^Speccode-Sub: [^`'$]+\$'$/.test(arg), `every detection site is the anchored form, got: ${arg}`);
    }
  }
  // presence alone let a single site regress: pin the trailer as a WHOLE LINE in the commit template,
  // and count every site that must carry the no-stash prohibition
  assert.ok(/\nSpeccode-Sub: <当前分支>\n/.test(md), 'the commit template ends with the bare trailer line (no quotes, no period)');
  assert.ok(!/Speccode-Sub: "<当前分支>"/.test(md), 'the trailer is never quoted');
  assert.ok(!/Speccode-Sub: <当前分支>\./.test(md), 'the trailer never ends with a period');
  assert.equal(countIn(md, 'MUST NOT 在用户不知情的情况下 stash'), 2, 'the no-stash prohibition appears in the fallback paragraph and in the guardrails');
  // Task 2 review (all plan defects, fixed in the plan): the shell must LEAVE the sub-change worktree
  // before it is removed (git -C moves git's cwd, not the shell's); the trunk path still passes both
  // gates and reaches 清理/收尾; resume-by-head precedes PR creation; the temp checkout is a defined,
  // state-derivable location; the dirty predicate covers staged and untracked paths; the derivation
  // rows keep the checklist condition; state → completed happens before the worktree is removed
  const cdIdx = md.indexOf('MUST 先 `cd <主仓根>`'), firstRemove = md.indexOf('git -C <主仓根> worktree remove');
  assert.ok(cdIdx !== -1 && cdIdx < firstRemove, 'the shell leaves the sub-change worktree before the first worktree remove');
  assert.ok(!md.includes('cwd 已在子变更 worktree 之外'), 'the false "cwd is already outside the worktree" assertion must not come back');
  assert.ok(md.indexOf('子分支 state 置 `completed`') < firstRemove, 'the transitional state write happens while the worktree (and its cwd) still exist');
  for (const kept of [
    '仍 MUST 经「变更文档检查」与「全量测试门禁」',
    'MERGED → 「清理」(含过渡期 state 置 `completed`)→「收尾」',
    '`--resume` 时先按 head 查 PR',
    'MUST NOT 重复建 PR',
    '`<临时目录>` 为绝对路径:`<worktree_dir>` 相对时是 `<主仓根>/<worktree_dir>/landing-tmp-<子 slug>`,绝对时是 `<worktree_dir>/landing-tmp-<子 slug>`',
    'worktree remove --force <临时目录>`(不在 `git worktree list` 里则跳过',
    'MUST NOT 按前缀批删',
    '不做「跳过 squash 直接快进」的捷径',
    '或旧式的 `<子 slug>`',
    '`gh pr list --head <当前分支> --state all`',
    '`--resume` 只认**落点上**的 trailer',
    '`git -C <落点> diff --name-only --cached`',
    '`git -C <落点> ls-files --others --exclude-standard`',
    '复测一律重做',
    '清单行未翻成 `done` 之前 MUST NOT 进入「清理」',
    '只在落点检出上补回写',
    '条目 `kind:"integration"`',
    '尚未建 PR → 重新呈现三项菜单',
    '确认已合并 → 「清理」→「收尾」→ 第 8 项',
    '`fetch & pull` 失败仅警告,不阻断',
    '跳过 state 置 `completed` 那一步',
    // final review: the two main-spec behaviours the rewrite had dropped, and the commit form
    '建议先执行 /speccode:syncing 与 /speccode:archiving',
    '没有 `done`/`cancelled` 之外的行时建议下一步 `/speccode:finishing-feature`',
    '本节凡 `git -C <落点>` 一律是 `git -C <临时目录>`',
    '存在且 `speccode/changes/<slug>/` 不存在 → 通过',
    '存在(不论归档目录是否也在)',
    '或手工登记 state 后重跑',
    '并列出每个子变更的状态',
    '落地提交 MUST NOT 带路径限定',
    '`git -C <落点> commit -m "<第一行>" -m "<来源句>" -m "Speccode-Sub: <当前分支>"`',
    '没有条目 → 报错「子变更分支没有 state 登记,无法确定落点——请经 /speccode:creating-feature 或 /speccode:creating-worktree 创建,或手工登记 state 后重跑」',
    '第 3 步保留了 worktree(来源不满足)→ 跳过本步',
    '兜底时在 `<临时目录>`)上复跑',
    ',"pr_number":<PR 号>}',
    '冲突 → 停止并解决',
  ]) assert.ok(md.includes(kept), `finishing-worktree must say: ${kept}`);
  assert.ok(md.indexOf('`--resume` 时先按 head 查 PR') < md.indexOf('pr_tool 建 PR'), 'the trunk resume-by-head rule precedes PR creation');
  assert.ok(!md.includes('跳过 squash 直接快进。'), 'no reuse shortcut for a leftover temp checkout (it would skip the re-test and could fast-forward a stale commit)');
  // the three-option menu must be presented BEFORE anything is pushed or created, or "保留 worktree" cannot be honoured
  assert.ok(md.indexOf('先向用户呈现第 5–7 项的三项菜单') !== -1 && md.indexOf('先向用户呈现第 5–7 项的三项菜单') < md.indexOf('同步 base'), 'the menu is presented before the sync/push/PR steps');
});

test('finishing-worktree keeps purge ahead of worktree remove and drops the pending_operation writes', () => {
  const md = landingSkill('finishing-worktree');
  // ordered by the COMMAND, not by the phrase: the purge step's own parenthetical mentions
  // "worktree remove" in prose, so a phrase-based index would pass with the steps swapped
  const purgeIdx = md.indexOf('purge-memory'), removeIdx = md.indexOf('git -C <主仓根> worktree remove');
  assert.ok(purgeIdx !== -1 && removeIdx !== -1 && purgeIdx < removeIdx, 'purge-memory must precede worktree remove');
  // the retired state write must not come back as an instruction (a prohibition line is fine)
  const body = proseOf(md);
  const mentions = body.split('\n').filter((l) => l.includes('pending_operation'));
  assert.ok(mentions.length >= 1, 'the skill states that pending_operation is not used');
  for (const line of mentions) assert.ok(/MUST NOT/.test(line), `every mention of pending_operation must be a prohibition, got: ${line.slice(0, 80)}`);
  // and count occurrences on a text that still contains prohibition lines: a read instruction that
  // shares a line with a MUST NOT, or opens with a prohibition phrase, must not slip through
  const whole = md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');
  const occurrences = whole.split('pending_operation').length - 1;
  const prohibitions = (whole.match(/MUST NOT (?:读写 state 的 |写 )`pending_operation`/g) || []).length;
  assert.ok(occurrences > 0 && occurrences === prohibitions, `every occurrence of pending_operation must be a prohibition (occurrences ${occurrences}, prohibitions ${prohibitions})`);
});

test('finishing-feature gates on the checklist plus trailers, archives the checklist, and resumes by head', () => {
  const md = landingSkill('finishing-feature');
  for (const kept of [
    '每行状态 MUST ∈ {`done`, `cancelled`}',
    "git -C <feature worktree 根> log --grep='^Speccode-Sub: <该行分支列的分支名>$' --format=%h",
    '先经 `/speccode:finishing-worktree --resume` 补齐',
    '两道门禁都过才放行',
    'speccode/archive/<YYYY-MM-DD>-<父 slug>-feature',
    '**绝不叠加第二个日期**',
    'git -C <feature worktree 根> commit -m "docs(speccode): archive feature <父 slug>" -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature',
    'MUST NOT 读写 state 的 `pending_operation`',
    "speccode query-pr --cwd . --number <feature 分支>",
    'MUST NOT 创建 `-complete` 分支',
    'HEAD MUST 已在 trunk',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
  assert.equal(countIn(md, 'git -C <主仓根> worktree remove'), 1, 'the feature worktree removal is anchored at the main repo root');
  // every --grep sits inside one inline code span, and every such command is the anchored form without
  // --fixed-strings (that flag only turns the regex off; the match is still a substring match)
  const sites = [...md.matchAll(/`([^`\n]*--grep[^`\n]*)`/g)].map((m) => m[1]);
  assert.equal(sites.length, md.split('--grep').length - 1, 'every --grep occurrence sits inside one inline code span');
  for (const site of sites) {
    assert.ok(!site.includes('--fixed-strings'), `no detection command uses --fixed-strings (substring match), got: ${site}`);
    const args = site.match(/--grep='[^']*'/g) || [];
    assert.equal(args.length, site.split('--grep').length - 1, `every --grep takes a quoted pattern, got: ${site}`);
    for (const arg of args) {
      assert.ok(/^--grep='\^Speccode-Sub: [^`'$]+\$'$/.test(arg), `every detection site is the anchored form, got: ${arg}`);
    }
  }
  assert.ok(!md.includes('`git checkout <default-branch>`'), 'no bare checkout of the default branch (the legacy form is written as git -C <主仓根> checkout <default-branch>)');
  assert.equal(countIn(md, 'git -C <主仓根> worktree add'), 0, 'finishing-feature never adds a worktree');
  // pin the sentences a MUST→SHOULD or a dropped suffix would weaken, not just their keywords
  assert.ok(md.includes('每个 `done` 行 MUST 能在 feature 分支上找到对应 trailer'), 'the trailer check for done rows is a MUST');
  assert.ok(md.includes('目标目录 `speccode/archive/<YYYY-MM-DD>-<父 slug>-feature`'), 'the archive target directory is defined with the -feature suffix');
  assert.ok(md.includes('每行状态 MUST ∈ {`done`, `cancelled`};'), 'the row-state set is closed (no in_progress)');
  // controller pre-check against the Task 2 review findings (same author, same blind spots): the shell
  // must LEAVE the feature worktree before it is removed and every --cwd . step must precede the
  // removal; resume enters at the poll by head; the reverse trailer check has an executable command;
  // <default-branch> is bound before use; the legacy switch-back and the trunk sync are anchored
  const firstRemove = md.indexOf('git -C <主仓根> worktree remove');
  const cdIdx = md.indexOf('MUST 先 `cd <主仓根>`');
  assert.ok(cdIdx !== -1 && cdIdx < firstRemove, 'the shell leaves the feature worktree before it is removed');
  for (const step of ['delete-state', 'purge-memory', 'onFeatureFinished']) {
    assert.ok(md.indexOf(step) !== -1 && md.indexOf(step) < firstRemove, `${step} runs while the feature worktree (and its cwd) still exist`);
  }
  for (const kept of [
    '跳过门禁、归档与第 1–4 项,直接从第 5 项的轮询继续',
    "git -C <feature worktree 根> log --format='%(trailers:key=Speccode-Sub,valueonly)'",
    '运行 `speccode default-branch --cwd .` 取 `branch` 字段,记作 `<default-branch>`',
    '续跑时经 pr_tool 按 head 查号',
    '`gh pr list --head <feature 分支> --state all`',
    'git -C <主仓根> checkout <default-branch>',
    'MUST NOT 自动再建一个',
    '(失败仅警告,不阻断)',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
  // Task 3 review (all plan defects): merged-on-resume goes to 收尾, not "report and exit"; the reverse
  // trailer check is scoped to THIS feature (git log without a range walks into trunk's history); legacy
  // switches back to trunk before branch -D; derive BEFORE the gates (the checklist is gone after the
  // archive); UNKNOWN row; dirty guard scoped per path; menu before push/PR; pre-trailer rows backfilled
  // only on explicit confirmation; the small executable gaps (mkdir/cp anchor, onPrOpened command, child
  // state lookup, HEAD not on trunk, half-done cleanup, not-landed hint)
  assert.ok(!md.includes('报告「feature 已交付」并退出'), 'a merged PR on resume must run 收尾, not report and exit');
  for (const kept of [
    '直接进「收尾」(从第 0 步 `cd <主仓根>` 开始',
    '只核对以 `worktree/<父编号>-` 开头的分支名',
    "log origin/<default-branch>..HEAD --format='%(trailers:key=Speccode-Sub,valueonly)'",
    '`branch -D` 之前 MUST 先按第 5 步切回 `<default-branch>`',
    '本节在「推导进度」表落在「清单目录存在(未归档)」且去向为「门禁 → 归档 → 建 PR」的那一行时全部执行',
    '按 head 查不到 PR(`state` 为 `UNKNOWN` 或 `ok:false`)',
    '仅当 `git -C <主仓根> status --porcelain -- speccode/features/<父 slug>` 非空时停止',
    'commit --allow-empty -m "chore: record landed sub-change (<分支名>)"',
    '先向用户呈现第 5–7 项的三项菜单',
    'mkdir -p <feature worktree 根>/speccode/archive',
    'cp -R <feature worktree 根>/speccode/features/<父 slug>/. ',
    '| speccode run-hook --cwd . --event onPrOpened',
    '省略时连同前面的逗号一起去掉',
    '旧式 → `features` 里 `branch` 以 `/<slug>` 结尾的条目',
    'MUST NOT 改变既有检出的 HEAD',
    '视为收尾进行到一半',
    '提示先经 `/speccode:finishing-worktree` 完成该子变更',
    '清单为空(没有数据行)且 feature 分支上没有本 feature 的 trailer → 放行',
    // re-review: no menu bypass after 保留 worktree; pathspec on the backfill commit; the half-done
    // rerun; the no-checklist legacy feature; origin ref fallback; archive overwrite rule
    '尚未建 PR → 回到「单 PR 流程」开头(重新呈现三项菜单',
    '-m "Speccode-Sub: <分支名>" -- speccode/features/<父 slug>`',
    '等于当前检出根 `$(git rev-parse --show-toplevel)` 的那一项不算',
    '或查到的 PR 已关闭未合并(`CLOSED`)',
    '清单未归档却有开着的 PR(异常)',
    '清单未归档却有已合并的 PR(异常)',
    'MUST NOT 归档或再建',
    'MUST NOT 自动归档或再建',
    '旧式集成分支无 worktree,跳过 worktree remove;否则',
    '从第 0 步 `cd <主仓根>` 开始,第 1 步已做过则跳过',
    '清单目录与归档目录都不存在(清单机制之前创建的旧式集成分支)',
    '`MERGED` → 同第 1 行进「收尾」',
    '查不到 → 同第 4 行的三选一',
    '向用户确认这是收尾进行到一半',
    '补记前 `git -C <feature worktree 根> status --porcelain -- speccode/features/<父 slug>` 非空',
    '不存在时先 `git -C <主仓根> fetch origin <default-branch>`',
    '同名文件以现清单为准',
    '已在第 4 步切回的只做 `fetch` + `pull`',
    '清单目录不存在(无清单的旧式集成分支)→ 跳过归档',
  ]) assert.ok(md.includes(kept), `finishing-feature must say: ${kept}`);
  assert.ok(md.indexOf('## 推导进度') < md.indexOf('## 门禁'), 'progress is derived before the gates run (the checklist no longer exists after the archive)');
  assert.ok(md.indexOf('先向用户呈现第 5–7 项的三项菜单') < md.indexOf('同步 base'), 'the menu is presented before the sync/push/PR steps');
});

test('finishing-feature never instructs a pending_operation write or a -complete branch', () => {
  const md = landingSkill('finishing-feature');
  const body = proseOf(md);
  const mentions = body.split('\n').filter((l) => l.includes('pending_operation'));
  assert.ok(mentions.length >= 1, 'the skill states that pending_operation is not used');
  for (const line of mentions) assert.ok(/MUST NOT/.test(line), `every mention of pending_operation must be a prohibition, got: ${line.slice(0, 80)}`);
  // and count occurrences on a text that still contains prohibition lines: a read instruction that
  // shares a line with a MUST NOT, or opens with a prohibition phrase, must not slip through
  const whole = md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');
  const occurrences = whole.split('pending_operation').length - 1;
  const prohibitions = (whole.match(/MUST NOT (?:读写 state 的 |写 )`pending_operation`/g) || []).length;
  assert.ok(occurrences > 0 && occurrences === prohibitions, `every occurrence of pending_operation must be a prohibition (occurrences ${occurrences}, prohibitions ${prohibitions})`);
  // the two retired operations are named as prohibitions, never as instructions
  assert.ok(md.includes('MUST NOT 创建 `-complete` 分支'), 'no -complete branch is ever created');
  assert.ok(md.includes('MUST NOT 执行 `git rm --cached` 类文档剥离'), 'no document stripping');
  for (const line of body.split('\n').filter((l) => l.includes('-complete') || l.includes('git rm --cached'))) {
    assert.ok(/MUST NOT/.test(line), `every mention of -complete / git rm --cached must be a prohibition, got: ${line.slice(0, 80)}`);
  }
});

// End-to-end rehearsals of the landing commands' git facts in a real temporary repository:
// squash with a trailer inside the feature worktree, exact trailer detection, the checklist
// write-back, the "already landed" derivation, the finishing-feature gate and the archive move.
// They run their own git commands (the anchored forms the skills prescribe) against real repos.
function landingRepo() {
  // main checkout on trunk + a numbered feature worktree with a checklist + a sub-change worktree
  const repo = realpathSync(makeRepo());
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const mainRoot = dirname(sh(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
  assert.equal(mainRoot, repo);
  const feature = 'feature/a1b2c3d4-checkout-flow';
  const sub = 'worktree/a1b2c3d4-cart';
  const slug = 'a1b2c3d4-checkout-flow';
  const subSlug = 'a1b2c3d4-cart';
  sh(repo, '-C', mainRoot, 'worktree', 'add', '.speccode/worktrees/feature/a1b2c3d4-checkout-flow', '-b', feature, trunk);
  const featureWt = join(repo, '.speccode', 'worktrees', feature);
  mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
  writeFileSync(join(featureWt, 'speccode', 'features', slug, 'feature.md'), [
    `# feature/${slug} — 清单文档`, '', '## 子变更状态表', '',
    '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|',
    `| ${subSlug} | ${sub} | — | in_progress | 购物车 |`, '',
  ].join('\n'));
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): feature ${slug} - checklist`);
  // the sub-change worktree is cut with the anchored form (relative paths resolve against the cwd)
  sh(featureWt, '-C', mainRoot, 'worktree', 'add', '.speccode/worktrees/worktree/a1b2c3d4-cart', '-b', sub, feature);
  const subWt = join(repo, '.speccode', 'worktrees', 'worktree', 'a1b2c3d4-cart');
  writeFileSync(join(subWt, 'cart.md'), 'cart\n');
  sh(subWt, 'add', 'cart.md'); sh(subWt, 'commit', '-m', 'feat: cart');
  writeFileSync(join(subWt, 'cart.md'), 'cart v2\n');
  sh(subWt, 'commit', '-am', 'feat: cart v2');
  return { repo, trunk, mainRoot, feature, sub, slug, subSlug, featureWt, subWt };
}

test('landing a sub-change: squash with the Speccode-Sub trailer inside the feature worktree, then exact detection and the checklist write-back', () => {
  const { repo, trunk, mainRoot, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo();
  const landed = (ref) => sh(ref, 'log', `--grep=^Speccode-Sub: ${sub}$`, '--format=%h');
  // before: no trailer on the feature branch; the sub-change branch is an ancestor (not landed)
  assert.equal(landed(featureWt), '', 'nothing landed yet');
  // the squash, in the feature worktree, with the trailer (finishing-worktree "squash 并提交")
  sh(featureWt, 'merge', '--squash', sub);
  sh(featureWt, 'commit', '-m', `feat: add cart (${sub})\n\nSub-change of ${feature}, squashed from ${sub}.\n\nSpeccode-Sub: ${sub}`);
  const tip = sh(featureWt, 'rev-parse', '--short', 'HEAD');
  // exact detection: hits the landing commit. The hazardous direction is a sibling whose title
  // STARTS WITH this one (cart2 after cart, or cart after cart2): the query for `cart` must return
  // only cart's commit, never cart2's — the skill derives "already landed" from this query, so a
  // false positive would skip the squash, flip the row to done and delete the worktree.
  assert.equal(landed(featureWt), tip, 'the trailer is found on the feature branch');
  const sibling = 'worktree/a1b2c3d4-cart2';
  sh(featureWt, 'commit', '--allow-empty', '-m', `feat: cart2 (${sibling})\n\nSub-change of ${feature}, squashed from ${sibling}.\n\nSpeccode-Sub: ${sibling}`);
  assert.equal(landed(featureWt), tip, 'a landed sibling whose title starts with this one is NOT matched');
  assert.equal(sh(featureWt, 'log', `--grep=^Speccode-Sub: ${sibling}$`, '--format=%s').trim(), `feat: cart2 (${sibling})`, 'and the sibling is found by its own query');
  // control: --fixed-strings only disables regex, it is still a substring match — this is why the
  // skill MUST NOT use it
  assert.notEqual(sh(featureWt, 'log', '--fixed-strings', `--grep=Speccode-Sub: ${sub}`, '--format=%h'), tip, '--fixed-strings would wrongly match the sibling too');
  assert.deepEqual(sh(featureWt, 'log', '--format=%(trailers:key=Speccode-Sub,valueonly)').split('\n').map((l) => l.trim()).filter(Boolean).sort(), [sub, sibling].sort(), 'git reads both trailers back');
  // ancestry is useless after a squash — the trailer is the only link (sh throws on a non-zero exit)
  let ancestor = true; try { sh(featureWt, 'merge-base', '--is-ancestor', sub, feature); } catch { ancestor = false; }
  assert.equal(ancestor, false, 'the sub-change branch is not an ancestor of the feature after the squash');
  // the main checkout never moved
  assert.equal(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), trunk);
  // checklist write-back: the row flips to done, committed with a path limit
  const checklistPath = join(featureWt, 'speccode', 'features', slug, 'feature.md');
  let checklist = readFileSync(checklistPath, 'utf8');
  checklist = checklist.replace(`| ${subSlug} | ${sub} | — | in_progress | 购物车 |`, `| ${subSlug} | ${sub} | — | done | 购物车 |`);
  writeFileSync(checklistPath, checklist);
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): checklist ${slug} - land a1b2c3d4-cart`, '--', `speccode/features/${slug}/feature.md`);
  assert.ok(sh(featureWt, 'show', `${feature}:speccode/features/${slug}/feature.md`).includes(`| done | 购物车 |`), 'the row is done on the feature branch');
  // cleanup, then the "already landed" derivation holds: trailer present, worktree gone
  sh(repo, 'worktree', 'remove', '--force', subWt);
  sh(repo, 'branch', '-D', sub);
  assert.notEqual(landed(featureWt), '');
  assert.ok(!existsSync(subWt), 'the sub-change worktree is gone');
  assert.ok(existsSync(featureWt), 'the feature worktree stays');
  sh(repo, 'worktree', 'remove', '--force', featureWt); sh(repo, 'branch', '-D', feature);
  rmSync(repo, { recursive: true, force: true });
});

test('the old landing form is refused by git when the feature is checked out in its own worktree', () => {
  const { repo, trunk, feature, featureWt } = landingRepo();
  const r = spawnSync('git', ['checkout', feature], { cwd: repo, encoding: 'utf8' });
  assert.notEqual(r.status, 0, 'git refuses to check out a branch that is held by another worktree');
  assert.match(r.stderr, /already used by worktree/);
  assert.equal(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), trunk, 'the main checkout is unchanged');
  sh(repo, 'worktree', 'remove', '--force', join(repo, '.speccode', 'worktrees', 'worktree', 'a1b2c3d4-cart'));
  sh(repo, 'worktree', 'remove', '--force', featureWt); sh(repo, 'branch', '-D', feature); sh(repo, 'branch', '-D', 'worktree/a1b2c3d4-cart');
  rmSync(repo, { recursive: true, force: true });
});

test('the finishing-feature gate: every row done or cancelled, every done row with its trailer; the four cases and the empty table', () => {
  const { repo, feature, sub, slug, subSlug, featureWt, subWt } = landingRepo();
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const sibling = 'worktree/a1b2c3d4-cart2';
  const siblingSlug = 'a1b2c3d4-cart2';
  const checklistPath = join(featureWt, 'speccode', 'features', slug, 'feature.md');
  const landedOnFeature = (branch) => sh(featureWt, 'log', `--grep=^Speccode-Sub: ${branch}$`, '--format=%h') !== '';
  const trailersOnFeature = () => sh(featureWt, 'log', '--format=%(trailers:key=Speccode-Sub,valueonly)').split('\n').map((t) => t.trim()).filter(Boolean);
  const writeChecklist = (rows) => {
    mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
    writeFileSync(checklistPath, ['# feature/' + slug + ' — 清单文档', '', '## 子变更状态表', '',
      '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|', ...rows.map((r) => `| ${r[0]} | ${r[1]} | — | ${r[2]} | |`), '',
    ].join('\n'));
  };
  // the gate the skill prescribes, modelled row by row (finishing-feature「门禁」第 1–2 条)
  const gate = () => {
    const text = readFileSync(checklistPath, 'utf8');
    const rows = text.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| 子变更 |') && !l.startsWith('|---'))
      .map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).filter((cells) => cells.length === 5);
    const blocked = [];
    for (const [subName, branch, , state] of rows) {   // cells: 子变更 | 分支 | 依赖 | 状态 | 说明
      const landed = landedOnFeature(branch);
      if (state === 'done' && !landed) {
        blocked.push(`${subName}: done without trailer`);
      } else if (state !== 'done' && landed) {
        blocked.push(`${subName}: trailer without done`);
      } else if (state !== 'done' && state !== 'cancelled') {
        blocked.push(`${subName}: ${state}`);
      }
    }
    // the reverse direction (finishing-feature「门禁」第 2 条): every trailer of THIS feature on the branch
    // must map to a row — scoped to the parent id, because `git log` without a range walks into trunk's
    // history, where other features' landing trailers live once they merge
    const ours = trailersOnFeature().filter((t) => t.startsWith('worktree/a1b2c3d4-'));
    const rowBranches = new Set(rows.map((r) => r[1]));
    const orphan = ours.filter((t) => !rowBranches.has(t)).map((t) => `${t}: trailer without a row`);
    if (!rows.length) return orphan.length ? 'BLOCK: ' + orphan.join('; ') : 'PASS: empty table';
    blocked.push(...orphan);
    return blocked.length ? 'BLOCK: ' + blocked.join('; ') : 'PASS';
  };
  // case 0: an empty table with nothing landed passes
  writeChecklist([]);
  assert.equal(gate(), 'PASS: empty table', 'an empty table passes');
  // case 1: a row still in progress, nothing landed → blocks on the row state
  writeChecklist([[subSlug, sub, 'in_progress']]);
  assert.equal(gate(), `BLOCK: ${subSlug}: in_progress`, 'an in_progress row blocks');
  // case 2: done without a trailer → blocks (the write-back must never run ahead of the landing)
  writeChecklist([[subSlug, sub, 'done']]);
  assert.equal(gate(), `BLOCK: ${subSlug}: done without trailer`, 'a done row without its trailer blocks');
  // case 3: landed (trailer on the feature branch) but the row is not done → blocks as an inconsistency
  sh(featureWt, 'merge', '--squash', sub);
  sh(featureWt, 'commit', '-m', `feat: add cart (${sub})\n\nSub-change of ${feature}, squashed from ${sub}.\n\nSpeccode-Sub: ${sub}`);
  writeChecklist([[subSlug, sub, 'in_progress']]);
  assert.equal(gate(), `BLOCK: ${subSlug}: trailer without done`, 'a landed sub-change whose row is not done blocks');
  // case 4: a cancelled row whose sub-change never landed passes; an in-progress sibling blocks even when another row is done
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'cancelled']]);
  assert.equal(gate(), 'PASS', 'done with trailer + cancelled passes');
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'planned']]);
  assert.equal(gate(), `BLOCK: ${siblingSlug}: planned`, 'every row is checked, not only the first');
  // a landed sibling whose title starts with the first one must not satisfy the first one's done row
  sh(featureWt, 'commit', '--allow-empty', '-m', `feat: cart2 (${sibling})\n\nSub-change of ${feature}, squashed from ${sibling}.\n\nSpeccode-Sub: ${sibling}`);
  writeChecklist([[subSlug, sub, 'in_progress'], [siblingSlug, sibling, 'done']]);
  assert.equal(gate(), `BLOCK: ${subSlug}: trailer without done`, 'the sibling trailer does not satisfy the first row');
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'done']]);
  assert.equal(gate(), 'PASS', 'each done row is satisfied by its own trailer');
  assert.equal(landedOnFeature('worktree/a1b2c3d4-car'), false, 'a query for a prefix of a landed title finds nothing');
  // a cancelled row whose sub-change DID land is an inconsistency too: the code is on the feature branch,
  // so the row must say done (trailer ⟺ done, no cancelled exemption — the skill text has no exemption either)
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'cancelled']]);
  assert.equal(gate(), `BLOCK: ${siblingSlug}: trailer without done`, 'a cancelled row with a trailer blocks');
  // a trailer INHERITED FROM TRUNK: another feature's landing commit is on trunk, then trunk is merged
  // into this feature. An unscoped `git log` reaches it; the scoped reverse check must ignore it
  writeFileSync(join(repo, 'from-trunk.txt'), 'x\n');
  sh(repo, 'add', 'from-trunk.txt');
  sh(repo, 'commit', '-m', 'feat: checkout of another flow (worktree/deadbeef-zeta)\n\nSpeccode-Sub: worktree/deadbeef-zeta', '--', 'from-trunk.txt');
  sh(featureWt, 'merge', '--no-edit', '-m', `merge ${trunk} into the feature`, trunk);
  assert.ok(trailersOnFeature().includes('worktree/deadbeef-zeta'), 'an unscoped git log reaches the trailer that trunk inherited from another feature');
  writeChecklist([[subSlug, sub, 'done'], [siblingSlug, sibling, 'done']]);
  assert.equal(gate(), 'PASS', 'the scoped reverse check ignores trailers that belong to other features');
  writeChecklist([[subSlug, sub, 'done']]);
  assert.equal(gate(), 'BLOCK: worktree/a1b2c3d4-cart2: trailer without a row', 'a trailer of this feature with no checklist row at all blocks');
  writeChecklist([]);
  assert.equal(gate(), 'BLOCK: worktree/a1b2c3d4-cart2: trailer without a row; worktree/a1b2c3d4-cart: trailer without a row', 'an empty table does not hide landed sub-changes');
  // the archive move the skill prescribes, with the -feature suffix, commits cleanly (path-limited)
  mkdirSync(join(featureWt, 'speccode', 'archive'), { recursive: true });
  sh(featureWt, 'mv', `speccode/features/${slug}`, `speccode/archive/2026-11-30-${slug}-feature`);
  sh(featureWt, 'commit', '-m', `docs(speccode): archive feature ${slug}`, '--', `speccode/features/${slug}`, `speccode/archive/2026-11-30-${slug}-feature`);
  assert.ok(existsSync(join(featureWt, 'speccode', 'archive', `2026-11-30-${slug}-feature`, 'feature.md')), 'the checklist is archived under the -feature directory');
  assert.ok(!existsSync(join(featureWt, 'speccode', 'features', slug)), 'the live checklist directory is gone');
  sh(repo, 'worktree', 'remove', '--force', subWt); sh(repo, 'worktree', 'remove', '--force', featureWt);
  sh(repo, 'branch', '-D', feature); sh(repo, 'branch', '-D', sub);
  rmSync(repo, { recursive: true, force: true });
});
````

- [x] **Step 2: 运行确认失败**

Run: `node --test --test-name-pattern="finishing-worktree squashes|keeps purge ahead|finishing-feature gates|never instructs a pending_operation|landing a sub-change|old landing form is refused|finishing-feature gate" tests/cli.test.mjs`
Expected: FAIL,7 个用例里 **4 个失败、3 个通过**——
- 失败的 4 个是文本守卫:`finishing-worktree must say: Speccode-Sub: <当前分支>` / `every mention of pending_operation must be a prohibition, got: …`(两条——分别抓到旧 finishing-worktree 的 `--resume` 读 state 行与旧 finishing-feature 的「阻塞等待」行) / `finishing-feature must say: 每行状态 MUST ∈ {…}`
- 通过的 3 个是端到端演练(`landing a sub-change…` / `the old landing form is refused…` / `the finishing-feature gate…`)——它们验证的是 git 的行为与测试自己的门禁逻辑,不读 skill 正文,在实现前就通过是有意的(回归保护,和 feature-worktree 子变更的做法一致)。真正先红后绿的是文本守卫。

- [x] **Step 3: 提交**

```bash
git commit -m "test(engine): guard the landing commands and rehearse the squash, trailer and checklist flip" -- tests/cli.test.mjs
```

---

### Task 2: finishing-worktree 重写

**Files:**
- Modify: `skills/finishing-worktree/SKILL.md`(整文件替换)
- Test: `tests/cli.test.mjs`(Task 1 已追加)

**Interfaces:**
- Consumes: verb `parse-branch`(当前分支 `kind` 为 `sub` / `legacy`,`parentId` / `title`)、`reconcile --advance-pr`、`default-branch`、`resolve-worktree-dir`、`purge-memory`、`write-state`、`feature-progress`、`query-pr --number <位置>`(接受分支名)、`repo-merge-config`、`delete-state`、`run-hook`。
- Produces: 重写后的 `finishing-worktree`。Task 3 的 finishing-feature 门禁依赖它写入清单的 `done` 行与落地提交的 trailer。

- [x] **Step 1: 整文件替换**

把 `skills/finishing-worktree/SKILL.md` 整文件替换为下面的内容(第 6–15 行是锚点段,与原文逐字节相同):

````markdown
---
name: finishing-worktree
description: "Finish a sub-change: squash it onto its feature branch with a Speccode-Sub trailer, flip the checklist row to done, clean up the worktree (PR to trunk for trunk targets; stateless --resume) (完成子变更) Interact in the user's language; ask when it cannot be determined."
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

完成一个子变更并落地到它的 feature 分支(目标为 trunk 时走 PR)。支持 `--resume`;**没有挂起状态字段**——每次运行都从 git 与清单推导进度,再从第一个未完成的步骤继续。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;引擎缺失 → 打印「本命令依赖编排引擎(state/对账/PR),lite 模式不可用;已中止,未做任何改动」并中止(不做任何 git/state/记忆操作)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. HEAD 必须在子变更分支(非 trunk):当前分支经 `speccode parse-branch --cwd . --branch <当前分支>` 解析,`kind` MUST 为 `sub`(编号)或 `legacy`(旧式);`kind` 为 `feature` → 报错「本命令完成的是子变更,不是 feature;feature 用 finishing-feature」并退出。本命令始终在子变更 worktree 内运行:子变更的 worktree 与分支已随清理删除时,无法再对它运行——「已落地」以 trailer 与清单 `done` 行为准,不需要重跑。
3. `speccode reconcile --cwd . --advance-pr`;`conflicts` 非空 → 报告并退出(恒应为空,出现即异常)。`orphans` 里有本子变更自己的残留 worktree(`landing-tmp-` 临时检出除外——「落点检查」会移除重建)→ 提示先清理(不阻断)。在其返回的 `features` 里找 `branch` 等于 `<当前分支>` 的条目(没有读 state 的 verb,reconcile 的结果就是 state 的只读视图);没有条目 → 报错「子变更分支没有 state 登记,无法确定落点——请经 /speccode:creating-feature 或 /speccode:creating-worktree 创建,或手工登记 state 后重跑」并退出(缺省 trunk 会绕过它的 feature);条目 `kind:"integration"`(旧式父实体)→ 同样报错「本命令完成的是子变更,不是 feature;feature 用 finishing-feature」并退出;否则读取其 `merge_target`(始终运行 `speccode default-branch --cwd .` 取 `branch` 字段,记作 `<default-branch>`;`merge_target` 缺省即它;下文把最终目标记作 `<目标分支>`)。
4. 取主仓根:`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;取 worktree 根:`speccode resolve-worktree-dir --cwd .` 取 `dir` 字段(`<worktree_dir>`,约定相对**仓库根**;git 把相对路径解析到当前工作目录,所以下文凡向 git 传路径一律用 `git -C <主仓根>` 与绝对路径)。
5. 名字:`<父 slug>` = `<目标分支>` 的 slug 段,`<子 slug>` = `<当前分支>` 的 slug 段(两条路径相同)。编号路径(解析结果 `kind:"sub"`):`parentId` 即 `<父编号>`、`title` 即 `<子标题>`,`<父标题>` = `<目标分支>` 经 `parse-branch` 的 `title`。清单文件是 `<落点>/speccode/features/<父 slug>/feature.md`(`<落点>` 见「判定落点」;旧式路径清单可能不存在,不存在则跳过回写)。
6. 读记忆 `speccode read-memory --cwd . --branch <当前分支>`(过渡期;返回非 null 时作上下文参考)。

## 判定落点(目标分支是什么形态)

`git -C <主仓根> worktree list --porcelain` 里找分支名等于 `<目标分支>` 的那一行:

- 目标为 trunk(`<目标分支>` = `default-branch` 的 `branch`)→ 不走本地 squash:跳过「推导进度」,**仍 MUST 经「变更文档检查」与「全量测试门禁」**,再进「trunk 路径」。
- **编号 feature**(`<目标分支>` 经 `parse-branch` 为 `kind:"feature"`)MUST 有 worktree:有 → 落点 = 该 worktree 的路径;没有 → 报错「feature worktree 不存在,请先重建」并打印 `git -C <主仓根> worktree add <worktree_dir>/<目标分支> <目标分支>`,退出。MUST NOT 改在主仓落地。
- **旧式分支**(`kind:"legacy"`)有 worktree → 落点 = 该 worktree 的路径;没有(旧式集成分支,检出在主仓)→ 落点 = `<主仓根>`,MUST 先确认主仓检出在 `<目标分支>` 上(`git -C <主仓根> rev-parse --abbrev-ref HEAD`),不在 → `git -C <主仓根> checkout <目标分支>`。

下文把落点检出记作 `<落点>`。

## 推导进度(`--resume` 与首次运行相同)

在落点检出上查 `git -C <落点> log --grep='^Speccode-Sub: <当前分支>$' --format=%h`(行首行尾锚定的正则——MUST NOT 用 `--fixed-strings`,那仍是子串匹配,`…-cart` 会命中 `…-cart2`),按结果分派:

| 观察到 | 含义 | 从哪继续 |
|---|---|---|
| 有 trailer,子变更 worktree 仍存在,清单行已是 `done`(或清单不存在) | 回写已做,清理未做 | 复测 → 清理 → 收尾 |
| 有 trailer,子变更 worktree 仍存在,清单行不是 `done` | 回写未做或失败 | 复测 → 回写清单 → 清理 → 收尾 |
| 有 trailer,子变更 worktree 已不存在 | 清理已做 | 清单行已是 `done`(或清单不存在)→ 报告「已落地」(落地提交短 sha)并退出,MUST NOT 创建提交或改动任何文件;清单行不是 `done` → 只在落点检出上补回写(带路径限定),不 squash、不清理 |
| 无 trailer,子变更分支存在 | 尚未落地 | 变更文档检查 → 测试门禁 → squash → … |
| 无 trailer,子变更分支在 git 中已不存在 | 无法落地 | 报错「找不到子变更分支,无法落地」并退出 |

复测一律重做:无状态续跑无法得知上一轮是否复测过,重跑只多花一次全量测试。

`--resume` 与不带参数的运行 MUST 走同一张表;MUST NOT 读写 state 的 `pending_operation`(残留值忽略)。

## 变更文档检查(Tier 0 防线)

`speccode/archive/<YYYY-MM-DD>-<slug>/` 存在且 `speccode/changes/<slug>/` 不存在 → 通过;`speccode/changes/<slug>/` 存在(不论归档目录是否也在)→ 打印 warn-only 警告「建议先执行 /speccode:syncing 与 /speccode:archiving」后继续(警告 MUST NOT 阻断);都缺失 → 警告「本分支疑似未走文档链(vibe coding),成果将无法回溯」并向用户提问(给出选项)是否继续,用户确认才继续,警告不硬阻断。`<slug>` = 当前分支名的 slug 段。

## 全量测试门禁

按标记文件探测测试命令(既有探测表);均无 → 询问用户或明确跳过。在**子变更 worktree** 内全量运行;子变更 worktree 有未提交改动 → 报告并停止。失败 → 展示摘要并停止,不进入落地。

## 本地 squash 路径(目标为 feature 分支)

### 落点检查

落点检出有已暂存改动(`git -C <落点> diff --name-only --cached` 非空——目标分支已分叉时的三方合并对任何已暂存改动都拒绝,无关文件也算),或未暂存/未跟踪文件与 squash 要写入的文件重叠(`git -C <落点> diff --name-only` ∪ `git -C <落点> ls-files --others --exclude-standard` 与 `git -C <落点> diff --name-only <目标分支>...<当前分支>` 有交集——未跟踪的同名文件同样被拒绝覆盖)→ git 会拒绝合并。此时 MUST 报告并停止;向用户说明后,经用户**明确同意**可改走「临时检出兜底」:`<临时目录>` 为绝对路径:`<worktree_dir>` 相对时是 `<主仓根>/<worktree_dir>/landing-tmp-<子 slug>`,绝对时是 `<worktree_dir>/landing-tmp-<子 slug>`(放在 `<worktree_dir>` 下,快进之前中断时对账会把这个未登记的 detached worktree 当孤儿暴露,不会静默遗留);`<临时目录>` 已存在(`git -C <主仓根> worktree list --porcelain` 里有它,或目录已在工作区)→ 一律先按「清理」第 6 项移除再重建(未登记的残留目录直接删除):快进之前落点上没有 trailer,临时检出里的 squash 提交随时可以重做,而子变更分支在上次之后可能有新提交(复测失败后的修复),复用旧提交会把过期的结果快进上去;复测也一律重做,不做「跳过 squash 直接快进」的捷径。在 `git -C <主仓根> worktree add --detach <临时目录> <目标分支>` 里做下面的 squash 与复测(复测 `cd <临时目录>` 跑),`<落地提交>` = 临时检出里 squash 提交的 sha;再让落点 `git -C <落点> merge --ff-only --autostash <落地提交>`——快进要求落点 HEAD 仍是临时检出的基点,`--ff-only` 被拒(落点在这期间前进过)→ 停止并报告,落地提交仍在临时检出里,重跑会移除后重新 squash;临时检出在「清理」第 6 项移除。与 squash 无关的未跟踪文件不阻塞。MUST NOT 在用户不知情的情况下 stash。

### squash 并提交

走「临时检出兜底」时本节凡 `git -C <落点>` 一律是 `git -C <临时目录>`——落点上此时有已暂存的用户改动,在落点上提交会把它们连同 trailer 一起提交。

`git -C <落点> merge --squash <当前分支>`;冲突 → 停止并解决(路径 A 在落点;兜底时在 `<临时目录>` 里,或先把 `<目标分支>` 合进子变更分支后重跑——重跑会重建临时检出),解决后的提交 MUST 用下面的信息模板(带 trailer)——`--resume` 只认**落点上**的 trailer。提交信息固定为下面的形状(第一行按子变更的性质选 `feat|fix|refactor|chore`,一句话说清做了什么;空行;一句来源;空行;trailer 单独一行):

```
<feat|fix|refactor|chore>: <一句话> (<当前分支>)

Sub-change of <目标分支>, squashed from <当前分支>.

Speccode-Sub: <当前分支>
```

trailer 行 MUST 恰为 `Speccode-Sub: <当前分支>`,不带引号、不带句号、不换行——检测靠行首行尾锚定的正则精确命中(前缀相同的其他子变更不会被误匹配;`--fixed-strings` 做不到这一点)。第一行的一句话说清子变更做了什么(取自归档的 proposal 或清单的说明列),不要照抄子变更分支的提交标题堆砌。

提交命令:`git -C <落点> commit -m "<第一行>" -m "<来源句>" -m "Speccode-Sub: <当前分支>"`(或等价的多行 `-F` 形式)。落地提交 MUST NOT 带路径限定——`merge --squash` 之后索引里就是 squash 的结果,不带路径的 `commit` 只提交索引;带路径限定(如 `-- .`)会把落点里与合并无关的未暂存改动一并带进落地提交并随 feature 上 trunk。

### 复测

在落点检出(兜底时在 `<临时目录>`)上复跑全量测试;失败 → 停止,保留现场(落地提交已在落点或临时检出上,未推送),提示调查。MUST NOT 回滚落地提交。

### 回写清单

清单文件存在时:把「子变更状态表」中该子变更的行(`子变更` 列 = `<父编号>-<子标题>`,或旧式的 `<子 slug>`)状态改成 `done`,说明列保留;没有该行 → 追加 `| <父编号>-<子标题> | <当前分支> | — | done | <一句话> |`(旧式路径的子变更列写 `<子 slug>`)。回写前该文件有未提交改动 → 报告并先请用户处理(路径限定的提交会把它们一并带进去)。提交信息 `docs(speccode): checklist <父 slug> - land <子 slug>`,**带路径限定**:

```bash
git -C <落点> add speccode/features/<父 slug>/feature.md
git -C <落点> commit -m "docs(speccode): checklist <父 slug> - land <子 slug>" -- speccode/features/<父 slug>/feature.md
```

该提交 MUST NOT 写进清单的变更记录。回写失败 MUST NOT 回滚落地提交:报告并提示手工补行(`--resume` 会补做);清单行未翻成 `done` 之前 MUST NOT 进入「清理」。回写完成后进「清理」→「收尾」(推导表第 3 行的补回写除外:补完报告后退出,不进「清理」与「收尾」)。

## trunk 路径(目标为 trunk)——菜单恰好三项

`--resume` 时先按 head 查 PR(`speccode query-pr --cwd . --number <当前分支>`,该位置接受分支名):MERGED → 「清理」→「收尾」→ 第 8 项;仍开 → 跳过第 1–4 项,直接从第 5 项的轮询继续(轮询同样按 head 查,`<PR 号>` 未知时省略);CLOSED/CONFLICTING → 同第 5 项报错退出;查不到(`state` 为 UNKNOWN 或 `ok:false`)→ 提示用户:确认已合并 → 「清理」→「收尾」→ 第 8 项;给出 PR 号 → 以该号查询;尚未建 PR → 重新呈现三项菜单;MUST NOT 自行假定,MUST NOT 重复建 PR。首次运行:**先向用户呈现第 5–7 项的三项菜单**——选第 5 或第 6 项才执行第 1–4 项;选第 7 项(保留 worktree)不推送、不建 PR、不清理,直接结束(之后重跑按本段规则进入):

1. 同步 base:`git push origin <default-branch>`;non-fast-forward → 中止提示处理分叉。
2. 建 PR 前探测:`speccode repo-merge-config --cwd .`;`squashOnly:false` → 打印警告「建议在仓库设置启用 squash-only 合并」+ 指路,不阻断;`config:null` → 静默(无法探测)。
3. `git push -u origin <当前分支>`;pr_tool 建 PR(base=trunk);`pr_tool=none` → 打印等效命令并中止。
4. onPrOpened 钩子(payload 带 pr_number)。
5. **PR+等待**:每 30s `speccode query-pr --cwd . --number <PR 号>`,超时 30min;MERGED → 「清理」(含过渡期 state 置 `completed`)→「收尾」(钩子 payload 加 `"pr_number":<PR 号>`,报告写「已合并进 trunk」)→ 第 8 项;CLOSED/CONFLICTING → 报错退出;UNKNOWN 连续 3 次中止;**超时 → 只打印 PR 链接并提示「合并后重跑 `/speccode:finishing-worktree --resume`」,MUST NOT 写 `pending_operation`**。
6. **PR+不等待**:过渡期 state 置 `pr_open` + pr_number,不清理不阻塞。
7. **保留 worktree**:不合并不清理,state 不动。
8. 任一合并完成路径(MERGED)后:主仓检出的 HEAD 在 trunk(编号 feature 不占主仓)→ `git -C <主仓根> fetch origin` 与 `git -C <主仓根> pull --ff-only`;不在 trunk(用户的私人分支)→ 只 `fetch origin`,MUST NOT 改变既有检出的 HEAD;旧式集成分支检出在主仓时先 `git -C <主仓根> checkout <default-branch>`(有未提交改动先报告并请用户处理);`fetch & pull` 失败仅警告,不阻断。

## 清理(两条路径共用)

0. 先离开子变更 worktree:本命令一直在子变更 worktree 内运行,`git -C` 只切换 git 的工作目录、不切换 shell 的 cwd——第 3 步会删除当前目录,所以 MUST 先 `cd <主仓根>`(复测时 `cd` 进了 `<临时目录>` 的同样先离开),之后带 `--cwd .` 的调用才有有效的 cwd;全程用 `git -C`。
1. 过渡期:`speccode purge-memory --cwd . --branch <当前分支>`(MUST 先于 worktree remove——显式、可报告的清理)。
2. 过渡期:子分支 state 置 `completed` + `completed_at`(经 `speccode write-state --cwd . --branch <当前分支> --json-stdin` 读后整写;**父实体 MUST NOT 被写**)。
3. `git -C <主仓根> worktree remove --force <子变更 worktree 路径>`(路径取自 state 登记或 `git worktree list`;来源限定:路径在 `<worktree_dir>` 下 ∪ state 登记;不满足 → 原样保留并说明)。
4. 第 3 步保留了 worktree(来源不满足)→ 跳过本步并说明(分支仍被该 worktree 检出,git 拒绝删除);否则 `git -C <主仓根> branch -D <当前分支>`;询问是否删远端分支(有远端时)。
5. `git -C <主仓根> worktree prune`。
6. 兜底的临时检出:按「落点检查」的定义拼出 `<临时目录>`,不论本轮是否走了兜底都执行——无状态续跑分不清上一轮是否走过;只删本子变更自己的那一个,MUST NOT 按前缀批删(并行落地的另一个子变更可能正用着它的临时检出):`git -C <主仓根> worktree remove --force <临时目录>`(不在 `git worktree list` 里则跳过;目录残留在工作区则直接删除)。

## 收尾(两条路径共用)

1. 过渡期:`speccode feature-progress --cwd . --branch <目标分支>` 取进度。
2. onWorktreeFinished 钩子(无 PR 时去掉 `pr_number` 字段连同前面的逗号;有 PR 时 payload 带 `"pr_number":<PR 号>`;`<PR 号>` 取本次建 PR 的返回,续跑时经 pr_tool 按 head 查号——`gh pr list --head <当前分支> --state all` / `glab mr list --source-branch <当前分支> --all`(默认只列开着的,合并后的 PR 要带状态参数)——仍取不到则省略该字段并在报告里说明):
   ```bash
   echo '{"command":"finishing-worktree","feature_branch":"<目标分支>","worktree_branch":"<当前分支>","pr_number":<PR 号>}' | speccode run-hook --cwd . --event onWorktreeFinished
   ```
   输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。
3. 状态报告:子变更已落地到 `<目标分支>`(落地提交短 sha;trunk 路径写「已合并进 trunk」)、清单行已翻成 `done`(squash 路径;trunk 路径无清单回写,略去此项)、feature 进度 = 清单里 `done` 行数 / 总行数(清单不存在时按父实体 children 派生),并列出每个子变更的状态;没有 `done`/`cancelled` 之外的行时建议下一步 `/speccode:finishing-feature`,否则建议下一个待办子变更经 `/speccode:creating-worktree` 开始。不写分支记忆(分支记忆已随清理消亡)。

## 丢弃路径(仅显式要求;两条路径共用)

展示分支名、完整 commit 列表、worktree 路径 → 用户逐字输入 `discard` → 「清理」(跳过 state 置 `completed` 那一步;不落地、不建 PR)+ 过渡期 `speccode delete-state --cwd . --branch <当前分支>`(父实体 children 不动——slug 保留供重开)。

## 护栏

- MUST NOT 在主仓检出上 `git checkout` 编号 feature 分支(它检出在自己的 worktree 里)。
- 落地提交的 trailer MUST NOT 省略、MUST NOT 改写格式;检测「已落地」只认 trailer。
- 回写清单 MUST 带路径限定,绝不在子变更 worktree 内改清单。
- MUST NOT 自行回滚已做的 squash 提交;失败就停,`--resume` 续跑。
- MUST NOT 在用户不知情的情况下 stash 用户改动。
````

- [x] **Step 2: 运行确认通过(本任务范围)**

Run: `node --test --test-name-pattern="finishing-worktree squashes|keeps purge ahead|old landing form is refused" tests/cli.test.mjs`
Expected: PASS,3 个用例通过(两个 finishing-worktree 守卫由红转绿;「旧落地形式被 git 拒绝」演练本来就通过)

此时全量套件里有 2 个预期的失败——finishing-feature 的两个文本守卫,要等 Task 3 落地才转绿;MUST NOT 为了让它们通过而修改 finishing-feature 或任何测试。

Run: `node --test --test-name-pattern="memory lifecycle wording" tests/cli.test.mjs`
Expected: PASS(既有的 purge-before-remove 守卫)

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs`
Expected: PASS

- [x] **Step 3: 提交**

```bash
git commit -m "feat(skills): land sub-changes onto the feature branch with a Speccode-Sub trailer and a stateless resume" -- skills/finishing-worktree/SKILL.md
```

---

### Task 3: finishing-feature 重写

**Files:**
- Modify: `skills/finishing-feature/SKILL.md`(整文件替换)
- Test: `tests/cli.test.mjs`(Task 1 已追加)

**Interfaces:**
- Consumes: Task 2 落地后的清单 `done` 行与 trailer;verb `parse-branch`、`reconcile`、`query-pr --number <位置>`、`repo-merge-config`、`delete-state`、`purge-memory`、`run-hook`。
- Produces: 重写后的 `finishing-feature`。

- [x] **Step 1: 整文件替换**

把 `skills/finishing-feature/SKILL.md` 整文件替换为下面的内容(第 6–15 行是锚点段,与原文逐字节相同):

````markdown
---
name: finishing-feature
description: "Finish a feature: gate on the checklist (every row done with a Speccode-Sub trailer), archive the checklist, single PR from the feature branch to trunk, clean up the feature worktree (stateless --resume) (完成 feature) Interact in the user's language; ask when it cannot be determined."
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

feature 的终局:归档清单,feature 分支 → trunk 一次 PR,清理 feature worktree。在 **feature worktree** 内运行(旧式集成分支则在主仓检出上运行)。支持 `--resume`;**没有挂起状态字段**——每次运行都从 git 与 PR 状态推导进度。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;引擎缺失 → 打印「本命令依赖编排引擎(state/对账/PR),lite 模式不可用;已中止,未做任何改动」并中止(不做任何 git/state/记忆操作)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. 当前检出的分支经 `speccode parse-branch --cwd . --branch <当前分支>` 解析,`kind` MUST 为 `feature`(编号 feature)或 `legacy`(旧式集成分支);`kind` 为 `sub` → 报错「本命令完成的是 feature,不是子变更;子变更用 finishing-worktree」并退出。下文记当前分支为 `<feature 分支>`,其 slug 段为 `<父 slug>`(编号 feature 即 `<父编号>-<父标题>`)。本命令始终在 feature 的检出里运行:feature worktree 与分支已随收尾删除时,无法再对它运行——「已交付」以 trunk 上的合并提交为准,不需要重跑。
3. `speccode reconcile --cwd . --advance-pr`;`conflicts` 非空 → 报告并退出;`orphans` 中有本 feature 的**子变更**残留 worktree → 提示先清理(等于当前检出根 `$(git rev-parse --show-toplevel)` 的那一项不算——父实体 state 删除后对账会把本 feature 自己的 worktree 列为孤儿,它由「收尾」第 4 步移除)。在其返回的 `features` 里找 `branch` 等于 `<feature 分支>` 的条目,下文称父实体条目。
4. 取主仓根与 worktree 根(同 creating-worktree「前置」第 3 步):`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<feature worktree 根>` = 当前检出的根 `$(git rev-parse --show-toplevel)`(旧式集成分支即 `<主仓根>`);凡向 git 传路径一律 `git -C <主仓根>` / `git -C <feature worktree 根>` 与绝对路径。运行 `speccode default-branch --cwd .` 取 `branch` 字段,记作 `<default-branch>`。
5. 过渡期:父实体条目的 `kind` MUST 为 `"integration"`,否则——若 `features` 里已无本分支的条目、且按 head 查到 PR 已合并(归档目录存在与否都算——无清单的旧式集成分支没有归档目录)→ 向用户确认这是收尾进行到一半(父实体 state 已删、PR 已合并;`kind:"legacy"` 分不开旧式集成分支与同形态的旧式子变更分支),确认后视为收尾进行到一半(第 1 步 `delete-state` 已做),直接进「收尾」(同「推导进度」表第 1 行:从第 0 步 `cd <主仓根>` 开始,第 1 步已做过则跳过;PR 状态按「推导进度」段的按 head 查询判定;各步幂等:目标已不存在则跳过);其他情况报错「本命令仅适用于 feature 分支,子变更用 finishing-worktree」并退出。旧式集成分支的 state 自 creating-feature 起就带 `kind:"integration"`;编号 feature 的 state 由 creating-feature 登记(同 `kind`,不带 `worktree` 字段)。

## 推导进度(`--resume` 与首次运行相同)

先按 head 查 PR:`speccode query-pr --cwd . --number <feature 分支>`(该位置接受分支名)。`--resume` 与不带参数的运行 MUST 走同一张表,MUST NOT 读写 state 的 `pending_operation`(残留值忽略):

| 观察到 | 含义 | 从哪继续 |
|---|---|---|
| 清单目录 `speccode/features/<父 slug>/` 不存在,归档目录(`speccode/archive/` 下以 `-<父 slug>-feature` 结尾)存在,且 PR 已合并(`MERGED`) | 归档已做,PR 已合并,收尾未做——本命令只能在 feature 的检出里运行(「前置」第 2 步),检出与本地分支还在就说明收尾没做完;收尾做完后它们已被删除,无法再对本命令运行 | 跳过门禁、归档与第 1–7 项,直接进「收尾」(从第 0 步 `cd <主仓根>` 开始;`<PR 号>` 按 head 查,取不到则省略) |
| 归档目录存在,PR 开着 | 归档已做,PR 未合并 | 跳过门禁、归档与第 1–4 项,直接从第 5 项的轮询继续(按 head 查;`<PR 号>` 未知时省略) |
| 归档目录存在,PR 被关闭或冲突 | PR 不可合并 | 报错退出,提示处理后重开 PR,MUST NOT 自动再建一个 |
| 归档目录存在,按 head 查不到 PR(`state` 为 `UNKNOWN` 或 `ok:false`) | 归档已做,PR 未建或查询失败 | 提示用户三选一,MUST NOT 自行假定、MUST NOT 重复建 PR:已合并 → 「收尾」;仍开(给出 PR 号,或修复登录后重查)→ 第 5 项的轮询;尚未建 PR → 回到「单 PR 流程」开头(重新呈现三项菜单,选第 5/6 项才执行第 1–4 项) |
| 清单目录存在(未归档),且按 head 查不到 PR(`UNKNOWN`/`ok:false`)或查到的 PR 已关闭未合并(`CLOSED`) | 尚未归档 | 门禁 → 归档 → 建 PR |
| 清单目录存在(未归档),按 head 查到 PR 开着或冲突(`OPEN`/`CONFLICTING`) | 清单未归档却有开着的 PR(异常) | 报错:先关闭该 PR 再重跑(归档提交还不在 PR 里),MUST NOT 归档或再建 |
| 清单目录存在(未归档),按 head 查到 PR 已合并(`MERGED`) | 清单未归档却有已合并的 PR(异常) | 报错并列出该 PR,请用户决定后续(补归档的后续 PR 或手工归档),MUST NOT 自动归档或再建 |
| 清单目录与归档目录都不存在(清单机制之前创建的旧式集成分支) | 无清单——没有「归档」这一步,进度只看按 head 查到的 PR | `MERGED` → 同第 1 行进「收尾」;PR 开着 → 第 5 项的轮询;被关闭或冲突 → 同第 3 行报错退出;其余(未建 PR;查不到 → 同第 4 行的三选一,确认尚未建才走这里)→ 只跑「门禁」第 3 条(过渡期 state 门禁)→ 跳过归档 → 建 PR |

## 门禁(清单为准,过渡期加一道 state)

本节在「推导进度」表落在「清单目录存在(未归档)」且去向为「门禁 → 归档 → 建 PR」的那一行时全部执行,落在「无清单」那一行时只执行第 3 条;归档目录已存在时清单文件已随归档移走,MUST 跳过本节(表中各行已写明)。

1. **清单门禁**:读清单 `<feature worktree 根>/speccode/features/<父 slug>/feature.md` 的「子变更状态表」:每行状态 MUST ∈ {`done`, `cancelled`};每个 `done` 行 MUST 能在 feature 分支上找到对应 trailer——`git -C <feature worktree 根> log --grep='^Speccode-Sub: <该行分支列的分支名>$' --format=%h` 非空(分支列为 `—` 的行按 `<父编号>-<子标题>` 拼出 `worktree/<…>`,旧式按 `<type>/<slug>`)。清单为空(没有数据行)且 feature 分支上没有本 feature 的 trailer → 放行(有 trailer 而表为空按第 2 条反向检查阻止)。
2. **不一致即阻止**:清单说 `done` 而无 trailer → 阻止,逐行列出,提示「先经 `/speccode:finishing-worktree --resume` 补齐」后退出。MUST NOT 自动改清单。例外:该子变更的分支与 worktree 已不存在(本机制之前落地的历史子变更,`--resume` 无从补齐)时,列出这些行,经用户确认后(补记前 `git -C <feature worktree 根> status --porcelain -- speccode/features/<父 slug>` 非空 → 先按护栏停止并请用户处理)在 feature 分支上为每个补一个带 trailer 的空提交:`git -C <feature worktree 根> commit --allow-empty -m "chore: record landed sub-change (<分支名>)" -m "Speccode-Sub: <分支名>" -- speccode/features/<父 slug>`(带路径限定——旧式集成分支是在用户的主仓里提交,不带路径限定会把用户已暂存的改动一并带进补记提交;该目录按护栏必须干净,提交仍是空的),再重跑本命令。反向一并查:feature 分支上全部落地提交的 trailer(`git -C <feature worktree 根> log --format='%(trailers:key=Speccode-Sub,valueonly)'`,空行忽略)里每个分支名都 MUST 对应一个 `done` 行。`git log` 不带范围会一路走到 trunk 的历史——别的 feature 落地后 trailer 会随合并留在 trunk 上,不属于本清单:编号 feature 只核对以 `worktree/<父编号>-` 开头的分支名,其余忽略;旧式集成分支把范围限定为 `git -C <feature worktree 根> log origin/<default-branch>..HEAD --format='%(trailers:key=Speccode-Sub,valueonly)'`(`origin/<default-branch>` 不存在时先 `git -C <主仓根> fetch origin <default-branch>`,仍不存在则报错)。有 trailer 而清单行不是 `done` → 同样阻止并列出,提示「先经 `/speccode:finishing-worktree --resume` 补齐」。行状态不在集合内且无 trailer(尚未落地)→ 阻止并提示先经 `/speccode:finishing-worktree` 完成该子变更。
3. **过渡期 state 门禁**:父实体 `children` 全 `completed`(有 slug 无子 state = `pending`);任一 `pending` / `in_progress` / `pr_open` → 阻止并列出(pr_open 附 PR 号)。两道门禁都过才放行。子 state 的定位:编号 feature 的 slug → `worktree/<slug>`;旧式 → `features` 里 `branch` 以 `/<slug>` 结尾的条目。

## 归档清单

清单目录不存在(无清单的旧式集成分支)→ 跳过归档;否则 `mkdir -p <feature worktree 根>/speccode/archive`;目标目录 `speccode/archive/<YYYY-MM-DD>-<父 slug>-feature`(`-feature` 后缀避免与子变更归档目录撞名;**绝不叠加第二个日期**)。目标已存在 → `cp -R <feature worktree 根>/speccode/features/<父 slug>/. <feature worktree 根>/speccode/archive/<YYYY-MM-DD>-<父 slug>-feature/`,再 `git -C <feature worktree 根> rm -r -q speccode/features/<父 slug>`,不报错;否则 `git -C <feature worktree 根> mv speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature`。提交(带路径限定):

```bash
git -C <feature worktree 根> add speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature
git -C <feature worktree 根> commit -m "docs(speccode): archive feature <父 slug>" -- speccode/features/<父 slug> speccode/archive/<YYYY-MM-DD>-<父 slug>-feature
```

## 单 PR 流程(feature → trunk)——菜单恰好三项

首次运行:**先向用户呈现第 5–7 项的三项菜单**(归档提交已在 feature 分支上,尚未推送)——选第 5 或第 6 项才执行第 1–4 项;选第 7 项不建 PR、不推送、不清理,直接结束(之后重跑时按「推导进度」表进入——经「查不到 PR」那一行确认尚未建 PR 后重新呈现菜单)。`--resume` 按「推导进度」表进入。

1. 同步 base:`git -C <主仓根> push origin <default-branch>`;non-fast-forward → 中止提示处理分叉。
2. 建 PR 前探测:`speccode repo-merge-config --cwd .`;`squashOnly:false` → 打印警告「建议在仓库设置启用 squash-only 合并」+ 指路,不阻断;`config:null` → 静默(无法探测)。
3. `git -C <主仓根> push -u origin <feature 分支>`;pr_tool 建 PR(base=`<default-branch>`, head=`<feature 分支>`);`pr_tool=none` → 打印等效命令并中止。
4. onPrOpened 钩子(payload 带 pr_number;失败仅警告,不阻断):
   ```bash
   echo '{"command":"finishing-feature","feature_branch":"<feature 分支>","pr_number":<PR 号>}' | speccode run-hook --cwd . --event onPrOpened
   ```
5. **PR+等待**:每 30s `speccode query-pr --cwd . --number <PR 号>`,超时 30min;MERGED → 「收尾」;CLOSED/CONFLICTING → 报错退出;UNKNOWN 连续 3 次中止;**超时 → 只打印 PR 链接并提示「合并后重跑 `/speccode:finishing-feature --resume`」,MUST NOT 写 `pending_operation`**。
6. **PR+不等待**:只报告 PR 链接,不清理不阻塞(过渡期不写 state 的 `pr_open`——父实体 state 只做身份登记,状态由子分支与 trailer 派生)。
7. **保留 worktree**:不建 PR,不推送,不清理。

## 收尾(PR MERGED 后)

0. 先离开 feature worktree:本命令在其中运行,`git -C` 只切换 git 的工作目录、不切换 shell 的 cwd——第 4 步会删除当前目录,所以 MUST 先 `cd <主仓根>`,之后带 `--cwd .` 的调用才有有效的 cwd;全程用 `git -C`。
1. 过渡期:`speccode delete-state --cwd . --branch <feature 分支>`(父实体 state;已不存在则跳过;子分支 state 已随各自 finishing-worktree 完成)。
2. 过渡期:`speccode purge-memory --cwd . --branch <feature 分支>`(父记忆在主仓,终局清理;MUST 先于 worktree remove;已不存在则跳过)。
3. onFeatureFinished 钩子(有 PR 时 payload 加 `"pr_number":<PR 号>`;`<PR 号>` 取本次建 PR 的返回,续跑时经 pr_tool 按 head 查号——`gh pr list --head <feature 分支> --state all` / `glab mr list --source-branch <feature 分支> --all`(默认只列开着的,合并后的 PR 要带状态参数)——仍取不到则省略该字段并在报告里说明,省略时连同前面的逗号一起去掉):
   ```bash
   echo '{"command":"finishing-feature","feature_branch":"<feature 分支>","pr_number":<PR 号>}' | speccode run-hook --cwd . --event onFeatureFinished
   ```
   输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。
4. 清理 feature worktree 与本地分支:旧式集成分支无 worktree,跳过 worktree remove;否则 `git -C <主仓根> worktree remove --force <feature worktree 根>`(已不存在则跳过)。然后 `git -C <主仓根> branch -D <feature 分支>`(已不存在则跳过;远端分支保留作历史;**旧式集成分支检出在主仓时,`branch -D` 之前 MUST 先按第 5 步切回 `<default-branch>`**——git 拒绝删除当前检出的分支)→ `git -C <主仓根> worktree prune`。
5. 编号 feature:主仓检出的 HEAD MUST 已在 trunk(不占主仓)——是 → `git -C <主仓根> fetch origin` 与 `git -C <主仓根> pull --ff-only`(失败仅警告,不阻断);不是(用户的私人分支)→ 报告并保持不动(MUST NOT 改变既有检出的 HEAD),只 `fetch origin`、跳过 `pull`。旧式集成分支检出在主仓时先 `git -C <主仓根> checkout <default-branch>`(主仓检出有未提交改动时先报告并请用户处理)再 `fetch` + `pull`;已在第 4 步切回的只做 `fetch` + `pull`。
6. 打印:feature 已交付,`<feature 分支>` 已合并进 trunk(PR 链接;续跑时取不到 PR 号则写分支名)。不写记忆(父记忆已清理;摘要直接呈现在报告里)。

## 护栏

- MUST NOT 在清单门禁或 state 门禁未过时归档或建 PR。
- MUST NOT 创建 `-complete` 分支,MUST NOT 执行 `git rm --cached` 类文档剥离。
- 归档提交 MUST 带路径限定;绝不叠加第二个日期前缀;目标已存在不整目录替换,同名文件以现清单为准。
- MUST NOT 在用户不知情的情况下 stash 用户改动。编号 feature:feature worktree 有未提交改动 → 报告并停止(收尾第 4 步会连带删掉它们;路径限定的归档提交也会把清单目录下的改动一并带进去)。旧式集成分支(检出就是用户的主仓,常带与本需求无关的未提交改动;本命令对它全程路径限定,也不删 worktree):仅当 `git -C <主仓根> status --porcelain -- speccode/features/<父 slug>` 非空时停止并请用户处理,其余未提交改动不阻塞(切回 trunk 时按「收尾」第 5 步处理)。
- 清单与 trailer 不一致时 MUST NOT 自动改清单。
````

- [x] **Step 2: 运行确认通过**

Run: `node --test --test-name-pattern="finishing-worktree squashes|keeps purge ahead|finishing-feature gates|never instructs a pending_operation|landing a sub-change|old landing form is refused|finishing-feature gate" tests/cli.test.mjs`
Expected: PASS,7 个用例全部通过

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs`
Expected: PASS

- [x] **Step 3: 提交**

```bash
git commit -m "feat(skills): gate finishing-feature on the checklist and trailers, archive the checklist before the trunk PR" -- skills/finishing-feature/SKILL.md
```

---

### Task 4: 文档与收尾验证

**Files:**
- Modify: `AGENTS.md`(第 50 行的一句、第 79 行整行)
- Modify: `CHANGELOG.md`(`[Unreleased]` 小节加两条 BREAKING)

**Interfaces:**
- Consumes: Task 1–3 的全部产出。
- Produces: 开发文档与变更日志反映新的收尾流程;一份验证结论。

- [x] **Step 1: AGENTS.md**

第 50 行,把下面的旧句替换为新句:

````markdown
**收尾命令尚未改造**:`finishing-worktree` 现行正文仍会在主仓 `git checkout <merge_target>`,编号 feature 的子变更要等后续子变更 `landing`(改造 finishing-worktree / finishing-feature)落地后才能收尾。
````
````markdown
**收尾(trailer 检测)**:`finishing-worktree` 把子变更 squash 到 feature 分支(编号 feature 在其 worktree 内做,旧式集成分支在主仓做),落地提交带 trailer `Speccode-Sub: <子变更分支全名>`;「已落地」只认 trailer(`git log --grep='^Speccode-Sub: <分支>$'`,锚定正则),清单状态行是派生视图;`--resume` 从 git 与清单推导进度,不读写 `pending_operation`。
````

第 79 行(「单 PR 直通 trunk」)整行替换为:

````markdown
- **单 PR 直通 trunk(按 merge_target 路由)**:v0.1 的「先 PR→display 合并、再基于 merge commit 建 `<feature>-complete`、剥离文档 `git rm --cached` + `commit --amend`、再 PR→trunk」双 PR 流程与临时收尾分支已移除。v3 起普通需求由 finishing-worktree 按 state 的 `merge_target`(缺省 trunk)直接 PR → trunk;大需求 opt-in 集成分支,子分支本地 squash 汇入,终局 finishing-feature 一次 PR(集成分支 → trunk,children 全 completed 门禁)。阻塞等合并,超时把挂起态写进分支 state 的 `pending_operation`,`--resume` 续跑。
````
````markdown
- **单 PR 直通 trunk(按 merge_target 路由)**:v0.1 的「先 PR→display 合并、再基于 merge commit 建 `<feature>-complete`、剥离文档 `git rm --cached` + `commit --amend`、再 PR→trunk」双 PR 流程与临时收尾分支已移除。子变更由 finishing-worktree 按 state 的 `merge_target` 路由:目标为 trunk(`merge_target` 缺省)→ 直接 PR → trunk;目标为 feature 分支(编号 feature 的子变更,`creating-worktree` 登记 `merge_target`)→ 本地 squash 到 feature 分支(带 `Speccode-Sub` trailer,翻清单行)。feature 由 finishing-feature 收尾:门禁 = 清单所有行 `done`/`cancelled` 且每个 `done` 行在 feature 分支上有 trailer(过渡期同时看父实体 children 全 completed),先归档清单到 `speccode/archive/<日期>-<slug>-feature/`,再 feature 分支 → trunk 一次 PR;合并后清理 feature worktree,主仓 HEAD 本来就在 trunk。阻塞等合并,超时只提示重跑 `--resume`(无状态续跑,按 head 分支查 PR)。
````

- [x] **Step 2: CHANGELOG**

在 `CHANGELOG.md` 的 `[Unreleased]` 小节里,以 `- Changed: **BREAKING** \`exploring\` 的出口` 开头的那一条之后插入下面两行(与前后条目之间不空行):

````markdown
- Changed: **BREAKING** `finishing-worktree` 的本地 squash 改在 feature 分支的检出里做(编号 feature 即其 worktree;不再在主仓 `checkout` 目标分支)——落地提交带 trailer `Speccode-Sub: <子变更分支全名>`,「子变更已落地」改为只认 trailer(`git log --grep='^Speccode-Sub: <分支>$'`,锚定正则),清单状态行翻成 `done` 并带路径限定提交;`--resume` 改为无状态续跑(从 git 与清单推导进度)。升级路径:目标检出有已暂存改动、或有与 squash 写入路径重叠的未暂存/未跟踪文件时先停下处理,或经确认走临时检出 + `merge --ff-only --autostash`;没有 state 登记的手工分支现在会被拒绝(先经 `creating-feature` / `creating-worktree` 创建,或登记 state)。
- Changed: **BREAKING** `finishing-feature` 的门禁与归档——门禁改为「清单所有行 `done`/`cancelled` 且每个 `done` 行有 trailer」(过渡期同时看父实体 children),先把清单归档到 `speccode/archive/<日期>-<slug>-feature/`,再 feature 分支 → trunk 一次 PR;合并后清理 feature worktree。`pending_operation` 字段不再被两个收尾命令读写(字段保留、值被忽略)。升级路径:清单与 trailer 不一致时先经 `finishing-worktree --resume` 补齐;升级前已落地的子变更(清单行 `done` 但没有 trailer、分支与 worktree 已不存在)在终局时经确认用带 trailer 的空提交补记;等待 PR 超时后重跑 `--resume`,按 head 分支查 PR。
````

- [x] **Step 3: 运行确认通过**

Run: `node --test ./tests/*.test.mjs 2>&1 | tail -9`
Expected: `fail 0`,`tests` 合计 318(311 + `tests/cli.test.mjs` 新增 7)

- [x] **Step 4: 提交**

```bash
git commit -m "docs: describe the trailer-based landing flow in AGENTS.md and CHANGELOG" -- AGENTS.md CHANGELOG.md
```

- [x] **Step 5: 提交树复核**

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only 00d30e9..HEAD -- lib bin`
Expected: **无输出**(`00d30e9` 是本子变更 worktree 当前顶端,计划提交前的最后一个提交)

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only 00d30e9..HEAD -- skills`
Expected: 恰好 2 个文件:`skills/finishing-worktree/SKILL.md`、`skills/finishing-feature/SKILL.md`

Run: `node bin/speccode.mjs contract-version --cwd .`
Expected: 输出含 `"contractVersion":2`

把 Step 3–5 的实际输出写入任务完成注记;任一项不符预期即停下报告,不自行扩大改动范围。
