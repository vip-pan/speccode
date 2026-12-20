# test-branch-loop Specification

## Purpose

测试分支循环:在子变更落地之前,把 feature 分支与在飞的子变更以原始提交真实合并进一个基于 trunk、可丢弃、可随时重建的测试分支(被测内容 = trunk + feature 分支 + 在飞子变更),在 speccode 自管的测试 worktree 里按清单记录的测试来源做集成测试。测试分支永远不是事实来源;冲突与修复回到子变更 worktree 与 feature 分支解决。

## Requirements

### Requirement: 测试 worktree 与测试分支

以下关于 trunk 基准、重建及其冲突建议、三项菜单、临时目标推送与删除的规则和场景仅适用于未配置 test_branch 的临时模式。配置共享目标时 MUST 执行「共享目标保护」要求，其他通用规则继续生效。

speccode SHALL 为每个仓库维护至多一个测试 worktree,路径固定为 `<worktree_dir>/test/`(绝对路径:`worktree_dir` 相对时为 `<主仓根>/<worktree_dir>/test/`),分支固定为 `test/<default-branch>`(如 `test/main`),基点为 trunk 的最新提交(先 `fetch`,失败时用本地 trunk 并说明)。测试分支 MUST NOT 带编号;`parse-branch` 对它的结果 MUST NOT 被任何命令依赖。首次使用时路径与分支均须空闲， `/speccode:testing` MUST 以 `git -C <主仓根> worktree add <测试 worktree> -b test/<default-branch> <trunk tip>` 创建，单次设置 `GIT_REFLOG_ACTION=speccode-temp-test:refs/heads/test/<default-branch>`。临时复用、重建或清理前 MUST 同时核实真实路径、分支及 HEAD reflog 最早非空说明为该标记加 `: updating HEAD`。手工检出、记录缺失、单独残留分支或曾属共享的检出即使配置已移除也须保留并停止。测试 worktree 由路径识别位置,`status` 的「未登记的 worktree」行与 `reset` 的在飞检查 MUST NOT 把它计入。其他 speccode 命令 MUST NOT 在测试 worktree 内运行;testing 自身在测试 worktree 内只执行测试命令,并 MUST 在后续步骤前离开该目录。

#### Scenario: 首次运行创建测试 worktree
- **WHEN** `<worktree_dir>/test/` 与对应本地分支均不存在,用户执行 `/speccode:testing`
- **THEN** 命令 MUST 以 `git -C <主仓根> worktree add … -b test/<default-branch> <trunk tip>` 创建它,基点为 trunk 最新提交

#### Scenario: 再次运行复用
- **WHEN** 测试 worktree 已存在且通过归属检查,用户再次执行 `/speccode:testing`
- **THEN** 命令 MUST 复用它,MUST NOT 另建第二个测试 worktree 或分支

#### Scenario: 测试 worktree 不是事实来源
- **WHEN** 已核实的临时测试分支上有未提交改动,用户选择「重建后合入并测试」
- **THEN** 命令 MUST 先提示这些改动将被丢弃,再执行重建

### Requirement: 真实合并与冲突处理

以下关于 trunk 基准、重建及其冲突建议、三项菜单、临时目标推送与删除的规则和场景仅适用于未配置 test_branch 的临时模式。配置共享目标时 MUST 执行「共享目标保护」要求，其他通用规则继续生效。

`/speccode:testing` MUST 把所选子变更分支逐个以 `git merge --no-ff --no-edit <子变更分支>` 合并进测试分支,MUST NOT 对测试分支执行 `merge --squash`。合入子变更之前 MUST 先以同样的真实合并把 feature 分支合入测试分支(已包含则跳过)——测试分支 SHALL 为 trunk + feature 分支(全部已落地子变更)+ 所选在飞子变更;在飞子变更为空时 MUST 询问是否只测 feature 分支现状,用户确认则只合入 feature 分支后执行测试,否则退出。合入对象 SHALL 为清单状态 ∉ {`done`, `cancelled`}、分支存在、且 feature 分支上没有其 `Speccode-Sub` trailer 的子变更;默认全部,用户可选择子集;顺序为清单行顺序。合并冲突时命令 MUST `merge --abort`、报告冲突的子变更与文件并停止,MUST NOT 在测试分支上提交冲突解决;合并非零退出但没有任何未合并文件(不是冲突)时 MUST NOT `merge --abort`,MUST 报告并建议重建;建议为先经 `/speccode:finishing-worktree` 落地其中一个子变更,再重建(第 3 项)后重跑——复用的测试分支里留着先合入的那个子变更的原始提交,不重建会在合入 feature 分支这一步再次冲突。合入 feature 分支这一步的冲突 MUST 单独处理:`merge --abort`,报告「feature 分支合入测试分支冲突」与文件并停止,建议改选重建;重建后仍冲突(feature 分支落后于 trunk)→ 建议先把 trunk 合进 feature 分支或 rebase 再重跑;这一步 MUST NOT 给出落地子变更的建议。合入完成后 MUST 触发 `onTestMerged`。

