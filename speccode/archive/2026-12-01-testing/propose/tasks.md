# Tasks: testing

> 本清单已由 plan/2026-12-01-testing-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## A. testing 命令(新 skill `skills/testing/SKILL.md`)

- A1 前置与 feature 判定:lite 门、read-config、reconcile(入口体检)、default-branch、resolve-worktree-dir;当前检出 → 所属 feature(子变更 worktree 取 `merge_target`,feature worktree / 旧式集成分支取本身,判定不了则列候选让用户选)
- A2 菜单恰好三项(合入并测试 / 只重跑测试 / 重建后合入并测试);`--clean` 与 `--ask` 两个显式参数;清理不进菜单
- A3 测试 worktree 与分支(design D1):`<worktree_dir>/test/` + `test/<default-branch>`,基点 trunk 最新;首次创建、之后复用;所有 `git worktree` 操作 `git -C <主仓根>`
- A4 合入对象(design D2;合入前先真实合并 feature 分支,见 design D11):清单状态 ∉ {done, cancelled} 且分支存在且 feature 分支上无 trailer 的子变更,默认全部、可选子集,按清单行顺序;未提交改动的子变更提示未包含
- A5 真实合并(design D3):`merge --no-ff --no-edit`,MUST NOT squash;冲突 → `merge --abort` + 报告 + 建议先落地其一;`onTestMerged`
- A6 测试约定(design D4):首次询问来源与命令并写回清单「约定」段(路径限定提交);探测表;`--ask`
- A7 测试执行(design D5):本地运行 / 推送后 CI(`--force-with-lease`,不轮询)/ 人工测试;`onTested`;通过与未通过的引导
- A8 状态回写(design D6):合入后把清单行翻成 `testing`(路径限定提交,失败不回滚合并)
- A9 重建与清理(design D7/D8):`reset --hard` 到 trunk + 询问 `clean -fd`;`--clean` 移除 worktree 与分支、询问删远端、prune

## B. 引擎(仅两处)

- B1 `lib/reconcile.mjs`:orphan 规则 ② 排除路径在 `<worktree_dir>/test/` 之下的 worktree;`tests/reconcile.test.mjs` 加用例(测试 worktree 不计孤儿;其旁边的未登记 worktree 仍计孤儿)
- B2 `lib/hooks.mjs`:`HOOK_EVENTS` 加 `onTestMerged`、`onTested`;`tests/hooks.test.mjs` 的 14 → 16 并断言两个新事件

## C. 模板、路由与文档

- C1 `skills/creating-feature/feature-template.md`:「约定」段加「测试来源」「测试命令」两条占位;守卫钉住
- C2 路由文案:`subagent-driven-development`(两处)与 `executing-plans`(一处)在 archiving 与 finishing-worktree 之间提示可选的 `/speccode:testing`,auto 模式不自动衔接;既有收尾路由守卫随文案更新
- C3 `finishing-worktree`:「既有探测表」改为指向 testing 的探测表(一处措辞)
- C4 `skills/init/SKILL.md`:hooks 事件清单 14 → 16(加 `onTestMerged`、`onTested`);`AGENTS.md`:「22 个 slash 命令」→ 23;`CHANGELOG.md` `[Unreleased]`:Added——`/speccode:testing`、`onTestMerged` / `onTested`、对账排除测试 worktree

## D. 规格

- D1 `propose/specs/`:新建 capability `test-branch-loop`(6 块 ADDED);MODIFIED——git-workflow-lifecycle(命令清单 / 对账 orphan 判定 / 开发完成收尾路由)、feature-checklist(清单结构 / 子变更状态表)、hook-event-integration(事件载荷 / run-hook verb 与调用节点)、plugin-packaging(命令命名空间 22 → 23)、sdd-document-lifecycle(命令衔接链加入可选 testing)
- D2 syncing 时手工把 `hook-event-integration` 主规格 Purpose 里的「14 个固定事件枚举」改为 16(Purpose 不经 delta)
- D3 `docs/DESIGN.md` / `docs/DESIGN_CN.md` §7 Hooks 仍写 14 个事件与旧载荷字段——按本提案的非目标留给 lite-engine-docs(它重写 README / DESIGN);Task 2 审查已记录

## E. 验证

- E1 全量测试通过;lite 锚点守卫、frontmatter 守卫自动覆盖新 skill
- E2 新增守卫与端到端演练(真实临时仓库):trunk 之上建测试分支 → 两个子变更真实合并(历史含合并提交与原始提交)→ 其中一个追加提交后再合并不冲突 → 落地其一后再合并不冲突 → 重建(`reset --hard`)后再合并 → 对账不把测试 worktree 报孤儿 → `--clean` 清理
- E3 变异检查:对 testing 正文的关键句(squash 禁令、`merge --abort`、锚定的 worktree 操作、菜单三项、来源问一次、不轮询)做变异,守卫必须全部杀死
