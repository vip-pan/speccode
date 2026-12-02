# Design: testing

## Context

- 已落地(feature-worktree、landing):每个需求一个 feature 分支,子变更 `worktree/<父编号>-<标题>` 从 feature 分支切出、全部实现在子变更里;`finishing-worktree` 用 squash 把子变更落回 feature 分支(带 `Speccode-Sub` trailer),`finishing-feature` 门禁后 feature → trunk 一次 PR。子变更在各自 worktree 里开发,彼此第一次「合在一起」就是落地那一刻。
- 探索定稿(2026-11-29,用户确认):测试分支循环是 archiving 与 finishing-worktree 之间的**独立可选命令**,不是 hooks;用**原始提交真实合并**;测试分支可随时从 trunk 重建;测试来源问一次记进清单;测试 worktree 由 speccode 按需创建、复用。
- **实测(2026-11-27/29 初测,2026-12-01 复测,临时仓库,git 2.50.1)**:子变更反复 `merge --squash` 进测试分支,修复碰到自己新增的行时第二轮冲突(add/add,对照组复现:`CONFLICT (add/add): Merge conflict in a.txt`);`merge --no-ff` 真实合并反复进行是干净的(再合并只带入新提交,测试分支历史 = 原始提交 + 合并提交);「squash 落 feature + 真实合并进测试分支」混用也干净(落地后把 feature 分支再合进测试分支无冲突——squash 与原始提交改动相同);`reset --hard` 回 trunk 后重合干净。
- **现状核对(2026-12-01)**:
  - `parse-branch` 拒绝 `test/…`(未知分支类型)——测试分支名不在编号命名规则之内,不能也不必经它解析。
  - 对账规则 ②:`worktree_dir` 下任何 state 未登记的 worktree 都是孤儿(`lib/reconcile.mjs` 第 42–45 行)——测试 worktree 放在 `worktree_dir` 下就会被每个入口的对账报成孤儿。
  - hooks 事件枚举固定 14 个(`lib/hooks.mjs`;`tests/hooks.test.mjs` 断言恰好 14)。
  - `finishing-worktree` 写「按标记文件探测测试命令(既有探测表)」,但仓库里没有这张表;本仓 `package.json` 没有 `scripts.test`,测试命令只在 AGENTS.md 里写着 `node --test ./tests/*.test.mjs`。
  - 清单模板的状态词已含 `testing`(「测试分支循环中」),没有任何命令使用它;`finishing-feature` 门禁只接受 `done` / `cancelled`。
  - reset 现行规则「路径位于 `resolve-worktree-dir` 解析目录之下 或 曾在 state 登记」已经覆盖测试 worktree 与 `test/…` 分支(整体清理时一并移除)。
  - `finishing-worktree` 回写清单时把该行直接置 `done`,不看它之前是什么状态——`testing` 行落地时无需额外处理。

## Goals

- 在飞的子变更能在落地之前一起跑过:真实合并进一个基于 trunk 的测试分支,在专用 worktree 里测试。
- 测试分支可丢弃、可随时重建,永远不是事实来源;冲突与修复回到子变更 worktree 与 feature 分支解决。
- 测试来源与测试命令问一次、记在清单里,之后无人值守地按记录执行。
- 引擎改动最小:只动对账的孤儿排除与 hooks 事件枚举。

## Non-Goals

- 测试结果的长期记录(每次运行的结果只在报告里;git 历史在测试分支上,重建即丢弃)。
- status 对测试分支的展示、清单状态词的最终定稿(checklist-status)。
- state-less 的 reset 识别规则(remove-state-memory)。
- README / DESIGN 的描述与 lite 边界重画(lite-engine-docs)。
- CI 结果的轮询等待(没有 CI verb;推送后提示用户自行查看并回报结果)。

## Decisions

### D1 测试 worktree 与分支:每仓库一个,靠路径识别

