# 多仓协同二期 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让外部事件、只读进度和提案契约通过同一 Feature-ID 关联各仓，而不接管其他仓库。

**Architecture:** 引擎在组装载荷时统一提取标识，Codex 从已验证的所有权条目补足自定义前缀。status 只汇总显式输入，proposing 只写本仓；两者不共享持久化状态。

**Tech Stack:** Node.js ≥ 24、纯 ESM、node:test、Git、Markdown。

## Global Constraints
- 零第三方依赖；保持 CONTRACT_VERSION = 4，不增加 verb、MCP tool、事件或 marker 字段；hook 保持 warn-only。
- 不引入任何全局跨仓注册表，也不在 `.speccode/config.json` 持久化兄弟仓库路径。
- 不实现跨仓自动锁、跨仓自动串行合 PR 或跨仓自动化联调编排。
- 不强制各仓库使用相同分支 `<title>`。不修改 `speccode/archive/<YYYY-MM-DD>-<id>-<title>-feature/` 归档目录布局。
- 共享标识严格为 8 位小写十六进制。只在本子变更工作树开发；测试的 Git 子进程传 GIT_ENV。保持 lite 锚点、清单身份和原单仓门禁。
- 四份 propose/specs 增量在实现评审后由 syncing 合入主规格，非本计划直接改写；主规格同步后再 archiving。

---

### Task 1: 统一 hook 载荷中的 feature_id

**Files:**
- Modify: `lib/slug.mjs`
- Modify: `lib/hooks.mjs`
- Test: `tests/slug.test.mjs`
- Test: `tests/hooks.test.mjs`
- Test: `tests/cli.test.mjs`

**Interfaces:**
- Consumes: `parseBranchName(branch)` 的 kind/id/parentId，`validateBranchId(id): boolean`。
- Produces: `extractFeatureId(branch): string | undefined`；`buildHookPayload(event, fields, ctx)` 增加可选字符串 feature_id。

- [x] **Step 1: 写失败测试**

在 slug 测试追加：
```js
import { extractFeatureId } from '../lib/slug.mjs';
test('feature id across hosts', () => {
  for (const b of ['feature/abcdef12-api', 'worktree/abcdef12-db', 'codex/abcdef12-order-api-feature', 'abcdef12-ui-chore', 'team/codex/abcdef12-db-dev']) assert.equal(extractFeatureId(b), 'abcdef12');
  for (const b of [null, 42, 'test/main', 'feature/x', 'my-abcdef12-app-dev', 'codex/ABCDEF12-db-dev', 'codex/abcdef12-x-other']) assert.equal(extractFeatureId(b), undefined);
});
```
在 hooks 测试追加：
```js
test('feature_id precedence and omission', () => {
  const build = fields => buildHookPayload('onProposed', fields, {repoRoot:'/r', cwd:'/r'});
  const pair = {feature_branch:'feature/abcdef12-api', worktree_branch:'codex/11111111-ui-dev'};
  assert.equal(build({...pair, feature_id:'00000000'}).feature_id, '00000000');
  assert.equal(build({...pair, feature_id:'BAD'}).feature_id, 'abcdef12');
  assert.equal(build({...pair, feature_branch:'feature/x'}).feature_id, '11111111');
  for (const f of [{}, {feature_id:null}, {feature_id:12345678}, {feature_branch:'feature/x'}]) assert.ok(!Object.hasOwn(build(f), 'feature_id'));
});
```
在 CLI 的 `run-hook executes configured hook with envelope payload` 清理前追加第二次调用，保留原旧式断言：
```js
assert.ok(!Object.hasOwn(line, 'feature_id'));
const again = spawnSync('node', [BIN, 'run-hook', '--cwd', repo, '--event', 'onSynced'], {cwd:repo, input:JSON.stringify({command:'syncing', worktree_branch:'worktree/abcdef12-db'}), encoding:'utf8'});
assert.equal(again.status, 0);
assert.equal(JSON.parse(readFileSync(log, 'utf8').trim().split('\n').at(-1)).feature_id, 'abcdef12');
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/{slug,hooks,cli}.test.mjs`
Expected: FAIL — 缺少导出，载荷没有派生标识。

