# Design: feature-worktree

## Context

- 现行入口:`creating-feature` 是大需求 opt-in 命令,在主仓 `git checkout -b` 集成分支、`git push -u`、写父实体 state、承接父 topic 记忆;普通需求经 `creating-worktree` 从 trunk 直切 `<type>/<slug>`。
- 已就位的基础设施(branch-naming,已落地):`parse-branch`(kind feature / sub / legacy)、`new-branch-id`(本地与远端查重)、state 类型枚举含 `worktree`。目前没有任何 skill 调用它们。
- 对账按**分支名**配对(`lib/reconcile.mjs:18,44`):worktree_dir 下的 worktree,只要分支名在 state 里有条目就不算孤儿;父实体的写入门禁不拦任何与 `worktree` 无关的形状。
- 测试约束:`tests/lite.test.mjs` 只数带 `speccode ` 前缀的调用,锚点文本须 20 份逐字一致;skills 与 references 不得出现宿主专用的提问工具名、`config.trunk` 等退役字段;exploring 须含「代码智能工具」。
- 本需求自己用的是旧式集成分支 `feature/git-native-flow`(检出在主仓)。feature-worktree 落地后,剩余的子变更要靠改造后的 `creating-worktree` 创建。

## Goals

- 每个需求一个 feature worktree,主仓 HEAD 不被占用;两个需求可以并行。
- 每个需求有一份入库的清单文档,exploring 的结论有地方落脚。
- `creating-worktree` 让编号命名真正投入使用,同时不断掉旧式父实体的既有流程。
- 引擎零改动;lite 边界不动。

## Non-Goals

- `finishing-worktree` / `finishing-feature` 的改造、提交 trailer、无状态续跑(子变更 landing)。
- 测试分支循环(子变更 testing)。
- 变更记录的确认门禁、三处 status(子变更 checklist-status)。
- 移除 state / reconcile / memory,改 init 与 reset(子变更 remove-state-memory)。
- lite 边界、README / DESIGN、引擎 verb 定稿(子变更 lite-engine-docs)。创建类命令在 lite 下仍按既有口径中止。
- 清单的落地回写(子变更落地后把状态改成 done)与清单归档——属于 landing。

## Decisions

### D1 入口统一:所有工作类型都经 `creating-feature`

`type ∈ {feature, bugfix, refactor, chore}` 由用户给或问出来;单普通需求也是一个 feature worktree 加一个标题相同的子变更。否决的备选:普通需求继续走 `creating-worktree` 从 trunk 直切——那样「所有需求都建清单」落空,且 creating-worktree 要同时承担两种入口。

### D2 编号与命名

`new-branch-id --cwd .` 取编号;拼 `<type>/<编号>-<标题>` 后用 `parse-branch --cwd . --branch <名字>` 校验,`kind` 必须是 `feature`(子变更必须是 `sub`),不是就拒绝并原样转述 error,不静默改写标题。标题只含 ASCII;用户给中文标题时请用户换一个,不做转写。

### D3 路径与文档位置

沿用「`<worktree_dir>/<分支名>`」:feature worktree 在 `<worktree_dir>/<type>/<编号>-<标题>`,子变更 worktree 在 `<worktree_dir>/worktree/<父编号>-<标题>`。清单在 `speccode/features/<编号>-<标题>/feature.md`,子变更文档在 `speccode/changes/<父编号>-<标题>/`。清单与子变更文档不同目录,archiving 的整目录移动碰不到清单。

### D4 creating-feature 不改变任何检出的 HEAD

基点恒为 `default-branch` 探测出的主干名;命令可在仓库的任意检出内运行,不要求当前在 trunk(过渡期主仓 HEAD 常在旧式集成分支上)。否决的备选:要求主仓在 trunk——那正是旧设计占用主仓 HEAD 的根源。

### D5 清单模板是独立文件

`skills/creating-feature/feature-template.md` 是清单结构的唯一来源;`creating-feature` 复制它、填入概要段,并按素材「范围」里列出的子变更预填状态表的 `planned` 行(2026-11-30 执行中经用户确认补上:原设计只说「预填」却没指明由哪个命令写,审查发现 creating-feature 从不写状态表)。五段:概要 / 约定 / 子变更状态表 / 留给 proposing 的细节 / 变更记录。状态用词初版:`planned` / `in_progress` / `testing` / `done` / `cancelled`。模板骨架:

```markdown
# feature/<编号>-<标题> — 清单文档

## 概要
- **目标**:
- **动机**:
- **范围**:
- **不做**:

## 约定
- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;其余状态的回写由后续命令负责。

## 子变更状态表
| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

## 变更记录
- <日期> 建立需求。
```

变更记录的「待确认复选框 + 门禁」规则留给 checklist-status;本变更只建段落。

### D6 过渡期 state:编号父实体与旧式父实体走同一套登记

`creating-feature` 照旧写父实体 state(`kind:"integration"`、`children: []`、不带 `worktree`);`creating-worktree` 照旧写子分支 state、在父实体 `children` 登记 `{slug}`。编号 feature 的 worktree 靠「路径在 worktree_dir 下 + 分支名与父实体 state 同名」被对账认领,不算孤儿;finishing-feature 的 children 门禁、status 的树状渲染在 `landing` 之前继续可用。否决的备选:不登记 state——对账会把每个编号 feature worktree 报成孤儿,门禁形同虚设;给父实体加 `worktree` 字段——要改引擎和规格,而这套机制马上要被删掉。

