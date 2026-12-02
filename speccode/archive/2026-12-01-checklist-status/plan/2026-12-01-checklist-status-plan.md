# checklist-status Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让清单的变更记录成为可执行的门禁——条目带归属标签 `- [ ] (<子 slug>) …`、确认 / 驳回有记法,`finishing-worktree` 落地前拦本子变更的待确认条目、`finishing-feature` 拦全表;`/speccode:status` 重写为按位置自适应的只读派生报告(子变更内 / feature 内 / 总览),数据全部来自 git 与清单文档;`/speccode:testing` 只合 feature 分支通过后的引导按剩余 `planned` 行分别引导。

**Architecture:** 纯 prose + 文档变更,引擎零改动。门禁与 status 都是「`git show <分支>:speccode/features/<slug>/feature.md` 读清单 + 解析」:待确认条目 = 「变更记录」段里以 `- [ ]` 开头的行,归属 = 紧跟复选框的括号标签(无标签 = feature 级);status 的位置判定也按清单推导(当前分支上有清单 → feature 内;被某个在飞 feature 的清单分支列收录 → 子变更内;否则总览),lite 与完整模式同一套规则;在飞 feature = 本地分支上带清单的(已归档的分支上不再有清单,自然不在列)。过渡期的 state 行(对账 / `lint-state` / 滞留记忆)作为单独标注的块置于派生报告之后。验证 = 文本守卫(整句钉 + 按处计数 + 段落顺序)+ 两个真实临时仓库演练(条目解析、归属、两道门禁的判定与确认 / 驳回后的放行、从分支读清单不受工作区副本影响;在飞 feature 的发现、位置判定、worktree 归并)。

**Tech Stack:** Node ≥ 24 内置模块(`node:test` / `node:assert`),真实 git 临时仓库(`tests/helpers/tmprepo.mjs`),引擎经 CLI。

## Global Constraints

