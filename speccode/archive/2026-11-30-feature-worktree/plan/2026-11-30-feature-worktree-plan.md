# feature-worktree Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让每个需求经 creating-feature 成为一个带清单文档的编号 feature worktree,creating-worktree 从 feature 分支切子变更,exploring 把结论交给清单——引擎零改动。

**Architecture:** 纯 prose + 文档变更:`creating-feature` / `creating-worktree` 重写,`exploring` 只改交接段;新增模板文件 `skills/creating-feature/feature-template.md`。所需 verb(`new-branch-id` / `parse-branch` / `resolve-worktree-dir` / `write-state` / `reconcile`)均已由 branch-naming 落地。验证 = 文本守卫用例 + 在真实临时仓库里按 skill 步骤演练两条路径,全部放在 `tests/cli.test.mjs`。

**Tech Stack:** Node ≥ 24 内置模块(`node:test` / `node:assert`),真实 git 临时仓库(`tests/helpers/tmprepo.mjs`),引擎经 CLI(`spawnSync('node', [BIN, …])`)。

## Global Constraints

- **引擎零改动**:`lib/`、`bin/` MUST NOT 有任何 diff;`CONTRACT_VERSION` 保持 2。不新增 verb。
- **lite 锚点段逐字不动**:三个 skill 的「引擎可用性」锚点段(10 行,以 `> **引擎可用性(lite 探测)**` 开头,位于第 6–15 行)MUST 与其余 skill 逐字节一致(`tests/lite.test.mjs` 钉死)。frontmatter 的 `---` 之后空一行再接锚点,锚点之后空一行再接正文。
- **锚点段 MUST 保留**:重写后的三个 skill 仍含带 `speccode ` 前缀的引擎调用(creating-feature:`default-branch` / `resolve-worktree-dir` / `new-branch-id` / `parse-branch` / `write-state` / `run-hook`;creating-worktree 另有 `reconcile`;exploring:`default-branch` / `run-hook`),lite 守卫要求它们带锚点。
- **frontmatter 键集恰为 `{name, description}`**;`name` 等于目录名;`description` 不超过 1024 字符;第 1 行 `---`、第 2 行 `name: …`、第 3 行以 `description: ` 开头。
- **skills 与 references MUST NOT 出现**:宿主专用的提问工具名(如 AskUserQuestion)、`CLAUDE_PLUGIN_ROOT`、`general-purpose`、`subagent_type`、`TodoWrite`、`speccode.mjs <verb>` 形态、`config.trunk`、`code_intel_tools`、`知识库工具咨询`、`/全程用?中文/`。
- **exploring MUST 含「代码智能工具」**(`tests/cli.test.mjs:769-772`)。
- **过渡期 state**:编号 feature 分支登记父实体 state(`kind: "integration"`,MUST NOT 含 `worktree`);子变更 state 的 `type` 为 `"worktree"`、`merge_target` 为 feature 分支名;父实体 `children` 只追加 `{slug}`。
- **清单与子变更文档不同目录**:清单在 `speccode/features/<编号>-<标题>/feature.md`,子变更文档在 `speccode/changes/<父编号>-<标题>/`。archiving 只移动 `speccode/changes/<slug>/`(既有行为,本变更不碰),所以归档碰不到清单——这是结构保证,不需要本计划实现,但两个路径 MUST NOT 写成同一目录。
- **测试里的临时仓库路径 MUST 取真实路径**:`makeRepo()` 返回的 `os.tmpdir()` 路径在 macOS 上可能是符号链接(`/tmp` → `/private/tmp`),而 `git worktree list` 报真实路径;对账的路径识别不解析符号链接,`worktree_dir` 用未解析的路径会让 worktree 不受管、用例假绿或假红。新用例一律 `realpathSync(makeRepo())`。
- **提交一律带路径限定**(`git commit -m "…" -- <paths>`);不 `git add -A`。
- 全量测试命令:`node --test ./tests/*.test.mjs`(MUST 用 glob 形式)。基线 302;本计划完成后 309(`tests/cli.test.mjs` 从 85 增到 92)。
- 文案规则:skill 正文用中文叙述 + MUST / MUST NOT / SHALL,与现有 skill 一致;错误消息、分支名、路径、verb 名保持原文。

---

### Task 1: 清单模板与 creating-feature 重写

**Files:**
- Create: `skills/creating-feature/feature-template.md`
- Modify: `skills/creating-feature/SKILL.md`(整文件替换)
- Test: `tests/cli.test.mjs`(追加 `proseOf` 辅助函数 + 2 个用例)

**Interfaces:**
- Consumes: verb `new-branch-id`(返回 `{ok:true,id}`,id 为 8 位小写十六进制)、`parse-branch`(`{ok,kind,type,id,title,slug}`,编号 feature 分支 `kind` 为 `feature`)、`default-branch`(`{ok,branch}``)、`resolve-worktree-dir`(`{ok,dir}`)、`write-state`(`--json-stdin`)、`run-hook`。
- Produces: 模板文件 `skills/creating-feature/feature-template.md`(五段:概要 / 约定 / 子变更状态表 / 留给 proposing 的细节 / 变更记录);重写后的 `creating-feature`;测试辅助函数 `proseOf(md)`(去掉 frontmatter、lite 锚点段与纯禁止性的行,返回可用于「正文不得指示 X」断言的文本)。Task 2 的 creating-worktree 与端到端演练依赖模板的表头 `| 子变更 | 分支 | 依赖 | 状态 | 说明 |` 与状态词 `in_progress`。

- [x] **Step 1: 写失败测试**

在 `tests/cli.test.mjs` 文件末尾(最后一个 `test(…)` 之后)追加下面这段(辅助函数 + 本任务的 2 个用例):

````js

// Prose guard helper: drop the frontmatter, the lite anchor block and the guardrail lines that
// only PROHIBIT something, so a "MUST NOT do X" guardrail does not count as an instruction to
// do X. A line counts as a guardrail when a prohibition opens it (optionally after a list
// marker, bold marks or a short lead-in such as "创建时"); a sentence that merely contains
// "MUST NOT" further on is kept.
function proseOf(md) {
  return md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '')
    .split('\n').filter((l) => !/^(\s*[-*\d.]+\s*)?(\*\*)?[^，。;；(]{0,6}(\*\*)?\s*(MUST NOT|不调用|不写记忆|不要)/.test(l)).join('\n');
}

test('creating-feature ships the checklist template with its five sections', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const tpl = readFileSync(join(skillsDir, 'creating-feature', 'feature-template.md'), 'utf8');
  const h2 = tpl.split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3));
  assert.deepEqual(h2, ['概要', '约定', '子变更状态表', '留给 proposing 的细节', '变更记录']);
  for (const key of ['**目标**', '**动机**', '**范围**', '**不做**']) assert.ok(tpl.includes(`- ${key}:`), `template must carry the summary bullet ${key}`);
  assert.ok(tpl.includes('| 子变更 | 分支 | 依赖 | 状态 | 说明 |'), 'template must carry the sub-change table header');
  for (const s of ['planned', 'in_progress', 'testing', 'done', 'cancelled']) assert.ok(tpl.includes(s), `template must define the status word ${s}`);
});

test('creating-feature no longer checks out, pushes or adopts memory; it uses the numbered-name verbs', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const md = readFileSync(join(skillsDir, 'creating-feature', 'SKILL.md'), 'utf8');
  const prose = proseOf(md);
  for (const gone of ['git checkout -b', 'git push', 'rename-memory', 'list-memory', 'write-memory', '`_exploring/']) {
    assert.ok(!prose.includes(gone), `creating-feature must not instruct retired behaviour: ${gone}`);
  }
  for (const kept of ['speccode new-branch-id --cwd .', 'speccode parse-branch --cwd . --branch', 'speccode default-branch --cwd .', 'speccode resolve-worktree-dir --cwd .',
    'git -C <主仓根> worktree add', '否则取 `<主仓根>/<worktree_dir>/<分支名>`', '**预填子变更状态表**', '| — | — | planned |',
    'feature-template.md', 'speccode/features/', 'kind: "integration"', 'MUST NOT 含 worktree 字段', 'onFeatureCreated', '不要求当前检出在']) {
    assert.ok(md.includes(kept), `creating-feature must say: ${kept}`);
  }
});

