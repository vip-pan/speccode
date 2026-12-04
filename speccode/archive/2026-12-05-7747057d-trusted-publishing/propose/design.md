# Design: trusted-publishing

## Context

- 现行发布作业(`.github/workflows/npm-publish.yml`):`v*` tag 推送触发;checkout → setup-node(`registry-url` → 写 `$RUNNER_TEMP/.npmrc`)→ 断言 tag == `package.json` 版本 → 全量测试 → `npm publish --access public`,发布步带 `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}`。运行日志里 `GITHUB_TOKEN Permissions` 只有 Contents / Metadata / Packages 三项 read——仓库的默认令牌权限是只读,`id-token` 必须显式声明。
- npm 官方文档(`docs.npmjs.com/trusted-publishers`)的要求:工作流声明 `permissions: id-token: write` 与 `contents: read`;npm CLI ≥ 11.5.1、Node ≥ 22.14.0(runner 上是 Node 24 / npm 11,满足);仅云托管 runner;`package.json` 的 `repository.url` 须与 GitHub 仓库一致(本仓的 `git+https://github.com/vip-pan/speccode.git` 形式有同形先例);发布步不带令牌;provenance attestation 在 trusted publishing 下自动生成(`--provenance` 可写可不写)。
- 失败形态(按 npm CLI 源码与本地复现):Trusted Publisher 未配置时,OIDC 交换失败不抛错,npm 回落到传统凭据;`npm publish` 被 registry 拒绝,作业在发布步失败,tag 与 Release 不受影响。
- 48 小时规则:新建的 Trusted Publisher 配置必须在 48 小时内完成首次成功发布,否则过期(删掉重建即可,重新起算);首次成功发布之后永久免过期。
- 文档守卫的约束:门面文档不得出现版本号字面量,不得出现 `first publish` / `首次发布` 类短语;README 双语逐行对齐。

## Goals

- 发布作业不再依赖任何长期 npm 凭据。
- 文档与规格不再把 `NPM_TOKEN` 写成现行事实。
- 有一条守卫防止令牌被加回来、`id-token: write` 被删掉。

## Non-Goals

- 不在 npmjs.com 上做任何配置;不发版。
- 不升级 `actions/checkout` / `actions/setup-node` 的版本(归「发版纪律与 CI」);不钉完整提交 SHA。
- 不引入 `actionlint` 之类的第三方校验。

## Decisions

1. **一次性切换(不保留令牌回退)。** 被否的备选:两步走——先只加 `permissions`、保留 `NODE_AUTH_TOKEN`,下一次发布确认走了 OIDC 再删令牌。否的理由:保留令牌时 OIDC 失败会静默回落,绿灯不代表走了 OIDC,还要额外确认;本仓发版节奏密(12-02 / 12-04 / 12-04 三版),48 小时窗口容易满足;「tag 已推、发布失败、修凭据后重跑」的恢复路径已有先例(v0.9.0 第 1 次尝试 `EOTP`,修好后重跑成功)。
2. **`permissions:` 放在工作流顶层**,与 npm 官方示例同形;`contents: read` 必须写——一旦出现 `permissions:` 块,未列出的权限全部变 `none`,checkout 会拉不到代码。
3. **保留 `registry-url`**(setup-node 写 `.npmrc` 的 registry 行),发布步不带任何令牌;不设 `environment:`(仓库目前没有 environment,「tag 即发布」的纪律不需要再加一道人工批准)。
4. **带上 `--provenance`**:行为上与不带等价(trusted publishing 下自动开启),显式写出来让意图可见。
5. **守卫放在 `tests/zcode-adapter.test.mjs`**(那里已有钉 npm 元数据的用例),读工作流文本断言三个不变量;它在发布作业的测试步里也会跑,等于每次发布前自检。它只防回归,不替代 npmjs.com 上的配置。
6. **文档措辞**:六处陈述改成「以 npm trusted publishing(OIDC)认证,不使用令牌 secret」;不写版本要求(守卫禁止版本字面量),不写「首次发布」(守卫禁止该短语)。

## Risks

- **合并后到首次成功 OIDC 发布之前的窗口**:这期间推任何 tag 都会失败。缓解:PR 标题与正文写明「先配 Trusted Publisher 再合并」;维护者的操作顺序写进归档的任务清单与 PR 正文。
- **配置易错**:2026-09-03 之后新建的 Trusted Publisher 默认只允许 `npm stage publish`,要显式允许直接 `npm publish`;「Organization or user」填 GitHub 用户名 `vip-pan`(不是 npm 用户名 `kkpan`);工作流文件名填 `npm-publish.yml`(不是显示名 `npm publish`);配置保存时不校验。缓解:全部写进操作顺序;失败时按清单核对,配置不能改只能删掉重建。
- **工作流只能在下次 tag 推送时验证**:改动在合并前没有被真实运行过。缓解:改动的每一行都对照官方示例;`test.yml` 不动;新守卫在 PR 的 CI 上验证测试本身。
- **provenance 的运行时依赖**:发布时多一步 Sigstore 签名与透明日志,该服务不可用时发布会失败;npm 强烈建议保持开启,确有需要可用 `provenance=false` 关闭。记录备查。

## Open Questions

无。
