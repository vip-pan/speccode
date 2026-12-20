# 共享提测 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 普通开发零额外步骤，主动联合测试仍可用，配置 test_branch 的团队复用现有远端与 CI。

**Architecture:** 通用技能按配置是否包含键分流，沿用已有配置引擎、Git 原生命令与测试来源。远端目标与本地检出分别核验，只有共享路径使用新的远端基准和推送规则。测试从技能正文提取固定 Git 参数，在两个独立克隆与本地裸远端验证。

**Tech Stack:** Node ≥ 24、ESM、node:test、Git、Markdown。

## Global Constraints

- 不配置 CI，不提供共享分支集中重建，不改 Codex 专用生命周期，不增加配置项或命令参数。
- 禁止共享强推与删除。普通 push 无法封闭远端在最后一刻删除后被重建的竞态，部署方需在服务端限制创建和删除。不得用强推代替并发控制。
- 不引入跟踪数据库。清理和模式切换只处理受管本地资源，绝不按名称接管已有团队检出。归档只改变引导，不自动推送。
- 测试仅用临时仓库和本地路径，所有测试 Git 进程传 GIT_ENV。禁用第三方依赖。全量测试用 `node --test ./tests/*.test.mjs`。
- 命令层只描述交互、结果判断和纯 Git 动作。保持 lite 锚点原文、配置原子写入和 hook 兼容。主仓与 feature 清单不在此检出修改。
- 每个任务先确认失败原因，再改实现并验证。评审范围以调用方记录的实际 BASE 和 HEAD 为准。

---

## 文件职责

- `skills/init/SKILL.md`、`skills/archiving/SKILL.md`、`skills/reset/SKILL.md` 负责配置、引导与清理边界。
- `skills/testing/SKILL.md` 负责共享路径的准备、合入、验证与推送。旧临时路径保留原有入口。
- `tests/shared-test-flow.test.mjs` 按任务顺序追加用例。沿用 `tests/cli.test.mjs` 的命令契约和真实仓库演练方式。不得删除原临时流程的守卫。
- 三份规格增量在 `speccode/changes/shared-test-flow/propose/specs/`。主规格由评审后的 syncing 更新。

### Task 1: 配置和归档路由

**Files:**
- Modify: `skills/init/SKILL.md`
- Modify: `skills/archiving/SKILL.md`
- Create: `tests/shared-test-flow.test.mjs`
- Test: `tests/shared-test-flow.test.mjs`

**Interfaces:**
- Consumes: 已有 config v3 可选 test_branch、default-branch、write-config。
- Produces: skill(name: string): string 读取仓库技能，init 定义共享目标校验步骤。

- [x] **Step 1: 创建失败用例**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skill = name => readFileSync(new URL('../skills/' + name + '/SKILL.md', import.meta.url), 'utf8');