````

- [x] **Step 2: 运行确认失败**

Run: `node --test --test-name-pattern="checklist template|no longer checks out" tests/cli.test.mjs`
Expected: FAIL,2 个用例都失败——第一个报 `ENOENT … skills/creating-feature/feature-template.md`(文件不存在);第二个报 `creating-feature must not instruct retired behaviour: git checkout -b`(用例先检查「不得再指示的退役做法」列表、再检查「必须出现的措辞」列表,旧正文的 `git checkout -b` 行最先命中;旧正文同样没有编号命名的调用,只是那条断言排在后面)

- [x] **Step 3: 创建模板文件**

新建 `skills/creating-feature/feature-template.md`,内容逐字如下:

````markdown
# feature/<分支名 / 之后的部分> — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:
- **动机**:
- **范围**:
- **不做**:

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;其余状态的回写由后续命令负责。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录

- <创建日期> 建立需求。
````

- [x] **Step 4: 重写 creating-feature**

把 `skills/creating-feature/SKILL.md` 整文件替换为下面的内容(第 6–15 行是锚点段,与原文逐字节相同;第 3 行 description 与其余正文是新内容):

````markdown
---
name: creating-feature
description: "Entry for every change: create a numbered feature worktree from trunk holding only the checklist document, and register the parent state; sub-changes then start from creating-worktree (创建 feature) Interact in the user's language; ask when it cannot be determined."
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

创建一个需求的 feature worktree。**所有工作类型的入口**:需求、修复、重构、chore 不论大小、不论是否拆子变更,都从这里开始;feature 分支本身不做实现,只维护清单文档 `speccode/features/<分支名 / 之后的部分>/feature.md`,实现全部在子变更分支(经 `/speccode:creating-worktree` 创建)。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;引擎缺失 → 打印「本命令依赖编排引擎(state/对账/PR),lite 模式不可用;已中止,未做任何改动」并中止(不做任何 git/state 操作)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. 取主干名:`speccode default-branch --cwd .` 取 `branch` 字段(下文记作 `<主干>`)。命令不要求当前检出在 `<主干>` 上——它不改变任何既有检出的 HEAD,可以在仓库的任意检出内运行。
3. 取 worktree 根:`speccode resolve-worktree-dir --cwd .` 取 `dir` 字段(下文记作 `<worktree_dir>`);`ok:false` → 报告 error 并退出。`<worktree_dir>` 约定相对**仓库根**(`.speccode/worktrees` 这类相对路径),而 git 把相对路径解析到**当前工作目录**——所以下文所有 `git worktree add` 都写成 `git -C <主仓根> worktree add …`,`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<worktree_dir>` 是绝对路径时 `-C` 不影响结果。

## 决定类型、标题与分支名

1. 参数直给:命令参数里带 `type`(∈ `{feature, bugfix, refactor, chore}`)与标题则直接采用;只给其一时就缺的那一项询问。
2. 否则向用户询问类型与标题(给出选项与推荐项)。标题只含 `[a-z0-9-]` 且首尾为字母或数字(ASCII),建议给 2–4 个单词;用户给的是中文或其他不合规写法时,请用户换一个,不做自动转写。
3. 取编号:`speccode new-branch-id --cwd .` 取 `id` 字段;`ok:false` → 报告 error 并退出。
4. 拼分支名 `<type>/<id>-<标题>` 并校验:`speccode parse-branch --cwd . --branch <分支名>` 的 `kind` 必须为 `feature`;`ok:false` 或 kind 不符 → 打印「分支名 <名字> 不合法:<error>」,请用户换标题后重试,MUST NOT 静默改写标题。
5. 分支已存在(`git show-ref --verify --quiet refs/heads/<分支名>` 退出码 0)→ 提示该需求已存在、给出它的 worktree 路径(`git worktree list` 里分支名相同的一行),退出。

## 创建

1. `git -C <主仓根> worktree add <worktree_dir>/<分支名> -b <分支名> <主干>`(`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<worktree_dir>` 约定相对仓库根,而 `git worktree add` 把相对路径解析到**当前工作目录**,所以必须用 `-C <主仓根>` 把路径锚定在主仓根——否则从别的检出或子目录运行时 worktree 会建错位置、脱离对账管辖。父目录不存在时 git 会自动创建)。
2. 在新 worktree 里创建清单文档。先确定它的路径:`<worktree 路径>` = `<worktree_dir>` 是绝对路径时取 `<worktree_dir>/<分支名>`,否则取 `<主仓根>/<worktree_dir>/<分支名>`(必须拼成绝对路径——下面的 `git -C` 会把相对路径解析到当前工作目录)。复制本 skill 目录下的 `feature-template.md` 到 `<worktree 路径>/speccode/features/<分支名 / 之后的部分>/feature.md`;把标题行里的占位符 `<分支名 / 之后的部分>` 换成实际值;把概要段的目标、动机、范围、不做四条填成探索结论(exploring 交来的素材;没有素材就各写一句「待补充」并提示用户补全);把变更记录里的 `<创建日期>` 换成当天日期。**预填子变更状态表**:素材的「范围」里逐条列出的子变更标题,每个在「子变更状态表」追加一行 `| <编号>-<子标题> | — | — | planned | <一句话说明,素材里有则用,否则写「待补充」> |`(子标题只含 `[a-z0-9-]` 且首尾为字母或数字,不合法的先请用户改;`<编号>` 是本 feature 的编号,`<编号>-<子标题>` 就是将来的分支 slug);只有一个子变更时照旧写这一行,标题取本需求的标题(单子变更复制父标题);素材里没有列出任何子变更时不预填,表保持为空。然后在该 worktree 内提交:
   ```bash
   git -C <worktree 路径> add speccode/features/<分支名 / 之后的部分>/feature.md
   git -C <worktree 路径> commit -m "docs(speccode): feature <分支名 / 之后的部分> - checklist"
   ```
3. 写父实体 state(过渡期):`speccode write-state --cwd . --branch <分支名> --json-stdin`,内容 `{branch: <分支名>, type: <type>, kind: "integration", children: [], status: "in_progress", created_at, initial_branch: <主干>}`(**MUST NOT 含 worktree 字段**——该 worktree 经路径识别与分支名配对纳入管辖)。
4. 触发 onFeatureCreated 钩子:
   ```bash
   echo '{"command":"creating-feature","feature_branch":"<分支名>","worktree_branch":"<分支名>"}' | speccode run-hook --cwd . --event onFeatureCreated
   ```
   输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。
5. 打印:feature 已创建,worktree 在 `<worktree 路径>`;清单在 `speccode/features/<分支名 / 之后的部分>/feature.md`;请 `cd` 过去,经 `/speccode:creating-worktree` 创建第一个子变更(单个子变更会沿用本需求的标题)。

## 创建时推送与记忆

- 创建时 MUST NOT 推送远端:分支此刻只有一个文档提交,推送留到 `/speccode:finishing-feature` 发 PR 时(或用户明确要求)。
- 创建时 MUST NOT 写分支记忆,也 MUST NOT 承接 `_exploring/<topic>` 记忆(编号命名下 slug 与 topic 不是一回事,承接命不中);探索结论的去处是清单的概要段。

