# feature/git-native-flow — 清单文档

> 本需求用旧版流程（v3：主仓检出的集成分支 + 父实体 state）建设，但自身按新约定维护本清单：feature 分支不做实现，只放本文件和各子变更 squash 落地的提交。设计定稿的完整版在 hindsight（文档「git-native-flow — settled design and sub-change split」）。

## 概要

- **目标**：把 speccode 的流程状态全部交给 git 表达。feature 一律是 worktree，实现全部在子变更 worktree，父子关系和进度由分支名与入库文档派生；引擎收缩到 PR、hooks、config、MCP。
- **动机**：旧版 creating-feature 在主仓 `git checkout -b` 集成分支，占用了主仓唯一的 HEAD，两个大需求无法并行；集中式未入库的 state 不随分支走，也没有清理机制。
- **范围**：
  - 主仓 HEAD 固定在 trunk。creating-feature 创建 feature worktree，只维护本清单。
  - 分支命名：`feature|refactor|bugfix|chore/{8 位编号}-{标题}`；子变更 `worktree/{父编号}-{子标题}`，单子变更复制父标题。
  - 清单文档：`speccode/features/<slug>/feature.md`，只能经 feature worktree 写入，含概要、子变更状态表、变更记录。
  - 落地：finishing-worktree 用 `merge --squash` 回 feature 并更新清单；finishing-feature 归档清单后 PR 到 trunk；无状态续跑。
  - 测试分支：archiving 与 finishing-worktree 之间的独立可选命令，用原始提交做真实合并，测试分支可随时从 trunk 重建。
  - status 三处（子变更内、feature 内、trunk 在飞清单），全部只读派生；init 和 reset 仅在 trunk。
  - 移除 state、reconcile、memory、知识库、`config.language`。
  - lite 模式保留并缩小降级表；README 和 DESIGN 的中英两版写明完整模式与 lite 的差别。
- **不做**：文档流命令（proposing 到 archiving）的行为、SDD 方法论命令。
- **体量**：大需求，整体上线，8 个子变更。改动前基线：lib 16 个模块、verb 26 个、测试 347 条、skill 24 个、spec 15 份。
- **测试分支**：本需求开发期间新的 testing 命令还不存在，是否人工合入测试分支由用户在子变更 archiving 后决定。
- **探索记忆**：按新方向没有写 `_exploring/<topic>`，本文件的概要段就是探索结论的载体。

## 约定

- **写入方式**：任何会话要改本文件，都提交到 feature 分支（本需求即集成分支 `feature/git-native-flow`）；不在子变更 worktree 里改它手里的副本。
- **变更记录**：与变更本身在同一个 commit 里写全，包括改了什么、为什么、影响哪些子变更。`- [ ]` 表示待确认，确认后改成 `- [x]`；确认时可以直接修改或驳回条目。
- **门禁**：子变更落地前，它的待确认条目必须清零；发 PR 前，全表的待确认条目必须清零。
- **已落地的子变更**不能改删，只能新增一个子变更去修正。
- **落地提交**不写进本表，由 squash 提交的 trailer 派生。
- **测试来源**：本地运行（2026-12-01 首次 `/speccode:testing` 时确认；未选「推送后 CI」——推送测试分支会把尚未推送的集成分支提交公开到远端；未选「人工测试」）。
- **测试命令**：`node --test ./tests/*.test.mjs`（首次 `/speccode:testing` 时按标记文件探测并确认：`package.json` 无 `scripts.test`，存在 `tests/*.test.mjs`）。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| remove-knowledge-language | refactor/remove-knowledge-language | — | done | 移除知识库与 `config.language`；删除前把本仓 `speccode/knowledge/` 存入 hindsight |
| branch-naming | feature/branch-naming | — | done | 8 位编号命名、解析与校验；只读 verb `parse-branch` / `new-branch-id` 已可用，创建与收尾命令尚未接线 |
| feature-worktree | feature/feature-worktree | branch-naming | done | creating-feature 成为所有工作类型的入口（编号 feature worktree + 清单文档，预填 `planned` 行）；creating-worktree 改从 feature 切出并翻转预填行，保留旧式父实体路径；exploring 出口一律引导 creating-feature。收尾命令尚未改造——留给 landing |
| landing | feature/landing | feature-worktree | done | finishing-worktree 与 finishing-feature 改造：落地提交带 `Speccode-Sub` trailer（锚定正则检测）、清单行回写、无状态 `--resume`、finishing-feature 门禁 = 清单 + trailer、清单归档后单 PR；菜单在推送/建 PR 之前呈现 |
| testing | feature/testing | feature-worktree | done | 测试分支循环命令 `/speccode:testing`：先把 feature 分支、再将在飞子变更以 `merge --no-ff` 真实合并进基于 trunk 的测试分支 `test/<default-branch>`（`<worktree_dir>/test/` 专用 worktree，可丢弃、可重建），按清单记录的测试来源做集成测试；冲突即停；hooks 新增 `onTestMerged` / `onTested` |
| checklist-status | feature/checklist-status | landing | done | 变更记录与确认门禁、三处 status |
| remove-state-memory | refactor/remove-state-memory | checklist-status | done | 移除 state、reconcile、memory 及对应 verb 和 MCP tool；改 init、reset |
| lite-engine-docs | feature/lite-engine-docs | 其余全部 | done | 重画 lite 边界、引擎 verb 定稿、README、DESIGN、spec、CHANGELOG |

