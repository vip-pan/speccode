# Tasks: landing

> 本清单已由 plan/2026-11-30-landing-plan.md 接管:实现进度以 plan 的 checkbox 为准,本文件不再勾选,仅作意图索引。

## A. finishing-worktree 重写

- A1 前置与路由:目标分支的形态判定(`parse-branch` + `git worktree list`)→ 编号 feature 走 feature worktree 落点 / 旧式集成分支走主仓落点;feature worktree 不存在时报错并给重建命令
- A2 本地 squash 路径:在 feature worktree(或主仓检出)里 `git merge --squash`,提交信息按 design D2 的形状带 trailer `Speccode-Sub: <子变更分支全名>`;落地后在同一处复跑全量测试
- A3 清单回写:把清单里该子变更的行翻成 `done`,带路径限定提交(`docs(speccode): checklist <父> - land <子>`);旧式集成分支同样回写;回写失败不回滚落地提交
- A4 无状态续跑:命令开头按 design D5 的推导表判定进度,`--resume` 与首次运行同一路径;不再读写 `pending_operation`
- A5 清理:purge-memory → worktree remove → branch -D → 询问删远端 → prune;过渡期子分支 state 置 completed;onWorktreeFinished;收尾报告(落地 sha、清单行、feature 进度)
- A6 脏检出与失败处理(design D7):目标检出/子变更 worktree 有未提交改动 → 报告并停止;可选的临时检出 + `merge --ff-only --autostash` 路径
- A7 trunk 路径(菜单三项、PR 轮询、超时)保持现行语义,只把「切换目标分支」改为「主仓停在 trunk + fetch & pull」、超时不再写 pending_operation

## B. finishing-feature 重写

- B1 门禁:清单状态表所有行 ∈ {done, cancelled} 且每个 done 行在 feature 分支上有对应 trailer;过渡期同时检查父实体 children 全 completed;不一致时阻止并列出
- B2 归档清单:`git mv speccode/features/<slug> speccode/archive/<YYYY-MM-DD>-<slug>-feature`(目标已存在则放进去),提交
- B3 PR 菜单三项、轮询与超时:与 finishing-worktree 的 trunk 路径同一套;超时只打印提示
- B4 无状态续跑:按 head 分支查 PR;已合并 → 收尾;仍开 → 重新等待;查不到 → 提示给 PR 号或确认
- B5 合并后收尾:清理 feature worktree 与本地分支(远端保留)、过渡期删父实体 state + purge 父主记忆、onFeatureFinished、主仓已在 trunk 只 `fetch & pull`

## C. 规格与文档

- C1 `propose/specs/`:MODIFIED——git-workflow-lifecycle(6 块)+ ADDED 3 块、feature-checklist(3 块)、speccode-config-management(1 块)
- C2 `AGENTS.md`:去掉「收尾命令尚未改造」的缺口说明;第 79 行(单 PR 直通 trunk 段)改为新口径(feature → trunk,清单归档提交随 PR 上 trunk,trailer 检测)
- C3 `CHANGELOG.md` `[Unreleased]`:BREAKING——finishing-worktree 的 squash 落点与 trailer、`--resume` 无状态化、finishing-feature 的门禁/归档/续跑;`pending_operation` 退役

## D. 验证

- D1 全量测试通过;lite 锚点守卫、skill 通用守卫不变红
- D2 新增守卫与端到端演练(真实临时仓库):编号 feature + 子变更 → squash 落地(带 trailer)→ trailer 检测精确 → 清单行翻转 → 清理;`--resume` 四种状态的推导;finishing-feature 的门禁判定与清单归档(用 `pr_tool=none` 走「打印等效命令并中止」);旧式集成分支的主仓落点
