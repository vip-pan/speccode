# Tasks: release-0-9-1

> Tier 1:`/speccode:applying` 逐条实现,完成一条勾一条;全部完成后经 requesting-code-review。基线:`main` 全量 285(`2f0e9f0`)。

## A. 版本号、CHANGELOG 与随发版改写的句子(同一个提交)

- [x] A1 三处版本号 `0.9.0` → `0.9.1`:`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`。
- [x] A2 CHANGELOG:`## [Unreleased]` → `## [0.9.1] - 2026-12-04`,标题下补一行英文摘要(沿用 0.9.0 的体例);七条条目文字原样,顺序按类型分组——Fixed ×3、Changed ×3、Added ×1,组内最新在前(评审 Minor 2:定稿前第一条最新在前、其余六条最旧在前,不是同一种顺序;发布纪律写的是「分组条目」);文末链接引用:`[Unreleased]: …/compare/v0.9.1...HEAD`,新增 `[0.9.1]: …/compare/v0.9.0...v0.9.1`。不保留空的 `[Unreleased]` 段(照 0.9.0 的先例)。
- [x] A3 `docs/DESIGN.md` / `docs/DESIGN_CN.md` §11:契约句「was raised three times since the previous release (1 → 4)」/「相对上一个发布版升了三次(1 → 4)」改为「was not raised since the previous release (it stays at 4; the state-less redesign itself raised it from 1)」/「相对上一个发布版未升(仍是 4;无状态重构本身把它从 1 升上来)」——守卫钉住的两个短语写「未升」,括号里补回重构自己的跨度(评审 Minor 1:这一小节的读者多是从 0.8.x 直接升上来,只写「未升」读起来像重构没动契约);后半句语义保留、措辞随改(`answer … now` → `stay retired — they answer …`,评审 Minor 3 更正了文档的说法)。两版同改,不写版本号字面量。
- [x] A4 A1–A3 放进同一个提交(`chore: release 0.9.1`)。

## B. 验证与评审

- [x] B1 全量 `node --test ./tests/*.test.mjs`:285 / 285(门面守卫:三方同步、每个版本号有对应版本段、契约升级句在「最新发布段没有 bump」的状态下成立);实测 285 / 285(`203e10e`)。
- [x] B2 守卫状态核对(一次性副本):把 A3 的任一版句子改回「升了三次」→ 全量变红(消息含 `must say the contract version was not raised`);把 CHANGELOG 头改回 `[Unreleased]` → 红(`the CHANGELOG carries the section of version 0.9.1`);只改一处版本号 → 红(三方同步)(2026-12-04 实测,一次性副本 `probe-release.py`,基线绿、还原后绿:(a) EN 句子改回「升了三次」→ 红,用例「the facade documents hardcode no version and no test count」;(b) CN 句子改回 → 同上;(c) CHANGELOG 头改回 `[Unreleased]` → 红,`the CHANGELOG carries the section of version 0.9.1`;(d) `.zcode-plugin/plugin.json` 留在 0.9.0 → 红,三方同步的两条用例(`both manifests must bump together at release` / `package.json 与 .zcode-plugin 版本必须一致`);(e) 文末 `[Unreleased]` 的比较链接没改 → **存活**:链接引用没有守卫,记为已知不覆盖——与 0.9.0 发版时记下的 `[0.1.0]` 引用指向旧仓的问题同类,本次的链接已逐条核对。(评审者另测四个存活项:标题日期写错、两条比较链接写错、三处 manifest 全留在 0.9.0 而标题已是 `[0.9.1]`、删掉一条条目——守卫都不读这些,本次靠读逐一核对;其中链接引用与「最新版本段 = manifest 版本」的方向断言记为后续要给门面守卫补的两条。)
- [x] B3 code review:requesting-code-review 派发审查者(BASE `6991c4e`..HEAD `297728d`)→ 结论「可以发布(Yes)」(Critical 0 / Important 0 / Minor 3),按 receiving-code-review 逐条核实后处理:三条 Minor 全部在开 PR 前改掉,见「评审处理」。

## 评审处理(code review,2026-12-04)

- 结论「可以发布(Yes)」(Critical 0 / Important 0 / Minor 3)。Expected 六项全部相符;作者 B2 的五个探针里四个被评审者复现(a、c、d 为红,e 存活),b(CN 句子改回)按守卫读码同样会红。
- 采纳:Minor 1——契约句括号里补回重构自己的跨度(`it stays at 4; the state-less redesign itself raised it from 1`),守卫钉住的两个短语不动;Minor 2——0.9.1 段的七条条目按类型分组(Fixed / Changed / Added),组内最新在前,条目文字不变;Minor 3——提案与任务清单里「后半句保留」改为「语义保留、措辞随改」。改后复跑:全量 285 / 285,探针 a–d(两版句子各自改回、标题改回、一处 manifest 留在 0.9.0)仍全部为红,基线与还原后绿。
- 不在本次范围(记为后续):评审者的四个存活探针——标题日期、比较链接、三处 manifest 全留在 0.9.0 而标题已是 `[0.9.1]`、删掉一条条目——都是门面守卫不读的地方;建议给守卫补两条(链接引用;最新版本段的版本号 = `package.json` 的版本号)。评审建议 6——守卫把「相对上一个发布版」的一句话钉在「无状态引擎的升级要点」里,每次发版都要改这一行,中长期移到描述当前版本的位置。范围外观察——README 两版仍写 CHANGELOG「全中文」,而自 0.9.0 起每段顶部有英文 highlights 行。
- 评审建议 2(Release notes 的 Fixed 组保留 `run-hook` 的「可见变化」一句:hook 看到的 stdin 从流变成普通文件)在建 Release 时照做;建议 3(合并时若 main 又往 `[Unreleased]` 插了条目,新的 `[Unreleased]` 段整个放在 0.9.1 段之上、0.9.1 段不吸收新条目)在建 PR 前核对。
- 过程披露的核实:评审者有一条命令的 `cd` 误写成主仓检出路径(脚本只按绝对路径读写它自己的临时副本);协调方核实主仓检出未被改动(HEAD、分支、未跟踪文件集与评审前一致),远端没有多出 tag、Release 或推送;一次性目录已删,系统临时目录里 `speccode-repo-*` 为 0。

## 合并后动作(仓库外执行,不属于本变更的实现,不设勾选)

- PR 合并后,在 `main` 的合并提交上打轻量 tag `v0.9.1` 并推送;CI(`npm publish` 工作流)发布到 npm。
- 按「发布纪律」建 GitHub Release(notes 摘自 CHANGELOG 0.9.1 段,体例照 v0.9.0)。
- `npm view speccode@0.9.1 --registry https://registry.npmjs.org` 能查到该版本且 `latest` 指向它;发布失败只影响 npm,`gh run rerun <id> --failed` 可重跑,tag 与 Release 不必重做。
