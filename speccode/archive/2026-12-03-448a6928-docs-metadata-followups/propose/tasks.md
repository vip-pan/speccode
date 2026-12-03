# Tasks: docs-metadata-followups

> Tier 1:`/speccode:applying` 逐条实现。A1 与 A2 是一组 TDD(守卫先红、改措辞后绿);其余条目各自提交。基线:`main` 全量 263(`49fc2c5`)。

## A. 措辞与守卫(TDD)

- [x] A1 `tests/docs-alignment.test.mjs` 新增两个守卫用例:① 四份门面文档与 `references/host-mapping/*.md` 不含「待首次发布」类措辞;② README 双语对比表含 `lite` 与 `MCP server` 能力行。先确认 ① 在现状下红(命中 18 行)、② 在现状下绿。
- [x] A2 改 10 个文件 18 行措辞(`README.md` / `README_CN.md` / `docs/DESIGN.md` / `docs/DESIGN_CN.md` / `references/host-mapping/` 的 README 与五个宿主文档),让 ① 转绿;改前 `git grep` 全部测试里的旧措辞钉子。
- [x] A3 评审后的收紧:措辞守卫的短语表补同义写法(`待发布` / `尚未发布` / `发布后可用` / `not yet published` / `after publish` / `once published`)、去掉冗余子串,标题改准为「README 与 DESIGN 文档 + host-mapping」(评审 M3);对比表守卫的 lite 行收紧为「标签含 `lite` 且含 engine / 引擎 / 文档 / document」(M4:只按一个词匹配时,删行后把词挪到别的行标签仍能通过);git 文案正则的断言信息写明两种文案(M1:计划里有、实现只放在注释里);五个宿主文档「安装」第 2 步把 `npm i -g speccode` 列为首选、shim 脚本作为检出内的等价通路(建议 4)。探针验证(一次性副本):审查者的 P1a / P1b / P7b 从绿转红,`support/` 里合法的「首次发布」仍不受影响。

## B. 元数据与测试

- [x] B1 `package.json`:`repository` 改为对象形式(`npm pkg fix` 的输出);核对 `tests/zcode-adapter.test.mjs` 的 npm metadata 用例。
- [x] B2 `CHANGELOG.md`:`[0.1.0]` 的链接引用改指现仓;`[Unreleased]` 加一条 Changed(评审 M5 后补上 `repository` 钉子)。
- [x] B3 `tests/cli.test.mjs`:git 文案正则放宽为 `/already (checked out|used by worktree) at/`。

## C. 规格 delta 与验证

- [x] C1 `speccode/changes/448a6928-docs-metadata-followups/propose/specs/pr-tool-integration/spec.md`:MODIFIED「pr_tool 安装校验」(评审 M2 后,场景「glab 已安装」的 WHEN 补「且用户确认 `glab`」,与「最终值经用户确认后才落盘」对称)。
- [x] C2 全量 `node --test ./tests/*.test.mjs` 全绿(263 + 2 = 265)。变异验证(一次性副本,6 个变异全部被对应用例抓住):「待首次发布」措辞放回 README 或 host 文档 → 措辞守卫红;删掉对比表的 lite 行或 MCP 行、改表头 → 对比表守卫红;`repository` 改回字符串 → npm metadata 用例红;git 文案正则对 `is already checked out at` 与 `is already used by worktree at` 各验一次(本机 git 2.50 只能实测后者)。B1 的钉子是事后加的(先改了字段再写断言),由上面的 `repository` 变异补证。实现中的一处偏离已记入 design.md:`npm pkg fix` 会重排整个 `package.json`,所以 `repository` 一行是按它的输出手改的。
- [x] C3 code review(BASE `c3986dd`..HEAD `a894a45`):结论「可合并」(Critical 0 / Important 0 / Minor 6),按 receiving-code-review 逐条核实后处理,见下方「评审处理」。

## 评审处理(code review,2026-12-03)

- **采纳 M1** → A3:断言信息写明两种文案。这是计划里有、实现漏掉的一处偏离(只写在了注释里)。
- **采纳 M2** → C1:场景「glab 已安装」改为条件式。
- **采纳 M3 的大部分** → A3:短语表补同义写法(`available after publish` / `发布后可用` / `not yet published` 之前都能通过)、去掉冗余子串,标题改准。`support/` 不纳入范围:发版清单里可以合法地说「全新包的首次发布」;`CONTRIBUTING.md` 也不纳入,保持「README 与 DESIGN + host-mapping」这个与标题一致的范围。
- **采纳 M4** → A3:lite 行按语义收紧;design.md 的决定同步更正。
- **采纳 M5** → B2:CHANGELOG 与 proposal 的 Impact 补上 `repository` 钉子,npm metadata 用例名同步。
- **采纳建议 4** → A3:五个宿主文档的安装步骤以 `npm i -g speccode` 为首选。
- **不采纳 M6**(`lib/mcp.mjs:9–10` 的注释时态):代码注释,不在本变更「文档与元数据」的范围内;记为后续顺手项。
- **不做建议 3**(给「npx/npm 形态待验证」补开放项归属)与**建议 5**(发布日志里 setup-node 的 `always-auth` 告警):前者总览末行的回写规则已覆盖;后者与本次无关,可在发布纪律变更里记一笔。
- 审查者按任务要求原样记下的「Expected 与实际不符」:(1) 派发说明把 BASE 提交也列进了「提交(10 个)」——派发说明的笔误,区间内实际 10 个;(2) 「断言信息写明两种文案」当时未落实——即 M1;(3) 派发说明写「host-mapping 的标记改为待验证」,实际只有总览表那一处改了标记、五个宿主文档是删除分句——proposal 的表述已改准;(4) Impact 漏了 zcode-adapter 的断言——即 M5;(5) git 2.39.5 的旧文案只做了字符串级验证,本机没有能在其上实跑用例的环境——如实保留;(6) 规格 delta 在 BASE 提交里、区间内未改——与说明一致。
- 过程披露的核实:审查者有一条命令的 `cd` 误指向主仓检出(只执行了 `mkdir -p /tmp/…`),事后核对主仓检出的脏文件与发版前备份逐字节一致;清单外的只读操作(`npm view`、一次只发 `initialize` 与 `tools/list` 的 `npx`、`gh run view --log`、`docker run --pull=never`)用于核实「已发布 / 可用」,没有写入。

## 收尾路由(不设勾选)

syncing(有 delta:`pr-tool-integration`)→ archiving → finishing-worktree → finishing-feature。
