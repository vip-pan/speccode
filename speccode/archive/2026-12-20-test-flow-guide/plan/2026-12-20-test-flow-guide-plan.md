# 测试流程与交付回归 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 团队能按仓库条件选择提测路径并识别最终交付的回归风险。

**Architecture:** 交付提示放在通用技能中，验证生成器保留它。双语入口链接到设计说明，真实本地仓库演练与文本守卫各自验证可观测行为。

**Tech Stack:** Node 24、node:test、Git、Markdown。

## Global Constraints

Node ≥ 24，零第三方依赖。测试 Git 进程使用 GIT_ENV 和隔离临时仓库。禁止真实推送、触发 CI、修改安装副本。保持命令、配置、钩子、归属、原有门禁与续跑语义。回归仅提示，不自动提测。双语结构对齐，门面不写死版本号或测试数量。全量用 node --test ./tests/*.test.mjs。

---

### Task 1: 首次交付的回归提示

**Files:**
- Modify: skills/finishing-feature/SKILL.md
- Modify if needed: .codex-plugin/skill-overlays.mjs
- Test: tests/codex-staging.test.mjs

**Interfaces:**
- Consumes: fixture(t), stage(dir, destination), read(path), finishFeature(text) 和既有清单归档路径。
- Produces: 仅首次交付显示的「交付前回归提示」，无新命令。

- [x] **Step 1: 写通用与生成包的失败测试**

```js
test('delivery regression advice', t => {
  const {dir,destination} = fixture(t);
  const result = stage(dir,destination);
  assert.equal(result.status,0,result.stderr);
  for (const base of [root,join(destination,'plugins/speccode')]) {
    const skill = read(join(base,'skills/finishing-feature/SKILL.md'));
    const start = skill.indexOf('交付前回归提示');
    assert.ok(start > skill.indexOf('## 门禁(清单为准)'));
    assert.ok(start < skill.indexOf('## 单 PR 流程'));
    assert.equal(skill.split('交付前回归提示').length,2);
  }
});
```

加强上述断言，定位门禁结束后且实际移动清单之前，校验首次与续跑条件、证据不足和不阻塞。保留原门禁、菜单及已归档续跑。

- [x] **Step 2: 验证失败**

运行 node --test --test-name-pattern='delivery regression' tests/codex-staging.test.mjs，预期缺少提示。

- [x] **Step 3: 在归档清单节实际移动之前加入共享提示并检查生成物**

```text
交付前回归提示。仅首次正常交付且清单仍在、原门禁已通过时执行。已归档续跑、补救、无清单与 PR 修正跳过。
核对当前 feature 提交与可验证的来源、构建和覆盖范围。done 和 trailer 不证明验收，证据不足说明未核实。
共享环境混入其他需求、只覆盖部分来源、提测后修复或冲突解决时，说明差异，建议在最终 feature 做针对性回归或核对匹配构建。squash 后 SHA 变化本身不能证明内容不同。
仅提示，不阻塞，不要求测试分支，不自动执行 testing，不改变分支或清单。
```

按实际流程润色。优先复用通用段落，不复制两份提示。运行 node --test tests/codex-staging.test.mjs tests/shared-test-flow.test.mjs 应通过。

- [x] **Step 4: 全量验证并提交**

运行 node --test ./tests/*.test.mjs，全部通过后仅暂存本任务文件，git diff --cached --check 后 git commit -m "feat: advise on regression coverage before feature delivery"。

### Task 2: 三种场景的文档与验收

**Files:**
- Modify: README.md, README_CN.md, docs/DESIGN.md, docs/DESIGN_CN.md, AGENTS.md, support/speccode-workflow/SKILL.md, references/host-mapping/codex.md
- Test: tests/docs-alignment.test.mjs, tests/codex-lifecycle.test.mjs
- Verify: tests/shared-test-flow.test.mjs, tests/codex-staging.test.mjs

**Interfaces:**
- Consumes: README, DESIGN, read(rel), fixture(t), repo(t), git(cwd,...args) 及首次交付提示。
- Produces: 三条路径的双语指引、真实临时仓库验收与回归守卫。

- [x] **Step 1: 加入双语失败断言和场景验收**

```js
test('test flow guide', () => {
  for (const doc of [README.en,README.cn,DESIGN.en,DESIGN.cn]) {
    assert.match(doc,/test_branch/);
    assert.match(doc,/staging/);
    assert.match(doc,/finishing-worktree/);
  }
});
```

补足针对场景语义的断言，避免全文孤立关键词。核对已有临时仓库用例，补上未配置时通过实际助手完成子变更落地、标记完成且 inspect.test 为空，主动 create-test 后才产生受管检出的连续验证。复用已覆盖的共享并发用例，不重复搭建。以测试名 test flow guide 聚焦运行。

- [x] **Step 2: 红灯验证**

node --test --test-name-pattern='test flow guide' tests/docs-alignment.test.mjs tests/codex-lifecycle.test.mjs 预期旧文档缺三场景。记录已有行为的基线。

- [x] **Step 3: 更新两种语言及工作流说明**

```text
A 无 test_branch → 归档后 finishing-worktree 执行本地门禁，无需 CI。
B 无 test_branch 且主动 testing → 临时联测，通用 test/<default-branch>，Codex 按宿主前缀与编号生成。
C 用 init 配置 test_branch 为 staging → 归档后优先引导 testing。最新远端基准，先 feature 后所选子变更，确认后普通推送已验 SHA。
```

README 速览深链，DESIGN 详述配置新增、保留、移除和非法即停，旧检出先安全清理，目标正常前进仅一次重合、复验和再确认，失败即停。禁止共享强推、删除或重建，说明服务端保护、只重跑、CI 与人工验收范围及最终回归提示。更新命令表、示意图、配置示例和相应开发说明，Codex 本地名与共享目标独立。只改 AGENTS.md 相关项目说明，不改用户规则。保持中英结构与链接一致。

- [x] **Step 4: 验收并提交**

运行 node --test tests/docs-alignment.test.mjs tests/codex-lifecycle.test.mjs tests/codex-staging.test.mjs tests/shared-test-flow.test.mjs 和 node --test ./tests/*.test.mjs，预期无失败。报告区分真实 Git、生成文本及未执行的线上验证。仅暂存任务文件，git diff --cached --check 后 git commit -m "docs: explain and verify local, temporary and shared testing"。控制器随后安排独立终审。
