# Codex Worktree Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 生成可安装的 Codex 专用预览包并交付原生工作树配置与命名解析。

**Architecture:** Codex 模块独立于共享引擎。生成脚本从仓库组装另一个插件根，只在生成的 skills 中替换尚未适配的入口。解析器经 Codex 的 stdio 配置协议读取原生配置，不自行解释 TOML。

**Tech Stack:** Node ESM、Codex CLI、Git、node:test。

## Global Constraints

- Node >= 24；纯 ESM；零第三方依赖。
- 不修改共享 skills、引擎 CLI/MCP 契约和非 Codex 安装。
- 读取和命名不得创建、删除或改变 Git 分支与工作树。

---

### Task 1: Codex 工作树根与分支名解析

**Files:** 新建 `.codex-plugin/worktree.mjs`、`tests/codex-worktree.test.mjs`。

**Interfaces:** `resolveWorktreeNames({codexHome, desktop, slug, type})` 接收宿主解析的配置并返回 `{worktreeRoot, branchPrefix, branch}`。CLI 接受 `node <plugin>/.codex-plugin/worktree.mjs <feature|bugfix|refactor|chore|dev> <slug>`，经 PATH 中的 Codex 读取配置并输出单行 JSON。

- [x] **Step 1:** 写 CLI 回归测试：以临时 PATH 提供只识别 initialize/initialized/config/read 的 stub，验证默认值、带嵌套前缀的覆盖、错误或异常退出不泄露进程配置；验证非法分支及显式非法根。核心断言：

~~~js
assert.deepEqual(JSON.parse(result.stdout), {
  ok: true, worktreeRoot: join(codexHome, 'worktrees'), branchPrefix: 'codex/', branch: 'codex/payment-api-bugfix',
});
~~~

- [x] **Step 2:** 运行 `node --test tests/codex-worktree.test.mjs`，确认适配器尚未实现而失败。
- [x] **Step 3:** 实现有超时与退出清理的 stdio 请求序列，解析两个响应并只保留所需配置。最终分支名的核心实现：

~~~js
const branch = `${branchPrefix}${slug}-${type}`;
if (spawnSync('git', ['check-ref-format', '--branch', branch], { stdio: 'ignore' }).status !== 0) {
  throw new Error('invalid Codex branch name');
}
~~~

- [x] **Step 4:** 重跑定向测试与隔离 Codex CLI 配置冒烟，确认没有依赖共享配置。
- [x] **Step 5:** 提交解析器与测试。

### Task 2: Codex 本地安装预览

**Files:** 新建 `scripts/stage-codex.mjs`、`tests/codex-staging.test.mjs`。更新 `references/host-mapping/codex.md`、`references/host-mapping/README.md` 与 `AGENTS.md`。

**Interfaces:** `node scripts/stage-codex.mjs <new-marketplace-dir>`。输出市场 `speccode-local`，插件根 `<new-marketplace-dir>/plugins/speccode`，安装名称 `speccode@speccode-local`。部署适配模块路径 `plugins/speccode/.codex-plugin/worktree.mjs`。

- [x] **Step 1:** 写生成器回归测试（生成清单、路径解析、资源完整、预览命令停用、拒绝覆盖）。核心断言：

~~~js
const plugin = join(destination, 'plugins', 'speccode');
assert.equal(readFileSync(join(plugin, 'skills', 'creating-feature', 'feature-template.md'), 'utf8'),
  readFileSync(join(root, 'skills', 'creating-feature', 'feature-template.md'), 'utf8'));
assert.ok(!existsSync(join(plugin, 'hooks')));
~~~

- [x] **Step 2:** 运行 `node --test tests/codex-staging.test.mjs`，确认尚无生成器而失败。
- [x] **Step 3:** 实现只接受不存在的目标目录的生成器，复制共享资源、插件模板及适配层。Codex 本地 marketplace 入口为：

~~~js
{ name: 'speccode-local', plugins: [{ name: 'speccode', source: { source: 'local', path: './plugins/speccode' } }] }
~~~

  只替换生成产物中 creating-feature、creating-worktree、finishing-feature、finishing-worktree、status、reset、testing 的有名入口，明确不执行共享生命周期步骤。文档分别说明生成、安装、限制及引擎独立安装。
- [x] **Step 4:** 运行定向测试；使用临时 Codex Home 执行 marketplace add、plugin add 并核查缓存副本。
- [x] **Step 5:** 提交生成器、测试及安装文档。

## Final verification

运行 `node --test ./tests/*.test.mjs` 和差异检查；评审范围从子分支起点至实现 HEAD；评审通过后同步主规格，再归档并停止，不执行 finishing-worktree。