#### Scenario: 真实合并保留原始提交
- **WHEN** 子变更 `worktree/a1b2c3d4-cart` 有 3 个提交,被合入测试分支
- **THEN** 测试分支的历史 MUST 含一个合并提交与这 3 个原始提交,MUST NOT 是一个 squash 提交

#### Scenario: 追加提交后再合并不冲突
- **WHEN** `worktree/a1b2c3d4-cart` 已合入过测试分支,其后在子变更 worktree 里又提交了一个修复(改到自己新增的行)
- **THEN** 再次合入 MUST 只带入新提交且不产生冲突

#### Scenario: 冲突即停
- **WHEN** 合入 `worktree/a1b2c3d4-payment` 时与已合入的 `worktree/a1b2c3d4-cart` 冲突
- **THEN** 命令 MUST `merge --abort`、保持测试分支干净、报告冲突的子变更与文件,并建议先落地其中一个子变更

#### Scenario: 先合入 feature 分支
- **WHEN** 子变更 `worktree/a1b2c3d4-cart` 是从 feature 分支的较早提交切出的,其后 `worktree/a1b2c3d4-pay` 已落地到 feature 分支
- **THEN** 合入 cart 之前命令 MUST 先把 feature 分支(含 pay 的落地提交)真实合并进测试分支,被测内容 MUST 同时含 pay 与 cart

#### Scenario: octopus 配置下的合并直接点名策略
- **WHEN** `git config --get pull.twohead` 输出 `octopus`(`submodule.recurse=true` 时被拒的 octopus 合并会静默还原子模块工作区的未提交改动,不留 stash、无提示;该配置未设置时留下脏条目 ` M sub`)
- **THEN** 每处合并 MUST 直接以点名策略的形式发起(`git merge -s ort --no-ff --no-edit <分支>`,MUST NOT 改用户的配置;MUST NOT 先裸合并再重跑——重跑发生在被拒合并的损害之后);两种形态退出非零都按「真实合并与冲突处理」的现有分支处理(有未合并文件 → 冲突即停,没有 → 非冲突的合并失败),重建对 octopus 配置无效,改名策略才是出路

#### Scenario: 非冲突的合并失败不当冲突处理
- **WHEN** 某次 `merge --no-ff` 非零退出,但 `git diff --name-only --diff-filter=U` 为空(测试 worktree 里的未提交改动挡住了合并)
- **THEN** 命令 MUST NOT 执行 `merge --abort`,MUST 报告并建议改选重建

#### Scenario: 落地其中一个后重跑在合入 feature 分支这一步冲突
- **WHEN** 子变更 A 与 B 冲突,用户落地了 B,未重建直接重跑(第 1 项),复用的测试分支里还留着 A 的原始提交
- **THEN** 命令 MUST 在合入 feature 分支这一步 `merge --abort` 并建议改选重建,MUST NOT 再建议落地子变更

#### Scenario: 已落地的子变更不再合入
- **WHEN** 清单里 `a1b2c3d4-cart` 的行是 `done`,feature 分支上有它的 `Speccode-Sub` trailer
- **THEN** 它 MUST NOT 出现在合入对象里

#### Scenario: 子变更 worktree 有未提交改动
- **WHEN** 某个将被合入的子变更的 worktree 有未提交改动
- **THEN** 命令 MUST 提示这些改动未包含在测试里,并继续(合入的是分支上已提交的内容)

### Requirement: 测试来源与测试命令

清单「约定」段 SHALL 含「测试来源」与「测试命令」两条(模板预置占位)。`/speccode:testing` 首次运行(两条仍为占位)时 MUST 询问测试来源(本地运行 / 推送后 CI / 人工测试,可多选,至少一项;都不选则只合并不测试)并请用户确认或改写探测到的测试命令,然后写回清单并带路径限定提交到 feature 分支;之后每次运行 MUST 直接读清单,`--ask` 时重新询问。两条在清单里缺失时 MUST 视同占位(询问后在「约定」段末尾补上);来源一个都不选时 MUST NOT 询问测试命令、MUST NOT 写回清单(占位保留)。测试命令 SHALL 按标记文件探测(先命中先用):`package.json` 有 `scripts.test` → `npm test`;`package.json` 且存在 `tests/*.test.mjs` → `node --test ./tests/*.test.mjs`;`Cargo.toml` → `cargo test`;`go.mod` → `go test ./...`;`pyproject.toml` / `pytest.ini` / `setup.cfg` → `pytest`;`pom.xml` → `mvn test`;`build.gradle` / `build.gradle.kts` → `./gradlew test`;均无 → 询问用户。`finishing-worktree` 的测试命令探测 SHALL 指向同一张表。

