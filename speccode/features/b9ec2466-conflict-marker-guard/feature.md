# feature/b9ec2466-conflict-marker-guard — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:新增守卫 `tests/conflict-markers.test.mjs`:受跟踪的 Markdown(`git ls-files '*.md'`)不得带行首的两侧合并冲突标记(`<<<<<<< ` / `>>>>>>> `);单独一行的 `=======` 是合法的 Markdown 标题下划线(setext heading),不拦。
- **动机**:每个 feature 都往 `CHANGELOG.md` 的 `[Unreleased]` 顶部插条目,后合的分支必然在那里冲突、要手工解决;漏掉标记时现有门面守卫只看 `## [版本]` 标题行与几句特定的话,全量测试照样全绿——2026-12-03 演练 #77 与 #78 的合并时实测:带冲突标记的 CHANGELOG 被提交后全量 271/271 全绿。标记在 Markdown 里不影响任何语法,会一路合进 trunk,直到有人去读才发现。
- **范围**:`tests/conflict-markers.test.mjs`(标记识别的纯函数 + 自测;在临时 git 仓库里验证「只看受跟踪的文件、行号可定位」;对真实仓库断言为空);`CHANGELOG.md` 的 `[Unreleased]` 加一条 Added。子变更:`conflict-marker-guard`(单子变更沿用父标题)。
- **不做**:不扩展到 Markdown 之外的文件类型(初稿的理由「代码与配置里的标记会先被语法检查或测试拦住」经评审实测不成立——71 个非 Markdown 受跟踪文件里有 12 个注入冲突块后套件照样全绿,包括 `hooks/hooks.json` 与 `.github/workflows/test.yml`;范围不变,扩大覆盖面记为后续项);不提供白名单或豁免注释——需要展示标记的文档把标记写在行中(行首才算);不改既有门面守卫 `tests/docs-alignment.test.mjs`;不改 `AGENTS.md`(它的「测试约定」不逐文件列举)。

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| b9ec2466-conflict-marker-guard | worktree/b9ec2466-conflict-marker-guard | — | in_progress | 受跟踪 Markdown 的合并冲突标记守卫:识别函数 + 自测 + 临时仓库 + 真实仓库断言 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

- 定层建议:Tier 1 轻档(`/speccode:proposing` 只落 proposal + tasks,无 design / specs)——仓库内部的测试卫生检查不属于任何 capability,没有规格 delta;收尾时 syncing 报告无 delta。
## 变更记录

- 2026-12-03 建立需求。