- **引擎零改动**:`lib/`、`bin/` MUST NOT 有任何 diff;`CONTRACT_VERSION` 保持 2;不新增 verb。status 所需 verb 均已存在(`read-config` / `reconcile` / `default-branch` / `resolve-worktree-dir` / `lint-state` / `list-memory`)。
- **lite 锚点段逐字不动**:`status` 的「引擎可用性」锚点段(10 行,以 `> **引擎可用性(lite 探测)**` 开头,位于第 6–15 行)MUST 与其余 skill 逐字节一致(`tests/lite.test.mjs` 钉死)。本计划用 `@@ANCHOR@@` 指代这 10 行——落盘时从 `skills/proposing/SKILL.md` 第 6–15 行原样复制,MUST NOT 手打。frontmatter 的 `---` 之后空一行再接锚点,锚点之后空一行再接正文。
- **frontmatter 键集恰为 `{name, description}`**;`name` 等于目录名 `status`;`description` 不超过 1024 字符;第 1 行 `---`、第 2 行 `name: status`、第 3 行以 `description: ` 开头。
- **skills 与 references MUST NOT 出现**:宿主专用的提问工具名(如 AskUserQuestion)、`CLAUDE_PLUGIN_ROOT`、`general-purpose`、`subagent_type`、`TodoWrite`、`speccode.mjs <verb>` 形态、`config.trunk`、`code_intel_tools`、`知识库工具咨询`、`/全程用?中文/`。
- **条目格式固定**:变更记录条目 `- [ ] (<子 slug>) <YYYY-MM-DD> <正文>`;归属判定 MUST NOT 用正文里的子变更名推断;无标签 = feature 级;驳回 = `- [x]` + 正文以「已驳回:」开头,条目 MUST NOT 删除。
- **两道门禁只读**:finishing-worktree 经 `git show` 读 feature 分支上的清单,finishing-feature 在 feature 的检出里读(其护栏保证检出无未提交改动);两者 MUST NOT 自动改清单;没有清单 → 跳过;每次运行重新读取。
- **status 只读**:正文 MUST NOT 出现任何写 verb 的调用形式(`speccode write-state` / `write-memory` / `delete-state` / `purge-memory` / `rename-memory`),MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD;过渡期唯一保留的既有自愈是对账的 `--advance-pr`。MUST NOT 渲染 `pending_operation`。
- **清单模板仍是五段**:`概要` / `约定` / `子变更状态表` / `留给 proposing 的细节` / `变更记录`;新增的说明都放在「约定」段内。既有守卫钉住的条目(「测试来源」「测试命令」两条占位、「状态取值:」一行含五个状态词)MUST NOT 改动。
- **既有钉子 MUST 继续满足**:`finishing-worktree` 的 `仍 MUST 经「变更文档检查」与「全量测试门禁」`、`finishing-feature` 的 `两道门禁都过才放行`、testing 守卫里除本计划明确重切的那一条之外的全部钉子,以及 template 守卫里除明确重切的 AGENTS 对账那一条之外的全部钉子(status 改为派生报告之后在过渡期块里对账,lite 模式不对账)。finishing-feature 的门禁条目从 3 条变 4 条:新条目插在第 2 位,原第 2、3 条顺延为 3、4,lead-in 的「只执行第 3 条」改为「只执行第 4 条」。
- **路径锚定**:凡向 git 传路径一律 `git -C <主仓根>`;`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;读清单:finishing-worktree 的门禁与 status 一律 `git -C <主仓根> show <分支>:speccode/features/<slug>/feature.md`,finishing-feature 的门禁在 feature 的检出里读(其护栏保证检出无未提交改动)。
- 全量测试命令:`node --test ./tests/*.test.mjs`(MUST 用 glob 形式)。基线 324;本计划完成后 330(`tests/cli.test.mjs` 从 106 增到 112)。
- 文案规则:skill 正文用中文叙述 + MUST / MUST NOT / SHALL,与现有 skill 一致;错误消息、分支名、路径、verb 名保持原文。
- **测试里的临时仓库路径取真实路径**(`realpathSync(makeRepo())`);所有 worktree 都用 `git -C <仓库根> worktree add …` 创建。

---

### Task 1: 失败测试先行

**Files:**
- Modify: `tests/cli.test.mjs`(三处:(a) testing 守卫里重切一条钉子;(b) template 守卫里重切 AGENTS 对账那一条钉子(status 不再在入口对账);(c) 文件末尾追加 6 个用例:4 个文本守卫 + 2 个真实仓库演练)
- Test: `tests/cli.test.mjs`

**Interfaces:**
- Consumes: 无(本任务只写测试)。
- Produces: 文件末尾的 `statusSkill()`、`parseChecklist(md)`(清单解析:状态表数据行 + 「变更记录」段的待确认 / 已确认条目与括号标签归属)、`landingGate(md, <子 slug>)` / `featureGate(md)`(两道门禁的模型)——Task 2、Task 3 的守卫靠它们转绿。

- [x] **Step 1: 写失败测试**

(a) `tests/cli.test.mjs`,testing 守卫(`testing asks the test sources once…`)的 kept 列表里:把整行

````js
    '只合入了 `<feature 分支>` 的路径(在飞为空)没有子变更可列:通过 → 引导 `/speccode:finishing-feature`;未通过 → 引导经 `/speccode:creating-worktree` 开修复子变更(feature 分支不做实现)。',
````

替换为

````js
    '只合入了 `<feature 分支>` 的路径(在飞为空)没有子变更可列:通过 → 清单里还有 `planned` 行 → 引导下一个子变更经 `/speccode:creating-worktree` 开始,没有 → 引导 `/speccode:finishing-feature`;未通过 → 引导经 `/speccode:creating-worktree` 开修复子变更(feature 分支不做实现)。',
````

(b) `tests/cli.test.mjs`,既有用例 `the checklist template pre-seeds…` 的 AGENTS 钉子列表里(与相邻钉子同在一行,按内容替换):把

````js
'creating-worktree / finishing-worktree / finishing-feature / testing / status 等'
````

替换为

````js
'creating-worktree / finishing-worktree / finishing-feature / testing 等;`status` 例外'
````

(c) `tests/cli.test.mjs`:在文件末尾追加(空一行后):

````js
// ---- checklist-status: change records, confirmation gates and the location-aware status (guards + rehearsals) ----

function statusSkill() {
  return readFileSync(join(__dirname, '..', 'skills', 'status', 'SKILL.md'), 'utf8');
}

// the checklist as the commands read it: status-table rows + the entries of the 变更记录 section, each
// attributed by the bracket tag right after its checkbox (no tag = feature level)
function parseChecklist(md) {
  const section = (name) => { const i = md.indexOf(`\n## ${name}`); return i === -1 ? '' : md.slice(i + 1).split('\n## ')[0]; };
  const rows = section('子变更状态表').split('\n')
    .filter((l) => l.startsWith('| ') && !l.startsWith('| 子变更 |') && !l.startsWith('|---'))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).filter((cells) => cells.length === 5)
    .map(([slug, branch, depends, state, note]) => ({ slug, branch, depends, state, note }));
  const entries = section('变更记录').split('\n')
    .map((l) => l.match(/^ ?- \[([ x])\] (?:\(([a-z0-9-]+)\) )?(.*)$/)).filter(Boolean)
    .map((m) => ({ state: m[1] === 'x' ? 'confirmed' : 'pending', tag: m[2] ?? null, text: m[3] }));
  return { rows, pending: entries.filter((e) => e.state === 'pending'), confirmed: entries.filter((e) => e.state === 'confirmed') };
}

// the two gates the skills prescribe (finishing-worktree「确认门禁」 / finishing-feature「待确认门禁」),
// on a checklist read from the feature branch
const landingGate = (md, subSlug) => {
  if (md === null) return 'SKIP: no checklist';
  const { pending } = parseChecklist(md);
  const mine = pending.filter((e) => e.tag === subSlug);
  if (mine.length) return `BLOCK: ${mine.length} pending for ${subSlug}`;
  const featureLevel = pending.filter((e) => e.tag === null).length;
  return `PASS${featureLevel ? ` (feature 级待确认 ${featureLevel} 条)` : ''}`;
};
const featureGate = (md) => {
  if (md === null) return 'SKIP: no checklist';
  const { pending } = parseChecklist(md);
  return pending.length ? `BLOCK: ${pending.length} pending` : 'PASS';
};

test('status is a read-only, location-aware report derived from git and the checklists', () => {
  const md = statusSkill();
  const body = md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');   // frontmatter + anchor dropped
  for (const kept of [
    'MUST NOT 调用任何写 verb,MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD',
    '`git -C <主仓根> show <分支>:speccode/features/<slug>/feature.md`,MUST NOT 读工作区里的副本',
    '归属 = 紧跟复选框的括号标签 `(<子 slug>)`', 'MUST NOT 用正文里的子变更名推断归属',
    "git -C <主仓根> for-each-ref refs/heads --format='%(refname:short)'",
    'git -C <主仓根> cat-file -e <分支>:speccode/features/<slug>/feature.md',
    '已归档的 feature 因分支上不再有清单而不在列,MUST NOT 列出',
    "git -C <主仓根> log <feature 分支> --grep='^Speccode-Sub: <分支>$' --format=%h", 'MUST NOT 用 `--fixed-strings`',
    '与 finishing-feature 门禁同一套判定,本命令只报告、不阻止',
    '**位置判定**(按清单推导,不依赖 state)',
    '成功 → **feature 内**(编号 feature 与旧式集成分支同一规则)', '清单分支列含 `<当前分支>` → **子变更内**', '否则 → **总览**',
    '说明「这是测试 worktree,可丢弃」,按**总览**显示',
    '经 `/speccode:creating-worktree` 开工', '可选 `/speccode:testing`,再 `/speccode:finishing-worktree`',
    '先经 `/speccode:finishing-worktree --resume` 补齐', '发 PR 前全表必须清零(`finishing-feature`)',
    'git -C <主仓根> worktree list --porcelain', 'git -C <主仓根> branch --merged <测试分支>',
    '全部 `done` / `cancelled` 且无待确认 → `/speccode:finishing-feature`',
    '「当前没有在飞的 feature」', '「未登记的 worktree」',
    '标注「过渡期(state 仍在)」,置于派生报告之后', '以派生报告为准并提示',
    '`speccode reconcile --cwd . --advance-pr`', '`speccode lint-state --cwd .`', '`speccode list-memory --cwd .`',
    '待确认条目的归属只看括号标签',
    // what the report must contain (scenario THENs), not only the commands it runs
    '4. **在飞 feature**(总览与位置判定共用):', '(`<slug>` = 分支名 `/` 之后的部分;`test/<default-branch>` 不算)',
    '「变更记录」段里以 `- [ ]` 开头的行 = 待确认条目', '`- [x]` 开头的行 = 已确认(正文以「已驳回:」开头的为已驳回,同样算已确认)',
    '(`done` ⟺ 有 trailer;', '(编号 feature 只核对以 `worktree/<父编号>-` 开头的分支名,旧式集成分支限定 `origin/<default-branch>..<feature 分支>`',
    "反向检查的命令是 `git -C <主仓根> log <feature 分支> --format='%(trailers:key=Speccode-Sub,valueonly)'`",
    '变更文档是否已归档(当前 worktree 里 `speccode/archive/*-<子 slug>/` 存在)', ';清单行状态;是否已落地(第 5 步);', '带本子变更标签的待确认条目逐条列出',
    '2. **父清单**:状态表全部行;全部待确认条目(标注归属)', '从 feature 分支上读清单(`<父 slug>` = `<feature 分支>` 的 slug 段)',
    '已落地 → `/speccode:finishing-worktree --resume` 完成清理',
    '各状态的行数与行,`done` / 总行数', '**待确认条目**:全部,逐条标注归属(括号标签 / feature 级)',
    '清单行不是 `done` / `cancelled` 而没有 worktree 的 → 标「无 worktree」', '与清单分支列的交集 = 已包含的子变更',
    '分支名、`done` / 总行数、待确认数、检出情况(', '其下缩进列出属于它的子变更 worktree', '然后一行测试分支(存在与否',
    '报告 `orphans` / `conflicts`(若有),提示如何处理', '一行提示可经 purge-memory 清理',
    'lite 模式(无引擎)下本命令照常运行——派生报告是纯 git,只是跳过「过渡期块」', '多于一个 → 全部列出并请用户选',
    '6. **下一步**(按顺序取第一条命中的):有待确认条目 → 先确认或驳回;有 `planned` 行 → 下一个子变更经 `/speccode:creating-worktree`;', '(按顺序取第一条命中的)', '分支列有分支名而 `git -C <主仓根> rev-parse --verify --quiet <分支>` 失败 = 已被丢弃:要放弃就按清单「约定」改行 `cancelled` 并写带标签的记录条目,要继续就经 `/speccode:creating-worktree` 重开',
    '失败 → 「无」;存在 → ', '(有待确认条目先确认或驳回)', '已归档未落地(非 `testing` 行)→ 可选 `/speccode:testing`',
    '里路径在 `<worktree_dir>` 下、却不属于任何在飞 feature 的 worktree → 单独一行「未登记的 worktree」提示。', ',其 `/` 之后的部分记作 `<当前 slug>`',
    '(旧式集成分支把 `<feature 分支>` 换成 `origin/<default-branch>..<feature 分支>`,没有远端引用时 `<default-branch>..<feature 分支>`)', '(三处共用;清单不存在 → 相应段落标「无清单」;', '`origin/<default-branch>` 不存在时改用本地 `<default-branch>`,两者都没有则一致性一项标「无法核对范围」(只读命令不 fetch)',
    '非空 → 报告一行,不阻断。', '- 只读:MUST NOT 调用任何写 verb(过渡期的对账 `--advance-pr` 自愈除外),MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。',
    '只读——除过渡期的对账自愈外无副作用:',
    // Task 3 review: exclusions, the lite declaration, the read-only reverse check, one-sentence disambiguations,
    // grouping by the checklist's branch column, labels, next steps — each pin kills a mutant that survived before
    '`<worktree_dir>/test/` 的测试 worktree 与在飞 feature 自己的 worktree 不算未登记', '(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径,比较前两边取 realpath)', '并声明「lite 模式:未做对账与状态推进」',
    '派生报告末尾一行 config 摘要:`trunk / pr_tool`(lite 也打印)', '`--merged` 只列 tip 已在测试分支里的分支——合入后又有新提交的子变更分支不在列表里',
    '`<父编号>` = `<父 slug>` 开头的 8 位十六进制', '分支列 `—` 的行标「尚未开工」', '(两者都没有 → 标「无变更文档」)', '某段缺失 → 该段按空处理并提示「清单缺该段」',
    '不含表头与分隔行', '(`testing` 行且分支仍在 → 测试通过后 `/speccode:finishing-worktree`,或重跑 `/speccode:testing`;', '分支列为 `—` 的行视为无 trailer',
    '对账返回的 `features` 里按 `branch` 对应清单分支列的条目的 `status`',
    '(分支名在该 feature 清单分支列里的)', '里分支名等于清单分支列的那些,各自路径', '`git -C <主仓根> branch --merged <测试分支>` 与各在飞 feature 清单分支列的交集',
    '存在则列出它已包含的在飞子变更分支', '没有 → 「未检出」', '`<default-branch>` 按锚点段降级', ',没有标签 = feature 级——',
    '`<子 slug>`(编号路径 = `<父编号>-<子标题>`,旧式 = `<当前 slug>`)', '每个 `done` 行是否有 trailer', '每个在飞 feature(第 4 步)一行', '5. **落地判定**:',
    '(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<slug>`;`<父编号>` = `<父 slug>` 开头的 8 位十六进制)', '有未落地行 → 推进其文档链、`/speccode:testing`、`/speccode:finishing-worktree`(',
    '`testing` → 测试分支里,通过后 `/speccode:finishing-worktree`;',
    // final review B (status guard): landing determination, discovery, reverse-check row state, test-branch name, legacy label, next steps, polarity, data source
    '非空 = 该行分支已落地', 'cat-file -e <分支>:speccode/features/<slug>/feature.md` 成功的(', '本 feature 的 trailer 是否都有对应的 `done` 行',
    '<测试分支>` = `test/<default-branch>`;', '旧式集成分支检出在主仓 → 「主仓」', '`in_progress` 且变更文档未归档 → 继续文档链', '没有在飞的 feature → 打印「当前没有在飞的 feature」', '数据全部来自 git 与清单文档',
  ]) assert.ok(body.includes(kept), `status must say: ${kept}`);
  // read-only: (a) the only blockquote is the 10-line anchor, so stripping `>` lines strips exactly the anchor;
  // (b) an ALLOW-LIST of the verbs status invokes — a deny-list by name needs the `speccode ` prefix and lets
  //     the previous text's own phrase ("经一次纠正性 write-state 修复") and write-config through
  assert.equal((md.match(/^>.*\n/gm) || []).length, 10, 'the only blockquote is the anchor');
  const invoked = [...new Set([...body.matchAll(/speccode ([a-z-]+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(invoked, ['default-branch', 'lint-state', 'list-memory', 'read-config', 'reconcile', 'resolve-worktree-dir'], 'status invokes only read verbs (plus reconcile --advance-pr)');
  assert.ok(!/write-state|write-memory|write-config|backup-config|delete-state|rename-memory/.test(body), 'no write verb is named at all');
  assert.equal(countIn(body, 'purge-memory'), 1, 'purge-memory appears only as the clean-up hint');
  assert.ok(!/pending_operation/.test(body), 'status no longer renders pending_operation');
  assert.ok(!/feature-progress/.test(body), 'status derives progress from the checklist, not from feature-progress');
  assert.ok(!/--squash/.test(md), 'status never squashes');
  // every --grep site is the anchored form inside one code span
  const grepSites = [...md.matchAll(/`([^`\n]*--grep[^`\n]*)`/g)].map((m) => m[1]);
  assert.equal(grepSites.length, countIn(md, '--grep'), 'every --grep sits inside one code span');
  assert.equal(countIn(md, '--grep'), 1, 'exactly one --grep site');
  const grepArgs = grepSites.flatMap((site) => site.match(/--grep='[^']*'/g) || []);
  assert.equal(grepArgs.length, countIn(md, '--grep'), 'every --grep takes a quoted pattern');
  for (const arg of grepArgs) {
    assert.ok(/^--grep='\^Speccode-Sub: [^`'$]+\$'$/.test(arg), `anchored form, got: ${arg}`);
  }
  // the three locations come in a fixed order and the transitional block sits after all of them
  const at = (heading) => { const i = md.indexOf(heading); assert.ok(i !== -1, `section present: ${heading}`); return i; };
  const order = ['## 前置', '## 子变更内', '## feature 内', '## 总览', '## 过渡期块', '## 护栏'].map(at);
  assert.ok(order.every((v, k) => k === 0 || v > order[k - 1]), 'sections run 前置 → 子变更内 → feature 内 → 总览 → 过渡期块 → 护栏');
  assert.ok(md.slice(at('## 过渡期块'), at('## 护栏')).includes('lite 模式跳过'), 'the transitional block is skipped in lite mode');
  const trans = md.slice(at('## 过渡期块'), at('## 护栏'));
  assert.ok(!/lite 模式下本块/.test(trans), 'the transitional block never runs in lite mode');
  assert.ok(!trans.includes('config 摘要'), 'the config summary is not a state line — printed in every mode, outside the transitional block');
  // 前置 steps run in a fixed order
  const pre = md.slice(at('## 前置'), at('## 子变更内'));
  const po = ['0. **lite 门**', '1. `speccode read-config', '2. 取主仓根与分支', '3. **清单解析**', '4. **在飞 feature**', '5. **落地判定**', '6. **位置判定**'].map((x) => pre.indexOf(x));
  assert.ok(po.every((i) => i !== -1) && po.every((v, k) => k === 0 || v > po[k - 1]), '前置 runs lite 门 → read-config → roots → parse → in-flight → landed → position');
  // the feature 内 report items run in a fixed order
  const fin = md.slice(at('## feature 内'), at('## 总览'));
  const fo = ['1. **进度**', '2. **一致性**', '3. **待确认条目**', '4. **在飞的子变更 worktree**', '5. **测试分支**', '6. **下一步**'].map((x) => fin.indexOf(x));
  assert.ok(fo.every((i) => i !== -1) && fo.every((v, k) => k === 0 || v > fo[k - 1]), 'feature 内 runs 进度 → 一致性 → 待确认 → worktree → 测试分支 → 下一步');
});

test('the confirmation gates read the checklist on the feature branch and block on pending entries', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const fw = readFileSync(join(skillsDir, 'finishing-worktree', 'SKILL.md'), 'utf8');
  const gate = fw.indexOf('## 确认门禁(落地前,两条路径共用)');
  assert.ok(gate !== -1, 'finishing-worktree has a confirmation gate section');
  assert.ok(fw.indexOf('## 推导进度') < gate && gate < fw.indexOf('## 变更文档检查'), 'the gate runs after progress is derived and before any landing step');
  assert.equal(countIn(fw, '## 确认门禁'), 1, 'exactly one confirmation gate section');
  for (const kept of [
    '`git -C <主仓根> show <目标分支>:speccode/features/<父 slug>/feature.md`',
    '归属 = 紧跟复选框的括号标签 `(<子 slug>)`', 'MUST NOT 用正文里的子变更名推断',
    '带本子变更标签的条目非空 → 阻止,逐条列出',
    '提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」并退出,MUST NOT 自动改清单,MUST NOT 进入任何合并路径',
    '无标签的待确认条目不拦落地,只在报告里提示「feature 级待确认 N 条,发 PR 前须清零」', '括号里不是本子变更 slug 的条目(其他子变更的标签或无法归属)同样不拦落地,另计「其他子变更待确认 M 条」', '每次运行重新读取(无状态)',
    // final review B (landing-era clauses restated by the deltas)
    '该提交 MUST NOT 写进清单的变更记录。', '→ 用户逐字输入 `discard` → 「清理」', '失败 → 展示摘要并停止,不进入落地。', '用户确认才继续,警告不硬阻断', '失败 → 停止,保留现场',
    '7. **保留 worktree**:不合并不清理,state 不动,清单行不动(`testing` 行不翻回、不翻 `done`)', '回写已做,清理未做 | 复测 → 清理 → 收尾 |', 'MUST NOT 创建提交或改动任何文件', '展示分支名、完整 commit 列表、worktree 路径 → 用户逐字输入 `discard`',
    '| 无 trailer,子变更分支存在 | 尚未落地 | 确认门禁 → 变更文档检查 → 测试门禁 → squash → … |',
    '**先经「确认门禁」,仍 MUST 经「变更文档检查」与「全量测试门禁」**',
    '- 确认门禁只读:MUST NOT 自动改清单,归属只看括号标签。',
    '→ 文件不存在(没有清单的旧式 feature,或目标为 trunk)→ 跳过本节;否则只取「变更记录」段里以 `- [ ]` 开头的行',
    '(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<子 slug>`)',
    '丢弃不翻清单行;要取消该子变更,再按清单「约定」在 feature 分支上把行改成 `cancelled` 并写一条带标签的变更记录条目(同一提交,路径限定)。',
  ]) assert.ok(fw.includes(kept), `finishing-worktree must say: ${kept}`);
  assert.ok(!fw.includes('跳过「确认门禁」'), 'no path is excluded from the confirmation gate');
  const ff = readFileSync(join(skillsDir, 'finishing-feature', 'SKILL.md'), 'utf8');
  for (const kept of [
    '2. **待确认门禁**:读同一清单的「变更记录」段:任何以 `- [ ]` 开头的条目(有无归属标签都算)非空 → 阻止,逐条列出并标注归属(括号标签里的子变更;无标签 = feature 级)',
    '提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」。MUST NOT 自动改清单。', '补齐」。MUST NOT 自动改清单。',
    '落在「无清单」那一行时只执行第 4 条',
    '读清单前先按护栏确认检出无未提交改动(编号 feature:整个 worktree;旧式:`speccode/features/<父 slug>` 下),有 → 报告并停止', '各条逐项检查,汇总全部未过项后一次列出并退出(第 3 条的补记例外照该条:列出后经用户确认再补记、重跑)',
    '残留 worktree → 提示先清理', '任一 `pending` / `in_progress` / `pr_open` → 阻止并列出', '有 trailer 而清单行不是 `done` → 同样阻止并列出', '清单说 `done` 而无 trailer → 阻止,逐行列出',
    '里每个分支名都 MUST 对应一个 `done` 行', '(有 slug 无子 state = `pending`)',
    '- MUST NOT 在清单门禁、待确认门禁或 state 门禁未过时归档或建 PR。',
  ]) assert.ok(ff.includes(kept), `finishing-feature must say: ${kept}`);
  const items = ['1. **清单门禁**', '2. **待确认门禁**', '3. **不一致即阻止**', '4. **过渡期 state 门禁**'].map((s) => ff.indexOf(s));
  assert.ok(items.every((i) => i !== -1) && items.every((v, k) => k === 0 || v > items[k - 1]), 'the gate items run 清单门禁 → 待确认门禁 → 不一致即阻止 → state 门禁');
  assert.ok(!ff.includes('2. **不一致即阻止**') && !ff.includes('3. **过渡期 state 门禁**'), 'the old numbering is gone');
  // every numbered cross-reference points at the item it names: the renumbering moved 不一致即阻止 to 3 and the state gate to 4
  for (const kept of ['(有 trailer 而表为空按第 3 条反向检查阻止)', '只跑「门禁」第 4 条(过渡期 state 门禁)']) {
    assert.ok(ff.includes(kept), `finishing-feature cross-reference must say: ${kept}`);
  }
  for (const stale of ['按第 2 条反向检查', '只跑「门禁」第 3 条', '只执行第 3 条']) assert.ok(!ff.includes(stale), `stale gate-item number is gone: ${stale}`);
  assert.ok(ff.includes('两道门禁都过才放行'), 'the checklist side and the state side both have to pass');
  const tpl = readFileSync(join(skillsDir, 'creating-feature', 'feature-template.md'), 'utf8');
  assert.equal(tpl.split('\n').filter((l) => l.startsWith('## ')).length, 5, 'the template keeps its five sections');
  for (const kept of [
    '- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`',
    '确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留)',
    'testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑',
    '已落地的行不能取消',
    '- **测试来源**:(待填写', '- **测试命令**:(待填写',
    '括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;', '状态表的增/改/删与其记录条目在同一个提交里写全',
    '再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;', '由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更)',
    '子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。',
    '子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。',
    '(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定)',
    '确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;',
    '不在子变更 worktree 里改手里的副本', '**已落地的子变更**不能改删,只能新增一个子变更去修正',
  ]) assert.ok(tpl.includes(kept), `template must say: ${kept}`);
});

test('docs describe change records, confirmation gates and the new status', () => {
  const agents = readFileSync(join(__dirname, '..', 'AGENTS.md'), 'utf8');
  for (const kept of ['**变更记录与 status 只读派生**', '`- [ ] (<子 slug>) <YYYY-MM-DD> …`', '两者 MUST NOT 自动改清单', '按位置自适应(子变更内 / feature 内 / 总览)',
    '`finishing-worktree` 落地前拦本子变更的待确认条目,`finishing-feature` 拦全表', '无标签 = feature 级(只拦 `finishing-feature` 的 PR)',
    '当前分支上有清单 → feature 内;被在飞 feature 的清单分支列收录 → 子变更内;否则总览', '并以「已驳回:」开头且保留', ',只读;过渡期的 state 行', 'lite 模式跳过',
    '确认与驳回都只在 feature 分支上改(路径限定提交)', '`status` 例外:派生报告之后才在「过渡期块」里对账,lite 模式不对账',
    // final review A (stale siblings) + B (polarity)
    '`/speccode:status` 不再从 children / state 渲染,改按清单与 trailer 派生', '且「变更记录」无待确认条目(过渡期同时看父实体 children 全 completed)',
    '清单行状态词表 `planned | in_progress | testing | done | cancelled`', '数据全部来自 git 与清单文档,位置判定也按清单(',
    '`finishing-worktree` 经 `git show` 读 feature 分支上的清单,`finishing-feature` 在 feature 的检出里读']) {
    assert.ok(agents.includes(kept), `AGENTS.md must say: ${kept}`);
  }
  const changelog = readFileSync(join(__dirname, '..', 'CHANGELOG.md'), 'utf8').split('## [0.8.0]')[0];
  for (const kept of ['**BREAKING** `/speccode:status` 输出改版', '变更记录条目规则与两道确认门禁', '不再按 state 渲染分支列表与 `pending_operation`', '两者都不自动改清单',
    '升级路径:依赖旧输出格式的脚本改为读清单文档', '按剩余 `planned` 行分别引导', 'lite 模式跳过',
    '两者都只在 feature 分支上以路径限定提交改', '先经丢弃路径清理,再改行 `cancelled` + 带标签的记录(同一提交,路径限定;已落地的行不能取消)',
    '驳回改 `- [x]` 并以「已驳回:」开头且保留', '无标签 = feature 级;确认改', 'config 摘要仍在(派生报告末尾,lite 也打印)']) {
    assert.ok(changelog.includes(kept), `CHANGELOG must say: ${kept}`);
  }
});

test('testing guides the feature-only path by the remaining planned rows, exactly once', () => {
  const md = testingSkill();
  assert.equal(countIn(md, 'finishing-feature'), 1, 'finishing-feature is mentioned once only: the feature-only path with no planned row left');
  assert.ok(md.includes('没有 → 引导 `/speccode:finishing-feature`;未通过'), 'the suggestion is conditional on there being no planned row');
});

test('change records in a real repo: entries are read from the 变更记录 section only, attributed by their bracket tag, and the two gates block or pass accordingly', () => {
  const repo = realpathSync(makeRepo());
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const wtDir = join(repo, '.speccode', 'worktrees');
  const feature = 'feature/a1b2c3d4-checkout-flow';
  const slug = 'a1b2c3d4-checkout-flow';
  const rel = `speccode/features/${slug}/feature.md`;
  sh(repo, 'worktree', 'add', join(wtDir, feature), '-b', feature, trunk);
  const featureWt = join(wtDir, feature);
  const writeChecklist = (records) => {
    mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
    writeFileSync(join(featureWt, rel), [
      `# feature/${slug} — 清单文档`, '', '## 约定', '', '- **写入方式**:只经 feature worktree 修改。',
      '- [ ] 这一行在约定段,不是变更记录', '', '## 子变更状态表', '', '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|', '',
      '## 留给 proposing 的细节', '', '## 变更记录', '', ...records, '',
    ].join('\n'));
  };
  const commitChecklist = (msg) => { sh(featureWt, 'add', 'speccode/features'); sh(featureWt, 'commit', '-m', msg, '--', rel); };
  writeChecklist([
    '- 2026-12-01 建立需求。',
    '- [ ] (a1b2c3d4-cart) 2026-12-01 改为按数量折扣,影响 cart 与 pay。',
    '- [ ] (a1b2c3d4-pay) 2026-12-01 支付网关换成 B,只影响 pay。',
    '- [ ] 2026-12-01 范围调整:去掉礼盒包装(正文提到 a1b2c3d4-gift-wrap,但没有标签)。',
    '- [x] (a1b2c3d4-cart) 2026-11-30 购物车上限改为 99。',
    '- [x] (a1b2c3d4-pay) 已驳回:保留旧网关(2026-11-30)。',
  ]);
  commitChecklist('docs(speccode): checklist with change records');
  // the gates read the checklist FROM THE BRANCH, never the working copy
  const onBranch = () => sh(repo, 'show', `${feature}:${rel}`);
  const parsed = parseChecklist(onBranch());
  assert.deepEqual(parsed.pending.map((e) => e.tag), ['a1b2c3d4-cart', 'a1b2c3d4-pay', null], 'three pending entries: two tagged, one feature level; the 约定 line is not a record');
  assert.equal(parsed.confirmed.length, 2, 'the ticked entry and the rejected entry both count as confirmed');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-cart'), 'BLOCK: 1 pending for a1b2c3d4-cart');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-pay'), 'BLOCK: 1 pending for a1b2c3d4-pay');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-gift-wrap'), 'PASS (feature 级待确认 1 条)', 'an entry that merely mentions the sub-change in its text does not belong to it');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-tip'), 'PASS (feature 级待确认 1 条)');
  assert.equal(featureGate(onBranch()), 'BLOCK: 3 pending');
  // an uncommitted edit of the working copy changes nothing the gates see — and the two sources now DISAGREE,
  // so a gate reading the wrong one gives the wrong answer
  writeChecklist(['- 2026-12-01 建立需求。']);
  const workingCopy = readFileSync(join(featureWt, rel), 'utf8');
  assert.equal(parseChecklist(workingCopy).pending.length, 0, 'the working copy shows no pending entry');
  assert.equal(featureGate(workingCopy), 'PASS', 'a gate reading the working copy would let the PR through');
  assert.equal(featureGate(onBranch()), 'BLOCK: 3 pending', 'a gate reading the branch still blocks');
  sh(featureWt, 'checkout', '--', rel);
  // no checklist on the branch → the gates skip (null is what a failed git show yields)
  const mdOn = (branch) => { const r = run(repo, 'show', `${branch}:${rel}`); return r.status === 0 ? r.stdout : null; };
  assert.equal(mdOn(trunk), null, 'trunk has no checklist for this feature');
  assert.equal(landingGate(mdOn(trunk), 'a1b2c3d4-cart'), 'SKIP: no checklist');
  assert.equal(featureGate(mdOn(trunk)), 'SKIP: no checklist');
  // confirm cart's entry on the feature branch (path-limited commit) → cart may land, the PR gate still blocks
  writeChecklist([
    '- 2026-12-01 建立需求。',
    '- [x] (a1b2c3d4-cart) 2026-12-01 改为按数量折扣,影响 cart 与 pay。',
    '- [ ] (a1b2c3d4-pay) 2026-12-01 支付网关换成 B,只影响 pay。',
    '- [ ] 2026-12-01 范围调整:去掉礼盒包装(正文提到 a1b2c3d4-gift-wrap,但没有标签)。',
  ]);
  commitChecklist('docs(speccode): checklist - confirm a1b2c3d4-cart');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-cart'), 'PASS (feature 级待确认 1 条)');
  assert.equal(featureGate(onBranch()), 'BLOCK: 2 pending');
  // reject pay's entry: ticked, marked 已驳回, kept
  writeChecklist([
    '- 2026-12-01 建立需求。',
    '- [x] (a1b2c3d4-cart) 2026-12-01 改为按数量折扣,影响 cart 与 pay。',
    '- [x] (a1b2c3d4-pay) 已驳回:保留旧网关。',
    '- [ ] 2026-12-01 范围调整:去掉礼盒包装(正文提到 a1b2c3d4-gift-wrap,但没有标签)。',
  ]);
  commitChecklist('docs(speccode): checklist - reject a1b2c3d4-pay');
  assert.equal(landingGate(onBranch(), 'a1b2c3d4-pay'), 'PASS (feature 级待确认 1 条)');
  assert.equal(parseChecklist(onBranch()).confirmed.filter((e) => e.text.startsWith('已驳回:')).length, 1, 'the rejected entry is kept');
  assert.equal(featureGate(onBranch()), 'BLOCK: 1 pending');
  // the feature-level entry gates the PR only
  writeChecklist(['- 2026-12-01 建立需求。', '- [x] (a1b2c3d4-cart) 2026-12-01 改为按数量折扣,影响 cart 与 pay。', '- [x] (a1b2c3d4-pay) 已驳回:保留旧网关。', '- [x] 2026-12-01 范围调整:去掉礼盒包装。']);
  commitChecklist('docs(speccode): checklist - confirm the feature-level entry');
  assert.equal(featureGate(onBranch()), 'PASS');
  sh(repo, 'worktree', 'remove', '--force', featureWt); sh(repo, 'branch', '-D', feature);
  rmSync(repo, { recursive: true, force: true });
});

test('in-flight features are the local branches that carry a checklist, wherever status runs: discovery, progress and the position rule', () => {
  const repo = realpathSync(makeRepo());
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  const wtDir = join(repo, '.speccode', 'worktrees');
  const A = 'feature/a1b2c3d4-checkout-flow';
  const cart = 'worktree/a1b2c3d4-cart';
  const B = 'feature/legacy-shop';
  const C = 'chore/20261201-cleanup';
  const D = 'feature/beefcafe-archived-flow';
  const makeFeature = (branch, rows, archive) => {
    const slug = branch.slice(branch.indexOf('/') + 1);
    const dir = join(wtDir, branch);
    sh(repo, 'worktree', 'add', dir, '-b', branch, trunk);
    mkdirSync(join(dir, 'speccode', 'features', slug), { recursive: true });
    writeFileSync(join(dir, 'speccode', 'features', slug, 'feature.md'), [
      `# feature/${slug} — 清单文档`, '', '## 约定', '', '## 子变更状态表', '', '| 子变更 | 分支 | 依赖 | 状态 | 说明 |', '|---|---|---|---|---|',
      ...rows.map((r) => `| ${r[0]} | ${r[1]} | — | ${r[2]} | |`), '', '## 留给 proposing 的细节', '', '## 变更记录', '', '- 2026-12-01 建立需求。', '- [ ] (x) 2026-12-01 一条待确认。', '',
    ].join('\n'));
    sh(dir, 'add', 'speccode/features'); sh(dir, 'commit', '-m', `checklist ${slug}`, '--', 'speccode/features');
    if (archive) {
      mkdirSync(join(dir, 'speccode', 'archive'), { recursive: true });
      sh(dir, 'mv', `speccode/features/${slug}`, `speccode/archive/2026-12-01-${slug}-feature`);
      sh(dir, 'commit', '-m', `archive ${slug}`, '--', 'speccode/features', 'speccode/archive');
    }
    return dir;
  };
  const aDir = makeFeature(A, [['a1b2c3d4-cart', cart, 'in_progress'], ['a1b2c3d4-pay', 'worktree/a1b2c3d4-pay', 'planned']], false);
  const cartDir = join(wtDir, cart);
  sh(repo, 'worktree', 'add', cartDir, '-b', cart, A);                          // a sub-change worktree cut from A
  const bDir = makeFeature(B, [['legacy-pay', 'feature/legacy-pay', 'in_progress']], false);
  sh(repo, 'branch', C, trunk);                                                   // a branch without a checklist
  const dDir = makeFeature(D, [['beefcafe-old', 'worktree/beefcafe-old', 'done']], true);   // its checklist was archived on the branch
  // discovery: in flight = a local branch that carries a checklist
  const slugOf = (branch) => branch.slice(branch.indexOf('/') + 1);
  const hasChecklist = (branch) => run(repo, 'cat-file', '-e', `${branch}:speccode/features/${slugOf(branch)}/feature.md`).status === 0;
  const local = sh(repo, 'for-each-ref', 'refs/heads', '--format=%(refname:short)').split('\n');
  const inFlight = local.filter((b) => b !== `test/${trunk}`).filter(hasChecklist).sort();
  assert.deepEqual(inFlight, [A, B].sort(), 'the numbered feature and the legacy-named one are in flight; the checklist-less and the archived ones are not');
  // progress and pending confirmations per feature, read from the branch
  const a = parseChecklist(sh(repo, 'show', `${A}:speccode/features/${slugOf(A)}/feature.md`));
  assert.deepEqual(a.rows.map((r) => r.state), ['in_progress', 'planned']);
  assert.equal(a.pending.length, 1);
  assert.equal(parseChecklist(sh(repo, 'show', `${B}:speccode/features/${slugOf(B)}/feature.md`)).rows.length, 1);
  // the position rule: own checklist → feature 内; listed in an in-flight feature's checklist → 子变更内; else 总览
  const position = (branch) => hasChecklist(branch) ? 'feature 内'
    : (inFlight.some((f) => parseChecklist(sh(repo, 'show', `${f}:speccode/features/${slugOf(f)}/feature.md`)).rows.some((r) => r.branch === branch)) ? '子变更内' : '总览');
  assert.equal(position(A), 'feature 内'); assert.equal(position(B), 'feature 内');
  assert.equal(position(cart), '子变更内'); assert.equal(position(trunk), '总览'); assert.equal(position(C), '总览'); assert.equal(position(D), '总览');
  assert.equal(position('feature/legacy-pay'), '子变更内', "a legacy sub-change — its branch is named like a feature — is located by its parent's checklist column");
  assert.ok(!inFlight.includes('feature/legacy-pay'), 'the legacy sub-change is not itself a feature');
  // sub-change worktrees are grouped under their feature by the checklist's branch column
  const checkedOut = sh(repo, 'worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('branch refs/heads/')).map((l) => l.replace('branch refs/heads/', ''));
  assert.deepEqual(checkedOut.filter((b) => a.rows.some((r) => r.branch === b)), [cart]);
  for (const d of [aDir, cartDir, bDir, dDir]) sh(repo, 'worktree', 'remove', '--force', d);
  for (const b of [cart, A, B, C, D]) sh(repo, 'branch', '-D', b);
  rmSync(repo, { recursive: true, force: true });
});
````

- [x] **Step 2: 运行确认失败**

Run: `node --check tests/cli.test.mjs && node --test --test-name-pattern="^testing |status is a read-only|confirmation gates|docs describe|change records in a real repo|in-flight features" tests/cli.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: FAIL,6 个——`status is a read-only…`(status 仍是旧文)、`the confirmation gates…`(模板与两个门禁还没有)、`docs describe…`(AGENTS.md / CHANGELOG 还没有)、`testing asks the test sources once…` 、`testing guides the feature-only path…`(重切与计数的引导钉子,现行文字仍是「通过 → 引导 finishing-feature」)与 `the checklist template pre-seeds…`(重切的 AGENTS 对账钉子,现行文字仍把 status 列在入口对账);PASS,3 个(testing real-merges / testing keeps the shell out + 两个演练——演练验证的是 git 与解析规则,不依赖新正文)。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '`
Expected: `tests 330`、`fail 6`、`pass 324`。

Run: `find "$TMPDIR" -maxdepth 1 -name 'speccode-repo-*' -mmin +1 -exec rm -rf {} +`

- [x] **Step 3: 提交**

```bash
git commit -m "test(engine): failing tests for change records, the confirmation gates and the location-aware status" -- tests/cli.test.mjs
```

---

### Task 2: 清单模板与两道确认门禁

**Files:**
- Modify: `skills/creating-feature/feature-template.md`(「约定」段:第 3 条扩写 + 新增「变更记录」一条)
- Modify: `skills/finishing-worktree/SKILL.md`(新增「确认门禁」一节;推导表「尚未落地」行与 trunk 条目加门禁;护栏 +1;丢弃路径补一句取消指引)
- Modify: `skills/finishing-feature/SKILL.md`(门禁加第 2 条「待确认门禁」,原第 2、3 条顺延;lead-in 与护栏随之)
- Test: `tests/cli.test.mjs`(Task 1 已写:门禁守卫)

**Interfaces:**
- Consumes: 清单的「变更记录」段格式(Task 2 的模板条目)。
- Produces: 两道门禁的正文;Task 4 的 AGENTS.md / CHANGELOG 引用其规则。

- [x] **Step 1: 九处改动(都按内容定位,不按行号)**

(1) `skills/creating-feature/feature-template.md`:把片段

````markdown
再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;其余状态的回写由后续命令负责。
````

替换为

````markdown
再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
````

并在「测试命令」那一条(`- **测试命令**:(待填写——…` 整行)之后插入一行:

````markdown
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。
````

(2) `skills/finishing-worktree/SKILL.md`,推导表「尚未落地」行:把

````markdown
| 无 trailer,子变更分支存在 | 尚未落地 | 变更文档检查 → 测试门禁 → squash → … |
````

替换为

````markdown
| 无 trailer,子变更分支存在 | 尚未落地 | 确认门禁 → 变更文档检查 → 测试门禁 → squash → … |
````

(3) 同文件,「判定落点」里的 trunk 条目:把

````markdown
不走本地 squash:跳过「推导进度」,**仍 MUST 经「变更文档检查」与「全量测试门禁」**,再进「trunk 路径」。
````

替换为

````markdown
不走本地 squash:跳过「推导进度」,**先经「确认门禁」,仍 MUST 经「变更文档检查」与「全量测试门禁」**,再进「trunk 路径」。
````

(4) 同文件,在 `## 变更文档检查(Tier 0 防线)` 这一节标题之前插入一节(其后空一行):

````markdown
## 确认门禁(落地前,两条路径共用)

`git -C <主仓根> show <目标分支>:speccode/features/<父 slug>/feature.md` → 文件不存在(没有清单的旧式 feature,或目标为 trunk)→ 跳过本节;否则只取「变更记录」段里以 `- [ ]` 开头的行,归属 = 紧跟复选框的括号标签 `(<子 slug>)`(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<子 slug>`),没有标签 = feature 级——MUST NOT 用正文里的子变更名推断。带本子变更标签的条目非空 → 阻止,逐条列出,提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」并退出,MUST NOT 自动改清单,MUST NOT 进入任何合并路径。无标签的待确认条目不拦落地,只在报告里提示「feature 级待确认 N 条,发 PR 前须清零」;括号里不是本子变更 slug 的条目(其他子变更的标签或无法归属)同样不拦落地,另计「其他子变更待确认 M 条」。每次运行重新读取(无状态)。
````

并在「护栏」末尾追加一行:

````markdown
- 确认门禁只读:MUST NOT 自动改清单,归属只看括号标签。
````

(5) `skills/finishing-feature/SKILL.md` 门禁:在 `1. **清单门禁**:` 那一行之后插入一行,并把原 `2. **不一致即阻止**:` 行的序号改为 `3.`、原 `3. **过渡期 state 门禁**:` 行的序号改为 `4.`;lead-in 里的 `只执行第 3 条` 改为 `只执行第 4 条`;「推导进度」表「无清单」那一行里的 `只跑「门禁」第 3 条(过渡期 state 门禁)` 改为 `只跑「门禁」第 4 条(过渡期 state 门禁)`;第 1 条里的 `按第 2 条反向检查阻止` 改为 `按第 3 条反向检查阻止`;护栏的 `- MUST NOT 在清单门禁或 state 门禁未过时归档或建 PR。` 改为 `- MUST NOT 在清单门禁、待确认门禁或 state 门禁未过时归档或建 PR。`。插入的行:

````markdown
2. **待确认门禁**:读同一清单的「变更记录」段:任何以 `- [ ]` 开头的条目(有无归属标签都算)非空 → 阻止,逐条列出并标注归属(括号标签里的子变更;无标签 = feature 级),提示「先在 feature 分支上确认(改 `- [x]`)或驳回(改 `- [x]` 并以「已驳回:」开头),路径限定提交后重跑」。MUST NOT 自动改清单。
````

(6) `skills/finishing-worktree/SKILL.md`,「丢弃路径」一节:把片段

````markdown
(父实体 children 不动——slug 保留供重开)。
````

替换为

````markdown
(父实体 children 不动——slug 保留供重开)。丢弃不翻清单行;要取消该子变更,再按清单「约定」在 feature 分支上把行改成 `cancelled` 并写一条带标签的变更记录条目(同一提交,路径限定)。
````

(7) `skills/finishing-feature/SKILL.md`,「门禁」一节的 lead-in(终审修复波):把片段

````markdown
落在「无清单」那一行时只执行第 4 条;归档目录已存在时清单文件已随归档移走,MUST 跳过本节(表中各行已写明)。
````

替换为

````markdown
落在「无清单」那一行时只执行第 4 条;归档目录已存在时清单文件已随归档移走,MUST 跳过本节(表中各行已写明)。读清单前先按护栏确认检出无未提交改动(编号 feature:整个 worktree;旧式:`speccode/features/<父 slug>` 下),有 → 报告并停止;各条逐项检查,汇总全部未过项后一次列出并退出(第 3 条的补记例外照该条:列出后经用户确认再补记、重跑)。
````

(8) `skills/finishing-worktree/SKILL.md`,trunk 路径第 7 项(终审修复波):把片段

````markdown
7. **保留 worktree**:不合并不清理,state 不动。
````

替换为

````markdown
7. **保留 worktree**:不合并不清理,state 不动,清单行不动(`testing` 行不翻回、不翻 `done`)。
````

(9) `skills/finishing-feature/SKILL.md`,「不一致即阻止」条目的结尾(终审复审):把片段

````markdown
补齐」后退出。MUST NOT 自动改清单。
````

替换为

````markdown
补齐」。MUST NOT 自动改清单。
````

- [x] **Step 2: 运行确认通过(本任务范围)**

Run: `node --test --test-name-pattern="confirmation gates" tests/cli.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: PASS 1 / FAIL 1——`the confirmation gates…` 通过;过滤器同时命中 Task 4 的 `docs describe change records, confirmation gates and the new status`(仍红,Task 4 落地才转绿)。

Run: `node --test --test-name-pattern="^testing |test-branch loop|template pre-seeds" tests/cli.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: FAIL,恰好 3 个失败——`testing asks the test sources once…`、`testing guides the feature-only path…` 与 `the checklist template pre-seeds…`(Task 1 重切的两条钉子与计数钉子,等 Task 4 落地才转绿);其余 3 个通过。

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs 2>&1 | grep -E '^ℹ (pass|fail) '`
Expected: PASS,9 / 0。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) |^✖ [A-Za-z]' | sort -u`
Expected: `tests 330`、`fail 5`、`pass 325`;仅剩 5 个失败——`status is a read-only, location-aware report…`(Task 3)、`docs describe…`(Task 4)、`testing asks the test sources once…`、`testing guides the feature-only path…` 与 `the checklist template pre-seeds…`(Task 4 的引导钉子与 AGENTS 对账钉子)。MUST NOT 为了让它们通过而提前改写 status、testing 或文档。

Run: `find "$TMPDIR" -maxdepth 1 -name 'speccode-repo-*' -mmin +1 -exec rm -rf {} +`

- [x] **Step 3: 提交**

```bash
git commit -m "feat(skills): confirmation gates read the checklist on the feature branch - finishing-worktree blocks on this sub-change's pending entries, finishing-feature on any; template carries the record rules" -- skills/creating-feature/feature-template.md skills/finishing-worktree/SKILL.md skills/finishing-feature/SKILL.md
```

---

### Task 3: `status` 重写(按位置自适应的只读派生报告)

**Files:**
- Modify: `skills/status/SKILL.md`(整文件替换;第 6–15 行是锚点段,以 `@@ANCHOR@@` 指代——从 `skills/proposing/SKILL.md` 第 6–15 行原样复制)
- Test: `tests/cli.test.mjs`(Task 1 已写:status 守卫)、`tests/lite.test.mjs`、`tests/skill-frontmatter.test.mjs`

**Interfaces:**
- Consumes: verb `read-config`、`resolve-worktree-dir`(`dir`)、`default-branch`(`branch`)、`reconcile --advance-pr` / `lint-state` / `list-memory`(过渡期块);清单的段结构与条目格式(Task 2 的模板条目);trailer 检测(landing)。
- Produces: 重写后的 `status`。Task 4 的 AGENTS.md / CHANGELOG 描述它。

- [x] **Step 1: 整文件替换**

把 `skills/status/SKILL.md` 整文件替换为下面的内容(`@@ANCHOR@@` 处换成锚点段 10 行):

````markdown
---
name: status
description: "Read-only, location-aware progress report derived from git and the checklists: your own sub-change inside its worktree, the feature's checklist (rows, trailers, pending confirmations, in-flight worktrees, test branch) inside a feature, the in-flight features elsewhere; a labelled transitional block while state still exists (状态总览) Interact in the user's language; ask when it cannot be determined."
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

显示 speccode 当前状态:按**当前位置**自适应,数据全部来自 git 与清单文档,只读——除过渡期的对账自愈外无副作用:MUST NOT 调用任何写 verb,MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。派生报告末尾一行 config 摘要:`trunk / pr_tool`(lite 也打印)。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;lite 模式(无引擎)下本命令照常运行——派生报告是纯 git,只是跳过「过渡期块」,并声明「lite 模式:未做对账与状态推进」;`<default-branch>` 按锚点段降级,`<worktree_dir>` 直接取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. 取主仓根与分支:`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`speccode resolve-worktree-dir --cwd .` 取 `dir` 记作 `<worktree_dir>`;`speccode default-branch --cwd .` 取 `branch` 记作 `<default-branch>`;当前分支 `<当前分支>` = `git rev-parse --abbrev-ref HEAD`,其 `/` 之后的部分记作 `<当前 slug>`。凡向 git 传路径一律 `git -C <主仓根>` 与绝对路径;读清单一律从分支上读:`git -C <主仓根> show <分支>:speccode/features/<slug>/feature.md`,MUST NOT 读工作区里的副本。
3. **清单解析**(三处共用;清单不存在 → 相应段落标「无清单」;某段缺失 → 该段按空处理并提示「清单缺该段」):「子变更状态表」的数据行(不含表头与分隔行;5 列:子变更 / 分支 / 依赖 / 状态 / 说明,列值两端空白去掉;分支列 `—` = 尚未开工);「变更记录」段里以 `- [ ]` 开头的行 = 待确认条目,归属 = 紧跟复选框的括号标签 `(<子 slug>)`(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<slug>`;`<父编号>` = `<父 slug>` 开头的 8 位十六进制),没有标签 = feature 级——MUST NOT 用正文里的子变更名推断归属;`- [x]` 开头的行 = 已确认(正文以「已驳回:」开头的为已驳回,同样算已确认)。
4. **在飞 feature**(总览与位置判定共用):`git -C <主仓根> for-each-ref refs/heads --format='%(refname:short)'` 列出的本地分支里,`git -C <主仓根> cat-file -e <分支>:speccode/features/<slug>/feature.md` 成功的(`<slug>` = 分支名 `/` 之后的部分;`test/<default-branch>` 不算)。已归档的 feature 因分支上不再有清单而不在列,MUST NOT 列出。
5. **落地判定**:`git -C <主仓根> log <feature 分支> --grep='^Speccode-Sub: <分支>$' --format=%h` 非空 = 该行分支已落地(行首行尾锚定的正则——MUST NOT 用 `--fixed-strings`,那仍是子串匹配);一致性 = 清单行状态与 trailer 是否互相印证(`done` ⟺ 有 trailer;分支列为 `—` 的行视为无 trailer),与 finishing-feature 门禁同一套判定,本命令只报告、不阻止。
6. **位置判定**(按清单推导,不依赖 state):`git -C <主仓根> cat-file -e <当前分支>:speccode/features/<当前 slug>/feature.md` 成功 → **feature 内**(编号 feature 与旧式集成分支同一规则);否则,第 4 步的某个在飞 feature 的清单分支列含 `<当前分支>` → **子变更内**(那个 feature 即 `<feature 分支>`;多于一个 → 全部列出并请用户选);否则 → **总览**。在 `test/<default-branch>` 的测试 worktree 里运行 → 说明「这是测试 worktree,可丢弃」,按**总览**显示。

## 子变更内(在子变更 worktree 里运行)

从 feature 分支上读清单(`<父 slug>` = `<feature 分支>` 的 slug 段),报告:

1. **本子变更**:`<子 slug>`(编号路径 = `<父编号>-<子标题>`,旧式 = `<当前 slug>`);清单行状态;是否已落地(第 5 步);变更文档是否已归档(当前 worktree 里 `speccode/archive/*-<子 slug>/` 存在)或仍在 `speccode/changes/<子 slug>/`(两者都没有 → 标「无变更文档」);带本子变更标签的待确认条目逐条列出。
2. **父清单**:状态表全部行;全部待确认条目(标注归属)。
3. **下一步**:行 `planned` → 经 `/speccode:creating-worktree` 开工;`in_progress` 且变更文档未归档 → 继续文档链(propose → plan → 执行 → syncing → archiving);已归档未落地(非 `testing` 行)→ 可选 `/speccode:testing`,再 `/speccode:finishing-worktree`(有待确认条目先确认或驳回);`testing` → 测试分支里,通过后 `/speccode:finishing-worktree`;已落地 → `/speccode:finishing-worktree --resume` 完成清理(分支与 worktree 已清理时无法在本 worktree 内运行)。

## feature 内(在 feature worktree 或旧式集成分支的检出上运行)

`<feature 分支>` = `<当前分支>`,`<父 slug>` = `<当前 slug>`;清单从 feature 分支上读(不用工作区副本)。报告:

1. **进度**:各状态的行数与行,`done` / 总行数。
2. **一致性**:每个 `done` 行是否有 trailer;本 feature 的 trailer 是否都有对应的 `done` 行(编号 feature 只核对以 `worktree/<父编号>-` 开头的分支名,旧式集成分支限定 `origin/<default-branch>..<feature 分支>`——`origin/<default-branch>` 不存在时改用本地 `<default-branch>`,两者都没有则一致性一项标「无法核对范围」(只读命令不 fetch);反向检查的命令是 `git -C <主仓根> log <feature 分支> --format='%(trailers:key=Speccode-Sub,valueonly)'`(旧式集成分支把 `<feature 分支>` 换成 `origin/<default-branch>..<feature 分支>`,没有远端引用时 `<default-branch>..<feature 分支>`));不一致逐条列出,提示「先经 `/speccode:finishing-worktree --resume` 补齐」。
3. **待确认条目**:全部,逐条标注归属(括号标签 / feature 级),给出数量;并说明门禁:子变更落地前其带标签的待确认条目必须清零(`finishing-worktree`),发 PR 前全表必须清零(`finishing-feature`)。
4. **在飞的子变更 worktree**:`git -C <主仓根> worktree list --porcelain` 里分支名等于清单分支列的那些,各自路径;清单行不是 `done` / `cancelled` 而没有 worktree 的 → 标「无 worktree」,分支列 `—` 的行标「尚未开工」。
5. **测试分支**:`<测试分支>` = `test/<default-branch>`;`git -C <主仓根> rev-parse --verify --quiet <测试分支>` 失败 → 「无」;存在 → `git -C <主仓根> branch --merged <测试分支>` 与清单分支列的交集 = 已包含的子变更(`--merged` 只列 tip 已在测试分支里的分支——合入后又有新提交的子变更分支不在列表里);测试 worktree 是否检出。
6. **下一步**(按顺序取第一条命中的):有待确认条目 → 先确认或驳回;有 `planned` 行 → 下一个子变更经 `/speccode:creating-worktree`;有未落地行 → 推进其文档链、`/speccode:testing`、`/speccode:finishing-worktree`(`testing` 行且分支仍在 → 测试通过后 `/speccode:finishing-worktree`,或重跑 `/speccode:testing`;分支列有分支名而 `git -C <主仓根> rev-parse --verify --quiet <分支>` 失败 = 已被丢弃:要放弃就按清单「约定」改行 `cancelled` 并写带标签的记录条目,要继续就经 `/speccode:creating-worktree` 重开);全部 `done` / `cancelled` 且无待确认 → `/speccode:finishing-feature`。

## 总览(trunk 或其他位置)

每个在飞 feature(第 4 步)一行:分支名、`done` / 总行数、待确认数、检出情况(`git -C <主仓根> worktree list --porcelain` 里该分支的那一行——旧式集成分支检出在主仓 → 「主仓」;没有 → 「未检出」);其下缩进列出属于它的子变更 worktree(分支名在该 feature 清单分支列里的),没有则不列。然后一行测试分支(存在与否;存在则列出它已包含的在飞子变更分支——`git -C <主仓根> branch --merged <测试分支>` 与各在飞 feature 清单分支列的交集)。`<worktree_dir>/test/` 的测试 worktree 与在飞 feature 自己的 worktree 不算未登记(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径,比较前两边取 realpath);`git -C <主仓根> worktree list --porcelain` 里路径在 `<worktree_dir>` 下、却不属于任何在飞 feature 的 worktree → 单独一行「未登记的 worktree」提示。没有在飞的 feature → 打印「当前没有在飞的 feature」。

## 过渡期块(state 仍在;lite 模式跳过)

标注「过渡期(state 仍在)」,置于派生报告之后;与派生报告不一致时(state 一侧 = 对账返回的 `features` 里按 `branch` 对应清单分支列的条目的 `status`,例如它说 `in_progress` 而清单说 `done`)以派生报告为准并提示:

1. `speccode reconcile --cwd . --advance-pr`;报告 `orphans` / `conflicts`(若有),提示如何处理。
2. `speccode lint-state --cwd .`:`config.warnings` 或任一 state 条目 `warnings` 非空 → 报告一行,不阻断。
3. `speccode list-memory --cwd .`:滞留条目(`completed:true` 且 `home:"main"`)一行提示可经 purge-memory 清理。

## 护栏

- 只读:MUST NOT 调用任何写 verb(过渡期的对账 `--advance-pr` 自愈除外),MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。
- 清单一律从分支上读(`git show`),MUST NOT 读工作区副本;待确认条目的归属只看括号标签。
- 派生报告为准:过渡期块与派生报告不一致时以派生报告为准。
- 在测试 worktree 里运行按总览显示,并说明它可丢弃。
````

- [x] **Step 2: 运行确认通过(本任务范围)**

Run: `sed -n '6,15p' skills/status/SKILL.md | diff - <(sed -n '6,15p' skills/proposing/SKILL.md)`
Expected: 无输出。

Run: `node --test --test-name-pattern="status is a read-only" tests/cli.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: PASS,1 个。

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: PASS,9 个。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) |^✖ [A-Za-z]' | sort -u`
Expected: `tests 330`、`fail 4`、`pass 326`;仅剩 4 个失败——`docs describe…`、`testing asks the test sources once…`、`testing guides the feature-only path…` 与 `the checklist template pre-seeds…`(Task 4 落地才转绿)。MUST NOT 为了让它通过而提前改 testing。

- [x] **Step 3: 提交**

```bash
git commit -m "feat(skills): status becomes a location-aware read-only report derived from git and the checklists" -- skills/status/SKILL.md
```

---

### Task 4: testing 的引导修正与文档

**Files:**
- Modify: `skills/testing/SKILL.md`(「执行测试」末尾只合 feature 分支的引导,一处)
- Modify: `AGENTS.md`(关键不变量 +1 条;「对账算法」「children 仅身份」「单 PR 直通 trunk」三条各改一处)、`CHANGELOG.md`(`[Unreleased]` +1 BREAKING Changed、+1 Added)
- Test: `tests/cli.test.mjs`(Task 1 已重切的 testing 引导钉子 + 文档守卫)

**Interfaces:**
- Consumes: Task 2 的门禁规则与 Task 3 的 status(文档描述它们)。
- Produces: 全量 330/330。

- [x] **Step 1: 七处改动(都按内容定位,不按行号)**

(1) `skills/testing/SKILL.md`:把

````markdown
只合入了 `<feature 分支>` 的路径(在飞为空)没有子变更可列:通过 → 引导 `/speccode:finishing-feature`;未通过 → 引导经 `/speccode:creating-worktree` 开修复子变更(feature 分支不做实现)。
````

替换为

````markdown
只合入了 `<feature 分支>` 的路径(在飞为空)没有子变更可列:通过 → 清单里还有 `planned` 行 → 引导下一个子变更经 `/speccode:creating-worktree` 开始,没有 → 引导 `/speccode:finishing-feature`;未通过 → 引导经 `/speccode:creating-worktree` 开修复子变更(feature 分支不做实现)。
````

(2) `AGENTS.md`:在以 `- **测试分支循环(\`testing\`,可选)**:` 开头的那一条(及其后空行)之后、`- **单 PR 直通 trunk` 那一条之前插入一行(前后各空一行,与列表其余条目一致):

````markdown
- **变更记录与 status 只读派生**:清单「变更记录」条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> …`——括号标签归属到子变更,无标签 = feature 级(只拦 `finishing-feature` 的 PR);确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头且保留(写明后续处理);确认与驳回都只在 feature 分支上改(路径限定提交)。`finishing-worktree` 落地前拦本子变更的待确认条目,`finishing-feature` 拦全表;`finishing-worktree` 经 `git show` 读 feature 分支上的清单,`finishing-feature` 在 feature 的检出里读(其护栏保证检出里的清单无未提交改动);两者 MUST NOT 自动改清单。状态表的增/改/删与其记录条目在同一个提交里写全。`/speccode:status` 按位置自适应(子变更内 / feature 内 / 总览),数据全部来自 git 与清单文档,位置判定也按清单(当前分支上有清单 → feature 内;被在飞 feature 的清单分支列收录 → 子变更内;否则总览),只读;过渡期的 state 行(对账 / lint / 滞留记忆)单独标注,lite 模式跳过。清单行状态词表 `planned | in_progress | testing | done | cancelled`(与 state 枚举不同)。
````

(3) `CHANGELOG.md`:在以 `- Changed: **BREAKING** \`finishing-feature\` 的门禁与归档` 开头的那一条之后插入下面一行(与前后条目之间不空行):

````markdown
- Changed: **BREAKING** `/speccode:status` 输出改版——按位置自适应的只读派生报告(子变更 worktree 内:自身阶段 + 从 feature 分支实时读取的父清单;feature 内:清单进度、清单与 trailer 的一致性、待确认条目、在飞子变更 worktree、测试分支;其他位置:在飞 feature 总览),数据全部来自 git 与清单文档,不再按 state 渲染分支列表与 `pending_operation`(含父实体的 children 状态树;记忆文件不再逐条列出,只留滞留记忆一行提示);config 摘要仍在(派生报告末尾,lite 也打印);state 相关行(对账 / lint / 滞留记忆)过渡期单独标注,lite 模式跳过。升级路径:依赖旧输出格式的脚本改为读清单文档 `speccode/features/<slug>/feature.md`(子变更状态表 = 进度,`git log --grep='^Speccode-Sub: <分支>$'` = 已落地)。
````

并在以 `- Added: \`/speccode:testing\`` 开头的那一条之前插入下面一行(与前后条目之间不空行):

````markdown
- Added: 变更记录条目规则与两道确认门禁——条目 `- [ ] (<子 slug>) <YYYY-MM-DD> …`(括号标签归属到子变更,无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头且保留;两者都只在 feature 分支上以路径限定提交改);`finishing-worktree` 落地前拦本子变更的待确认条目,`finishing-feature` 拦全表,两者都不自动改清单;清单模板的「约定」段预置该规则与各状态的写入者;取消子变更 = 其 worktree 与分支若还在,先经丢弃路径清理,再改行 `cancelled` + 带标签的记录(同一提交,路径限定;已落地的行不能取消);`/speccode:testing` 只合 feature 分支通过后按剩余 `planned` 行分别引导。
````

(4) `AGENTS.md`,「对账算法」那一条(以 `- **对账算法**(\`reconcile.mjs\`)是核心:` 开头):把片段

````markdown
(creating-worktree / finishing-worktree / finishing-feature / testing / status 等)
````

替换为

````markdown
(creating-worktree / finishing-worktree / finishing-feature / testing 等;`status` 例外:派生报告之后才在「过渡期块」里对账,lite 模式不对账)
````

(5) `AGENTS.md`,「children 仅身份,状态派生」那一条(终审修复波):把片段

````markdown
唯一真源是各子分支 state,门禁与 status 渲染实时派生(children 有 slug 无子 state = 计划未开工,渲染 pending);子收尾只写自己的 state、永不写父实体。
````

替换为

````markdown
唯一真源是各子分支 state,过渡期的 finishing-feature state 门禁实时派生(children 有 slug 无子 state = 计划未开工,视为 pending);`/speccode:status` 不再从 children / state 渲染,改按清单与 trailer 派生(见下方「变更记录与 status 只读派生」);子收尾只写自己的 state、永不写父实体。
````

(6) `AGENTS.md`,「单 PR 直通 trunk」那一条里的门禁定义(终审修复波):把片段

````markdown
门禁 = 清单所有行 `done`/`cancelled` 且每个 `done` 行在 feature 分支上有 trailer(过渡期同时看父实体 children 全 completed)
````

替换为

````markdown
门禁 = 清单所有行 `done`/`cancelled` 且每个 `done` 行在 feature 分支上有 trailer,且「变更记录」无待确认条目(过渡期同时看父实体 children 全 completed)
````

- [x] **Step 2: 运行确认通过**

Run: `node --test --test-name-pattern="^testing |docs describe" tests/cli.test.mjs 2>&1 | grep -E '^(✔|✖) [A-Za-z]|^ℹ (pass|fail) '`
Expected: PASS,5 个(四个 testing 守卫含重切与计数的引导钉子 + 文档守卫)。

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs 2>&1 | grep -E '^ℹ (pass|fail) '`
Expected: PASS,9 / 0。

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) |^✖ [A-Za-z]' | sort -u`
Expected: `tests 330`、`pass 330`、`fail 0`。

Run: `find "$TMPDIR" -maxdepth 1 -name 'speccode-repo-*' -mmin +1 -exec rm -rf {} +`

- [x] **Step 3: 提交**

```bash
git commit -m "docs: testing guides by the remaining planned rows; AGENTS.md and CHANGELOG describe change records, confirmation gates and the new status" -- skills/testing/SKILL.md AGENTS.md CHANGELOG.md
```

- [x] **Step 4: 提交树复核**

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only 6c35e1e..HEAD -- lib bin`
Expected: 无输出。

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only 6c35e1e..HEAD -- skills`
Expected: 恰好 5 个文件:`skills/creating-feature/feature-template.md`、`skills/finishing-feature/SKILL.md`、`skills/finishing-worktree/SKILL.md`、`skills/status/SKILL.md`、`skills/testing/SKILL.md`。

Run: `node bin/speccode.mjs contract-version --cwd .`
Expected: 输出含 `"contractVersion":2`。

把 Step 2–4 的实际输出写入任务完成注记;任一项不符预期即停下报告,不自行扩大改动范围。