- `<测试 worktree>` = `<worktree_dir>/test/` 的绝对路径(`worktree_dir` 相对时是 `<主仓根>/<worktree_dir>/test/`,绝对时是 `<worktree_dir>/test/`);分支固定 `test/<default-branch>`(如 `test/main`),**不带编号**,不是 feature 也不是子变更,不登记 state。
- 基点 = trunk 的最新:`git -C <主仓根> fetch origin <default-branch>`(无远端或 fetch 失败时用本地 `<default-branch>`,并说明)。
- 首次:`git -C <主仓根> worktree add <测试 worktree> -b test/<default-branch> <trunk tip>`;已存在则复用(不论本轮是否走了「重建」)。
- 识别 = 路径(`<worktree_dir>/test/` 下)+ 分支名 `test/<default-branch>`;对账 MUST NOT 把它计为孤儿(引擎排除)。
- 并行的大需求共用这一个测试 worktree:要隔离时用「重建」+ 子集选择(见 D2、D7)。
- 其他 speccode 命令 MUST NOT 在测试 worktree 里运行(文档操作会落到可丢弃的分支上);testing 自己跑测试命令时用子 shell `(cd <测试 worktree> && <测试命令>)`,其余步骤 MUST NOT 把 shell 的 cwd 切进测试 worktree。
- 判定复用前先 `git -C <主仓根> worktree prune`(手工删掉目录的条目会残留为 prunable),比较路径前对 `<测试 worktree>` 取 realpath(Task 3 审查)。

否决的备选:每个 feature 一个测试 worktree(`<worktree_dir>/test/<父标识>`)——并行隔离更彻底,但与定稿原话(`<worktree_dir>/test/`、分支不带编号)不一致,且多一套命名与识别规则。

### D2 合入对象与顺序

- feature 的确定:当前检出的分支经 reconcile 返回的 `features` 条目(不依赖 `parse-branch`——它拒绝 `test/…`,且本命令不需要它)——在子变更 worktree 里 → 它的 `merge_target`(过渡期 state;没有 `merge_target` 的子变更 → 报错退出);在 feature worktree 里 → 本身;在主仓检出且分支是旧式集成分支 → 本身;判定不了(trunk 或其他分支)→ 列出候选(`kind:"integration"` 的条目)让用户选。
- 「在飞子变更」= 清单状态 ∉ {`done`, `cancelled`} 的行里,分支存在、且 feature 分支上没有它的 `Speccode-Sub` trailer(锚定正则,同 landing)的那些。默认全部;菜单允许用户只选一部分(多选)。
- 合入顺序 = 清单行顺序(行按依赖排好);真实合并不依赖顺序。
- 子变更 worktree 有未提交改动 → 提示「未包含在测试里」(合入的是分支上已提交的内容),不阻断。
- **合入前先真实合并 feature 分支**(测试分支 = trunk + feature 分支 + 所选在飞子变更;在飞为空时可只测 feature 分支现状)——见 D11。

### D3 真实合并;冲突即停

- 每个子变更:`git -C <测试 worktree> merge --no-ff --no-edit <子变更分支>`。MUST NOT 对测试分支 `merge --squash`(实测反复 squash 会 add/add 冲突)。
- 冲突 → `git -C <测试 worktree> merge --abort`,报告冲突的子变更与文件,停止。建议:先经 `/speccode:finishing-worktree` 落地其中一个子变更(落地时的 squash 会在 feature 分支上把冲突真正解决),落地后改选重建(第 3 项)再重跑 testing(见 D11)。测试分支 MUST NOT 承载冲突解决提交——它是可丢弃的,重建就没了。
- 合入完成触发 `onTestMerged`(payload:`feature_branch`、`worktree_branches`、`test_branch`)。
- 非冲突的合并失败(没有未合并文件)不当冲突处理——见 D11。

否决的备选:在测试 worktree 里解决冲突——解决结果只存在于可丢弃的分支上,落地时还要再解决一次,且容易让人误以为冲突已经处理。

### D4 测试来源与测试命令:问一次,记进清单

- 清单「约定」段由模板预置两条:`- **测试来源**:…`、`- **测试命令**:…`(初值是占位说明)。testing 首次运行(两条仍是占位)时询问:来源多选(本地运行 / 推送后 CI / 人工测试,至少选一项;都不选 → 只合并不测试,报告后退出)、测试命令按下表探测后请用户确认或改写;写回清单并带路径限定提交(`docs(speccode): checklist <父 slug> - test conventions`)。`--ask` 重新询问。
- 测试命令探测表(在测试 worktree 根按标记文件,先命中先用;均无 → 询问):

| 标记 | 命令 |
|---|---|
| `package.json` 且 `scripts.test` 存在 | `npm test` |
| `package.json` 且存在 `tests/*.test.mjs` | `node --test ./tests/*.test.mjs` |
| `Cargo.toml` | `cargo test` |
| `go.mod` | `go test ./...` |
| `pyproject.toml` / `pytest.ini` / `setup.cfg` | `pytest` |
| `pom.xml` | `mvn test` |
| `build.gradle` / `build.gradle.kts` | `./gradlew test` |

