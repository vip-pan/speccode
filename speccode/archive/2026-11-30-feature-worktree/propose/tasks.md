# Tasks: feature-worktree

> 本清单已由 plan/2026-11-30-feature-worktree-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## A. creating-feature 与清单模板

- A1 新建 `skills/creating-feature/feature-template.md`(design D5 的五段骨架)
- A2 重写 `skills/creating-feature/SKILL.md`:定位为所有工作类型的入口;前置(read-config、`default-branch` 取主干名,不要求 HEAD);type 与标题的确定(参数直给 → 询问)与 `parse-branch` 校验;`new-branch-id` 取编号;`git worktree add <worktree_dir>/<分支> -b <分支> <主干>`;复制模板并填入概要段,提交到 feature 分支;写父实体 state(不带 worktree);onFeatureCreated 钩子(写明调用行与 payload);引导 creating-worktree。lite 锚点段逐字不动
- A3 删除 creating-feature 的 `git checkout -b`、`git push -u`、rename-memory 承接与「HEAD 必须在 trunk」

## B. creating-worktree

- B1 父实体判定按 design D7 的顺序重写:当前分支是编号 feature → 编号路径;否则看 state 的旧式父实体(0 个报错引导 creating-feature / 1 个确认 / ≥2 个列出供选)
- B2 编号路径:标题的确定(为空且状态表为空时复制父标题)与 `parse-branch` 校验(`kind` 为 sub);从 feature 分支顶端切出;worktree 位于 `<worktree_dir>/worktree/<父编号>-<标题>`;子分支 state(`type: "worktree"`、`merge_target` 为 feature 分支名);父实体 children 登记;清单状态表回写并提交到 feature 分支
- B3 旧式路径:保持改造前行为(命名、切点、children 登记、记忆承接),清单存在时增加回写
- B4 onWorktreeCreated 钩子写明调用行与 payload;后续引导(proposing)不变

## C. exploring

- C1 形态确认:三岔的建议改为决定「建几个 feature、清单预填几行」,三种形态一律引导 creating-feature
- C2 结论交付段:删除 list-memory / write-memory 步骤,改为整理概要段素材并经用户确认;保留 onExplored 钩子与「代码智能工具」措辞

## D. 规格与文档

- D1 `propose/specs/`:新 capability `feature-checklist`;MODIFIED delta——git-workflow-lifecycle(6 块)、sdd-document-lifecycle(2 块)、session-memory(2 块)、speccode-config-management(2 块)
- D2 `AGENTS.md`:「架构」首段的双层拓扑描述与「命名规则」行(去掉「创建命令仍造旧式名字」的说法,补过渡期口径)
- D3 `CHANGELOG.md` `[Unreleased]`:两条 BREAKING(creating-feature 成为入口且不再占用主仓 HEAD;creating-worktree 改为从 feature 分支切出、保留旧式父实体路径)与清单文档说明

## E. 验证

- E1 全量测试通过;lite 锚点守卫、skill 通用守卫不变红
- E2 新增守卫用例:模板文件存在且含五个二级标题;creating-feature / creating-worktree / exploring 不再含 `git checkout -b`、`rename-memory`(旧式路径除外)等退役说法
- E3 临时仓库演练两条路径:creating-feature(编号)→ creating-worktree(编号路径,含单子变更复制标题);旧式父实体 → creating-worktree(旧式路径,含清单回写)