#### Scenario: 清单没有这两条时视同占位
- **WHEN** 清单建立于模板加占位之前,「约定」段里没有「测试来源」与「测试命令」
- **THEN** 命令 MUST 按首次运行处理(询问),并把两条补写进「约定」段。

#### Scenario: 首次运行询问并记录
- **WHEN** 清单「约定」段的测试来源与测试命令仍是占位,用户执行 `/speccode:testing`
- **THEN** 命令 MUST 询问来源、按标记文件探测命令并请用户确认,然后把两者写回清单并以带路径限定的提交落到 feature 分支

#### Scenario: 之后按记录执行
- **WHEN** 清单已记录测试来源为「本地运行、人工测试」与测试命令
- **THEN** 后续运行 MUST 不再询问来源,直接按记录执行

#### Scenario: 探测顺序
- **WHEN** 测试 worktree 根有 `package.json` 但没有 `scripts.test`,且存在 `tests/*.test.mjs`
- **THEN** 探测到的命令 MUST 是 `node --test ./tests/*.test.mjs`

### Requirement: 测试执行与结果

以下关于 trunk 基准、重建及其冲突建议、三项菜单、临时目标推送与删除的规则和场景仅适用于未配置 test_branch 的临时模式。配置共享目标时 MUST 执行「共享目标保护」要求，其他通用规则继续生效。

`/speccode:testing` SHALL 按记录的来源执行测试:本地运行 MUST 在测试 worktree 内执行记录的测试命令,失败时展示摘要并停止,不推送;临时推送与远端删除 MUST 核实配置仍缺省、origin 唯一推送与抓取地址一致、完整目标引用及其 SHA 或不存在状态，并向用户确认临时专用归属。同名、跟踪引用或移除配置均不能证明归属。共享或归属不明即停止。临时 CI 推送 MUST 以 `git -C <主仓根> push --force-with-lease=refs/heads/<测试分支>:<已确认 SHA> origin <已测 SHA>:refs/heads/<测试分支>` 锁定目标，新建留空期望值。即使本轮重建过也先按普通快进规则检查，已确认提交须为已测提交的祖先,MUST NOT 轮询,打印查看方式并请用户回报结果;人工测试 MUST 请用户在测试 worktree 内测试并回报结果。所选来源全部通过 SHALL 报告「测试通过」并引导对每个被合入的子变更执行 `/speccode:finishing-worktree`;只合入了 feature 分支(在飞为空)时 MUST 按清单引导:还有 `planned` 行 → 引导下一个子变更经 `/speccode:creating-worktree` 开始;没有 → 引导 `/speccode:finishing-feature`;任一失败 SHALL 报告「测试未通过」并停止。每个来源出结果时 MUST 触发 `onTested`(载荷含 `test_branch`、`source`、`result`)。来源 MUST 按固定顺序执行(本地运行 → 推送后 CI → 人工测试);临时快进检查被拒时，只有明确非快进且用户单独授权覆盖该确切 SHA 才允许重推一次。状态变化或实际推送被拒即停止;「只重跑测试」下「被合入的子变更」SHALL 取测试分支上已包含的子变更分支,并说明其后的新提交不在被测内容里。结果 MUST 只报告,MUST NOT 写进清单。

#### Scenario: 重建后的跨轮推送被拒
- **WHEN** 上一轮重建过测试分支但本地测试失败未推送,本轮普通快进检查明确非快进
- **THEN** MUST 单独确认覆盖指定旧 SHA，获准才可用原显式期望值重推一次，否则停止

#### Scenario: 本地测试失败即停
- **WHEN** 本地运行存在失败
- **THEN** 命令 MUST 展示失败摘要并停止,MUST NOT 推送测试分支

#### Scenario: 全部通过引导落地
- **WHEN** 所选来源全部通过
- **THEN** 命令 MUST 报告「测试通过」并引导对每个被合入的子变更执行 `/speccode:finishing-worktree`

#### Scenario: CI 不轮询
- **WHEN** 来源含「推送后 CI」且本地运行通过
- **THEN** 命令 MUST 推送测试分支、打印查看方式并等待用户回报结果,MUST NOT 自行轮询

#### Scenario: 只测 feature 分支现状且还有计划行
- **WHEN** 在飞子变更为空,用户确认只测 feature 分支现状,测试通过,而清单里还有 `planned` 行
- **THEN** 命令 MUST 引导下一个子变更经 `/speccode:creating-worktree` 开始,MUST NOT 引导 finishing-feature

### Requirement: 重建与清理