- [x] **Step 3: 在 slug 模块导出纯函数**

```js
export function extractFeatureId(branch) {
  if (typeof branch !== 'string') return undefined;
  const parsed = parseBranchName(branch);
  if (parsed.kind === 'feature') return parsed.id;
  if (parsed.kind === 'sub') return parsed.parentId;
  return /(?:^|\/)([0-9a-f]{8})-[a-z0-9]+(?:-[a-z0-9]+)*-(?:feature|bugfix|refactor|chore|dev)$/.exec(branch)?.[1];
}
```

- [x] **Step 4: 在 hooks 模块替换原 fields 展开**

将 import 放在模块顶层；函数内先解构再返回，保留原 event、timestamp、repo_root、cwd 四行在最后。
```js
import { extractFeatureId, validateBranchId } from './slug.mjs';
const { feature_id, ...rest } = fields ?? {};
const id = validateBranchId(feature_id) ? feature_id
  : extractFeatureId(rest.feature_branch) ?? extractFeatureId(rest.worktree_branch);
```
将 `...fields,` 替换为 `...rest, ...(id ? { feature_id: id } : {}),`。不改标准 skill 调用。

- [x] **Step 5: 运行确认通过**

Run: `node --test tests/{slug,hooks,cli}.test.mjs`
Expected: PASS（包括原有回归用例）。

- [x] **Step 6: 提交**

```bash
git add -- lib/slug.mjs lib/hooks.mjs tests/slug.test.mjs tests/hooks.test.mjs tests/cli.test.mjs
git commit -m "feat(hooks): expose feature id when available"
```

### Task 2: Codex 受管标识与跨仓报告

**Files:**
- Modify: `.codex-plugin/lifecycle.mjs`
- Modify: `.codex-plugin/skill-overlays.mjs`
- Modify: `references/host-mapping/codex.md`
- Test: `tests/codex-lifecycle.test.mjs`
- Test: `tests/codex-staging.test.mjs`

**Interfaces:**
- Consumes: `inspect(repo)` 的 owned feature、`FEATURE_TYPES`、create-feature 返回的 branchId；Task 1 的显式 feature_id。
- Produces: `featureBranchId(entry): string | null`，`inspect().features[].branchId`，不向 worktrees 写入字段。

- [x] **Step 1: 写失败测试**

在 lifecycle 测试追加：
```js
test('inspect recovers id without splitting prefix or slug', t => {
  const main = repo(t);
  const {call, addFeature} = fixture(t, 'my-');
  const created = addFeature(main, 'deadbeef-order-api');
  const snapshot = call(main, 'inspect');
  assert.equal(snapshot.features[0].branchId, created.branchId);
  assert.ok(!Object.hasOwn(snapshot.worktrees.find(w => w.branch === created.worktree.branch), 'branchId'));
});
```
在 staging 的 `skillText` 定义后插入：
```js
for (const term of ['--repos', '--id', 'branchId', '逐仓', '只读']) assert.ok(skillText('status').includes(term), term);
for (const name of ['creating-feature','creating-worktree']) assert.match(skillText(name), /feature_id/);
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/codex-{lifecycle,staging}.test.mjs`
Expected: FAIL — inspect 标识为 undefined，生成的 status 缺少 --repos。

- [x] **Step 3: 在 inspect 之前添加精确尾部提取**

```js
function featureBranchId(entry) {
  for (const type of [...FEATURE_TYPES, 'dev']) {
    const suffix = `-${entry.slug}-${type}`;
    if (!entry.branch.endsWith(suffix)) continue;
    const id = entry.branch.slice(0, -suffix.length).slice(-8);
    return /^[0-9a-f]{8}$/.test(id) ? id : null;
  }
  return null;
}
```
在 `inspect` 的 map 内创建 `const item = { ...entry, branchId: featureBranchId(entry) };`，try/catch 的返回值均展开 `...item`，保留原 readFeature 调用及 error。不得改变 marker、非受管检出或命名。

