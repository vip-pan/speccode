# Tasks: octopus-submodule-guard

> Tier 1:`/speccode:applying` 逐条实现,完成一条勾一条;全部完成后经 requesting-code-review。基线:main 全量 296(`d0e57b2`)。

## A. 正文与守卫

- [x] A1 `skills/finishing-feature/SKILL.md`「PR 阶段的修正」第 2 步:同步 pull 发起前先探测 `git config --get pull.twohead`;`octopus` → 第一次 pull 用 `git -C <feature worktree 根> -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>`,删「重跑」句;非 `octopus` → 裸 pull;「非零而无 `MERGE_HEAD`」兜底只留非 octopus 形态;保留「检出未必原样」告诫。`tests/cli.test.mjs` 的逐块钉子按新文重建(#90 的形态:引言、界限五块、七步逐块相等,节尾锚到下一节完整标题行)。
- [x] A2 `skills/testing/SKILL.md`「合入」:两处合并发起前先查 `git -C <测试 worktree> config --get pull.twohead`;`octopus` → 第一次合并就以 `git -C <测试 worktree> merge -s ort --no-ff --no-edit <分支>` 发起(不改用户配置,不先裸合并再重跑——与决策 1 同款);非 `octopus` → 现有分支不变。(评审 F5:由「被拒后重跑」统一为探测先行。)其钉子同步。
- [x] A3 演练(`tests/cli.test.mjs`):octopus 组期望序列改「probe → named pull → status」;新增子模块三态(带未提交改动 / 未初始化 / 无子模块对照)断言损害不发生;对照形态(非 octopus)命令序列与损害面不变。全部用 `GIT_ENV` 隔离,octopus 写临时全局文件。
- [x] A4 规格 delta(syncing 用):`git-workflow-lifecycle`「finishing-feature 单 PR 流程」同步子句与「同步的 pull 没有正常结束」场景改探测先行;`test-branch-loop`「真实合并与冲突处理」加 octopus 场景(探测先行:`octopus` → 第一次合并就以 `-s ort` 点名策略发起,与决策 1 同款)。主规格钉子 syncing 之后补(照 J 的 D1:从合并后的主规格按锚点切 + 相邻断言)。
- [x] A5 `CHANGELOG.md`:`[Unreleased]` 一条中文条目(不写英文摘要行)。

## B. 验证与评审

- [x] B1 全量 `node --test ./tests/*.test.mjs`(普通环境 + 敌意全局文件形态,基线 296)。
- [x] B2 code review:requesting-code-review(BASE = propose 提交..HEAD)→ 结论与处理见「评审处理」。

### 评审处理(2026-12-06,最终 Approved)

- 首轮 **With fixes**(F1-F7):F1 限定词缺失遍及正文/钉子/delta、F2 CHANGELOG 两条条目黏行、F3 演练场景 15 措辞与断言、F4 提案净增条数不实、F5 testing 与决策 1 不对称(被拒后重跑)、F6 recursive 误称 ort 的别名、F7 清单概要旧表述。修复波 `50d19dc`:F1 在五个位置补 `submodule.recurse=true` 限定并删「悬空 `.git`」句;F5 统一为探测先行(testing 第一次合并就 `-s ort` 点名);F3/F4/F6/F7 同场。- 复审 **With fixes**:F2 未解(上一轮我看错自己的检查输出——两条条目确实黏在物理行 3)、F3 残余(两次编辑叠加的冗余段)、N1 提案 Why §1 漏改、N2 tasks A4 措辞未跟、F7 残余(动机行另一处)。修复波 2 `e377750`:F2 在真实接缝拆行(`awk` 逐行验证 2517 + 806 字符)、F3 删冗余段与引用已证伪形态的 `notEqual(128)`、N1/N2/F7 补齐。
- 确认轮 **Approved**:六项逐一核实;套件在一次性副本 296 / 296(取回 21 个 tag)。遗留一条无害冗余(status 断言在场景 15 出现三次),不改。
- 实测修正两条记录(0b6b43c):静默还原需要 `submodule.recurse=true`(不带时留 ` M sub`、子模块改动幸存);2026-12-04 记录的「128 + 悬空 `<子模块>/.git`」形态未复现(拒绝发生在碰子模块之前,exit 2)。


## 合并后动作(仓库外执行,不属于本变更的实现,不设勾选)

- 无。合并不触发发布;`NPM_TOKEN` 已退役,发布路径为 OIDC(与本变更无关)。
