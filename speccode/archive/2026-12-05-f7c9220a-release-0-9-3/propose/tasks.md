# Tasks: release-0-9-3

> Tier 1:`/speccode:applying` 逐条实现,完成一条勾一条;全部完成后经 requesting-code-review。基线:`main` 全量 287(`2a27b3c`)。

## A. 版本号与 CHANGELOG(同一个提交)

- [x] A1 三处版本号 `0.9.2` → `0.9.3`:`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`。
- [x] A2 CHANGELOG:`## [Unreleased]` → `## [0.9.3] - 2026-12-05`(日期取定稿当天);那一条 Changed 连同已有的英文摘要行文字原样;文末链接引用:`[Unreleased]: …/compare/v0.9.3...HEAD`,新增 `[0.9.3]: …/compare/v0.9.2...v0.9.3`。不保留空的 `[Unreleased]` 段(照先例)。
- [x] A3 A1–A2 放进同一个提交(`chore: release 0.9.3`;`fef686b`,4 个文件,只动三处 `version` 行与 CHANGELOG 的标题、两条链接引用)。设计文档不动:契约升级句已是「未升(仍是 4;…)」,对 0.9.3 同样成立。

## B. 验证与评审

- [x] B1 全量 `node --test ./tests/*.test.mjs`:287 / 287(adapter 守卫:三方同步;门面守卫:每个版本号有对应版本段、契约升级句在「最新发布段没有 bump」的状态下成立)。(2026-12-05 实测:287 / 287,`fef686b`。)
- [x] B2 核对守卫不读的地方(读,不靠测试):标题日期、三条比较链接(`[Unreleased]`、`[0.9.3]`、`[0.9.2]`)、条目文字与定稿前一致;守卫探针(一次性副本,基线先绿):标题改回 `[Unreleased]` → 红;一处 manifest 留在 0.9.2 → 红;比较链接没改 → 存活(链接引用在这份主干上还没有守卫,PR #88 补)。(2026-12-05 实测,一次性副本内跑 `tests/docs-alignment.test.mjs` 与 `tests/zcode-adapter.test.mjs`:基线全绿;标题改回 `[Unreleased]`、`package.json` 留在 0.9.2、`.claude-plugin/plugin.json` 留在 0.9.2 三个探针各自变红;`[Unreleased]` 的比较基线没改、标题日期写错、`[0.9.3]` 链接指错、英文摘要行删掉这四个探针全部存活——守卫都不读,改为人工核对:标题日期是定稿当天(2026-12-05),三条比较链接(`[Unreleased]` 比 `v0.9.3...HEAD`、`[0.9.3]` 比 `v0.9.2...v0.9.3`、`[0.9.2]` 未动)正确,Changed 条目与英文摘要行同定稿前逐字节相同(两行合计 1513 字节,连同分隔空行的整段 1515 字节);探针跑完临时目录已删。)(2026-12-05 复核:发版四文件叠到 main+#88 的一次性副本、取回全部 tag,292 / 292;此时「比较链接没改」已变红——#88 的链接引用守卫接管;「标题日期写错但格式正确」与「打 tag 前删英文摘要行」仍存活——守卫按规格不比日期,摘要行要到 tag 之后才被已发布段守卫比对。)
- [x] B3 code review:requesting-code-review 派发审查者(BASE = propose 提交..HEAD)→ 结论与处理见「评审处理」。(2026-12-05:前四次派发均被宿主以「模型繁忙」拒绝,期间按 requesting-code-review 的宿主能力条款会话内自查;第五次派发成功,结论 **Approved**。)

### 评审处理(2026-12-05,Approved)

- F1(Minor,已处理):勾选提交 `5c40006` 的标题写了「tick A1-A3, B1-B2」,B2 行当时只补了证据、未勾——文件内容属实,提交标题不准;本提交勾上 B2,标题随落地 squash 消失。
- F2(Nit,已处理):B2 证据的「1515 字节」实为连同分隔空行的整段大小;条目与英文摘要行两行合计 1513 字节(462 + 1051)。已改准。
- F3(观察,记录不改):英文摘要行引 `npm publish --provenance` 未提 `--access public`——文字与 main 逐字节绑定且未断言假内容,不在本发版改,留作 main 侧措辞备忘。
- F4(备注,自然消解):本分支 `support/speccode-workflow/SKILL.md` 仍带「每步都在变更内可勾选」旧句;#88 的收紧文本已替换该句,子变更合入 main 后消失,本变更不动该文件。
- 审查者实验:发版树 287 / 287(印证 B1);发版四文件叠到 main+#88、取回全部 tag 的一次性副本 292 / 292——#88 的三条 CHANGELOG 守卫在该定稿形态上通过,并以探针证实各守卫在其盲区变红。报告在临时目录(落地后失效),要点已录本节。

## 合并后动作(仓库外执行,不属于本变更的实现,不设勾选)

- PR 合并后,在 `main` 的合并提交上打轻量 tag `v0.9.3` 并推送;CI(`npm publish` 工作流)以 trusted publishing(OIDC)发布到 npm——发布步不带任何 token。维护者已配置的 Trusted Publisher 须在保存后 2 天内等到这次成功发布。
- 发布若失败:对照 npmjs.com 上配置的五个字段(GitHub 用户或组织 `vip-pan`、仓库 `speccode`、工作流文件名 `npm-publish.yml`、环境名留空、允许直接 `npm publish`);配置不能修改,填错只能删除重建(2 天的窗口重新计时);修正后 `gh run rerun <id> --failed`,tag 与 Release 不必重做。
- 核实走了 OIDC:`npm view speccode@0.9.3 _npmUser --registry https://registry.npmjs.org` 显示 `GitHub Actions <npm-oidc-no-reply@github.com>`(token 发布显示的是 npm 用户名);`latest` 指向 0.9.3。发布成功后 npm 要过几分钟才可见,期间不要重跑工作流或重复发布。
- 按「发布纪律」建 GitHub Release(notes 摘自 CHANGELOG 0.9.3 段,体例照 v0.9.2)。
- 确认 OIDC 走通之后退役令牌(维护者决定;顺序见 PR #87 正文):`gh secret delete NPM_TOKEN --repo vip-pan/speccode` → 在 npmjs.com 撤销 granular access token → 把包的发布访问设为「要求 2FA 且禁用 token」。
