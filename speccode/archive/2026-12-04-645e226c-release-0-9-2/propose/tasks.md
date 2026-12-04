# Tasks: release-0-9-2

> Tier 1:`/speccode:applying` 逐条实现,完成一条勾一条;全部完成后经 requesting-code-review。基线:`main` 全量 286(`03ff2b4`)。

## A. 版本号与 CHANGELOG(同一个提交)

- [x] A1 三处版本号 `0.9.1` → `0.9.2`:`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`。
- [x] A2 CHANGELOG:`## [Unreleased]` → `## [0.9.2] - 2026-12-04`,标题下补一行英文摘要(沿用 0.9.1 的体例);那一条 Fixed 文字原样;文末链接引用:`[Unreleased]: …/compare/v0.9.2...HEAD`,新增 `[0.9.2]: …/compare/v0.9.1...v0.9.2`。不保留空的 `[Unreleased]` 段(照 0.9.0 / 0.9.1 的先例)。
- [x] A3 A1–A2 放进同一个提交(`chore: release 0.9.2`)。设计文档不动:契约升级句已是「未升(仍是 4;…)」,对 0.9.2 同样成立。

## B. 验证与评审

- [x] B1 全量 `node --test ./tests/*.test.mjs`:286 / 286(adapter 守卫:三方同步;门面守卫:每个版本号有对应版本段、契约升级句在「最新发布段没有 bump」的状态下成立)。(2026-12-04 实测:先只升三处版本号时门面守卫变红——`the CHANGELOG carries the section of version 0.9.2`;CHANGELOG 定稿后全量 286 / 286,`f0f943b`。)
- [x] B2 核对守卫不读的地方(读,不靠测试):标题日期、三条比较链接(`[Unreleased]`、`[0.9.2]`、`[0.9.1]`)、条目文字与定稿前一致。守卫探针(一次性副本,基线先绿):标题改回 `[Unreleased]` → 红;一处 manifest 留在 0.9.1 → 红;比较链接没改 → 存活(链接引用没有守卫,0.9.1 发版时已记为后续项)。(2026-12-04 实测,一次性副本内跑全量:基线全绿;标题改回 `[Unreleased]`、`.zcode-plugin/plugin.json` 留在 0.9.1、`package.json` 留在 0.9.1 三个探针各自变红;比较链接没改、标题日期写错、`[0.9.2]` 链接指错、英文摘要行删掉、三处 manifest 同时落后而标题写 0.9.2 这五个探针全部存活——守卫都不读,改为人工核对:标题日期是定稿当天,三条比较链接(`[Unreleased]` 比 `v0.9.2...HEAD`、`[0.9.2]` 比 `v0.9.1...v0.9.2`、`[0.9.1]` 未动)正确,Fixed 条目与定稿前逐字节相同(1361 字节);探针跑完临时仓库零残留。)
- [x] B3 code review:requesting-code-review 派发审查者(BASE `976e3bc`..HEAD `4480091`)→ 结论「可合并(Yes)」(Critical 0 / Important 0 / Minor 4),按 receiving-code-review 逐条核实后处理:见「评审处理」。

## 评审处理(code review,2026-12-04)

- 结论「可合并(Yes)」(Critical 0 / Important 0 / Minor 4)。审查者在一次性副本里独立复跑全量 286 / 286,并重放五个探针——P1 标题改回 `[Unreleased]` → 红(`the CHANGELOG carries the section of version 0.9.2`);P2 `.zcode-plugin/plugin.json` 留在 0.9.1 → 红(三方同步的两条用例);P3 比较链接没改、P4 删掉英文摘要行、P6 三处 manifest 同时留在 0.9.1 → 存活——与 B2 的记录逐项一致。另逐字节核对:三处 manifest 只动 `version` 一行;CHANGELOG 除标题、英文摘要行、两条链接引用外无其它改动;Fixed 条目与定稿前 sha256 相同;英文摘要行的八个事实点逐条对得上 `finishing-feature`「PR 阶段的修正」第 2 步与 #85 的 diff;`v0.9.2` tag 与 npm 的版本位都空着。
- 采纳:Minor 2——提案与本清单 B1 里「门面守卫的三方同步」改准:三方同步由 `tests/zcode-adapter.test.mjs` 的两条用例钉住,门面守卫(`tests/docs-alignment.test.mjs`)只要求每个 manifest 版本号在 CHANGELOG 有对应版本段,并核对契约升级句。
- 不处理(有意):Minor 3——发版提交信息里「the facade guards turned red」是复数,实测只红一个用例(三处同升时三方同步本来是绿的);不改写历史,仓库 squash 合并后以 PR 标题为准。
- 条件性提醒(Minor 1):CHANGELOG 标题日期是定稿当天(2026-12-04)。合并若跨过零点(在 12-05 合并),标题日期、归档目录日期与 tag 的日期会差一天——纯外观,不影响守卫与发布;届时在合并前按 `finishing-feature`「PR 阶段的修正」把标题改成实际发布日(只动这一行)。
- 记为后续(不在本次范围):Minor 4——`support/speccode-workflow/SKILL.md`「发版 chore 的任务清单」写「至少含下面四步(每步都在变更内可勾选…)」,而第 2–4 步(tag、GitHub Release、核实 npm)只能在合并后执行,0.9.1 与本次的 tasks.md 都把它们记为不设勾选的「合并后动作」(`applying` 会把每个 `- [ ]` 当成待办);纪律文本应改成「第 1 步在变更内可勾选,第 2–4 步记为合并后动作」,守卫只钉四步的内容、不钉勾选形态,现行文本不会绊倒任何人。审查建议——守卫盲区(标题日期、链接引用、英文摘要行、三处 manifest 同时落后)不在发版前补:五处都已人工核对,「三处同时落后」在下游另有 `npm-publish.yml` 的 tag ↔ `package.json` 断言兜底;已在发版后的后续项里。README 两版仍写 CHANGELOG「全中文」(后续项)。
- 建 Release 时的体例照评审建议:标题 `v0.9.2 — the refused sync pull gets a next step`,notes 取英文摘要行 + `## 修复(Fixed)` 一条(带 `(#85)`)。
- 过程披露的核实:审查全程只读;worktree 在审查前后一致(HEAD `4480091`、工作区干净),主仓检出仍在 `main` @ `03ff2b4`;六个一次性副本已删,系统临时目录里 `speccode-repo-*` 为 0(控制器复核)。本宿主无法给子代理指定模型,审查者跑默认模型。

## 合并后动作(仓库外执行,不属于本变更的实现,不设勾选)

- PR 合并后,在 `main` 的合并提交上打轻量 tag `v0.9.2` 并推送;CI(`npm publish` 工作流)发布到 npm。
- 按「发布纪律」建 GitHub Release(notes 摘自 CHANGELOG 0.9.2 段,体例照 v0.9.1)。
- `npm view speccode@0.9.2 --registry https://registry.npmjs.org` 能查到该版本且 `latest` 指向它;发布失败只影响 npm,`gh run rerun <id> --failed` 可重跑,tag 与 Release 不必重做。