- 状态取值（初版）：`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。
- 本需求的子变更由旧版 creating-worktree 创建，分支名是 `<type>/<slug>`；新命名规则从本需求合入后的下一个需求起生效。

## 留给 proposing 的细节

testing 命令名、提交 trailer 的格式、清单状态用词、编号的字符集、测试 worktree 的规则、测试命令探测表（现有 skill 引用的“既有探测表”找不到表本身）。

## 变更记录

- 2026-11-29 建立需求。8 个子变更来自探索出口的拆分建议，父 slug `git-native-flow` 是探索时的建议名。
- 2026-11-30 branch-naming 落地。执行中的计划修订与延后项记录在 hindsight（文档「branch-naming — execution record and deferred follow-ups」）。接线时要记住两点：`chore/20261130-cleanup` 这类全数字的 8 位前缀会被解析成编号名字，所以 checklist-status 盘点时必须要求清单文档存在，不能只看分支名；`write-state` 不校验 `type` 与分支名前缀是否一致（既有行为，留给 remove-state-memory）。
- [x] 2026-11-30 feature-worktree 的范围与行为调整（向用户提问未获作答，先按控制器推荐项写入提案，2026-11-30 经用户确认；依据 `speccode/changes/feature-worktree/propose/design.md`「Open Questions」）：① `exploring` 的出口改造并入本子变更——三种形态一律引导 creating-feature，并停止写 `_exploring/<topic>` 记忆，探索结论改由清单概要段承载；② creating-feature 创建 feature worktree 后不再自动推送远端，到 finishing-feature 发 PR 时再推；③ 定层 Tier 2。
- 2026-11-30 feature-worktree 落地（用户决定：creating-feature 按探索结论预填状态表的 `planned` 行，creating-worktree 开工时翻转）。执行中抓到并修掉的真缺陷：相对 `worktree_dir` 按 cwd 解析会把 worktree 建错位置且对账看不见——所有创建与回写命令现在都用 `git -C <主仓根>` / `git -C <feature worktree 根>` 加路径限定提交；从子变更 worktree 运行 creating-worktree 现在直接报错退出。记录在 hindsight（文档「feature-worktree — execution record, rulings and deferred follow-ups」）。**留给 landing 的缺口**：现行 `finishing-worktree` 会在主仓 `git checkout <merge_target>`，编号 feature 的子变更在 landing 落地前无法收尾；`git-workflow-lifecycle` 主规格「大需求父实体与集成分支」的 scenario 已按「翻转预填行」措辞；清单的 `done` 回写与清单归档尚未实现。
- [x] 2026-11-30 landing 的四个设计取舍（向用户提问未获作答，先按控制器推荐项写入提案 `speccode/changes/landing/propose/design.md`「Open Questions」，2026-11-30 经用户确认）：① 「子变更已落地」以落地提交的 trailer `Speccode-Sub: <子变更分支全名>` 为准（清单状态行是派生视图，不一致时报告不自动修）；② squash 在 feature worktree 里做（目标检出有脏文件时，经用户同意可用「临时检出 + `merge --ff-only --autostash`」承接）；③ 过渡期的 state 步骤（子分支 state 置 completed、父实体 children 门禁、reconcile 入口）在 landing 里原样保留，由 remove-state-memory 统一移除；④ 本轮推进到 proposing 即停。
- 2026-12-01 landing 落地（squash `52139f2`，清单回写 `f94ca82`；执行记录、裁决与延后项在 hindsight 文档「landing — execution record, rulings and deferred follow-ups」）。终局时要注意：本清单里 remove-knowledge-language / branch-naming / feature-worktree 三行落地于 trailer 机制之前、没有 trailer，`finishing-feature` 的门禁会列出它们，经确认后用带 trailer 的空提交补记。重写后的 `finishing-worktree` / `finishing-feature` 在这次落地里第一次真实使用，顺带发现的正文瑕疵留给后续子变更修：旧式分支的落点判定会被主仓检出自身命中；`feature-progress` 对旧式父实体没有意义；`finishing-worktree` 提到的「既有探测表」在仓库里并不存在（由 testing 补上）。
- [x] 2026-12-01 testing 的四个设计取舍（向用户提问未获作答，先按控制器推荐项写入提案 `speccode/changes/testing/propose/design.md`「Open Questions」，2026-12-01 经用户确认）：① 测试 worktree 与分支每仓库一个：`<worktree_dir>/test/` + `test/<default-branch>`，不带编号、不登记 state、靠路径识别（备选：每个 feature 一个）；② 测试分支上出现冲突即 `merge --abort` 并停止，建议先落地其中一个子变更再重跑——测试分支永远可丢弃（备选：在测试 worktree 里解决）；③ 子变更合入测试分支后清单行翻成 `testing`，测试来源与命令问一次记在清单「约定」段，每次运行的结果只报告不记录（备选：不翻状态 / 每次都追加测试记录）；④ 引擎只动两处：对账排除测试 worktree（必须，否则处处报孤儿）+ hooks 新增 `onTestMerged`、`onTested` 两个通知事件（备选：不加事件）。
- 2026-12-01 testing 落地（squash `097d585` + 清单回写 `5286a0c`；用户同意走临时检出兜底，主仓未提交改动内容逐行一致）；同日 `/speccode:testing` 首次真实使用跑通（测试 worktree `<worktree_dir>/test`、`test/main` 基于 `origin/main` 090d0e0、只合 feature 分支、本地 324/324、两条测试约定记入上方「约定」段）。顺带发现、留给 checklist-status 处理：①只合 feature 分支的路径「通过 → 引导 finishing-feature」在还有 `planned` 行时过早，应按是否还有 `planned` 行分别引导下一个子变更或 finishing-feature；②`feature-progress` 对旧式父实体没有意义；③集成分支未推送时不应选「推送后 CI」来源（会公开未推送的提交）。
- [x] (checklist-status) 2026-12-01 checklist-status 的四个设计取舍（控制器提案 `speccode/changes/checklist-status/propose/design.md`「Open Questions」，2026-12-01 经用户确认）：① 变更记录条目用括号标签 `(<子 slug>)` 归属到子变更，无标签 = feature 级（只拦发 PR，不拦子变更落地——本仓现有 3 条无标签待确认条目即如此）；② 驳回的条目改 `- [x]` 并以「已驳回：」开头，条目保留；③ status 的 state 行（对账 / lint / 滞留记忆）作为单独标注的「过渡期」块保留在派生报告之后，lite 模式跳过；④ 取消子变更先经 finishing-worktree 丢弃路径清理，再在 feature 分支改行 + 记录（同一提交）。
- 2026-12-01 testing 执行到 archiving（worktree 分支 `feature/testing` HEAD `37b9ed5`，领先基点 f94ca82 共 29 个提交，未落地、未推送；全量 318 → 324；引擎只动两处：对账按路径排除 `<worktree_dir>/test/`、hooks 事件 14 → 16）。已交付：新命令 `/speccode:testing`（测试分支循环，菜单三项）、清单模板预置「测试来源 / 测试命令」、收尾路由提示可选 testing（不自动衔接）、`finishing-worktree` 指向 testing 的测试命令探测表、init 列 16 个事件、AGENTS.md 新增「测试分支循环」不变量。规格已 syncing（新 capability `test-branch-loop` + 9 个 MODIFIED 块），归档 `speccode/archive/2026-12-01-testing/`；执行记录、裁决与延后项在 hindsight 文档「testing — execution record, rulings and deferred follow-ups」。待办：用户说「下一步」→ `finishing-worktree` 落地（旧式路径；本子变更改到 AGENTS.md，主仓有脏文件 → 经确认走临时检出 + `merge --ff-only --autostash` 兜底），之后第一次真实使用 `/speccode:testing`。
- [x] 2026-12-01 testing 执行中的设计裁决（控制器提出；2026-12-01 用户以「下一步」继续推进、未提异议，按推荐保留，可随时改回；依据 `speccode/archive/2026-12-01-testing/propose/design.md` D11）：testing「合入」先把 feature 分支真实合并进测试分支，再合所选在飞子变更——测试分支 = trunk + feature 分支（全部已落地内容）+ 在飞子变更；在飞为空时可只测 feature 分支现状（发 PR 前的集成测试）。这改变了此前确认的「合入对象 = 在飞子变更」；理由：在飞子变更从较早的 feature 切点切出，只合在飞分支会漏掉切点之后落地的兄弟子变更，且「冲突 → 先落地其一 → 重跑」带不进刚落地的内容。另一条记下即可：`docs/DESIGN*.md` §7 的 hooks 事件枚举仍是 14，按非目标留给 lite-engine-docs。
- [x] 2026-11-30 feature-worktree 执行中未经用户确认的裁决（依据：`speccode/archive/2026-11-30-feature-worktree/propose/design.md` D7 与 `propose/specs/session-memory/spec.md`「命令读写时机」）：`creating-worktree` 旧式路径的分支名改为直接向用户询问，不再经 `list-memory` 列 topic 供选——理由：exploring 已停写 topic 记忆，列表永远为空；`rename-memory` 承接保留（slug 恰好与既有 topic 同名时才迁）。另一项：范围化复审后流程不再给第二轮修复，复审者列出的 5 条一行可改的 Minor 与两处未完项由控制器按其修法直接提交（`882a890`），未再经审查者；其余未钉住处（步骤顺序、「MUST NOT 询问」按出现钉住、几条次要句子无测试保护）已 park，记在同一份 hindsight 文档里。（2026-12-03 用户在门禁提问未作答后以「继续」推进，按推荐项确认，可改回。）
- [x] 2026-11-29 remove-knowledge-language 执行中未经用户确认的裁决（依据：`speccode/archive/2026-11-29-remove-knowledge-language/propose/design.md` 决策 9）：lite 守卫对“引擎调用”的判定扩展到代码块里的命令行，`receiving-code-review` 因此保留 lite 锚点段。理由：它的内联调用被删后只剩一个代码块里的 `speccode run-hook`，否则这个 skill 调用引擎却没有 lite 降级指引。（2026-12-03 用户在门禁提问未作答后以「继续」推进，按推荐项确认，可改回。）
- [x] 2026-11-29 remove-knowledge-language 执行中未经用户确认的裁决（依据：同一份 design 决策 10）：工件语言的三级优先级（AGENTS.md / CLAUDE.md 的约定 > 会话声明 > 交互语言）只写在 spec 与 CHANGELOG，不写进 22 个 skill 的 description；第 ① 级经宿主载入项目指令文件生效，speccode 自身不提供机制。（2026-12-03 用户在门禁提问未作答后以「继续」推进，按推荐项确认，可改回。）
- [x] (remove-state-memory) 2026-12-01 remove-state-memory proposing 时未经用户确认的取舍（2026-12-01 用户以「下一步」继续推进、未提异议，按推荐确认）（依据 `speccode/changes/remove-state-memory/propose/design.md`「Open Questions」，按控制器推荐项写入；可逐条确认或驳回）：**Q1 本仓遗留数据**——`.speccode/state/`（47 个文件）与 `.speccode/memory/`（43 个文件）在落地后无人读取。推荐：子变更不碰用户主仓的运行时数据，落地后由你运行 `/speccode:reset` 的「整体清理」或手工删除二者。备选：落地后由控制器征得同意直接删除两个目录。
- [x] (remove-state-memory) 2026-12-01 remove-state-memory proposing 时未经用户确认的取舍（2026-12-01 用户以「下一步」继续推进、未提异议，按推荐确认）（依据 `speccode/changes/remove-state-memory/propose/design.md`「Open Questions」，按控制器推荐项写入；可逐条确认或驳回）：**Q2 旧式子变更的落点只认清单行**——`finishing-worktree` 的目标分支由清单分支列派生（编号子变更按分支名里的父编号），清单里没有该分支的行就拒绝落地并提示补行，不再保留「没有行 → 目标为 trunk」的旧默认。推荐：是（清单行就是契约，避免写错清单的子变更静默走 PR 路径）。备选：保留旧默认。
- [x] (remove-state-memory) 2026-12-01 remove-state-memory proposing 时未经用户确认的取舍（2026-12-01 用户以「下一步」继续推进、未提异议，按推荐确认）（依据 `speccode/changes/remove-state-memory/propose/design.md`「Open Questions」，按控制器推荐项写入；可逐条确认或驳回）：**Q3 编排命令入口不再对账、不再提示残留 worktree**——对账退役后，「半截创建」的可见性由 `status` 总览的「未登记的 worktree」行与 `reset` 的在飞检查承接。推荐：是（去掉一套与 status 重复的规则）。备选：在 `finishing-worktree` / `finishing-feature` 入口保留一段纯 git 的残留检查。
- [x] (remove-state-memory) 2026-12-01 remove-state-memory proposing 时未经用户确认的取舍（2026-12-01 用户以「下一步」继续推进、未提异议，按推荐确认）（依据 `speccode/changes/remove-state-memory/propose/design.md`「Open Questions」，按控制器推荐项写入；可逐条确认或驳回）：**Q4 `AGENTS.md` 在本子变更内重写**（引擎 12 个模块、verb 表、关键不变量去掉 state / memory / 对账），README / DESIGN 留给 `lite-engine-docs`。推荐：是（开发文档先说真话，下一个子变更的 SDD 才有正确约束）。备选：AGENTS.md 也推后（期间与代码不一致）。
- [x] (remove-state-memory) 2026-12-01 remove-state-memory proposing 时未经用户确认的取舍（2026-12-01 用户以「下一步」继续推进、未提异议，按推荐确认）（依据 `speccode/changes/remove-state-memory/propose/design.md`「Open Questions」，按控制器推荐项写入；可逐条确认或驳回）：**Q5 一个子变更、两个阶段**（A memory → B state，各自审查），不拆成两个子变更。推荐：是（清单按 8 个子变更规划，拆分要多一轮 propose / plan / archive 并改清单）。备选：拆成 remove-memory 与 remove-state 两个子变更。
- [x] (remove-state-memory) 2026-12-02 remove-state-memory 执行中推导出的设计决定（控制器提出，依据 `speccode/archive/2026-12-02-remove-state-memory/propose/design.md` D3 / D13；2026-12-02 用户以「下一步」继续推进、未提异议，按推荐保留，可随时改回）：① S2——`finishing-worktree` 不再有「目标为 trunk」的路径：落点改为推导后它不可达（编号子变更的落点恒为父 feature，旧式子变更的落点只从清单行取、零行即拒绝），trunk 菜单 / PR 等待 / `onPrOpened` / hook 载荷的 `pr_number` 一并删除，`onPrOpened` 只由 finishing-feature 触发；② O1——`status` 与 `testing` 的位置判定先看「被在飞 feature 的清单分支列收录」、再看清单路径：单子变更沿用父标题，它的分支在自己的 slug 路径下带着父清单副本，先看路径会把它判成 feature；在飞 feature = 带清单且不出现在任何清单分支列的分支；③ 目标分支没有清单文件时落地确认门禁报错而非跳过（「不改确认门禁规则」的唯一例外）。
- 2026-12-02 remove-state-memory 落地（squash `a67e09a`，清单回写见本提交；用户同意走临时检出兜底，主仓未提交改动逐行一致）。已交付：引擎删 `state` / `reconcile` / `memory`（lib 15 → 12、verb 24 → 14、MCP tool 23 → 13、契约 3），21 个 skill 只按分支名 + 清单 + trailer + `git worktree list` 推导，锚点 10 → 9 行，AGENTS.md / CHANGELOG / manifest 更新，`session-memory` capability 退役（剩 16），全量 330 → 255。执行记录在 hindsight（文档「remove-state-memory — execution record」；其中「Landing」一节系误写，以更正文档与本次落地为准）。**留给 lite-engine-docs**：README / DESIGN 中英四份仍描述 state / memory / 对账（矛盾清单见执行记录所引的终审 B 报告）；四个编排命令共用的 lite 拒绝语里 finishing-worktree 仍提 PR；`skills/init` 的下一步提示在尚无 feature 时指向 creating-worktree；主规格「大需求父实体与集成分支」是历史标题。已知角落：feature 归档后残留的单子变更 worktree 在 status 里显示为 feature 而非「未登记的 worktree」；清单行未翻转的半截单子变更会显示成第二个在飞 feature（都源于「位置判定不看分支名」）。本仓主仓遗留的 `.speccode/state/`（47 文件）与 `.speccode/memory/`（43 文件）按 Q1 未动，可经 `/speccode:reset` 的整体清理或手工删除。
- [x] (lite-engine-docs) 2026-12-02 lite-engine-docs 的七个取舍（控制器提案 `speccode/changes/lite-engine-docs/propose/design.md`「Open Questions」；2026-12-02 经用户确认，按推荐项）：Q1 引擎 verb 定稿——推荐退役 `resolve-speccode-dir` / `resolve-worktree-dir` / `detect-remote`（verb 14 → 11、MCP tool 13 → 10、契约 3 → 4；prose 直接读 config 字段、用 `git remote get-url` 与 `command -v`），`plugin-root`（宿主未报告 skill base 时的兜底）与 `backup-config`（轮转保留 5 份）保留，锚点段换一行（删 `resolve-worktree-dir`、补一直缺失的 `backup-config` 降级行）；备选 A：14 个全留只写文档；备选 B：连 `plugin-root` 也退。Q2 lite 说明的落点——推荐 README 的 Install 段加「能力 × 完整引擎 / lite」速览表并深链 DESIGN §11 的按命令详表（README 仍 15 段，遵守「门面速览 + 深链」）；备选：README 新开一段（16 段）。Q3 demo——推荐用本机已有的 vhs 按新流程重录 GIF（init → creating-feature → creating-worktree → status → finishing-worktree → finishing-feature）；备选：去掉 GIF 只留 transcript（需改三件套规格）。Q4 DESIGN §8「Memory」——推荐原位替换为「清单即簿记」（§1–§14 节号不变）；备选：删除并重排节号。Q5 风险表——推荐 R2 / R9 / R12 保留编号并标注「已随 state 退役」，新增 R14（单子变更沿用父标题、分支上带父清单副本）与 R15（feature 归档后残留的子变更 worktree）；备选：重排编号。Q6 小修并入——推荐把 init 的下一步提示（改指 creating-feature）、四个编排命令的逐命令 lite 拒绝语、八个文档流命令的 `<W>` 定义、reset 的拒绝语、host-mapping 的升级提示并入本子变更；备选：拆成独立 chore。Q7 status 的两个已知角落（Q5 的 R14 / R15）——推荐只在风险表记录，不加命名空间兜底（「分支名以 `worktree/` 开头即判子变更」与已确认的「位置判定不看分支名」冲突）；备选：加兜底。定层 Tier 2（writing-plans + SDD）。