## 完成后引导

手动模式询问是否执行 `/speccode:creating-worktree`(在新建的 feature worktree 内);auto 模式自动衔接;判断依据不充分 MUST 询问。

## 护栏

- MUST NOT 在主仓(或任何既有检出)里 `git checkout -b`、`git checkout <分支名>` 或 `git push`。
- 标题不合法时 MUST 原样转述引擎的 error,不改写、不截断、不转写用户的标题。
- 既有检出的 HEAD 与工作区 MUST 保持不变。
````

- [x] **Step 5: 运行确认通过**

Run: `node --test --test-name-pattern="checklist template|no longer checks out" tests/cli.test.mjs`
Expected: PASS,2 个用例通过

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs`
Expected: PASS(锚点守卫与 frontmatter 守卫对重写后的 skill 成立)

- [x] **Step 6: 提交**

```bash
git add skills/creating-feature/feature-template.md
git commit -m "feat(skills): make creating-feature the entry for every change with a checklist template" -- skills/creating-feature/SKILL.md skills/creating-feature/feature-template.md tests/cli.test.mjs
```

(新建的模板文件是未跟踪文件,路径限定的 commit 带不上它,所以先 `git add` 这一个文件。)

---

### Task 2: creating-worktree 重写(编号路径 + 旧式路径)

**Files:**
- Modify: `skills/creating-worktree/SKILL.md`(整文件替换)
- Test: `tests/cli.test.mjs`(追加 4 个用例:1 条文本守卫 + 3 条端到端演练,外加演练用的辅助函数 `sh`;另在 Task 1 的 creating-feature 守卫的「必须出现」列表里补四个措辞)

**Interfaces:**
- Consumes: Task 1 的模板(端到端演练从中读取并写入 feature worktree)与 `proseOf`。verb:`parse-branch`(子变更分支 `kind` 为 `sub`,旧式分支 `kind` 为 `legacy`)、`reconcile`(`{ok,features,orphans}`)、`resolve-worktree-dir`、`write-state`、`delete-state`、`lint-state`(`{ok,states:[{branch,warnings}]}`)。
- Produces: 重写后的 `creating-worktree`,含「判定路径」「编号路径」「旧式路径」三节;测试辅助函数 `sh(cwd, ...args)`(跑 git,非零退出即断言失败)。端到端演练固定了过渡期的全部不变量:编号 feature worktree 被父实体 state 认领(删掉父实体 state 即成孤儿);子变更 state `type: "worktree"` 通过形状校验且无警告;清单行提交在 feature 分支。

- [x] **Step 1: 写失败测试**

两处改动:

**(a)** 在 `tests/cli.test.mjs` 文件末尾追加下面这段(1 条文本守卫 + 辅助函数 `sh` + 3 条端到端演练):

````js
test('creating-worktree routes numbered features to worktree/<id>-<title> and keeps the legacy parent path', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const md = readFileSync(join(skillsDir, 'creating-worktree', 'SKILL.md'), 'utf8');
  for (const kept of ['## 判定路径', '## 编号路径', '## 旧式路径', '`kind` 为 `feature`', '`kind` 必须为 `sub`', '`kind: "legacy"`',
    'type: "worktree"', '复制父标题', 'MUST NOT 询问', 'MUST NOT 自行挑一个', 'MUST NOT 静默取 `<父标题>`', '子变更状态表', 'in_progress', 'rename-memory --cwd . --branch _exploring/<slug>',
    'git -C <主仓根> worktree add', '否则取 `<主仓根>/<worktree_dir>/…`', 'git -C <feature worktree 根> add', 'git -C <主仓根> add',
    '请先 `/speccode:creating-feature`', 'MUST NOT 从 trunk 直接切出']) {
    assert.ok(md.includes(kept), `creating-worktree must say: ${kept}`);
  }
  const prose = proseOf(md);
  const numbered = prose.slice(prose.indexOf('## 编号路径'), prose.indexOf('## 旧式路径'));
  assert.ok(!numbered.includes('rename-memory'), 'the numbered path must not adopt memory');
  assert.ok(!numbered.includes('list-memory'), 'the numbered path must not list memory topics');
});

test('exploring hands conclusions to the checklist and routes every shape to creating-feature', () => {
  const skillsDir = join(__dirname, '..', 'skills');
  const md = readFileSync(join(skillsDir, 'exploring', 'SKILL.md'), 'utf8');
  const body = proseOf(md);
  for (const gone of ['write-memory', 'list-memory', '_exploring/']) {
    assert.ok(!body.includes(gone), `exploring body must not mention memory writing any more: ${gone}`);
  }
  for (const kept of ['三种形态一律引导 `/speccode:creating-feature`', '整理结论交给清单', '目标**:', '动机**:', '范围**:', '不做**:', '代码智能工具',
    'speccode run-hook --cwd . --event onExplored']) {
    assert.ok(body.includes(kept), `exploring must say: ${kept}`);
  }
  assert.ok(!body.includes('单普通需求**(引导 `/speccode:creating-worktree`)'), 'the single-change shape must not skip creating-feature');
});


// End-to-end rehearsal of the rewritten creating-feature / creating-worktree
// steps against a real temporary repository and the real engine. The test plays
// the command: it runs the git actions and verb calls the skill text prescribes
// and asserts the resulting worktrees, checklist, state files and reconcile.
function sh(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
}

test('numbered path: creating-feature then creating-worktree produce claimed worktrees, a checklist row and a worktree-typed state', () => {
  const repo = realpathSync(makeRepo());
  const wtDir = join(repo, '.speccode', 'worktrees');
  assert.equal(runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({
    version: 3, initialized_at: '2026-11-30T00:00:00.000Z', pr_tool: 'none', worktree_dir: wtDir,
  })).code, 0);

  // creating-feature: id, name, validation, worktree cut from the trunk, checklist commit, parent state
  const id = runCli(repo, 'new-branch-id', '--cwd', repo).json.id;
  assert.match(id, /^[0-9a-f]{8}$/);
  const feature = `feature/${id}-checkout-flow`;
  const parsed = runCli(repo, 'parse-branch', '--cwd', repo, '--branch', feature).json;
  assert.equal(parsed.kind, 'feature');
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  sh(repo, 'worktree', 'add', join(wtDir, feature), '-b', feature, trunk);
  const featureWt = join(wtDir, feature);
  const slug = `${id}-checkout-flow`;
  const skillsDir = join(__dirname, '..', 'skills');
  const tpl = readFileSync(join(skillsDir, 'creating-feature', 'feature-template.md'), 'utf8');
  mkdirSync(join(featureWt, 'speccode', 'features', slug), { recursive: true });
  writeFileSync(join(featureWt, 'speccode', 'features', slug, 'feature.md'), tpl.replace('<分支名 / 之后的部分>', slug));
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): feature ${slug} - checklist`);
  assert.equal(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), 'master', 'the main checkout HEAD must not move');
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', feature, '--json-stdin', JSON.stringify({
    branch: feature, type: 'feature', kind: 'integration', children: [], status: 'in_progress',
    created_at: '2026-11-30T03:00:00.000Z', initial_branch: trunk,
  })).code, 0);
  let rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, [], 'the feature worktree is claimed by its parent state');

  // creating-worktree, numbered path: a single sub-change copies the parent title without asking
  const sub = `worktree/${id}-checkout-flow`;
  assert.equal(runCli(featureWt, 'parse-branch', '--cwd', featureWt, '--branch', feature).json.kind, 'feature', 'path decision keys off the checked-out branch');
  assert.equal(runCli(featureWt, 'parse-branch', '--cwd', featureWt, '--branch', sub).json.kind, 'sub');
  sh(featureWt, 'worktree', 'add', join(wtDir, 'worktree', slug), '-b', sub, feature);
  const subWt = join(wtDir, 'worktree', slug);
  const checklistPath = join(featureWt, 'speccode', 'features', slug, 'feature.md');
  let checklist = readFileSync(checklistPath, 'utf8');
  const tableHead = '| 子变更 | 分支 | 依赖 | 状态 | 说明 |\n|---|---|---|---|---|';
  assert.ok(checklist.includes(tableHead));
  checklist = checklist.replace(tableHead, `${tableHead}\n| ${slug} | ${sub} | — | in_progress | 待补充 |`);
  writeFileSync(checklistPath, checklist);
  sh(featureWt, 'add', 'speccode/features');
  sh(featureWt, 'commit', '-m', `docs(speccode): checklist ${slug} - start ${slug}`);
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', sub, '--json-stdin', JSON.stringify({
    branch: sub, type: 'worktree', worktree: subWt, merge_target: feature, status: 'in_progress',
    created_at: '2026-11-30T03:01:00.000Z', initial_branch: feature,
  })).code, 0);
  const lintSub = runCli(repo, 'lint-state', '--cwd', repo).json;
  const subState = lintSub.states.find((s) => s.branch === sub);
  assert.ok(subState, 'the sub-change state is readable');
  assert.deepEqual(subState.warnings, [], 'a worktree-typed state passes the shape lint without warnings');
  const parent = JSON.parse(readFileSync(join(repo, '.speccode', 'state', 'branches', `feature__${slug}.json`), 'utf8'));
  assert.deepEqual(parent.children, []);
  parent.children.push({ slug });
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', feature, '--json-stdin', JSON.stringify(parent)).code, 0);
  assert.equal('worktree' in parent, false, 'the parent entity must not carry a worktree field');

  rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, []);
  assert.deepEqual(rec.features.map((f) => f.branch).sort(), [feature, sub].sort());
  // the sub-change worktree was cut from the feature tip before the row was written, so it
  // carries the checklist document without the row; the feature branch has the row
  assert.ok(existsSync(join(subWt, 'speccode', 'features', slug, 'feature.md')), 'the sub-change worktree inherits the checklist document from the feature branch');
  assert.ok(sh(featureWt, 'show', `${feature}:speccode/features/${slug}/feature.md`).includes(`| ${slug} | ${sub} | — | in_progress |`), 'the checklist row is committed on the feature branch');
  assert.equal(sh(subWt, 'rev-parse', '--abbrev-ref', 'HEAD'), sub);

  // negative control: drop the parent state and the feature worktree becomes an orphan
  assert.equal(runCli(repo, 'delete-state', '--cwd', repo, '--branch', feature).code, 0);
  rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, [featureWt]);
  for (const w of [subWt, featureWt]) sh(repo, 'worktree', 'remove', '--force', w);
  rmSync(repo, { recursive: true, force: true });
});