以下关于 trunk 基准、重建及其冲突建议、三项菜单、临时目标推送与删除的规则和场景仅适用于未配置 test_branch 的临时模式。配置共享目标时 MUST 执行「共享目标保护」要求，其他通用规则继续生效。

「重建」MUST 在测试 worktree 创建/复用之后执行;本轮首次创建的测试 worktree 视同已重建。「重建后合入并测试」SHALL 先取 trunk 最新提交,在测试 worktree 内 `git reset --hard <trunk tip>`(执行前 MUST 提示未提交改动将丢弃),询问是否 `git clean -fd`(默认否),再按合入规则合入所选子变更;路径和分支均空闲时 MUST 视同首次创建。仅限已核实归属的临时资源，`--clean` SHALL 依次 `git -C <主仓根> worktree remove --force <测试 worktree>`、`git -C <主仓根> branch -D test/<default-branch>`、远端归属核实且已确认 SHA 非空时询问是否删远端分支(用户同意才 `git -C <主仓根> push --force-with-lease=refs/heads/<测试分支>:<已确认 SHA> origin :refs/heads/<测试分支>`)、`git -C <主仓根> worktree prune`。`reset` 的整体清理 SHALL 先核验原配置与检出归属，只对已核实的临时资源强制清理，绝不删除远端。

#### Scenario: 重建丢弃旧历史
- **WHEN** 用户选择「重建后合入并测试」
- **THEN** 测试分支 MUST 指向 trunk 最新提交,其上原有的合并历史 MUST 被丢弃,随后再合入所选子变更

#### Scenario: 显式清理
- **WHEN** 用户以 `--clean` 运行且已核实临时检出归属
- **THEN** 测试 worktree 与本地 `test/<default-branch>` 分支 MUST 被移除,远端临时分支是否删除 MUST 经询问，远端变化即停止

### Requirement: 命令菜单

以下关于 trunk 基准、重建及其冲突建议、三项菜单、临时目标推送与删除的规则和场景仅适用于未配置 test_branch 的临时模式。配置共享目标时 MUST 执行「共享目标保护」要求，其他通用规则继续生效。

`/speccode:testing` 的菜单 MUST 恰好为三项:「合入并测试」(默认合入全部在飞子变更,可选择子集)、「只重跑测试」(不合并,测试分支已就位时按记录的来源重跑)、「重建后合入并测试」。清理 MUST NOT 出现在菜单中,仅经 `--clean` 或用户显式要求进入。命令 MUST NOT 自动被其他命令衔接执行(收尾路由只提示)。

#### Scenario: 菜单恰好三项
- **WHEN** 用户执行 `/speccode:testing`
- **THEN** 菜单 MUST 恰好含「合入并测试」「只重跑测试」「重建后合入并测试」,MUST NOT 含「清理」

#### Scenario: 收尾路由不自动衔接
- **WHEN** 处于 auto 模式且 archiving 刚完成
- **THEN** 路由 MUST 提示可选的 `/speccode:testing`,MUST NOT 自动执行它

### Requirement: 共享目标保护

存在 test_branch 时 MUST 从最新 origin 目标准备本地测试检出，仅提供合入测试和已有检出重测，禁止自动创建、重建、强推或删除共享远端。显式无效配置、主干、远端不可用、归属不明或本地存在不明独有改动必须停止，禁止退回临时流程。选择推送并确认后只向完整目标 ref 普通推送已验证的 SHA。未完成 CI 或人工验收时不得报告通过。

#### Scenario: 配置读取异常
- **WHEN** testing 或 reset 读取配置失败或现有文件无法解析为 JSON 对象
- **THEN** 完整引擎和 lite 均须在分流或清理前停止，禁止按缺省配置处理

#### Scenario: 同一检出被并发修改
- **WHEN** 首次推送、重试重置或再次推送前
- **THEN** 核对从本轮基准到被测提交的完整第一父链与逐次记录的合并提交和双亲，已包含的来源不产生新提交，任何意外变化立即停止

#### Scenario: 正常并发更新
- **WHEN** 同事已推进共享目标
- **THEN** 重新获取、合入同批提交并复验，最多自动重试一次，仍失败停止。禁止覆盖他人提交

#### Scenario: 合并冲突或远端被改写
- **WHEN** 共享合入冲突或检测到远端删除、改写
- **THEN** 冲突时中止当前合并，保留现场并报告，禁止强推或建议重建共享分支

#### Scenario: 清理与切换
- **WHEN** 执行 --clean、reset 或由临时切换至共享
- **THEN** 仅处理安全可移除的受管本地资源，禁止把历史临时内容直接推至共享目标或删除用户检出。共享检出移除前须确认本地分支的上游指向已核实的远端跟踪引用且其历史包含本地 tip，预检失败保留完整检出
