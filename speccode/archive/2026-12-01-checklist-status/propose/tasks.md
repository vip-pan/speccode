# Tasks: checklist-status

> 本清单已由 plan/2026-12-01-checklist-status-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## A. 变更记录的条目规则与两道确认门禁

- A1 条目规则进模板:`skills/creating-feature/feature-template.md` 的「约定」段加「变更记录」规则(条目格式 `- [ ] (<子 slug>) <日期> …`、归属只看标签、无标签 = feature 级、确认 / 驳回的记法、两道门禁)与各状态的写入者说明;守卫钉住(五段不变)
- A2 `finishing-worktree` 加一节「确认门禁」(「推导进度」之后、「变更文档检查」之前,两条路径共用):`git -C <主仓根> show <目标分支>:speccode/features/<父 slug>/feature.md` → 「变更记录」段里 `- [ ] (<子 slug>)` 非空 → 阻止并列出;无标签的只提示数量;无清单跳过;MUST NOT 自动改清单
- A3 `finishing-feature` 门禁加「待确认门禁」(第 2 条):全表任何 `- [ ]` → 阻止并列出;无清单跳过
- A4 取消子变更的规则写进模板约定与规格(先丢弃路径清理,再改行 + 记录同一提交;`done` 不可取消)

## B. status 重写(按位置自适应的只读派生报告)

- B1 位置判定(按清单推导:当前分支带清单 → feature 内;被在飞 feature 的清单分支列收录 → 子变更内;否则总览):子变更内 / feature 内 / 总览
- B2 子变更内:自身阶段(清单行 + trailer + 归档 + 本子变更待确认)+ `git show` 读父清单(状态表 + 待确认)+ 下一步
- B3 feature 内:进度、清单与 trailer 一致性(只读)、待确认条目(标注归属)、在飞子变更 worktree、测试分支状态、下一步
- B4 总览:在飞 feature(编号 feature 分支 ∪ 带清单的旧式分支)每 feature 一行 + 归并子变更 worktree + 测试分支;无在飞 feature 的提示;不列已归档
- B5 过渡期块(对账 orphans / conflicts、`lint-state`、滞留记忆)单独标注置于派生报告之后;lite 模式只给派生报告;MUST NOT 调用写 verb(对账 `--advance-pr` 除外)、MUST NOT 改清单

## C. testing 引导修正与文档

- C1 `skills/testing/SKILL.md`「执行测试」末尾:只合 feature 分支的路径通过 → 还有 `planned` 行引导下一个子变更经 creating-worktree,否则 finishing-feature(替换现行的「通过 → 引导 finishing-feature」;守卫钉子随之更新)
- C2 `AGENTS.md`:关键不变量加「变更记录条目与确认门禁」一条;status 相关表述改为三处位置的只读派生;`CHANGELOG.md`:BREAKING——status 输出改版;Added——两道确认门禁与变更记录条目规则

## D. 规格

- D1 `propose/specs/`:feature-checklist(MODIFIED 清单结构 / 子变更状态表 + ADDED 变更记录与确认门禁)、git-workflow-lifecycle(MODIFIED status 状态总览命令 / finish 阻塞门禁 / finishing-worktree 测试验证与选项菜单 / 大需求父实体与集成分支)、test-branch-loop(MODIFIED 测试执行与结果)、speccode-config-management(MODIFIED 对账算法)

## E. 验证

- E1 全量测试通过;lite 锚点守卫、frontmatter 守卫不变红;基线 324
- E2 新增守卫与演练:变更记录条目的解析与归属(有标签 / 无标签 / 正文提到子变更名但无标签)在真实临时仓库里建模;两道门禁的判定(有待确认 → 阻止;确认 / 驳回后 → 放行);在飞 feature 的发现(编号 feature 分支与带清单的旧式分支;已归档的不出现);status 正文不含任何写 verb;finishing-worktree 的确认门禁位于合并路径之前
- E3 变异检查:条目格式与归属规则、两道门禁的阻止句、status 的三处位置与只读约束、过渡期块的标注、testing 的新引导句——守卫必须全部杀死
