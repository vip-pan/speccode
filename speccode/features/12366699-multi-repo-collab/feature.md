# feature/12366699-multi-repo-collab — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:补齐 speccode 多仓协同第二期能力:引擎 hooks 自动派生独立 `feature_id`、`status` 支持无状态只读跨仓聚合、`proposing` 确立主仓/兄弟仓文档分工与契约回传约定。
- **动机**:第一期已统一跨仓 8 位 `feature-id` 及清单/PR 衔接,但在多仓大改造中外部 hook/CI 脚本仍需手切不同宿主分支名取 id、逐仓查看进度繁琐、多仓 `proposing` 易重复或写歪跨仓设计。
- **范围**:1) `lib/slug.mjs` `extractFeatureId` + `lib/hooks.mjs` `buildHookPayload` 自动派生可选 `feature_id`(兼容标准编号与 Codex 编号分支,支持显式合法 `feature_id`);2) `skills/status/SKILL.md` 与 Codex `status` overlay 支持无状态只读跨仓聚合(`--repos` / `--id`,含已归档状态识别、跨仓待确认与上线顺序提示);3) `skills/proposing/SKILL.md` 增加多仓主仓(契约源)/兄弟仓(增量引用)文档分工与契约变更回传提醒;4) 同步 4 份主规格、双语文档、AGENTS.md、CHANGELOG.md 与全套测试。
- **不做**:不引入全局跨仓注册表(如 `~/.speccode/registry.json`)或在 config 中登记兄弟仓路径;不做跨仓自动锁/自动串行合 PR/自动跨仓联调编排;不强制所有仓库分支 `<title>` 相同;不改动归档目录结构 `speccode/archive/<YYYY-MM-DD>-<id>-<title>-feature/`;不升级引擎契约版本(保持 v4)。
- **关联仓库**:(可选;多仓同一需求时填写共享 Feature-ID、兄弟仓库列表、主仓/契约锚点与建议合并顺序;单仓留空或写「无」)

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正;清单归档后(PR 合并前)的小修正按 `finishing-feature`「PR 阶段的修正」处理。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **跨仓协同**:多仓同一需求在「子变更状态表」的「依赖」列区分仓内依赖(`<子变更>`)与跨仓依赖(`<repo>:<sub-slug>`,开 worktree 前提醒确认对方就绪);影响兄弟仓库契约或实现的变更记录在正文注明受影响仓库(如 `影响: <repo>`),并在对应兄弟仓清单同步补一条无标签的 feature 级待确认条目(如 `- [ ] <YYYY-MM-DD> 来自 <repo>: <内容>`),以复用各仓既有 `finishing-feature` 门禁。
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。清单归档后(PR 合并前)的修正条目直接写 `- [x]`、以「PR 阶段的修正:」开头(`finishing-feature`):它表示修正由用户发起,不是逐条确认。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| 12366699-multi-repo-collab | worktree/12366699-multi-repo-collab | — | in_progress | Hooks 自动透出 feature_id、跨仓只读 status 汇总与跨仓 proposing 文档分工约定 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。依赖列:仓内写 `<子变更>`,跨仓写 `<repo>:<sub-slug>`,无依赖写 `—`。

## 留给 proposing 的细节

## 变更记录

- 2026-12-15 建立需求。
