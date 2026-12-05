---
tier: 1
---

# Proposal: trusted-publishing

> npm 的认证方式从长期令牌换成 trusted publishing(OIDC)。Tier 1:改动是一份工作流、七处文档陈述、一条规格句子与一条守卫,proposing 产物足以覆盖,由 `/speccode:applying` 按 tasks.md 逐条实现。**这个 PR 合并的前提在仓库之外**——维护者先在 npmjs.com 配好该包的 Trusted Publisher(见「合并后动作」),PR 建好后不合并,等维护者确认。

## Why

1. **旧方式马上不能用了。** npm 官方文档(`about-access-tokens`「Direct publishing is being deprecated」)与 GitHub 的三份公告写明:带 Bypass 2FA 的 granular access token 直接发布新版本的能力将在 2027 年 1 月被移除;在那之前不切换,tag 触发的发布会直接失败。
2. **长期令牌本身是风险面。** 现在的发布作业靠仓库 secret `NPM_TOKEN`(一个带 Bypass 2FA 的长期令牌);trusted publishing 用 GitHub 签发的短期 OIDC 令牌换一次性的发布令牌,仓库里不再存任何 npm 凭据,并自动生成 provenance attestation。

## What Changes

- `.github/workflows/npm-publish.yml`:顶层加 `permissions:`(`id-token: write`、`contents: read`);发布步改为 `npm publish --provenance --access public`,去掉 `NODE_AUTH_TOKEN`;文件头注释改成现行事实。
- `tests/zcode-adapter.test.mjs`:新增一条守卫,钉住发布工作流「声明了 `id-token: write` 与 `contents: read`、不含 `NODE_AUTH_TOKEN` 与 `secrets.NPM_TOKEN`」。
- 把 `NPM_TOKEN` 写成现行事实的六处陈述改为 trusted publishing:`AGENTS.md`「常用命令」段、`README.md` 与 `README_CN.md` 安装段、`docs/DESIGN.md` 与 `docs/DESIGN_CN.md` §安装与更新各一句,以及规格 `plugin-packaging`「版本发布纪律」里发布工作流的凭据一句(经 delta)。
- `CHANGELOG.md`:新开 `[Unreleased]` 段,一条 Changed。

## Capabilities

- `plugin-packaging`(修改):版本发布纪律——发布工作流的认证方式。

## Impact

- 代码:引擎零改动;`CONTRACT_VERSION` 不变(4)。
- 测试:286 → 287(一条新守卫);新守卫在发布作业的测试步里也会跑,等于每次发布前自检。
- 发布:工作流只在 `v*` tag 推送时运行,改动只能在合并后的首次 tag 推送时验证。合并之后、首次成功的 OIDC 发布之前,推任何 tag 都会失败(修配置后 `gh run rerun <id> --failed` 可恢复,tag 与 Release 不必重做)。
- 维护者动作(仓库外):在 npmjs.com 上配置 Trusted Publisher;首次成功发布后删除 GitHub secret `NPM_TOKEN`、在 npmjs.com 吊销该令牌、把包设置收紧为「Require two-factor authentication and disallow tokens」。