### D7 creating-worktree 的两条路径

- **编号路径**(当前检出的分支经 `parse-branch` 是 `kind:"feature"`):命令在 feature worktree 内运行;从 feature 分支顶端切 `worktree/<父编号>-<标题>` 到 `<worktree_dir>/worktree/<父编号>-<标题>`;子分支 state 的 `type` 为 `worktree`、`merge_target` 为 feature 分支名;父实体 `children` 追加 `{slug}`;清单状态表回写(按子变更列定位,翻转已有的 `planned` 行或追加)并带路径限定提交到 feature 分支。未给标题时按清单状态表的 `planned` 行决定:恰有一个取该行;表为空取父标题;表非空但已无 `planned` 行则询问;多个则列出供选。
- **旧式路径**(state 里恰有一个 `kind:"integration"`、分支名解析为 `kind:"legacy"` 的父实体):分支命名、切点与 state 登记与改造前一致(`<type>/<slug>`、从集成 head 切、children 登记);`rename-memory` 承接保留(slug=topic 命中即迁),topic 列表选择随 exploring 停写 topic 而取消;若 `speccode/features/<父 slug>/feature.md` 存在,同时回写清单行。
- state 里没有父实体、当前也不是编号 feature → 报错并引导先执行 `creating-feature`(不再从 trunk 直切)。两个以上父实体 → 列出供选。

### D8 清单只在 feature worktree 里写

creating-worktree 的清单回写提交在 feature 分支(编号路径:用 `$(git rev-parse --show-toplevel)` 取 feature worktree 根;旧式路径:主仓检出)。creating-worktree 在子变更 worktree 内运行时(`kind` 为 `sub`)报错退出,不走旧式路径。子变更 worktree 里的副本不修改——这是清单文档的通用写入规则,本变更只在 creating-worktree 这一处落实。

### D9 exploring:出口改道,结论交给清单

形态确认保留(交付约束信号不变),三岔的判定结果改为只影响「建几个 feature、清单里预填几行」:单普通需求 → 一个 feature、一个同名子变更;多个独立普通需求 → 逐个建 feature;大需求 → 一个 feature、多个子变更。三种都引导 `creating-feature`。结论交付段的 `list-memory` / `write-memory` 步骤删除,改为在会话内把结论整理成概要段素材(目标 / 动机 / 范围 / 不做 / 建议拆分),经用户确认后交给 creating-feature 写入;「范围」里逐条列出的子变更标题由 creating-feature 预填为状态表的 `planned` 行,creating-worktree 开工时把对应行翻成 `in_progress`。`onExplored` 钩子不动。

### D10 lite 边界不动

creating-feature / creating-worktree / exploring 继续带锚点段并在 lite 下中止。新增的 `new-branch-id` / `parse-branch` 调用落在锚点既有的「state 读写 / 编排不可用」口径内,不改锚点文本。

### D11 引擎零改动

不需要新 verb:worktree 创建、清单读写都是纯 git 与文档动作;编号、校验、目录解析、state 写入、钩子都有现成 verb。

### D12 创建时不推送

旧命令创建集成分支时 `git push -u origin`;新命令创建 feature worktree 时只做本地提交,推送留到 finishing-feature 发 PR(或用户明确要求)。理由:推送是对外动作,分支刚建时只有一个文档提交。**已确认**(Open Questions Q2,2026-11-30)。

## Risks

- **R1 过渡期收尾缺口**:旧版 `finishing-worktree` 在主仓 `git checkout <merge_target>`,编号 feature 检出在自己的 worktree 里时 git 拒绝。→ 缓解:`landing` 是下一个子变更;缺口写进规格与 AGENTS.md;dogfood 期间没有编号 feature 进入收尾。
- **R2 exploring 停写记忆改变了既有行为**:依赖 `_exploring` 记忆的用户流程会失去它。→ 缓解:结论改由入库的清单承载,比未入库的记忆更可靠;列入待确认条目;`remove-state-memory` 本来也要删掉它。
- **R3 模板文件放在 skill 目录里**:可能有守卫或打包规则只认 SKILL.md 与 scripts/。→ 已在计划阶段核实(2026-11-30):守卫要么只读各目录的 `SKILL.md`,要么筛以 `SKILL.md` 结尾的文件;`plugin.json` 没有组件声明(整个插件根按目录打包);`skills/subagent-driven-development/scripts/` 已有非 SKILL.md 文件的先例。模板留在 `skills/creating-feature/feature-template.md`,风险不成立。
- **R4 旧式路径与新路径并存**:creating-worktree 的判定分支变多。→ 缓解:判定顺序写死(先看当前检出的分支名,再看 state),每条路径各有 scenario。
- **R5 清单回写与 worktree 创建不在同一事务**:worktree 建好但清单提交失败会留下「有分支、无清单行」。→ 缓解:回写失败不回滚 worktree,报告并提示手工补行;state 里的 children 登记是对账兜底。

## Open Questions

以下三项向用户提出后先按推荐项写入提案,2026-11-30 经用户逐项确认(清单变更记录已勾选):

- **Q1 exploring 是否现在就停写 `_exploring` 记忆**——已确认。备选:只改出口,记忆留到 remove-state-memory。
- **Q2 creating-feature 创建时是否推送远端**——已确认。备选:沿用旧行为创建即 `git push -u`。
- **Q3 定层**——已确认 Tier 2。体量以 prose 与文档为主、引擎零改动;若认为过渡期设计仍有不明确之处可改 Tier 3 先 brainstorming。