- [x] **Step 4: 在 status(text) 的只读报告内插入以下提示**

放在 `+ inspect +` 之后、当前 owned child 分流前，保持 section 的前置/护栏边界。
> --repos 或 --id（含自然语言等价输入）优先走跨仓模式。仅 --id 时过滤当前仓并提示可加 --repos；仅 --repos 时默认取当前受管 feature 或子变更的父标识并注明来源，否则按各仓在飞标识并集分组。显式 --id 必须是 8 位小写十六进制，非法则停止，不扩大范围。只读显式路径，不读写全局注册表，不持久化路径，不扫描其他目录，不要求同标题。
> 逐仓在该路径运行只读 node "$LIFECYCLE" inspect，按 features[].branchId 精确匹配，child 用 parentBranch 找父；null 不猜。路径异常、非受管、features[].error 分别标注并继续。只统计有 manifestPath 的 live 项；无 live 时按默认分支已提交的归档清单核实交付，不能仅凭 archivePath 或标题认定已合并。Codex 归档 slug 不保证含标识，无可靠映射时标无法核验。按标识分组，逐仓报告仓库、Feature 分支、done/总数、待确认与跨仓来源、跨仓依赖、测试分支和下一步。底部合计在飞行的 done/总数、待确认数，列出全部 done/cancelled、done 均有精确 trailer 且无待确认的可收尾仓库，以及关联仓库中的上线顺序；异常、无匹配和已归档行不计入分母。

- [x] **Step 5: 补齐自定义前缀的显式事件字段与宿主说明**

在 onFeatureCreated 载荷说明加入「feature_id 取 create-feature 返回的 branchId」，onWorktreeCreated 加入「feature_id 取 inspect 匹配父项的 branchId」。公共 hook 提示补「已取得本次目标的 branchId 则以 feature_id 透传，null 则省略」。在宿主映射文档的 inspect 说明加入「--repos 逐仓只读 inspect，--id 按 features[].branchId 过滤；旧布局 null 不推断，marker 不变」。

- [x] **Step 6: 运行确认通过**

Run: `node --test tests/codex-{lifecycle,staging}.test.mjs`
Expected: PASS（包括原有回归用例）。

- [x] **Step 7: 提交**

```bash
git add -- .codex-plugin/lifecycle.mjs .codex-plugin/skill-overlays.mjs references/host-mapping/codex.md tests/codex-lifecycle.test.mjs tests/codex-staging.test.mjs
git commit -m "feat(codex): report managed ids across explicit repositories"
```

### Task 3: 标准 status 聚合与 proposing 分工

**Files:**
- Modify: `skills/status/SKILL.md`
- Modify: `skills/proposing/SKILL.md`
- Create: `tests/skills-multi-repo.test.mjs`

**Interfaces:**
- Consumes: 现有前置 3–5 的清单解析、候选排除与 trailer；父清单概要的关联仓库。
- Produces: 两个 skill 的可选分流；不增加可执行命令。

- [x] **Step 1: 写失败测试**