test('legacy path: a legacy integration parent still gets <type>/<slug> sub-branches and a checklist row when a checklist exists', () => {
  const repo = realpathSync(makeRepo());
  const wtDir = join(repo, '.speccode', 'worktrees');
  assert.equal(runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({
    version: 3, initialized_at: '2026-11-30T00:00:00.000Z', pr_tool: 'none', worktree_dir: wtDir,
  })).code, 0);
  const parentBranch = 'feature/git-native-flow';
  assert.equal(runCli(repo, 'parse-branch', '--cwd', repo, '--branch', parentBranch).json.kind, 'legacy');
  sh(repo, 'checkout', '-q', '-b', parentBranch);
  commitFile(repo, 'speccode/features/git-native-flow/feature.md', '# feature/git-native-flow — 清单文档\n\n## 子变更状态表\n\n| 子变更 | 分支 | 依赖 | 状态 | 说明 |\n|---|---|---|---|---|\n', 'checklist');
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', parentBranch, '--json-stdin', JSON.stringify({
    branch: parentBranch, type: 'feature', kind: 'integration', children: [], status: 'in_progress',
    created_at: '2026-11-29T10:17:03.515Z', initial_branch: 'master',
  })).code, 0);
  // path decision: the checked-out branch is legacy, so the parent comes from state
  const rec0 = runCli(repo, 'reconcile', '--cwd', repo).json;
  const parents = rec0.features.filter((f) => f.kind === 'integration' && runCli(repo, 'parse-branch', '--cwd', repo, '--branch', f.branch).json.kind === 'legacy');
  assert.deepEqual(parents.map((p) => p.branch), [parentBranch]);

  const subBranch = 'feature/landing';
  const subWt = join(wtDir, subBranch);
  sh(repo, 'worktree', 'add', subWt, '-b', subBranch, parentBranch);
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', subBranch, '--json-stdin', JSON.stringify({
    branch: subBranch, type: 'feature', worktree: subWt, merge_target: parentBranch, status: 'in_progress',
    created_at: '2026-11-30T03:02:00.000Z', initial_branch: parentBranch,
  })).code, 0);
  const parent = JSON.parse(readFileSync(join(repo, '.speccode', 'state', 'branches', 'feature__git-native-flow.json'), 'utf8'));
  parent.children.push({ slug: 'landing' });
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', parentBranch, '--json-stdin', JSON.stringify(parent)).code, 0);
  commitFile(repo, 'speccode/features/git-native-flow/feature.md', `# feature/git-native-flow — 清单文档\n\n## 子变更状态表\n\n| 子变更 | 分支 | 依赖 | 状态 | 说明 |\n|---|---|---|---|---|\n| landing | ${subBranch} | — | in_progress | 待补充 |\n`, 'docs(speccode): checklist git-native-flow - start landing');

  const rec = runCli(repo, 'reconcile', '--cwd', repo).json;
  assert.deepEqual(rec.orphans, []);
  const child = rec.features.find((f) => f.branch === subBranch);
  assert.equal(child.merge_target, parentBranch);
  assert.equal(child.type, 'feature', 'the legacy path keeps the legacy type, not worktree');
  // the row was committed on the parent branch after the worktree was cut: the parent has
  // it now, and the sub-change worktree sees it on its next sync with the parent
  assert.ok(sh(repo, 'show', `${parentBranch}:speccode/features/git-native-flow/feature.md`).includes(`| landing | ${subBranch} | — | in_progress |`), 'the checklist row is committed on the parent branch');
  assert.equal(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), parentBranch, 'the main checkout stays on the legacy parent');
  sh(repo, 'worktree', 'remove', '--force', subWt);
  rmSync(repo, { recursive: true, force: true });
});

