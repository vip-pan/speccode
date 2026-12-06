## MODIFIED Requirements

### Requirement: 真实合并与冲突处理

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
