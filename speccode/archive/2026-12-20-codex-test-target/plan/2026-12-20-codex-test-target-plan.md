# Codex 共享提测 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Codex 在保留原生工作树和编号规则时，使用已配置的团队测试目标。

**Architecture:** lifecycle 助手控制共享检出的创建基准、归属与安全边界。生成技能编排合入、验证和精确推送。用临时生成包与本地 Git 远端验证。

**Tech Stack:** Node ≥ 24，纯 ESM，Git，node:test。

## Global Constraints

- 不增加面向用户的参数、模式或服务。不配置 CI，不向真实测试服推送，不重建团队分支，不调整其他宿主的默认路径。
- 所有测试 Git 进程使用 GIT_ENV。无第三方依赖。全量运行 node --test ./tests/*.test.mjs。
- 配置以主仓为准。inspect 只读且离线。保留 Codex 原生前缀、编号、归属校验以及原有临时模式。
- 禁止共享强推、删除和静默降级。仅推送用户确认的已验 SHA。配置变化和无法证明安全的检出均停止。
- 保持现有所有权 marker schema 和外部 CLI 契约。不得修改已安装插件或通用技能。

---

### Task 1: 共享基准和受管检出的生命周期

**Files:**
- Modify: `.codex-plugin/lifecycle.mjs`
- Test: `tests/codex-lifecycle.test.mjs`

**Interfaces:**
- Consumes: repo(t), fixture(t, prefix), git(cwd,...args), loadConfig, identity, stable, clean, protectLocalFiles, defaultBranch, testBase。
- Produces: create-test 返回原有 worktree，新增顶层 testTarget（短名）、testBase（本轮远端 SHA）仅共享时有。rebuild-test 在共享模式拒绝。remove test 核实关联与远端包含关系。inspect 不请求远端。

- [x] **Step 1: 写入真实远端回归测试**

```js
test('shared target: owned base and mode protection', t => {
  const main = repo(t);
  const team = repo(t);
  const {call, reject} = fixture(t, 'team/codex/');
  git(main, 'remote', 'add', 'origin', team);
  git(team, 'switch', '-c', 'staging');
  commitFile(team, 'team.txt', 'team', 'team commit');
  git(team, 'switch', 'main');
  mkdirSync(join(main, '.speccode'), {recursive:true});
  const configure = cfg => writeFileSync(join(main, '.speccode/config.json'), JSON.stringify(cfg));
  configure({test_branch:'staging'});
  const result = call(main, 'create-test');
  const w = result.worktree;
  assert.equal(result.testTarget, 'staging');
  assert.equal(result.testBase, git(team, 'rev-parse', 'staging'));
  assert.equal(w.tip, result.testBase);
  assert.match(w.branch, /^team\/codex\/[a-f0-9]{8}-speccode-test$/);
  reject(main, 'rebuild-test', w.tip);
  configure({});
  reject(main, 'create-test');
  reject(main, 'remove', w.branch, 'test', w.tip);
  assert.equal(tip(w.path), w.tip);
});
```

增加空前缀、主干/空值/非法引用、远端删除或改写、本地独有提交、干净快进、只读 inspect 和已推送清理重建。沿用 fixture 和 git 包装。测试配置可用原子写辅助函数，避免手写生产配置。

- [x] **Step 2: 运行红灯**

`node --test --test-name-pattern='shared target' tests/codex-lifecycle.test.mjs` 应因缺失 testTarget 或错误基准失败。

- [x] **Step 3: 在助手中解析目标**

以下是基准获取主体，使用仓库现有 git/demand，补齐主干和短名检查。fetch 必须交叉核实精确远端 SHA，不能用过期跟踪引用。

```js
function sharedBase(repo, name) {
  const root = repo.repoRoot;
  const ref = heads(name);
  git(root, ['check-ref-format', ref]);
  git(root, ['fetch', '--no-tags', 'origin', ref]);
  const sha = cleanLine(git(root, ['rev-parse', '--verify', 'FETCH_HEAD^{commit}']).stdout);
  const remote = cleanLine(git(root, ['ls-remote', '--exit-code', '--heads', 'origin', ref]).stdout);
  demand(OID.test(sha) && remote === sha + '\t' + ref, 'shared test target changed');
  return sha;
}
```

配置缺失沿用原流程，存在但非对象、值非短名、HEAD、@、选项、origin/、refs/、空白、默认主干均停止。按 init 核对远端符号主干，查询失败停止，成功无符号引用沿用默认主干。

- [x] **Step 4: 创建、复用和保护**

在 test 专属 Git 元数据中绑定原始共享短名和创建基准，保持原 marker 不变。可采用仅对共享检出写入的私有文件，放在 identity(path).admin 下，独占写入，读取时拒绝符号链接、格式错误、名称或基准变化。创建中断时不能把未完成共享检出当临时检出。优先在发布 owner marker 前写绑定。旧临时检出不可被认领为共享。

```js
function requireIncluded(repo, entry, base) {
  clean(entry);
  protectLocalFiles(entry);
  stable(repo, entry);
  demand(git(entry.path, ['merge-base','--is-ancestor',entry.tip,base],
    {allowFail:true}).code === 0, 'unpublished local test history');
}
```

先检查受管 test 实际绑定与配置。正常复用仅允许安全快进到已核实基准，拒绝共享 rebuild。未推送本轮重验由 Task 2 走确证本轮提交的专用本地动作。只重跑使用 inspect 维持 HEAD，不调用创建或重建。清理在删除前重新核对实际目标、归属、expected tip、干净状态和包含关系。非 test 路径不应改变。代码示例中的 stable 使用调用方 repo。

- [x] **Step 5: 验证并提交**

```sh
node --test tests/codex-lifecycle.test.mjs tests/codex-staging.test.mjs
node --test ./tests/*.test.mjs
git add .codex-plugin/lifecycle.mjs tests/codex-lifecycle.test.mjs
git diff --cached --check && git commit -m "feat: verify shared targets for Codex test worktrees"
```

预期全部通过。提交前自审切换模式不会重置、删除或上传未知历史。

### Task 2: 生成包的共享提测、验收和清理

**Files:**
- Modify: `.codex-plugin/skill-overlays.mjs`
- Test: `tests/codex-staging.test.mjs`, `tests/codex-lifecycle.test.mjs`

**Interfaces:**
- Consumes: create-test 的 worktree、testTarget 和 testBase，inspect.test，rebuild-test 与 remove 的校验。沿用 overlay 的 section、line、replace。
- Produces: 生成包内 init、testing、reset 和 archiving 的统一路由。保持创建与清理经助手，普通推送由明确 Git 指令完成。

- [x] **Step 1: 先验证实际生成包**

```js
test('Codex shared target routing', t => {
  const {dir, destination} = fixture(t);
  const result = stage(dir, destination);
  assert.equal(result.status, 0, result.stderr);
  const skill = name => read(join(destination,'plugins/speccode/skills',name,'SKILL.md'));
  assert.match(skill('init'), /组装.*test_branch/);
  assert.match(skill('archiving'), /test_branch.*优先引导.*testing/);
  const testing = skill('testing');
  assert.match(testing, /testTarget/);
  assert.match(testing, /testBase/);
  assert.ok(testing.includes('git push --no-follow-tags origin <verified-sha>:refs/heads/<testTarget>'));
  assert.match(testing, /第一父链/);
  assert.match(testing, /最多重试一次/);
  assert.match(skill('reset'), /清除.*test_branch.*之前/);
});
```

在 lifecycle 测试中以本地裸远端和两个检出演练提测，使用实际生成助手。创建后让同伴先推，确认第一次普通 push 失败且不改远端。按新基准重合验证，远端包含双方历史，默认主干与本地命名不变。用 GIT_ENV 和独立临时目录，禁止真实网络。

- [x] **Step 2: 确认失败**

`node --test --test-name-pattern='Codex shared target' tests/codex-staging.test.mjs` 应因生成包写入配置或推送目标不完整失败。

- [x] **Step 3: 对齐初始化和清理**

替换 init 组装、二次 diff 和 lite 残句，复用主仓配置校验和原子写入。archiving 按键存在性引导，不自动发送。reset 在原配置仍生效时先处理受管 test；如要修改或移除已绑定目标，应先告知清理顺序。

```text
组装 config v3 时仅在校验并确认后加入 test_branch。首次留空省略，二次仅经确认修改或清除，保留原 worktree_dir。
清除 test_branch 之前先展示 inspect.test 和旧目标。经确认从主仓用 remove 校验并清理；不允许删除任何远端或手工检出。清理失败停止，保留配置和现场。
```

- [x] **Step 4: 更新 testing 覆盖段**

临时路径仅在缺键且无旧共享绑定时开放。共享路径只允许合入测试和只重跑。保留原生前缀与受管 guard，始终重新 inspect。允许以主仓为 cwd 在共享分支输出以下命令，实际执行用分离的参数。

```text
使用 create-test 返回的 testTarget 和 testBase；本地分支仅由 worktree.branch 指定。按父、子顺序合入固定 SHA。只重跑保持 HEAD 且不推送。
首次和重试推送前均从 testBase 核对第一父链、双亲和已包含的无操作来源。核对配置、归属、来源、清单回写、干净状态、目标 URL 和精确远端引用，显示目标和已验 SHA，用户确认后才普通推送。
git push --no-follow-tags origin <verified-sha>:refs/heads/<testTarget>
并发前进最多重试一次。仅对可证明全为本轮生成且 HEAD 未变的合并，在本地受管检出按通用重验规则准备新基准，重新合入、重测并确认。远端删除、改写、来源或配置变化即停。禁止共享强推、远端删除和从 trunk 重建。CI 与人工结果必须匹配实际提交。
```

提测前后核对来源 SHA，保留现有钩子字段、octopus 保护及未推送文件保护。测试失败或仅待验收不得当作通过。生成包不能混入通用路径判定、直接 worktree add/remove 或对共享目标的临时强推指令。

- [x] **Step 5: 验证并提交**

```sh
node --test tests/codex-staging.test.mjs tests/codex-lifecycle.test.mjs tests/shared-test-flow.test.mjs
node --test ./tests/*.test.mjs
git add .codex-plugin/skill-overlays.mjs tests/codex-staging.test.mjs tests/codex-lifecycle.test.mjs
git diff --cached --check && git commit -m "feat: route staged Codex testing to verified shared heads"
```

预期全部通过，生成包与源文件的目标和行为一致。