test('routing: optional target and manual handoff', () => {
  const init = skill('init');
  assert.match(init, /test_branch.*首次留空.*省略/);
  assert.match(init, /test_branch.*移除.*确认/);
  assert.ok(init.includes('git check-ref-format "refs/heads/$target"'));
  assert.ok(init.includes('git ls-remote --exit-code --heads origin "refs/heads/$target"'));
  assert.match(init, /默认主干.*停止/);
  const handoff = skill('archiving').split('## 下一步引导')[1];
  assert.match(handoff, /缺省.*finishing-worktree/);
  assert.match(handoff, /test_branch.*优先引导.*speccode:testing.*不得自动/);
});
```

- [x] **Step 2: 确认红灯**

运行 `node --test --test-name-pattern=routing tests/shared-test-flow.test.mjs`，预期因缺少配置引导失败，不能把导入错误当作红灯。

- [x] **Step 3: 落实技能规则**

在 init 的「全新流程」询问 worktree_dir 后加入下段，将 test_branch 纳入第 4 步组装、二次 diff 及 lite 手写范围。复用已合入的 saveConfig，不能因探测失败写入错误值。

```markdown
**共享目标校验**：询问 test_branch，首次留空则省略该键。二次 init 保留现值为默认，test_branch 的修改或移除必须逐字段确认。显式空串、非字符串、含空白、以 -、origin/ 或 refs/ 开头、HEAD 和 @ 都停止。完整引擎和 lite 同样执行以下 Git 检查，参数分别传递，禁止拼接执行用户输入。
以 target 表示短名。与 default-branch 解析的默认主干相同则停止。运行 git check-ref-format "refs/heads/$target" 和 git ls-remote --exit-code --heads origin "refs/heads/$target"。要求成功且第二列恰为 refs/heads/$target；失败、不唯一或不可达均停止，保留旧配置。对照 git ls-remote --symref origin HEAD 的远端默认引用，亦禁止指向该主干。
```

替换 archiving 的「下一步引导」正文。

```markdown
test_branch 缺省时直接引导 /speccode:finishing-worktree；需要临时联测时可先主动调用 /speccode:testing。
已配置 test_branch 时优先引导 /speccode:testing，不得自动执行或推送。配置损坏时提示修正，不退回临时模式。
```

- [x] **Step 4: 验证通过**

运行 `node --test tests/shared-test-flow.test.mjs`，预期 1 项通过。再运行 `node --test ./tests/*.test.mjs`，预期全部通过。若原守卫限定旧路径，保留其临时场景断言，增加共享分流断言。

- [x] **Step 5: 提交本任务**

```sh
git add -- skills/init/SKILL.md skills/archiving/SKILL.md tests/shared-test-flow.test.mjs
git diff --cached --check && git commit -m "feat: route optional shared test targets at init and archiving"
```

### Task 2: 共享基准、复用和冲突处理

**Files:**
- Modify: `skills/testing/SKILL.md`
- Modify: `tests/shared-test-flow.test.mjs`
- Test: `tests/shared-test-flow.test.mjs`

**Interfaces:**
- Consumes: skill(name: string): string 和 init 的共享目标校验。
- Produces: fixture(t) 返回 { a, b, remote, wt }，git(cwd, ...args) 返回去尾空白的 stdout，action(cwd, key, values) 执行技能中的固定命令。

- [x] **Step 1: 追加失败用例**

```js
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { GIT_ENV, makeRepo, commitFile } from './helpers/tmprepo.mjs';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: GIT_ENV, encoding: 'utf8', stdio: 'pipe' }).trim();

function fixture(t) {
  const seed = makeRepo();
  const root = mkdtempSync(join(tmpdir(), 'sc-shared-'));
  t.after(() => { for (const dir of [root, seed]) rmSync(dir, { recursive: true, force: true }); });
  const [remote, a, b, wt] = ['origin.git', 'a', 'b', 'test'].map(n => join(root, n));
  git(seed, 'branch', 'staging');
  git(root, 'clone', '--bare', seed, remote);
  for (const repo of [a, b]) {
    git(root, 'clone', remote, repo);
    git(repo, 'config', 'user.name', 'Tester');
    git(repo, 'config', 'user.email', 'test@local');
  }
  git(b, 'switch', 'staging');
  return { a, b, remote, wt };
}

function action(cwd, key, values) {
  const line = skill('testing').split('\n').find(s => s.startsWith(key + ' | git '));
  assert.ok(line, key);
  const args = line.split(' | git ')[1].split(' ').map(arg =>
    arg.replace(/\{(\w+)\}/g, (_, k) => { assert.ok(values[k]); return values[k]; }));
  return git(cwd, ...args);
}

test('baseline: fresh shared base, no fallback, conflict abort', t => {
  const { a, b, wt } = fixture(t);
  commitFile(b, 'item', 'team', 'team');
  git(b, 'push', 'origin', 'staging');
  assert.throws(() => action(a, 'fetch-target', { target: 'missing' }));
  action(a, 'fetch-target', { target: 'staging' });
  const base = git(a, 'rev-parse', 'FETCH_HEAD');
  assert.equal(base, git(b, 'rev-parse', 'HEAD'));
  action(a, 'create-local', { wt, local: 'test/master', base });
  commitFile(a, 'item', 'mine', 'mine');
  assert.throws(() => action(wt, 'merge-source', { sha: git(a, 'rev-parse', 'HEAD') }));
  git(wt, 'merge', '--abort');
  assert.equal(git(wt, 'rev-parse', 'HEAD'), base);
  assert.match(skill('testing'), /独有提交.*停止/);
});
```

- [x] **Step 2: 确认红灯**

运行 `node --test --test-name-pattern=baseline tests/shared-test-flow.test.mjs`，预期因缺少 fetch-target失败，不能把导入错误当作红灯。

- [x] **Step 3: 落实技能规则**

在 testing「前置」读配置后先分流，以下段落置于原菜单之前。旧菜单、创建、重建及重建建议限缺省模式。保留合入对象、清单回写和测试来源段的公共步骤。命令每行保留一个固定标签，花括号仅表示独立参数中的值。

```text
## 共享提测
键存在即走此路径，先执行 init「共享目标校验」。失败停止。仅提供「合入并测试」和「只重跑测试」，不得进入临时重建。目标短名为 target，本地 local 沿用 test/<default-branch>，wt 为约定绝对路径。展示目标、路径及基准。
fetch-target | git fetch --no-tags origin refs/heads/{target}
create-local | git worktree add -b {local} {wt} {base}
merge-source | git merge --no-ff --no-edit {sha}
在主仓成功 fetch 后立即取 git rev-parse --verify FETCH_HEAD^{commit} 为 base，与精确远端 SHA 核对。失败不得读旧 FETCH_HEAD。创建只在本地路径与分支均空闲时运行。只重跑要求已有受管检出，显示旧 SHA，不能把过期基准直接推送。
复用先核对 worktree list 的实际路径、分支、干净状态和未完成操作。手工检出、来源不明或无法解释的独有提交均停止。已知安全且本地 HEAD 是 base 祖先时只做 git merge --ff-only <base>。旧检出无法安全复用时保留并报告，不要混入先前临时内容。
按合入对象记录父分支和选中子分支的精确 SHA，在 wt 先合父再逐个合子。沿用原 pull.twohead=octopus 的 ort 例外。退出非零先判冲突，有冲突才 merge --abort，停止并报告，禁止建议重建共享远端。全部成功后沿用 onTestMerged、testing 状态回写、测试来源与 onTested。
```

- [x] **Step 4: 验证通过**

运行 `node --test tests/shared-test-flow.test.mjs`，预期 2 项通过。再运行 `node --test ./tests/*.test.mjs`，预期全部通过。若原守卫限定旧路径，保留其临时场景断言，增加共享分流断言。

- [x] **Step 5: 提交本任务**

```sh
git add -- skills/testing/SKILL.md tests/shared-test-flow.test.mjs
git diff --cached --check && git commit -m "feat: prepare shared test worktrees from verified remote heads"
```

### Task 3: 精确推送和并发复验

**Files:**
- Modify: `skills/testing/SKILL.md`
- Modify: `tests/shared-test-flow.test.mjs`
- Test: `tests/shared-test-flow.test.mjs`

**Interfaces:**
- Consumes: fixture(t)、git(cwd, ...args)、action(cwd, key, values)，以及共享基准和源提交 SHA。
- Produces: 共享推送命令 publish-verified 和一次重验规则。

- [x] **Step 1: 追加失败用例**

```js
test('concurrency: push only verified tip, preserve teammate commits', t => {
  const { a, b, remote, wt } = fixture(t);
  const target = 'staging';
  const base = git(a, 'rev-parse', 'origin/staging');
  action(a, 'create-local', { wt, local: 'test/master', base });
  commitFile(a, 'mine', 'mine', 'mine');
  const sha = git(a, 'rev-parse', 'HEAD');
  action(wt, 'merge-source', { sha });
  const first = git(wt, 'rev-parse', 'HEAD');
  commitFile(b, 'theirs', 'theirs', 'team');
  git(b, 'push', 'origin', target);
  const next = git(b, 'rev-parse', 'HEAD');
  assert.throws(() => action(a, 'publish-verified', { verified: first, target }));
  assert.equal(git(remote, 'rev-parse', target), next);
  action(a, 'fetch-target', { target });
  assert.equal(git(a, 'rev-parse', 'FETCH_HEAD'), next);
  action(wt, 'retry-base', { next });
  action(wt, 'merge-source', { sha });
  const verified = git(wt, 'rev-parse', 'HEAD');
  for (const parent of [sha, next]) git(wt, 'merge-base', '--is-ancestor', parent, verified);
  assert.equal(git(wt, 'show', verified + ':mine'), 'mine');
  assert.equal(git(wt, 'show', verified + ':theirs'), 'theirs');
  action(a, 'publish-verified', { verified, target });
  assert.equal(git(remote, 'rev-parse', target), verified);
  assert.equal(git(remote, 'rev-parse', 'master'), base);
  assert.match(skill('testing'), /最多自动重试一次/);
});
```

- [x] **Step 2: 确认红灯**

运行 `node --test --test-name-pattern=concurrency tests/shared-test-flow.test.mjs`，预期因缺少 publish-verified失败，不能把导入错误当作红灯。

- [x] **Step 3: 落实技能规则**

在共享段内新增以下文本。原推送后 CI 分支仅供临时模式，禁止共享模式跌入旧的非快进重推路径。

```text
retry-base | git reset --keep {next}
publish-verified | git push --no-follow-tags origin {verified}:refs/heads/{target}
合入后记测试检出的精确 HEAD 为 verified。所选本地测试失败即停止。仅在选择推送并确认目标后推送；推送前复核配置、检出归属、干净状态、HEAD、目标完整 ref、远端基准及来源 SHA。清单回写仅允许本轮已核对的清单提交，其他源码变化必须重新确认。用 git merge-base --is-ancestor 逐个验证基准及来源是 verified 的祖先。禁止强推或删除。显示本地分支、远端目标、实际 SHA 和 CI 查看入口，保留现有 hook 字段。推送成功不代表验收通过。
推送前发现远端变化，或普通推送因非快进被拒，重新获取并核对目标。只有远端从原基准正常前进且来源未变才可最多自动重试一次。先确认 wt 干净且 HEAD 仍等于本轮 verified，新增历史仅为本轮生成的合并，独有提交归属有疑问时停止。仅在本地受管 wt 执行 retry-base，next 为新基准，禁止重置团队分支。按原顺序重合相同来源，重新运行选中测试、复核并确认新 SHA 后才可再次普通推送。再次失败、远端删除或改写、权限或网络错误均停止。CI 或人工验收必须匹配报告的提交或构建。
```

- [x] **Step 4: 验证通过**

运行 `node --test tests/shared-test-flow.test.mjs`，预期 3 项通过。再运行 `node --test ./tests/*.test.mjs`，预期全部通过。若原守卫限定旧路径，保留其临时场景断言，增加共享分流断言。

- [x] **Step 5: 提交本任务**

```sh
git add -- skills/testing/SKILL.md tests/shared-test-flow.test.mjs
git diff --cached --check && git commit -m "feat: publish verified shared tips with bounded revalidation"
```

### Task 4: 清理保护与回归

**Files:**
- Modify: `skills/reset/SKILL.md`
- Modify: `skills/testing/SKILL.md`
- Modify: `tests/shared-test-flow.test.mjs`
- Test: `tests/shared-test-flow.test.mjs`

**Interfaces:**
- Consumes: 共享分流、配置修改前的 test_branch 和当前受管测试 worktree。
- Produces: --clean 和 reset 的本地清理约束，临时流程回归检查。

- [x] **Step 1: 追加失败用例**

```js
test('cleanup: protect shared targets even with a local-looking name', t => {
  for (const name of ['testing', 'reset']) {
    assert.match(skill(name), /共享清理保护.*禁止删除远端/);
    assert.match(skill(name), /手工检出.*保留/);
  }
  const { a, remote, wt } = fixture(t);
  const base = git(a, 'rev-parse', 'HEAD');
  git(remote, 'branch', 'test/master', base);
  action(a, 'create-local', { wt, local: 'test/master', base });
  git(a, 'worktree', 'remove', wt);
  git(a, 'branch', '-d', 'test/master');
  assert.equal(git(remote, 'rev-parse', 'test/master'), base);
  assert.ok(skill('testing').includes('重建后合入并测试'));
});
```

- [x] **Step 2: 确认红灯**

运行 `node --test --test-name-pattern=cleanup tests/shared-test-flow.test.mjs`，预期因缺少共享清理保护失败，不能把导入错误当作红灯。

- [x] **Step 3: 落实技能规则**

在 reset 逐字段列表增加 test_branch，保存清除前的配置供本轮判定。将下段分别插入 reset 的 worktree 清理前、testing 的 --clean 入口前，使它优先于原有强制清理规则。共享目标不可用时仍保护现场。

```markdown
**共享清理保护**：在清除 test_branch 之前检查原值。禁止删除远端、按名称认领本地分支或移除手工检出；归属不明、脏文件、未推送的独有提交一律保留并报告。共享测试检出只允许在核实路径、分支和安全可移除状态后从主仓执行 git worktree remove <测试 worktree>。已核实本地测试分支且可安全删除时用 git branch -d <本地测试分支>，拒绝就保留。之后退出该测试资源的清理路径，不能进入强制删除或远端删除询问。即使共享目标叫 test/main 也一样。
```

核对临时模式旧推送与远端清理在操作前明确核实远端归属。移除配置不能作为远端归属证明。检查旧场景的重建、合并策略、清单与 hook 守卫仍实际覆盖临时路径。

- [x] **Step 4: 验证通过**

运行 `node --test tests/shared-test-flow.test.mjs`，预期 4 项通过。再运行 `node --test ./tests/*.test.mjs`，预期全部通过。若原守卫限定旧路径，保留其临时场景断言，增加共享分流断言。

- [x] **Step 5: 提交本任务**

```sh
git add -- skills/reset/SKILL.md skills/testing/SKILL.md tests/shared-test-flow.test.mjs
git diff --cached --check && git commit -m "feat: protect shared remote and unmanaged test checkouts during cleanup"
```
