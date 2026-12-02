---
tier: 2
---

# Proposal: checklist-status

> **提案确认状态**:proposing 阶段向用户提出的四个取舍先按控制器的推荐项写成,2026-12-01 经用户确认(见 design.md 的「Open Questions」):变更记录条目用 `(<子 slug>)` 标签归属到子变更;驳回的条目保留并标「已驳回:」;过渡期 state 行在 status 里作为单独标注的块保留;取消子变更先清理再改行。已确认,进入 writing-plans。

## Why

清单已经是需求的单一事实来源,但它的两半还没接上:

- **变更记录**只在约定里写了规则(「与变更在同一个 commit 写全」「`- [ ]` 待确认」「子变更落地前本子变更、发 PR 前全表须清零」),没有任何命令执行这两道门禁——本仓清单里此刻就有 3 条待确认条目,`finishing-worktree` 与 `finishing-feature` 都不会看它们;条目也没有机器可读的归属,「本子变更的待确认条目」无从判定。
- **`/speccode:status`** 仍按 state 渲染(`state/branches/` 的分支列表、`pending_operation`、children 状态树、滞留记忆),而状态与进度的真源已经变成清单文档 + trailer:`testing` 行、清单与 trailer 的不一致、待确认条目、测试分支——status 一概看不到;子变更 worktree 里也读不到父清单的实时状态。定稿要求 status「按位置自适应、全部只读派生」。

## What Changes

- **新增 变更记录的条目规则**:条目形如 `- [ ] (<子 slug>) <日期> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到一个子变更,无标签 = feature 级;表格的增/改/删与其记录条目在 feature 分支的同一个提交里写全;确认 → `- [x]`,驳回 → `- [x]` 并以「已驳回:」开头写明后续处理(条目保留)。模板的「约定」段预置这条规则,以及「状态表各状态由谁回写」的说明。
- **两道确认门禁**:`finishing-worktree` 在落地前(squash 与 trunk 两条路径都在内)读 feature 分支上的清单,带本子变更 slug 的 `- [ ]` 条目非空 → 阻止并列出,提示先在 feature 分支上确认或驳回;`finishing-feature` 的门禁加一条:全表任何 `- [ ]` 条目 → 阻止并列出。两者都 MUST NOT 自动改清单;无清单的旧式 feature 跳过。
- **取消子变更的规则**:行改 `cancelled` 与记录条目同一提交;其 worktree / 分支若还在,先经 `finishing-worktree` 的丢弃路径清理;已落地(`done`)的子变更不能取消,只能新增子变更修正。
- **`/speccode:status` 重写为按位置自适应的只读报告**:子变更 worktree 内 → 自身阶段(清单行 + 落地 trailer + 是否已归档)+ 经 `git show` 实时读取的父清单(状态表 + 待确认条目)+ 下一步;feature 内(feature worktree / 旧式集成分支检出)→ 清单进度、清单与 trailer 的一致性(与 finishing-feature 门禁同一套判定,只读)、全部待确认条目、在飞子变更的 worktree、测试分支状态、下一步;trunk 或其他位置 → 在飞 feature 总览(清单进度、待确认数、worktree 是否在),按 feature 归并子变更 worktree。过渡期:对账的 orphans / conflicts、`lint-state` 警告、滞留记忆作为单独标注的「过渡期(state 仍在)」块附在派生报告之后,lite 模式只给派生报告。
- **`/speccode:testing` 的一处引导修正**(首次真实使用发现):只合入 feature 分支的路径「通过 → 引导 finishing-feature」在还有 `planned` 行时过早 → 改为「还有 `planned` 行 → 引导下一个子变更经 creating-worktree;否则 finishing-feature」。
- **不做**:移除 state / reconcile / memory(remove-state-memory——届时 status 的过渡期块随之消失);init / reset 的 trunk 限制(remove-state-memory);README / DESIGN(lite-engine-docs);清单状态词表不变(`planned` / `in_progress` / `testing` / `done` / `cancelled`,testing 已为 `testing` 提供了写入者)。

## Capabilities

### New Capabilities

- 无新 capability;「变更记录与确认门禁」作为 `feature-checklist` 的 ADDED requirement。

### Modified Capabilities

- `feature-checklist`:新增「变更记录与确认门禁」;「清单结构」的约定段预置条目规则;「子变更状态表」补取消规则与各状态的写入者。
- `git-workflow-lifecycle`:「status 状态总览命令」改为三处位置的只读派生报告;「finish 阻塞门禁」加全表待确认条目门禁;「finishing-worktree 测试验证与选项菜单」加本子变更待确认条目门禁;「大需求父实体与集成分支」的进度板改为按清单与 trailer 派生。
- `test-branch-loop`:「测试执行与结果」的只合 feature 分支路径按剩余 `planned` 行引导。
- `speccode-config-management`:「对账算法」不再把 status 列为入口对账的命令(status 在派生报告之后、过渡期块里对账,lite 模式不对账)。

## Impact

- **Skills**:`status`(整文件重写);`finishing-worktree`(加一节「确认门禁」,两条路径共用);`finishing-feature`(门禁由 3 条变 4 条,新条目为第 2 条);`testing`(一处引导);`creating-feature` 的模板(约定段 +2 行说明)。
- **Engine**:预计零改动。所需 verb 均已存在:`read-config`、`parse-branch`、`reconcile`(过渡期)、`default-branch`、`resolve-worktree-dir`、`lint-state` / `list-memory`(过渡期块)。清单读取、trailer 检测、在飞 feature 发现都是纯 git。
- **Specs**:上述 4 份主规格的合并(1 块 ADDED + 8 块 MODIFIED)。
- **Docs**:AGENTS.md 的关键不变量(加「变更记录条目与确认门禁」一条;status 条目改写)、CHANGELOG(BREAKING:status 输出改版;Added:确认门禁)。
- **Tests**:`tests/cli.test.mjs` 新增守卫(status 三处、两道门禁的句子与顺序、模板说明)+ 真实临时仓库演练(带标签的待确认条目如何被解析与归属;门禁在有/无待确认条目时的判定;在飞 feature 的发现——编号 feature 与带清单的旧式分支)。基线 324。
- **过渡期已知取舍**:status 的 state 行保留为过渡期块;本仓清单里 3 条无标签的待确认条目按 feature 级处理(拦 finishing-feature 的 PR,不拦后续子变更的落地)。
