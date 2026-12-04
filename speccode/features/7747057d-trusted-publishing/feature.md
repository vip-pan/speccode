# feature/7747057d-trusted-publishing — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:npm 发布从长期令牌(仓库 secret `NPM_TOKEN`)改为 npm trusted publishing(OIDC):发布作业声明 `id-token: write` 与 `contents: read`,`npm publish` 不再带 `NODE_AUTH_TOKEN`;提到令牌方式的文档与规格同步;加一条守卫钉住「发布工作流只靠 OIDC」。
- **动机**:npm 官方文档写明,带 Bypass 2FA 的 granular access token 直接发布新版本的能力将在 2027 年 1 月被移除(距今约四周);trusted publishing 不需要长期令牌,并自动生成 provenance attestation。
- **范围**:单子变更 `trusted-publishing`。`.github/workflows/npm-publish.yml`;`AGENTS.md`、`README.md`、`README_CN.md`、`docs/DESIGN.md`、`docs/DESIGN_CN.md` 各一处把 `NPM_TOKEN` 写成现行事实的陈述;`plugin-packaging`「版本发布纪律」经 delta 修改发布工作流的凭据一句;`tests/zcode-adapter.test.mjs` 加一条工作流守卫;`CHANGELOG.md` 一条 Changed。
- **不做**:不在 npmjs.com 上配置 Trusted Publisher(维护者在浏览器里过 2FA 操作);不发版;不改 `package.json`(`repository` 现有形式可用);不把 action 钉到完整提交 SHA;action 的版本升级归「发版纪律与 CI」那个变更。**合并前提**:维护者先在 npmjs.com 为 `speccode` 配好 Trusted Publisher(用户或组织填 GitHub 用户名 `vip-pan`,仓库 `speccode`,工作流文件名 `npm-publish.yml`,并允许直接 `npm publish`),并在配置后 48 小时内完成一次成功发布。PR 合并本身不触发发布,但合并之后、首次成功的 OIDC 发布之前,推任何 tag 都会失败(修好配置后 `gh run rerun <id> --failed` 可恢复,tag 与 Release 不必重做)。

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正;清单归档后(PR 合并前)的小修正按 `finishing-feature`「PR 阶段的修正」处理。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。清单归档后(PR 合并前)的修正条目直接写 `- [x]`、以「PR 阶段的修正:」开头(`finishing-feature`):它表示修正由用户发起,不是逐条确认。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| 7747057d-trusted-publishing | worktree/7747057d-trusted-publishing | — | in_progress | npm 发布改 trusted publishing(OIDC):工作流、文档与规格同步,加一条工作流守卫 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

- 与「发版纪律与 CI」(`chore/ca32d61b-release-discipline-ci`)改的是同一份 `.github/workflows/npm-publish.yml` 的不同区域(那边是 action 版本与 `fetch-tags`,这边是注释、`permissions` 块与发布步),以及同一条规格 requirement 的不同句子;两个 PR 谁先合并都行,后合并的在同步规格时按句子合并,不要整块覆盖。
- 配置的易错点(来自官方文档):2026-09-03 之后新建的 Trusted Publisher 默认只允许 `npm stage publish`,要显式允许直接 `npm publish`;「Organization or user」是 GitHub 用户名 `vip-pan`,不是 npm 用户名;配置保存后不校验,错误只会在首次发布的运行里出现;配置不能改,只能删掉重建(重新起算 48 小时)。

## 变更记录

- 2026-12-05 建立需求。