test('a relative worktree_dir anchored at the main repo root keeps the worktree inside the managed directory from any cwd', () => {
  // Regression guard for the anchoring rule in both skills: worktree_dir is repo-root-relative by
  // contract, but `git worktree add` resolves a relative path against the cwd. The commands therefore
  // run `git -C <主仓根> worktree add …`. This case replays that from a subdirectory; the plain form
  // would land under the cwd and be invisible to reconcile.
  const repo = realpathSync(makeRepo());
  const trunk = runCli(repo, 'default-branch', '--cwd', repo).json.branch;
  assert.equal(runCliStdin(repo, 'write-config', '--cwd', repo, '--json-stdin', JSON.stringify({
    version: 3, initialized_at: '2026-11-30T00:00:00.000Z', pr_tool: 'none', worktree_dir: '.speccode/worktrees',
  })).code, 0);
  const dir = runCli(repo, 'resolve-worktree-dir', '--cwd', repo).json.dir;
  assert.equal(dir, '.speccode/worktrees', 'the verb returns the relative value verbatim');
  const mainRoot = dirname(sh(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
  assert.equal(mainRoot, repo);
  const feature = 'feature/a1b2c3d4-checkout-flow';
  mkdirSync(join(repo, 'sub', 'deeper'), { recursive: true });
  const cwd = join(repo, 'sub', 'deeper');
  // the anchored form the skills prescribe, run from the subdirectory
  spawnSync('git', ['-C', mainRoot, 'worktree', 'add', join(dir, feature), '-b', feature, trunk], { cwd, encoding: 'utf8' });
  assert.ok(existsSync(join(repo, '.speccode', 'worktrees', feature, 'README.md')), 'the worktree lives under <main root>/<worktree_dir>');
  assert.ok(!existsSync(join(cwd, '.speccode')), 'nothing is created under the cwd');
  // the plain form from the same cwd would land under it — that is the regression this guards against
  assert.equal(runCliStdin(repo, 'write-state', '--cwd', repo, '--branch', feature, '--json-stdin', JSON.stringify({
    branch: feature, type: 'feature', kind: 'integration', children: [], status: 'in_progress',
    created_at: '2026-11-30T04:00:00.000Z', initial_branch: trunk,
  })).code, 0);
  assert.deepEqual(runCli(repo, 'reconcile', '--cwd', repo).json.orphans, [], 'claimed from the main root');
  assert.deepEqual(runCli(cwd, 'reconcile', '--cwd', cwd).json.orphans, [], 'and from the subdirectory');
  sh(repo, 'worktree', 'remove', '--force', join(repo, '.speccode', 'worktrees', feature));
  rmSync(repo, { recursive: true, force: true });
});
````

**(b)** 同一文件里,给 Task 1 追加的 creating-feature 守卫(`creating-feature no longer checks out, pushes or adopts memory; it uses the numbered-name verbs`)的「必须出现」列表补四个措辞(路径锚定规则与预填规则的回归守卫)。把那一行里的

`'speccode default-branch --cwd .', 'speccode resolve-worktree-dir --cwd .',` 之后、`'feature-template.md'` 之前,插入 `'git -C <主仓根> worktree add', '否则取 \`<主仓根>/<worktree_dir>/<分支名>\`', '**预填子变更状态表**', '| — | — | planned |',`。改完后该列表与 Task 1 的 Step 1 代码块里现在显示的完全一致。

- [x] **Step 2: 运行确认失败**

Run: `node --test --test-name-pattern="routes numbered features|numbered path: creating-feature|legacy path: a legacy|relative worktree_dir anchored|no longer checks out" tests/cli.test.mjs`
Expected: FAIL,选中的 5 个用例里 **1 个失败、4 个通过**——
- `creating-worktree routes numbered features…` 失败:`creating-worktree must say: ## 判定路径`
- `creating-feature no longer checks out…` 通过(Step 1 给它的「必须出现」列表补了四个措辞,而 Task 1 的正文已经含有这四句;补措辞的目的是钉住 Task 1 修复轮确立的路径锚定规则与预填规则,防止回退)
- `numbered path: creating-feature then creating-worktree…` 通过
- `legacy path: a legacy integration parent…` 通过
- `a relative worktree_dir anchored…` 通过

三条端到端演练在实现前就通过是有意的:它们验证的是「命令按 skill 步骤执行后」引擎与 git 的既有行为(Task 1 完成后模板已存在),是对两条路径与路径锚定规则的回归保护,不依赖 creating-worktree 的文本;真正先红后绿的是文本守卫。

- [x] **Step 3: 重写 creating-worktree**

把 `skills/creating-worktree/SKILL.md` 整文件替换为下面的内容(第 6–15 行是锚点段,与原文逐字节相同):

````markdown
---
name: creating-worktree
description: "Add a sub-change to a feature: cut a numbered worktree branch from the feature branch (or a legacy sub-branch from an older integration parent), register its state and write the checklist row (创建子变更) Interact in the user's language; ask when it cannot be determined."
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

给当前 feature 增加一个子变更。实现在子变更分支上进行;feature 分支本身只维护清单文档。**先经 `/speccode:creating-feature` 建好 feature**,再运行本命令。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;引擎缺失 → 打印「本命令依赖编排引擎(state/对账/PR),lite 模式不可用;已中止,未做任何改动」并中止(不做任何 git/state/记忆操作)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. `speccode reconcile --cwd . --advance-pr`;`conflicts` 非空 → 报告并退出(恒应为空,出现即异常);`orphans` 非空 → 告知用户,不阻断。
3. 取 worktree 根:`speccode resolve-worktree-dir --cwd .` 取 `dir` 字段(下文记作 `<worktree_dir>`);`ok:false` → 报告 error 并退出。`<worktree_dir>` 约定相对**仓库根**(`.speccode/worktrees` 这类相对路径),而 git 把相对路径解析到**当前工作目录**——所以下文所有 `git worktree add` 都写成 `git -C <主仓根> worktree add …`,`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<worktree_dir>` 是绝对路径时 `-C` 不影响结果。下文写进 state 的「新 worktree 的绝对路径」=`<worktree_dir>` 是绝对路径时取 `<worktree_dir>/…`,否则取 `<主仓根>/<worktree_dir>/…`。

## 判定路径

按顺序判定,命中即停:

1. **编号路径**:当前检出的分支经 `speccode parse-branch --cwd . --branch <当前分支>` 解析,`kind` 为 `feature` → 走「编号路径」。此时命令 MUST 运行在该 feature 的 worktree 内(参数只接受子变更标题,分支名由命令拼出)。
2. **旧式路径**:否则在 reconcile 返回的 `features` 里找 `kind: "integration"` 且分支名经 `parse-branch` 解析为 `kind: "legacy"` 的条目:0 个 → 报错「未找到 feature:请先 `/speccode:creating-feature`」并退出(MUST NOT 从 trunk 直接切出);恰好 1 个 → 打印「检测到旧式父实体 <分支>,将从其当前 head 切出」并经用户确认;≥2 个 → 向用户提问列出供选(给出选项)。走「旧式路径」。

## 编号路径

1. **父编号与父标题**:「判定路径」第 1 步的 `speccode parse-branch --cwd . --branch <当前分支>` 结果里的 `id` 即 `<父编号>`、`title` 即 `<父标题>`(不要从清单标题行或分支名里手工切分——标题自身可以含 `-`)。
2. **标题**:参数直给则采用;未给时读清单状态表(路径见步骤 5)按情形决定:表里恰有一行且状态为 `planned` → 直接取该行的标题(单子变更复制父标题,这一行由 creating-feature 预填),MUST NOT 询问;表为空(没有预填)→ 直接取 `<父标题>`,MUST NOT 询问;表非空但已没有 `planned` 行(计划内的子变更都已开工,再加的是计划外的)→ 向用户询问新子变更的标题(给出选项与推荐项),MUST NOT 静默取 `<父标题>`(那会与已存在的子变更同名);有多个 `planned` 行 → 向用户提问列出这些行供选(给出选项),MUST NOT 自行挑一个。
3. **分支名**:`worktree/<父编号>-<标题>`,校验 `speccode parse-branch --cwd . --branch <分支名>` 的 `kind` 必须为 `sub`;`ok:false` 或 kind 不符 → 打印「分支名 <名字> 不合法:<error>」,请用户换标题后重试,MUST NOT 静默改写。分支已存在 → 提示并退出。
4. **创建**:`git -C <主仓根> worktree add <worktree_dir>/worktree/<父编号>-<标题> -b <分支名> <当前 feature 分支>`(`<主仓根>` 的取法与相对路径的说明见「前置」第 3 步)。
5. **清单回写**:先取 feature worktree 的根:`<feature worktree 根>` = `$(git rev-parse --show-toplevel)`(命令在 feature worktree 内运行,但可能在其子目录里——git 把相对路径解析到当前工作目录,所以下面一律用绝对路径与 `-C`)。编辑 `<feature worktree 根>/speccode/features/<父编号>-<父标题>/feature.md` 的「子变更状态表」:若已有该标题的 `planned` 行,改成 `in_progress` 并填上分支名;否则追加一行 `| <父编号>-<标题> | <分支名> | — | in_progress | <一句话说明> |`(依赖与说明参数直给则用之,否则留 `—` / 写「待补充」)。提交到 feature 分支:
   ```bash
   git -C <feature worktree 根> add speccode/features/<父编号>-<父标题>/feature.md
   git -C <feature worktree 根> commit -m "docs(speccode): checklist <父编号>-<父标题> - start <父编号>-<标题>"
   ```
   回写失败 MUST NOT 回滚已创建的 worktree:报告失败原因并提示手工补行。
6. **子分支 state**:`speccode write-state --cwd . --branch <分支名> --json-stdin`,内容 `{branch: <分支名>, type: "worktree", worktree: <新 worktree 的绝对路径>, merge_target: <feature 分支名>, status: "in_progress", created_at, initial_branch: <feature 分支名>}`。
7. **父实体登记**:读父分支(`<feature 分支名>`)的 state,`children` 追加 `{slug: "<父编号>-<标题>"}`(已存在则跳过),经 `speccode write-state --cwd . --branch <feature 分支名> --json-stdin` 读后整写(**仅 slug,不写状态**)。
8. 触发 onWorktreeCreated 钩子:
   ```bash
   echo '{"command":"creating-worktree","feature_branch":"<feature 分支名>","worktree_branch":"<分支名>"}' | speccode run-hook --cwd . --event onWorktreeCreated
   ```
   输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。
9. 编号路径 MUST NOT 承接任何记忆(不调用 `rename-memory`)。

## 旧式路径

行为与改造前一致,供改造前创建的旧式父实体(检出在主仓、无 worktree)继续使用:

1. **分支名**:`<type>/<slug>`(`type` ∈ `{feature, bugfix, refactor, chore}`,`slug` 匹配 `^[a-z0-9-]+$`,恰好一个 `/`);参数直给完整分支名则直接采用,否则向用户询问(给出选项与推荐项);非法 → 拒绝并提示合法字符集。
2. **创建**:`git -C <主仓根> worktree add <worktree_dir>/<分支名> -b <分支名> <父实体分支>`(`<主仓根>` 的取法与相对路径的说明见「前置」第 3 步)。
3. **子分支 state**:`speccode write-state --cwd . --branch <分支名> --json-stdin`,内容 `{branch, type: <type>, worktree: <绝对路径>, merge_target: <父实体分支>, status: "in_progress", created_at, initial_branch: <父实体分支>}`。
4. **父实体登记**:读父实体 state,`children` 追加 `{slug: "<slug>"}`(已存在则跳过),经 `write-state` 读后整写(**仅 slug,不写状态**)。
5. **清单回写**(清单存在时):`<主仓根>/speccode/features/<父 slug>/feature.md` 存在 → 在「子变更状态表」追加一行 `| <slug> | <分支名> | — | in_progress | <一句话说明> |`,提交到父实体分支(提交信息同编号路径的格式,把编号-标题换成各自的 slug):
   ```bash
   git -C <主仓根> add speccode/features/<父 slug>/feature.md
   git -C <主仓根> commit -m "docs(speccode): checklist <父 slug> - start <slug>"
   ```
6. **承接探索结论**(slug=topic 命中):`speccode rename-memory --cwd . --branch _exploring/<slug> --to <分支名> --json-stdin`(stdin `{}`);ok → append 骨架头(创建时间);`not found` → 骨架 replace「无」;`already exists` → 报告跳过;target 经 state 解析落**本 worktree** 的 `.speccode/memory/`。move 失败不回滚 worktree。三分支契约同 creating-feature 既有口径。
7. 触发 onWorktreeCreated 钩子(payload 同编号路径,`feature_branch` 为父实体分支名)。

## 项目 setup 与基线测试(两条路径相同)

按标记文件执行 setup(`package.json`→`npm install`、`Cargo.toml`→`cargo build`、`requirements.txt`→`pip install`、`pyproject.toml`→`poetry install`、`go.mod`→`go mod download`),随后在新 worktree 内运行基线测试;基线失败 MUST 报告摘要并询问「继续开发还是先行调查」,不擅自继续。

## 完成后引导

worktree 已创建于 `<路径>`,请 `cd` 过去开发。手动模式询问是否执行 `/speccode:proposing`;auto 模式自动衔接;判断依据不充分 MUST 询问。

## 护栏

- MUST NOT 在没有父实体(当前不是编号 feature、state 里也没有旧式父实体)时创建分支——引导 `/speccode:creating-feature`。
- MUST NOT 改变当前检出的 HEAD 或工作区(清单回写的提交除外)。
- 编号路径下 MUST NOT 创建旧式名字的分支;旧式路径只服务于 `kind:"legacy"` 的父实体。
- 标题不合法时 MUST 原样转述引擎的 error,不改写、不转写。
````

- [x] **Step 4: 运行确认通过**

Run: `node --test --test-name-pattern="routes numbered features|numbered path: creating-feature|legacy path: a legacy|relative worktree_dir anchored|no longer checks out" tests/cli.test.mjs`
Expected: PASS,5 个用例全部通过

Run: `node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs`
Expected: PASS

Run: `node --test ./tests/*.test.mjs 2>&1 | grep -E '^✖|^ℹ (tests|pass|fail) ' | sort -u`
Expected: `tests 309 / pass 308 / fail 1`,唯一失败的是 `exploring hands conclusions to the checklist and routes every shape to creating-feature`——这是预期的中间状态:该守卫随本任务的 Step 1 追加,而 exploring 要到 Task 3 才改。MUST NOT 为了让它通过而修改 exploring 或任何测试。

- [x] **Step 5: 提交**

```bash
git commit -m "feat(skills): cut sub-changes from the feature branch, keep the legacy parent path" -- skills/creating-worktree/SKILL.md tests/cli.test.mjs
```

---

### Task 3: exploring 出口改道

**Files:**
- Modify: `skills/exploring/SKILL.md`(只改交接相关的 4 处:第 3 行 description;第 19 行的两个短语;「## 完成后的衔接(必须)」整节;「## 护栏」里加一行。其余原样)
- Test: `tests/cli.test.mjs`(exploring 的守卫用例已随 Task 2 追加)

**Interfaces:**
- Consumes: 无(不调用新 verb;保留 `default-branch` 与 `run-hook` 两个带前缀的调用)。
- Produces: exploring 出口——三种形态一律引导 `/speccode:creating-feature`;结论整理为清单概要段素材(目标 / 动机 / 范围 / 不做)。Task 1 的 creating-feature「创建」步骤 2 使用这里交来的素材。

- [x] **Step 1: 写失败测试**

exploring 的守卫用例(`exploring hands conclusions to the checklist and routes every shape to creating-feature`)已随 Task 2 追加,本步不新增代码。

- [x] **Step 2: 运行确认失败**

Run: `node --test --test-name-pattern="hands conclusions" tests/cli.test.mjs`
Expected: FAIL,`exploring body must not mention memory writing any more: write-memory`(旧正文的结论交付段含 `write-memory`)

- [x] **Step 3: 修改 exploring**

对 `skills/exploring/SKILL.md` 做 4 处修改,每处恰好命中一次:

**(a) 第 3 行 description 整行替换为:**

````markdown
description: "Explore a requirement: learn, probe and clarify with questions; conclusions stay in session context and are handed to the feature checklist; every shape then starts from creating-feature (探索需求) Interact in the user's language; ask when it cannot be determined."
````

**(b) 第 19 行(`**重要:探索模式是用来思考的,不是用来实现的。**…`)整行替换**(这一行里有两处要改,整行替换比两处短语分别替换更不易错位;替换后该行 MUST 恰好是一行):

把下面这一整行:

````markdown
**重要:探索模式是用来思考的,不是用来实现的。** 你可以读文件、搜代码、调查代码库,但 MUST NOT 写代码或实现功能,也 MUST NOT 写任何文档文件——探索结论只存在于会话上下文(`.speccode/memory/` 运行时记忆不属于文档,其书写由「完成后的衔接」段的统一接线负责)。如果用户让你直接实现,提醒他们先结束探索、按形态确认衔接(普通需求 `/speccode:creating-worktree`,大需求 `/speccode:creating-feature`,随后 proposing 流程)。
````

替换为下面这一整行:

````markdown
**重要:探索模式是用来思考的,不是用来实现的。** 你可以读文件、搜代码、调查代码库,但 MUST NOT 写代码或实现功能,也 MUST NOT 写任何文档文件或 memory——探索结论只存在于会话上下文,出口整理成素材交给 `/speccode:creating-feature` 写入清单文档。如果用户让你直接实现,提醒他们先结束探索、按形态确认衔接(`/speccode:creating-feature` 建 feature,随后 `/speccode:creating-worktree` 与 proposing 流程)。
````

**(c) 从「## 完成后的衔接(必须)」到「## 护栏」之前(不含「## 护栏」)整段替换为:**

````markdown
## 完成后的衔接(必须)

当用户表示探索结束(或结论已明朗)时,先触发 onExplored 钩子(探索在 trunk 上进行、尚无分支上下文,payload 只带 `command`):

```bash
echo '{"command":"exploring"}' | speccode run-hook --cwd . --event onExplored
```

输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。

### 需求形态确认(出口)

探索结论成形后 MUST 做形态确认并经用户选择:

1. agent 从探索内容找信号形成建议——**决定性信号**:「要么整体上线要么全不上线」的交付约束;辅助:工作可分解为多个子需求且共享同一次上线、子需求间依赖/共享基础设施、并行开发意图;**反例信号**:各部分可独立上线。
2. 向用户三岔提问(给出选项):**单普通需求**(一个 feature、一个子变更)/ **多个独立普通需求**(每个需求一个 feature,逐个创建)/ **大需求(整体上线)**(一个 feature、多个子变更)。
3. **三种形态一律引导 `/speccode:creating-feature`**:形态只决定「建几个 feature、清单里预填几行子变更」——所有需求都建 feature worktree 与清单文档,MUST NOT 引导用户跳过它直接创建开发分支,也 MUST NOT 另建集成分支。

形态判断 MUST NOT 静默生效;误判无破坏性(清单的子变更表随后可以增删),但确认一步 MUST 不省。

**整理结论交给清单**:探索结论不再写 memory。把结论整理成清单概要段的素材,先交给用户确认,再随 creating-feature 写入 `speccode/features/<分支名 / 之后的部分>/feature.md`:

- **目标**:这个需求要达成什么(一两句)。
- **动机**:为什么现在做、不做的代价。
- **范围**:要做的事;大需求按子变更逐条列出(每条一个建议标题,只含 `[a-z0-9-]`),供清单的子变更状态表预填。
- **不做**:明确排除的部分。

用户在形态确认时选择不建 feature:结论留在会话上下文供续探,主干 git 与 `.speccode/` 零新增。

- **手动模式**:按形态确认结果引导 `/speccode:creating-feature`(多个独立普通需求则逐个创建)。
- **auto 模式**(当前会话处于 Claude Code 自动接受/bypass、Codex auto 等自主执行模式):自动衔接 `/speccode:creating-feature`。判断依据不充分时 MUST 默认询问而非自动衔接。

````

**(d)「## 护栏」里 `- **不实现** — 不写代码、不实现功能、不写文档文件` 这一行的紧下一行插入:**

````markdown
- **不写记忆** — 不调用 `write-memory` / `list-memory`;结论的去处是清单文档
````

改完后核对:`git diff --stat -- skills/exploring/SKILL.md` 应只显示这一个文件;第 6–15 行(锚点段)`git diff` 无输出。

- [x] **Step 4: 运行确认通过**

Run: `node --test --test-name-pattern="hands conclusions" tests/cli.test.mjs`
Expected: PASS

Run: `node --test tests/lite.test.mjs`
Expected: PASS(exploring 仍含 `speccode default-branch --cwd .` 与 `speccode run-hook --cwd . --event onExplored`,锚点不变)

Run: `node --test --test-name-pattern="咨询 prose" tests/cli.test.mjs`
Expected: PASS(exploring 仍含「代码智能工具」)

- [x] **Step 5: 提交**

```bash
git commit -m "feat(skills): route every exploring outcome to creating-feature and hand conclusions to the checklist" -- skills/exploring/SKILL.md
```

---

### Task 4: 文档与收尾验证

**Files:**
- Modify: `AGENTS.md`(第 7、50、77 行各一处替换)
- Modify: `CHANGELOG.md`(`[Unreleased]` 小节:在「- Added: 编号分支命名」之前插入 3 条,并把该条结尾一句改掉)

**Interfaces:**
- Consumes: Task 1–3 的全部产出。
- Produces: 开发文档与变更日志反映新入口;一份验证结论(全量测试结果 + 三条复核命令的实际输出)。

- [x] **Step 1: AGENTS.md**

三处替换,每处恰好命中一次。

**第 7 行**,把下面的旧句替换为新句:

````markdown
它管理**双层分支拓扑**:普通需求从 trunk 直接切 `<type>/<slug>` 开发分支(git worktree,一步直达),大需求 opt-in 集成分支 + 父实体;
````
````markdown
它管理**双层分支拓扑**:每个需求一个 feature 分支(git worktree,只放清单文档,主仓 HEAD 留在 trunk),实现全部在从 feature 分支切出的子变更 worktree;
````

**第 50 行**,把下面的旧句替换为新句:

````markdown
speccode 编排的分支拓扑是**双层**:普通需求从 trunk 直接切 `<type>/<slug>` 开发分支(git worktree,一步直达),大需求 opt-in 走集成分支 + 父实体(子分支从集成 head 切出,终局一次 PR 上 trunk)。
````
````markdown
speccode 编排的分支拓扑是**双层**:feature 分支(每个需求一个,`creating-feature` 在 worktree_dir 下建 worktree,分支只维护清单文档 `speccode/features/<编号>-<标题>/feature.md`,不做实现)与子变更分支(`creating-worktree` 在 feature worktree 内从 feature 分支顶端切出,全部实现在这里;单子变更沿用父标题)。主仓检出的 HEAD 留在 trunk,两个需求可以并行。改造前创建的旧式集成分支(检出在主仓、父实体 state)作为过渡形态继续可用直至收尾。过渡期(state 移除之前)编号 feature 分支仍登记父实体 state(不带 `worktree` 字段),其 worktree 靠「路径在 worktree_dir 下 + 分支名与父实体配对」被对账认领;**收尾命令尚未改造**:旧版 `finishing-worktree` 会在主仓 `git checkout <merge_target>`,编号 feature 的子变更在 landing 落地前无法收尾。
````

**第 77 行(「命名规则」)**,把下面的旧句替换为新句:

````markdown
解析与生成在 `slug.mjs`(`parseBranchName` / `generateBranchId`),经只读 verb `parse-branch` 与 `new-branch-id`(及同名 MCP tool)暴露;创建命令(creating-feature / creating-worktree)接线到新命名是后续子变更的事,在此之前它们仍创建旧式名字。
````
````markdown
解析与生成在 `slug.mjs`(`parseBranchName` / `generateBranchId`),经只读 verb `parse-branch` 与 `new-branch-id`(及同名 MCP tool)暴露。`creating-feature` 用 `new-branch-id` 取编号、用 `parse-branch` 校验拼出的分支名(`kind` 必须为 `feature`);`creating-worktree` 的编号路径要求当前检出的分支 `kind` 为 `feature`,拼出 `worktree/<父编号>-<标题>`(`kind` 为 `sub`),只在旧式父实体(分支名 `kind:"legacy"`)下才继续创建 `<type>/<slug>` 子分支。
````

- [x] **Step 2: CHANGELOG**

在 `CHANGELOG.md` 的 `[Unreleased]` 小节里,以 `- Changed: **BREAKING** 契约版本 1 → 2` 开头的那一条之后(「- Added: 编号分支命名」之前)插入下面三行(与前后条目之间不空行):

````markdown
- Changed: **BREAKING** `creating-feature` 成为所有工作类型的入口——不再是大需求专用的 opt-in 命令,也不再在主仓检出里 `git checkout -b` 集成分支并推送;它在 worktree_dir 下创建编号命名的 feature worktree(主仓 HEAD 留在 trunk,两个需求可并行),按模板生成入库的清单文档 `speccode/features/<编号>-<标题>/feature.md`(概要 / 约定 / 子变更状态表 / 留给 proposing 的细节 / 变更记录),按探索结论里列出的子变更把状态表预填为 `planned` 行,并登记过渡期的父实体 state。升级路径:普通需求也先 `creating-feature` 再 `creating-worktree`。
- Changed: **BREAKING** `creating-worktree` 改为「给当前 feature 增加子变更」——编号路径在 feature worktree 内运行,从 feature 分支顶端切出 `worktree/<父编号>-<标题>`(单子变更沿用父标题),子分支 state 的 `type` 为 `worktree`、`merge_target` 指向 feature 分支,并把 `in_progress` 行写进清单的子变更状态表;没有父实体时不再从 trunk 直接切出,而是引导 `creating-feature`。改造前创建的旧式集成分支仍按原流程切出 `<type>/<slug>` 子分支(含记忆承接)。
- Changed: **BREAKING** `exploring` 的出口——三种需求形态一律引导 `creating-feature`;探索结论不再写入 `_exploring/<topic>` 记忆,改为整理成清单概要段的素材。升级路径:依赖探索 topic 记忆的流程改用清单文档。
````

再把「- Added: 编号分支命名」那一条结尾的 `创建命令接线到新命名随后续变更落地。` 改为 `创建命令已接线(见上方三条)。`。

- [x] **Step 3: 运行确认通过**

Run: `node --test ./tests/*.test.mjs 2>&1 | tail -9`
Expected: `fail 0`,`tests` 合计 309(302 + `tests/cli.test.mjs` 新增 7:模板守卫 1、creating-feature 守卫 1、creating-worktree 守卫 1、exploring 守卫 1、端到端演练 3)

- [x] **Step 4: 提交**

```bash
git commit -m "docs: describe the feature-worktree entry flow in AGENTS.md and CHANGELOG" -- AGENTS.md CHANGELOG.md
```

- [x] **Step 5: 提交树复核**

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only c039a6e..HEAD -- lib bin`
Expected: **无输出**(引擎零改动;`c039a6e` 是本子变更 worktree 的基点)

Run: `GIT_OPTIONAL_LOCKS=0 git diff --name-only c039a6e..HEAD -- skills`
Expected: 恰好 4 个文件:`skills/creating-feature/SKILL.md`、`skills/creating-feature/feature-template.md`、`skills/creating-worktree/SKILL.md`、`skills/exploring/SKILL.md`

Run: `node bin/speccode.mjs contract-version --cwd .`
Expected: 输出含 `"contractVersion":2`

把 Step 3–5 的实际输出写入任务完成注记;任一项不符预期即停下报告,不自行扩大改动范围。

## 终审修复波(计划完成之后)

终审(`c039a6e..c47ea60`)结论为 With fixes:套件绿、引擎零改动、清单生命周期端到端自洽,但有六条 Important 与十五条 Minor。本节记录计划之外落地的改动;全量用例数最终为 **311**(`tests/cli.test.mjs` 从 85 增到 94:任务阶段 7 个,修复波再加锚定守卫 1 个与 creating-worktree 自己那处的相对路径演练 1 个)。

- **I-1 标题规则补全**:`creating-worktree` 编号路径的标题判定改为按 `planned` **行**计数——「恰有一个 `planned` 行(不论是否还有已开工的行)」直接取该行,不再写成会被读成「表只有一行」的措辞;理由句改为对所有情形成立的说法。
- **I-2 读表路径前置、缺文件报错**:取 `<feature worktree 根>` 与定位清单文件提前为编号路径第 2 步,清单文件不存在时报错退出,MUST NOT 当作空表——此前从子目录运行会把读不到的表当空表,多子变更的 feature 因此静默得到一个父标题的子变更。
- **I-3 规格对齐**:`session-memory` delta 旧式路径的「MUST 经 list-memory 列 topic」改为「MUST 向用户询问」,与 `git-workflow-lifecycle` delta 及 skill 正文一致;design D7 同步。
- **I-4 子变更 worktree 内报错**:`creating-worktree` 的「判定路径」新增 `kind` 为 `sub` 的一步:报错退出、不走旧式路径、不建分支——此前会落到旧式路径,在本仓恰好有一个旧式父实体时会提议从它切分支。`git-workflow-lifecycle` delta 的判定顺序补第 ② 步与 scenario。
- **I-5 锚定守卫**:新增用例「creation commands anchor every git call that takes a path」,按处计数钉住 `git -C <主仓根> worktree add`,逐行钉住回写的 add / commit、翻转指令、`show-toplevel` 推导、`merge_target`、编辑路径、父实体载荷、预填规则与标题规则;相对路径演练改用会断言退出码的 `sh`,并新增一条从 feature worktree 子目录演练 creating-worktree 自己那处的用例。控制器在副本里对修订后的树重放了终审的 31 个变异体,全部被杀死。
- **I-6 AGENTS.md**:第 73 行「开发分支直接以 `<type>/<slug>` 命名」改为「按下方命名规则编号命名(过渡期旧式仍被接受)」;第 69 行对账入口补「creating-feature 除外」。
- **Minor**:M-1 悬空的「三分支契约」内联为三种结果;M-2 回写按「子变更」列定位,说明列与依赖列的规则写明;M-3 三处回写提交带路径限定;M-4 旧式回写先核对主仓检出在父实体分支上;M-5 exploring 的标题字符集补「首尾为字母或数字」;M-6 多个独立需求逐 feature 拆分素材;M-7 `proseOf` 注释如实;M-8 两个守卫改查 `proseOf(md)`、状态词针对「状态取值:」行断言;M-9 演练从 state 文件读回、注释如实;M-10 design D5/D7/D8 与计划 Task 2 Step 1(b) 对齐修订后的计划;M-11 补「未预填的子变更开工时追加」scenario;M-12 「主仓 HEAD 留在 trunk」改为「不再占用主仓检出的 HEAD」,解释 `landing`,CHANGELOG「见上方三条」改为两条;M-13 creating-feature 补失败指引;M-15 exploring「流入建分支」改为「流入建 feature」。M-14(本仓自用的 support/speccode-workflow skill 仍教旧入口)不在本子变更范围,记给 lite-engine-docs。
- **裁定延后**:AGENTS.md 第 79 行仍描述未改造的 finishing 命令(由 landing 行跟踪);README / DESIGN 留给 lite-engine-docs。
