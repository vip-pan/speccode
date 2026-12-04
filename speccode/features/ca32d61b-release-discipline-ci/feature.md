# feature/ca32d61b-release-discipline-ci — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:给 CHANGELOG 补三条守卫(每个版本段恰有一条指向前一版本的比较链接引用、`[Unreleased]` 的基线是最新版本;最新的已发布版本段等于三处 manifest 的版本;打了 tag 的版本段在 tag 之后不再被改删);两个工作流的 `actions/checkout` 与 `actions/setup-node` 升到以 Node 24 运行的 `@v7`;README 两版「CHANGELOG 全中文」的说法改准;发布纪律文本与实际做法对齐(发版清单只有第 1 步在变更内可勾选,第 2–4 步是合并后动作;版本段标题的日期取定稿当天)。
- **动机**:CHANGELOG 的链接引用、标题日期、英文摘要行、条目文字此前只能人工核对——0.9.1 与 0.9.2 两次发版都用探针确认过这些地方没有守卫;「三处 manifest 同时落后一个版本」现有守卫分不出来;每次 CI 运行带两条告警(Node.js 20 弃用、setup-node 写的 `always-auth`);发布纪律第 39 行说四步「每步都在变更内可勾选」,而两次发版的任务清单都把后三步记为不设勾选的合并后动作;0.9.2 的合并跨了零点,暴露出「日期取哪一天」没有约定。
- **范围**:单子变更 `release-discipline-ci`。`tests/docs-alignment.test.mjs` 新增三条真文件守卫与两条纯函数自测;`.github/workflows/test.yml` 与 `npm-publish.yml` 的 checkout / setup-node 升到 `@v7`,checkout 加 `fetch-tags: true`(守卫 3 从 tag 读版本段快照);`README.md` 与 `README_CN.md` 各一行;`support/speccode-workflow/SKILL.md`「发版 chore 的任务清单」两处 + 四条新钉子;`plugin-packaging` 主规格的「版本发布纪律」经 delta 修改(日期约定、任务清单形态、守卫与发布工作流的现行事实)。
- **不做**:不发版(`npm-publish.yml` 的升级只能在下次推 tag 时验证);不改 0.9.2 的标题日期(保持定稿当天 `2026-12-04`);不改 npm 的认证方式(trusted publishing 是独立的 feature);不把 action 钉到完整提交 SHA(保持移动的主版本 tag);不统一「是否保留空的 `[Unreleased]` 段」;「定稿前后条目逐字节相同」的 PR 阶段核对不另写守卫(守卫 3 只管打了 tag 之后)。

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
| ca32d61b-release-discipline-ci | worktree/ca32d61b-release-discipline-ci | — | in_progress | 发版纪律与 CI:CHANGELOG 三条守卫、checkout / setup-node 升到 @v7、README 措辞、发布纪律文本与日期约定 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录

- 2026-12-05 建立需求。
