# feature/cf44129c-guard-hardening — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:把三处「规则写了、测试没真正钉住」的地方补上:`finishing-feature`「PR 阶段的修正」整节逐块重建钉死(现在只有第 2 步如此);三条在真实仓库里跑的用例(归档清单的提交步骤、测试分支循环、冲突标记守卫)不再读开发机的 git 系统级 / 全局配置;四个小项(`runVerb` 对非字符串 verb 的处理、`lib/mcp.mjs` 的注释时态、`tests/host-mapping.test.mjs` 的断言信息、#85 演练缺的一组 `pull.rebase=true` 场景)。
- **动机**:实测往第 4 步行尾追加相反规则、第 7 步之后另起一段、把第 3 步的句子原样挪到别处——三个变异对全量存活;全局配置 `pull.twohead=octopus` 的开发机上全量 283 / 286(此前记录的键名 `merge.strategy` 是误记,git 不读它);其余四项是已知的不精确处,凑一次改掉。
- **范围**:单子变更 `guard-hardening`。`tests/cli.test.mjs` 里该节的钉子改成逐块重建(钉子只搬不抄,补齐四处片段缺口);`tests/helpers/tmprepo.mjs` 导出隔离用的 git 环境,三条用例与它们共用的 helper 接入;`lib/verbs.mjs` 的 `runVerb` 加类型守卫(非字符串 verb 一律按未知 verb 返回,文案照 MCP 侧 `callTool` 的口径),`tests/verbs.test.mjs` 补用例;`lib/mcp.mjs` 的注释改成现状时态;`tests/host-mapping.test.mjs` 先切出「MCP 注册」节再断言;#85 的演练用例加第 13 组场景;`mcp-frontend` 主规格补一个 scenario(经 delta)。
- **不做**:不改任何 skill 正文、规格语义与 AGENTS.md(「`runVerb` 把未知 verb 与 handler 抛错统一为 `{ok:false,error}`」的说法本来就该对非字符串成立);其余不带隔离的 git 调用点不逐一处理,只处理会因全局配置变红的三条用例与它们共用的 helper;octopus 与子模块、CHANGELOG 守卫与 CI、trusted publishing 各自是独立的 feature;「整节一次重建」的总闸不做。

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
| cf44129c-guard-hardening | worktree/cf44129c-guard-hardening | — | in_progress | 守卫加固:「PR 阶段的修正」整节重建钉子、三条真实仓库用例隔离全局 git 配置、四个小项 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录

- 2026-12-05 建立需求。
- [ ] (cf44129c-guard-hardening) 2026-12-05 执行期裁决(需你确认;两处超出计划)。①守卫回归补一段源码扫描——Task 2 的审查发现设计前提有误:测试分支循环与冲突标记守卫经局部封装起 git,并不经过 `sh()`;原计划的两条守卫只守了 `run` 与 `sh()`,局部封装的 `GIT_ENV` 被删掉时套件照样全绿(只有配了 `pull.twohead=octopus` 的机器才重新变红)。控制器裁决采纳审查者的修法:`tests/git-env.test.mjs` 的现有用例加一段逐行源码扫描(被扫文件里自己起的 git 进程必须把 `GIT_ENV` 交给进程,例外逐条登记并写明原因;不新增用例),`design.md` 决策 4 同步回写。②它给测试定了一条新约定,写进了 `AGENTS.md`「测试约定」(测试里自己起 git 进程时必须关掉系统级与全局配置;扫描目前只覆盖 `tests/helpers/` 下的文件与三个测试文件,一个调用写在一行、一行只起一个进程,对照进程要登记例外)——清单「范围 / 不做」原没列对 AGENTS.md 的改动。已知边界(不设防,记在 `design.md` 决策 4):扫描只认带引号的 `git` 与 `sh -c` 类写法(命令放进变量、import 改名等认不得);经环境变量带入的配置(`GIT_CONFIG_COUNT` 等)两个开关管不到,那种形态下配 octopus 仍有 4 条用例红(基线同样)。确认 = 把本条改 `- [x]`(路径限定提交)后跑 `finishing-worktree`;驳回 = 改 `- [x]` 并以「已驳回:」开头。