创建独立测试文件，分别验证提示契约和实际 Git 证据（后者不模拟模型生成的报告）：
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { makeRepo, commitFile, GIT_ENV } from './helpers/tmprepo.mjs';
const skill = name => readFileSync(new URL(`../skills/${name}/SKILL.md`, import.meta.url), 'utf8');
test('cross-repo scope and contract ownership', () => {
  for (const token of ['--repos','--id','已归档 / 已交付','全局注册表','上线顺序','异常']) assert.ok(skill('status').includes(token), token);
  for (const token of ['关联仓库','契约源','兄弟仓','Feature-ID','<repo>:<sub-slug>','外部仓库','待确认']) assert.ok(skill('proposing').includes(token), token);
});
test('read active and delivered evidence across different titles', t => {
  const a = makeRepo(), b = makeRepo();
  t.after(() => { for (const repo of [a,b]) rmSync(repo, {recursive:true, force:true}); });
  const git = (repo, ...args) => execFileSync('git', ['-C',repo,...args], {env:GIT_ENV,encoding:'utf8'}).trim();
  const f = 'feature/abcdef12-api', path = 'speccode/features/abcdef12-api/feature.md';
  git(a, 'switch', '-q', '-c', f);
  commitFile(a, path, '| abcdef12-db | worktree/abcdef12-db | sdk:types | done | db |', 'land\n\nSpeccode-Sub: worktree/abcdef12-db');
  const archived = 'speccode/archive/2026-12-15-abcdef12-ui-feature/feature.md';
  commitFile(b, archived, '# UI', 'deliver');
  assert.match(git(a,'show',f+':'+path), /sdk:types/);
  assert.ok(git(a,'log',f,'--grep=^Speccode-Sub: worktree/abcdef12-db$','--format=%h'));
  assert.equal(git(b,'ls-tree','-r','--name-only','master','--','speccode/archive/'),archived);
  assert.throws(() => git(b+'/missing','rev-parse','--git-dir'));
  for (const repo of [a,b]) assert.equal(git(repo,'status','--porcelain'), '');
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/skills-multi-repo.test.mjs tests/cli.test.mjs tests/codex-staging.test.mjs`
Expected: FAIL — 正文缺少 --repos；真实 Git 证据测试应已通过。

- [x] **Step 3: 在 status 前置第 0 步后加入独立分流**

> 显式 --repos 或 --id（含自然语言等价输入）进入跨仓只读汇总，完成即返回；无参数保留原流程。仅 --id 时过滤当前仓并提示可加 --repos；仅 --repos 时默认取当前受管 feature 或子变更的父标识并注明来源，否则按各仓在飞标识并集分组。显式 --id 必须是 8 位小写十六进制，非法则停止，不扩大范围。只读显式路径，不读写全局注册表，不持久化路径，不扫描其他目录，不要求同标题。
> lite 同效。逐仓使用 git -C "<repo>"，路径不可访问、非仓库、未初始化或清单损坏标异常行并继续。逐仓解析主仓根、配置、默认分支，复用前置 3–5，先排除清单列收录的子变更，再按父标识匹配；不得仅凭分支名认领。无在飞匹配时用 git -C "<repo>" ls-tree -r --name-only <default-branch> -- speccode/archive/，仅匹配 speccode/archive/*-<id>-*-feature/feature.md 标「已归档 / 已交付」，查无则记无匹配，默认分支不可读标无法核验。不 fetch、不切分支、不写清单。按标识分组，逐仓报告仓库、Feature 分支、done/总数、待确认与跨仓来源、跨仓依赖、测试分支和下一步。底部合计在飞行的 done/总数、待确认数，列出全部 done/cancelled、done 均有精确 trailer 且无待确认的可收尾仓库，以及关联仓库中的上线顺序；异常、无匹配和已归档行不计入分母。

- [x] **Step 4: 在 proposing 需求澄清与文档生成两节各插入一段**

> 从本仓已提交的父清单读取「概要 → 关联仓库」（按子分支列定位父项，Codex 用 context 的 feature），忽略模板说明、空值和「无」。仅有实际关联或会话明确为多仓时确认共享 Feature-ID 及角色：主仓（契约源）或兄弟仓（消费/协同仓）；单仓跳过。不得跨目录读写外部仓库。
> 多仓时 proposal.md 的 Impact 标 Feature-ID；主仓列受影响兄弟仓，在 design.md 写全接口契约、Schema、兼容性边界与上线顺序。兄弟仓在 Impact 标主仓契约锚点，design.md 只引用结论并写本仓适配和非空 Decisions，不抄协议；轻档仍可省略设计。tasks.md 前置写 <repo>:<sub-slug>。契约调整时提示用户在受影响兄弟仓 feature.md 的变更记录添加无子标签的 feature 级 `- [ ]` 待确认条目，不代写。保留 tier、路径和归档规则。

- [x] **Step 5: 人工核对三种分流**

以 api 在飞、ui 已交付和无效路径执行 `/speccode:status --repos /path/api /path/ui /path/missing --id abcdef12`（替换为三个显式测试路径）；期望仅 api 计入进度。分别省略 --id 和 --repos 检查默认来源与当前仓提示。用未填写的关联仓库模板演练 proposing，确认不询问角色。

- [x] **Step 6: 运行确认通过**

Run: `node --test tests/skills-multi-repo.test.mjs tests/cli.test.mjs tests/codex-staging.test.mjs`
Expected: PASS（包括原有回归用例）。

- [x] **Step 7: 提交**

```bash
git add -- skills/status/SKILL.md skills/proposing/SKILL.md tests/skills-multi-repo.test.mjs
git commit -m "feat(skills): summarize explicit repos and assign contract ownership"
```

### Task 4: 双语入口、开发约束与全量验证

**Files:**
- Modify: `README.md`
- Modify: `README_CN.md`
- Modify: `docs/DESIGN.md`
- Modify: `docs/DESIGN_CN.md`
- Modify: `AGENTS.md`
- Modify: `CHANGELOG.md`
- Test: `tests/docs-alignment.test.mjs`

**Interfaces:**
- Consumes: 任务 1–3 的 hook、status、proposing 用户接口。
- Produces: 四份门面文档的配对示例、开发约束和 Unreleased 说明。

- [x] **Step 1: 写失败测试**

在 docs-alignment 测试追加：
```js
test('multi-repo entry points in both languages', () => {
  for (const file of ['README.md','README_CN.md','docs/DESIGN.md','docs/DESIGN_CN.md']) {
    const text = read(file);
    for (const term of ['--repos','--id','feature_id','Feature-ID']) assert.ok(text.includes(term), file + ': ' + term);
  }
});
```

- [x] **Step 2: 运行确认失败**

Run: `node --test tests/docs-alignment.test.mjs`
Expected: FAIL — 门面缺少跨仓汇总参数。

- [x] **Step 3: 在四份文档原多仓段落同步插入对应语言示例**

> `/speccode:status --repos ../api ../ui --id abcdef12` 只读汇总指定仓库，不保存路径。proposing 由主仓维护契约，兄弟仓按 Feature-ID 引用并记录本地决策。hook 优先保留合法 feature_id，否则按 feature_branch、worktree_branch 派生，无法确定则省略。
> `/speccode:status --repos ../api ../ui --id abcdef12` reads only the listed repositories without saving paths. In proposing, the contract owner maintains the contract; peers reference it by Feature-ID and document local decisions. Hooks preserve a valid feature_id, otherwise derive it from feature_branch then worktree_branch, omitting it if unknown.

- [x] **Step 4: 更新开发说明与未发布条目**

在 AGENTS 的 status 与 hook 不变量补充上述中文规则及「Codex inspect 只在受管视图派生 branchId，不改 marker」。在 CHANGELOG 的 [Unreleased] 下新增「支持按共享标识只读汇总显式仓库、明确提案契约归属并为 hook 提供可选 feature_id」。不改已发布段、命令表行数和 CLAUDE.md。

- [x] **Step 5: 运行全量回归**

Run: `node --test ./tests/*.test.mjs` 和 `git diff --check`。必须零失败且无空白错误；检查 Codex staging、lite 和双语结构守卫，失败时修正本次改动，不放宽原有断言。

- [x] **Step 6: 运行确认通过**

Run: `node --test tests/docs-alignment.test.mjs`
Expected: PASS（包括原有回归用例）。

- [x] **Step 7: 提交**

```bash
git add -- README.md README_CN.md docs/DESIGN.md docs/DESIGN_CN.md AGENTS.md CHANGELOG.md tests/docs-alignment.test.mjs
git commit -m "docs: explain multi-repo status, contracts and hook ids"
```