- 回写位置与 creating-worktree / finishing-worktree 同一纪律:编号 feature 在 feature worktree 里改,旧式集成分支在主仓检出里改(路径限定提交);回写前该文件有未提交改动 → 报告并请用户处理。

### D5 测试执行与结果

- 本地运行:`cd <测试 worktree> && <测试命令>`;失败 → 展示摘要(前若干条失败),停止,不推送。
- 推送后 CI:`git -C <主仓根> push -u origin test/<default-branch>`(本轮重建过 → `--force-with-lease`);不轮询——打印查看方式(`gh run list --branch test/<default-branch>` / GitLab 流水线页)并请用户回报结果。
- 人工测试:请用户在 `<测试 worktree>` 里测试并回报结果。
- 所选来源全部通过 → 「测试通过」;任一失败或用户中止 → 「测试未通过」。每个来源出结果时触发 `onTested`(payload:`feature_branch`、`test_branch`、`source`、`result`)。
- 结果只报告,不写进清单。

### D6 状态:合入即翻 `testing`

- 合入成功后,把每个被合入子变更的清单行翻成 `testing`(已是 `testing` 则不动;`done` 的行不会出现在合入对象里),路径限定提交(`docs(speccode): checklist <父 slug> - testing <子 slug>…`)。回写失败 MUST NOT 回滚合并,报告并提示手工补行。
- 测试通过 → 引导对每个子变更执行 `/speccode:finishing-worktree`(落地时翻 `done`)。测试未通过 → 行保持 `testing`;修复在子变更 worktree 里做,提交后重跑 testing(真实合并只带入新提交)。
- `finishing-feature` 门禁只接受 `done` / `cancelled`,`testing` 行会拦住终局——符合「还没落地」。

### D7 重建与 D8 清理

- 重建(菜单第三项,或测试分支不存在时):取 trunk 最新 → `git -C <测试 worktree> reset --hard <trunk tip>`(测试 worktree 归 speccode 管,未提交改动一并丢弃,执行前 MUST 提示)→ 询问是否 `git -C <测试 worktree> clean -fd`(默认否)→ 再按 D2–D3 合入。重建后测试分支上之前的历史丢弃。
- 清理(`--clean`,或用户显式要求):`git -C <主仓根> worktree remove --force <测试 worktree>` → `git -C <主仓根> branch -D test/<default-branch>` → 询问是否删远端 → `git -C <主仓根> worktree prune`。reset 的整体清理按现行路径规则覆盖它,不另改 reset。

### D9 引擎改动(仅两处)

- `lib/reconcile.mjs`:orphan 规则 ② 排除路径在 `<worktree_dir>/test/` 之下的 worktree(路径识别,不看分支名);配单测。remove-state-memory 移除对账时这条排除随之消失,识别改由 testing 命令自身(纯路径)承担。
- `lib/hooks.mjs`:`HOOK_EVENTS` 加 `onTestMerged`、`onTested`(14 → 16);`tests/hooks.test.mjs` 的「恰好 14」改 16。

### D10 路由与探测表的去向

- `subagent-driven-development` / `executing-plans` 的收尾路由:archiving 之后提示「可选:`/speccode:testing`」,再 finishing-worktree;auto 模式 MUST NOT 自动衔接(testing 需要用户在场选来源、处理结果)。
- `finishing-worktree` 的「既有探测表」改为「探测表见 `/speccode:testing`」(一处措辞,不改行为)。

### D11 Task 3 审查后的修订(2026-12-01,控制器裁决;已落进 skill 正文与守卫)

