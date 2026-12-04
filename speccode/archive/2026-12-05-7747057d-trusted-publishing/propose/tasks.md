# Tasks: trusted-publishing

> Tier 1:`/speccode:applying` 逐条实现,完成一条勾一条;全部完成后经 requesting-code-review。基线:`main` 全量 286(`be6e365`)。

## A. 守卫先行,再改工作流

- [x] A1 `tests/zcode-adapter.test.mjs` 新增守卫「发布工作流只靠 OIDC」:先写测试,确认它在现行工作流上失败(没有 `permissions` 块、含 `NODE_AUTH_TOKEN` 与 `secrets.NPM_TOKEN`)。
- [x] A2 `.github/workflows/npm-publish.yml`:顶层加 `permissions:`(`id-token: write`、`contents: read`);发布步改为 `npm publish --provenance --access public`,去掉 `env:` 下的 `NODE_AUTH_TOKEN`;文件头注释改成现行事实。A1 的守卫转绿;`actions/checkout` / `actions/setup-node` 的版本与其余输入不动(版本升级归「发版纪律与 CI」)。

## B. 文档、规格与 CHANGELOG

- [x] B1 把 `NPM_TOKEN` 写成现行事实的五处文档陈述改为 trusted publishing:`AGENTS.md`「常用命令」段一句、`README.md` 与 `README_CN.md` 安装段各一句(两版同行号)、`docs/DESIGN.md` 与 `docs/DESIGN_CN.md` 各一句。不写版本要求(门面文档禁止版本字面量),不写「首次发布」类短语。
- [x] B2 规格 delta:`plugin-packaging`「版本发布纪律」里发布工作流的凭据一句改为 trusted publishing,新增 scenario「发布以 trusted publishing 认证」(已在 `propose/specs/`,实现时核对与工作流一致)。
- [x] B3 `CHANGELOG.md` 新开 `[Unreleased]` 段(一条 Changed)。

## C. 验证与评审

- [x] C1 全量 `node --test ./tests/*.test.mjs`:287 / 287(286 + 1)。
- [x] C2 code review:requesting-code-review 派发审查者(BASE `a6539cd`..HEAD `0c31876`)→ 结论「可合并,带修正(With fixes)」(Critical 0 / Important 1 / Minor 5),按 receiving-code-review 逐条核实后处理:见「评审处理」。

## 评审处理(code review,2026-12-05)

- 结论「With fixes」(Critical 0 / Important 1 / Minor 5)。审查者现取了 npm 官方文档、GitHub 工作流语法文档与 npm CLI 源码逐项核对工作流,确认它与官方示例同形、`contents: read` 必须写、失败只落在发布步;守卫先行(在工作流未改的提交 `192f390` 上确实先红);五处文档陈述中英同行号;规格 delta 里未改动的三个 scenario 与主规格逐字节相同。
- 采纳(Important 1):规格 scenario 写「不带 `NODE_AUTH_TOKEN` 或任何 `secrets.*` 令牌(守卫钉住)」,而守卫只认两个字面量,加一个作业级 `permissions:` 把 `id-token` 覆盖掉时守卫仍是绿的(审查者的变异 f、h 实测放过)。补两条断言:没有作业级的 `permissions` 块、工作流不读取任何 secret(`${{ secrets.`);控制器用正则级探针复核:作业级覆盖与别名 secret 各被新断言抓住,现行工作流四条检查全绿。规格 scenario 的 THEN 同步改准。
- 采纳(Minor 3):「合并后动作」里「合并提交上打 tag」有歧义——本 PR 自己的合并提交发不出去(当前版本已发布),窗口内要走下一个版本的 bump PR;写明。
- 采纳(Minor 4):验证「走了 OIDC」的信号改成发布者(`npm view speccode@<版本> _npmUser` 显示 `GitHub Actions <npm-oidc-no-reply@github.com>`;控制器在参照包 `@actions/core@3.0.1` 上实测,本包 0.9.2 显示的是 npm 用户名);工作流显式带了 `--provenance`,attestation 单凭它分不出认证方式。
- 不处理(有意):Minor 2——守卫对注释里的 `NODE_AUTH_TOKEN` 字样、键序、行内注释、CRLF 是字面耦合(审查者的变异 g、i、j、l 误红);现工作流没有这些形态,误红会在改动工作流时立刻被看到。Minor 5——主规格此刻仍是令牌措辞,由 syncing 合入 delta(落地前必做),不是本子变更的缺陷。Minor 6——头注释里命令跨行、守卫放在 `tests/zcode-adapter.test.mjs`:外观,不动。
- 范围外的后续项(审查建议,记下不做):`id-token: write` 是作业级能力,作业里任何一步都能申请 OIDC 令牌——与 action 升级一并钉到完整提交 SHA;发版纪律第 4 步可在首次 OIDC 发布成功后追加一句发布者核实。
- 过程披露的核实:审查者的全部实验在一次性副本里做,worktree 零改动;控制器核对 HEAD 仍是 `0c31876`、`git status` 为空。

## 合并后动作(仓库外执行,不属于本变更的实现,不设勾选)

- **合并前提**:维护者先在 npmjs.com 上为 `speccode` 配好 Trusted Publisher(Packages → `speccode` → Settings → Trusted publishing → GitHub Actions):Organization or user 填 GitHub 用户名 `vip-pan`(不是 npm 用户名),Repository 填 `speccode`,Workflow filename 填 `npm-publish.yml`(只填文件名,带扩展名),Environment name 留空,**Allowed actions 里显式允许直接 `npm publish`**(新建配置默认只允许 stage publish)。保存后 48 小时内要完成一次成功发布;配置保存时不校验,也不能修改,填错只能删掉重建。
- 配好后再合并本 PR(squash)。合并本身不触发发布。
- 48 小时内按发版纪律发下一版(本 PR 自己的合并提交发不出去——当前版本已发布、tag 已存在):走一次 bump 版本的发版 PR,合并后在那个合并提交上打 tag 并推送,观察 npm publish 工作流;失败时按上面五项核对配置(删掉重建后 `gh run rerun <id> --failed`,tag 与 Release 不必重做)。
- 首次成功发布后验证走的是 OIDC:最直接的信号是发布者——`npm view speccode@<版本> _npmUser --registry https://registry.npmjs.org` 应显示 `GitHub Actions <npm-oidc-no-reply@github.com>`(令牌发布显示的是 npm 用户名);`dist.attestations` 这时也会带 provenance,但工作流显式带了 `--provenance`,单凭它分不出认证方式;端到端 `npm install speccode@<版本>` 后 `npm audit signatures`。
- 然后撤销令牌面:`gh secret delete NPM_TOKEN --repo vip-pan/speccode`;在 npmjs.com 吊销那个 granular access token;把包设置收紧为「Require two-factor authentication and disallow tokens」(trusted publishers 不受影响)。顺序不能提前——收紧设置之后再想走令牌就回不去了。
