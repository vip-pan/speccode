# Tasks: release-0-9-0

> Tier 1:`/speccode:applying` 逐条实现,完成一条勾一条;全部完成后经 requesting-code-review。基线:`main` 全量 263(`7ce752b`)。

## A. 版本号与 CHANGELOG

- [x] A1 三处版本号 `0.8.0` → `0.9.0`:`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`。
- [x] A2 CHANGELOG:`## [Unreleased]` → `## [0.9.0] - 2026-12-03`,标题下补一行英文摘要(沿用 0.8.0 的体例);文末链接引用:`[Unreleased]: …/compare/v0.9.0...HEAD`,新增 `[0.9.0]: …/compare/v0.8.0...v0.9.0`,并补上缺失的 `[0.8.0]: …/compare/v0.7.3...v0.8.0`。随改名更正 `tests/cli.test.mjs` 一条断言消息里的「under [Unreleased]」措辞(三处 `split('## [0.8.0]')[0]` 的钉子语义是「0.8.0 之后的全部内容」,发版后不变,保持原样)。

## B. 随发版改写的句子

- [x] B1 `docs/DESIGN.md` / `docs/DESIGN_CN.md` §11:引导句「The unreleased redesign is breaking」/「未发布的这次重构是破坏性的」改为不带时点的「The redesign is breaking」/「这次重构是破坏性的」;契约句「since the last release」/「自上个发布版起」改为「since the previous release」/「相对上一个发布版」。两版同改,不写版本号字面量。(提案初稿的引导句写的是「This release's redesign」/「本次发布的重构」;评审 Minor 5 指出合入 trunk 之后「本次发布」没有稳定的指代对象,改为不带时点的写法。)
- [x] B2 `tests/docs-alignment.test.mjs`:契约 bump 的来源 = `[Unreleased]` 段只要记了 bump 就以它为准(句子含义「自上个发布版以来升了几次」),否则取最新的发布段(发版后条目定稿到版本标题下,计数不变);抽出 `bumpsIn` 小函数,三处断言消息去掉「unreleased」措辞。其余断言不变。提案初稿写的是「优先取 `package.json` 当前版本那一段」——它在下一轮开发时会去读已发布的旧段、终点断言必红且无合理修法,实现时更正为本规则。

## C. 验证与评审

- [x] C1 全量 `node --test ./tests/*.test.mjs`:263 / 263。
- [x] C2 在一次性副本(`git archive HEAD` 导出)里对 B2 做变异验证,每个变异单独落、验完从归档还原:(a) 拨回「未定稿」→ 成立;(b) 定稿态之上加一个没有 bump 的 `[Unreleased]` 段 → 成立,同一状态换回 BASE 的旧断言 → 变红(旧规则的缺口);(c) 加带 `4 → 5` bump 的 `[Unreleased]` 段并把 `CONTRACT_VERSION` 改成 5 → 红(「the upgrade sentence spans 4 → 5」),`CONTRACT_VERSION` 不动 → 红(「the bumps end at the engine's contract version」);(d) EN「three times」→「twice」、CN「三次」→「两次」各自变红(「counts the 3 bumps」);(e) 0.9.0 段去掉全部 bump → 红(「records no contract bump」);(f) 区间改「(1 → 3)」→ 红(「spans 1 → 4」);还原后 12 / 12。
- [x] C3 code review:requesting-code-review 派发审查者(BASE `6322b02`..HEAD `77f3ee3`)→ 结论「可合并」(Critical 0 / Important 0 / Minor 6),按 receiving-code-review 逐条核实后处理,见「评审处理」。
- [x] C4 评审跟进的变异验证(新增的「版本号 ↔ CHANGELOG 版本段」断言,同样在一次性副本里):(p1) CHANGELOG 头改回 `[Unreleased]`、三处版本号保持 0.9.0 → 红「the CHANGELOG carries the section of version 0.9.0」;(p2a) `.zcode-plugin/plugin.json` 单独改成 0.9.1(没有版本段的版本号)→ 红「…section of version 0.9.1」;(p2b) `.zcode-plugin/plugin.json` 留在 0.8.0(已发布、有自己的段)→ 本用例不红,这种不一致由 `tests/zcode-adapter.test.mjs` 的三方同步用例负责;(p3) CHANGELOG 版本标题写成 `[0.9.1]` → 红;四种合法状态(未定稿 / 刚定稿 / 定稿 + 无 bump 的 `[Unreleased]` / 定稿 + 带 bump 且两版句子已改写的 `[Unreleased]`)均 12 / 12。

## 合并后动作(仓库外执行,不属于本变更的实现,不设勾选)

- 在 `main` 的合并提交上打 `v0.9.0` tag 并推送;CI 发布到 npm(仓库 secret `NPM_TOKEN` 须为带 bypass 2FA 的 granular token),用 `npm view speccode` 核实。
- 按「版本发布纪律」建 GitHub Release(notes 摘自 CHANGELOG 0.9.0 段)。
- 发布成功后另开 chore 改「npm 包待首次发布」措辞:`README.md`、`README_CN.md` 与 `references/host-mapping/` 六份文档共 14 行(8 个文件),另加 `docs/DESIGN.md`、`docs/DESIGN_CN.md` 各 2 行(283、284 行)——合计 10 个文件 18 行;没有测试钉这些措辞(评审 Minor 1 指出提案把这件事推迟了却没有条目承接;复审 Minor 1 更正了范围)。

## 评审处理(code review,2026-12-03)

- **采纳**:Minor 1——「合并后动作」补上 GitHub Release 与措辞跟进两个条目(规格 `plugin-packaging`「版本发布纪律」与 `support/speccode-workflow` 都要求发版建 GitHub Release,此前各版也都建了)。Minor 2——提案「Why 2」对旧规则缺陷的描述改准:旧规则只读第一段,定稿当下仍绿,下一轮开发出现没有 bump 的新 `[Unreleased]` 才红。Minor 5——§11 引导句去掉时点指代。Minor 6——`bumpsIn(newest)` 不再在同一表达式里算两遍;C2 编号重排为 a–f。Recommendation 1——补「版本号 ↔ CHANGELOG 版本段」断言并做变异验证。
- **不采纳**:无。
- **留到发版后另开变更**(约定「范围外的问题在发版后解决」):Minor 3——最新发布段自己没有 bump 时守卫只能变红(消息已写明处理办法;下一个不含契约变更的发版会撞上,届时同时改句子与断言)。Minor 4——不检查新 bump 与上一发布段的衔接(既有缺口,非本次引入)。Minor 6——`CHANGELOG.md` 的 `[0.1.0]` 引用指向旧仓名。Recommendation 2——发版清单模板化,写进 `support/speccode-workflow`「发布纪律」。复审建议——下一次发版把「bump 版本号」与「CHANGELOG 定稿」放进同一个提交(新断言让「已 bump、尚无对应段」的中间态变红;本分支的 A1 → A2 分两步提交,中间提交在新守卫下是红的,经 squash 落地后无影响),可选再钉版本标题的日期后缀 `## [<版本>] - <YYYY-MM-DD>`;两者并入发版清单模板化一并处理。
- **复审**(范围受限,`77f3ee3`..`68eedb0`,报告 `/tmp/speccode-release-review/code-review-2.md`):结论「可合并」(Critical 0 / Important 0 / Minor 2),两条都是交接记录的精度问题。采纳:Minor 1——「待首次发布」措辞的范围更正为 10 个文件 18 行;Minor 2——补记新断言的变异做法与结果(上面的 C4),写明覆盖边界。