- **先合入 feature 分支**:测试分支 = trunk + feature 分支(全部已落地子变更)+ 所选在飞子变更——「合入」先以同样的真实合并把 `<feature 分支>` 合入(「Already up to date」即已包含),再合入所选子变更。理由:在飞子变更是从某个较早的 feature 切点切出的,只合在飞分支会漏掉切点之后落地的兄弟子变更;先合 feature 分支后,被测内容就是「在飞子变更现在落地的话 feature 分支的样子」,冲突建议「先落地其一再重跑」也能把刚落地的内容带进测试分支,且不用动用户的子变更分支。在飞子变更为空时询问是否只测 feature 分支现状(发 PR 前的集成测试)。
- **合入 feature 分支这一步的冲突单独处理**(Task 3 复审 N1):复用的旧测试分支里残留着其后已落地(或本轮先合入)的子变更原始提交时,落地其中一个再重跑会在这一步再次冲突(A 的原始提交 vs B′)——`merge --abort`,建议改选重建(第 3 项),MUST NOT 给出落地子变更的建议;重建后仍冲突 = feature 分支落后于 trunk → 建议先把 trunk 合进 feature 分支或 rebase。只合入 feature 分支的路径(在飞为空):通过 → 引导 finishing-feature;未通过 → 引导经 creating-worktree 开修复子变更。第 2 项的「被合入的子变更」按清单分支列过滤 `branch --merged` 的结果;测试约定与清单完全相同时不提交。
- **非冲突的合并失败**:合并非零退出但 `diff --name-only --diff-filter=U` 为空(通常是测试 worktree 里的未提交改动挡住了合并)→ 报告并建议改选重建,MUST NOT `merge --abort`。
- **测试约定的缺失与空选**:清单里没有「测试来源」「测试命令」两条(模板加占位之前建立的清单,如旧式 feature)→ 视同占位,询问后在「约定」段末尾补上;来源一个都不选 → 不询问命令、不写回清单(占位保留,下次仍询问)。
- **状态回写不空提交**:本轮没有行被翻转(都已是 `testing`)→ 跳过提交;无变化的路径限定提交会以 nothing to commit 退出非零,那不是回写失败。
- **重建的时点**:「重建」在「测试 worktree」创建/复用之后执行;本轮首次创建的测试 worktree 已在 trunk tip 上,视同已重建;MUST NOT 对不存在的目录执行 `git -C <测试 worktree>`。
- **CI 推送的重试**:`--force-with-lease` 不再绑定「本轮重建过」这种会话记忆——普通推送被拒(non-fast-forward,远端是此前某轮重建前的历史)时加 `--force-with-lease` 重推一次。
- **执行顺序与第 2 项**:来源按固定顺序执行(本地运行 → 推送后 CI → 人工测试),本地失败不推送的护栏依赖它;「只重跑测试」的「被合入的子变更」取测试分支上已包含的子变更分支,并说明其后的新提交不在被测内容里。
- **零散**:判定复用前先 `git -C <主仓根> worktree prune` 并对 `<测试 worktree>` 取 realpath;条目没有 `merge_target` 的子变更(直接以 trunk 为目标)→ 报错退出;本地测试命令用子 shell `(cd <测试 worktree> && …)`。

## Risks

- **R1 测试分支被当成事实来源**:有人在上面改代码。→ 缓解:正文与报告都写明它可丢弃;冲突不允许在测试 worktree 里解决;重建即丢弃。
- **R2 并行需求共用一个测试分支**:A 的半成品混进 B 的测试。→ 缓解:重建 + 子集选择;每个 feature 的测试通常在自己的一组子变更之间。
- **R3 CI 来源推送 `test/<default-branch>` 到远端**:重建后要强推。→ 缓解:`--force-with-lease`;删远端分支纳入清理的询问。
- **R4 在测试 worktree 里运行其他 speccode 命令**:文档操作落到可丢弃分支上。→ 缓解:testing 正文要求离开该目录再做后续步骤;`parse-branch` 拒绝 `test/…` 使创建/收尾类命令自行退出。
- **R5 `testing` 状态词的最终归属**:checklist-status 定稿状态词时可能改名。→ 缓解:翻转集中在一处命令,改名只动 testing 与模板。

## Open Questions

以下四项向用户提出后先按推荐项写成,2026-12-01 经用户确认(清单变更记录已勾选):

- **Q1 测试 worktree 与分支的粒度**——推荐:每仓库一个,`<worktree_dir>/test/` + `test/<default-branch>`(D1;与探索定稿原话一致)。备选:每个 feature 一个(`test/<父编号>`,隔离更彻底,多一套命名)。
- **Q2 测试分支上出现冲突怎么办**——推荐:`merge --abort` 后停止,建议先落地其中一个子变更再重跑(D3;测试分支永远可丢弃)。备选:在测试 worktree 里解决并提交到测试分支。
- **Q3 状态与记录**——推荐:合入即翻 `testing`;来源与命令问一次记在清单「约定」段;每次运行的结果只报告不记录(D4、D6)。备选:不翻状态(行保持 `in_progress`),或每次运行都往清单追加一条测试记录。
- **Q4 引擎改动**——推荐:对账排除测试 worktree(必须,否则处处报孤儿)+ `onTestMerged`、`onTested` 两个通知事件(D9)。备选:只做对账排除、不加事件(hooks 拿不到测试结果)。
