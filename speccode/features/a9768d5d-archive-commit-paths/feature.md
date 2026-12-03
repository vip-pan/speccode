# feature/a9768d5d-archive-commit-paths — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:让 finishing-feature「归档清单」一节的命令按字面执行就得到正确的归档提交:`git add` 只带新路径,提交带新旧两个路径,提交后核对两个路径下没有遗留条目。
- **动机**:2026-12-04 交付 #82 走到这一步时,`git mv` 之后的 `git add speccode/features/<父 slug> speccode/archive/…-feature` 直接 fatal(`pathspec … did not match any files`——旧路径已不在索引里)。一次性仓库复测(`verify-j1.sh`):目标目录已存在的那条分支更糟——`git add` 失败后,带路径的 `git commit` 照样成功,但 `cp -R` 拷进去的清单文件仍是未跟踪,提交里旧位置删了、新位置没有清单;代理若把提交「恢复」成只带新路径,旧位置的清单会留在提交里(半改名)。现有真实仓库用例跳过了 `git add` 那行,只断言工作区,没覆盖这两点。
- **范围**:`skills/finishing-feature/SKILL.md`「归档清单」一节(`git add` 行、提交两个路径的说明、提交后的三条核对与补救),以及「推导进度」表之后的一句(续跑时先复查这三条核对——第一轮评审的范围调整,见变更记录);`tests/cli.test.mjs`(钉新句子与反向断言;真实仓库演练改为照字面执行,并断言提交里的新旧路径)。子变更:`archive-commit-paths`(单子变更沿用父标题)。
- **不做**:不改 `archiving` 的文字(它用普通 `mv`,照字面执行正确;换用 `git mv` 时它的 `git add` 同样 fatal,但它的提交不带路径限定,结果仍正确——记为观察);不改引擎;不改规格(规格只写「`git mv` + 提交」,不涉及 `git add`);不改护栏「归档提交 MUST 带路径限定」。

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
| a9768d5d-archive-commit-paths | worktree/a9768d5d-archive-commit-paths | — | in_progress | finishing-feature「归档清单」的提交步骤:`git add` 只带新路径、提交带新旧两个路径、提交后核对 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录

- 2026-12-04 建立需求。
- [ ] (a9768d5d-archive-commit-paths) 2026-12-04 范围调整:第一轮评审的 Important I-3——「归档清单」的核对与补救只有续跑时也复查才完整(否则没完成的归档会在 `--resume` 时直接进 PR),范围因此多出「推导进度」表之后的一句(归档目录存在的第 2–4 行,继续之前先重跑三条核对);同节的核对从一条 `status` 扩成三条(清单在提交里的新位置、旧位置不在提交里、两个路径下没有落下的改动),补救改成一律新提交、不 `commit --amend`(提交命令失败时 HEAD 还是上一个提交)。
