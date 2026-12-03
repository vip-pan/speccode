# Tasks: release-discipline-followups

> Tier 1:`/speccode:applying` 逐条实现。A1 与 A2 是一组 TDD(自测先红、实现后绿);B1 与 B2 同理。基线:`main` 全量 263(`49fc2c5`)。

## A. 门面守卫的两个分支(TDD)

- [x] A1 `tests/docs-alignment.test.mjs`:把契约升级句的判定抽成纯函数 `contractUpgradeProblems({ sections, design, contractVersion })`(返回问题列表),原用例改为对真实文件调用并断言列表为空;新增自测用例,用合成段覆盖 design.md 状态表里的各种状态。先确认「零 bump」「不衔接」两条在只有旧逻辑时红。
- [x] A2 实现两个新分支(零 bump 写法、`[Unreleased]` 首个 bump 的衔接),让自测与原用例都绿。

## B. 发版 chore 的任务清单(TDD)

- [x] B1 `tests/docs-alignment.test.mjs`:新增钉子——`support/speccode-workflow/SKILL.md`「发布纪律」节含 tag、GitHub Release、npm 核实三样。先确认现状下红。
- [x] B2 `support/speccode-workflow/SKILL.md`「发布纪律」:新增发版 chore 的任务清单(四步),让 B1 转绿;不写版本号与测试数量字面量。

## C. 规格与记录

- [x] C1 `speccode/changes/46bc9a3f-release-discipline-followups/propose/specs/hook-event-integration/spec.md`:MODIFIED「hook shell 执行语义」(已随提案写入,核对名称与主规格逐字一致)。
- [x] C2 `CHANGELOG.md`:`[Unreleased]` 加一条 Changed。
- [x] C3 全量 `node --test ./tests/*.test.mjs` 全绿(263 + 2 = 265)。变异验证(一次性副本,8 个变异全部被抓住):零 bump 分支的两个方向(旧句子放行 /「未升」写法永不放行)、去掉衔接检查、去掉次数断言、去掉步长断言、去掉终点断言 → 自测用例红;删掉清单的 npm 核实一步或整个模板 → 清单钉子红。实现中的一处自纠:句子定位正则初版要求 `was raised since` 相邻,而真实句子是 `was raised three times since`,真实文件用例当场变红(只有 en 一侧)后改为锚词尾——抽取等价性靠的正是这条真实文件用例。
- [x] C4 code review(BASE `25bf25f`..HEAD `2fa7fb7`):结论「With fixes」(Critical 0 / Important 2 / Minor 6),按 receiving-code-review 逐条核实后处理,见下方「评审处理」;修正本身记在 D 节。

## D. 评审后的修正

- [x] D1(Important I-1 + Minor M-5 / M-6)清单钉子改为只读「### 发版 chore 的任务清单」小节并逐步断言:四步都在;第 1 步含三处版本号、`CHANGELOG.md`、`## [<版本>] - <YYYY-MM-DD>` 的日期后缀与同一个提交;第 2 步含 `v<version>` 与 tag;第 3 步含 GitHub Release 与 CHANGELOG;第 4 步含 `npm view speccode@<version>` 与 `latest`。模板同步:第 1 步补上日期后缀,第 4 步删掉只对首次发布成立的一次性括号。
- [x] D2(Important I-2)规格 delta 的正文写明回退例外——载荷落不了盘时 run-hook 退回经管道写入、结果带 `warning`,该路径不作「正常退出的 hook 不被报失败」的保证;场景「hook 不读 stdin 且退出 0」的 WHEN 补「且载荷可以落盘」。
- [x] D3(Minor M-1 / M-2 / M-3 + 建议 1 / 建议 5)自测重写并给实现补一条核对:局部辅助函数改名 `changelogSection`(不再遮蔽模块级的 `section`);负向断言由「匹配问题文本片段」改为问题全表 `deepEqual`;跳过规则的用例换成与更早那段终点不相等的起点(`9 → 10`,下一段无 bump,再下一段止于 4),使「越过下一段去接更早的段」的变异会红;新增三条用例——EN 只写 `not raised` 而缺 `since the previous release` → 只报 en;零 bump 而引擎契约已前进 → 报「在册的最后一个 bump 的终点 ≠ 契约版本」;11 个 bump → 只报数词表上限。实现侧对应新增:零 bump 分支核对 CHANGELOG 全部段里最后一个 bump 的终点等于 `CONTRACT_VERSION`。
- [x] D4(Minor M-4)design.md 记的句子定位正则改为实际实现(`/contract version was (?:raised|not raised)\b|MCP 契约版本相对/`)并补三行状态表;proposal 与 tasks 的状态数口径统一(不再写死「六种 / 五种」);CHANGELOG 条目补上在册核对。

## 评审处理(code review,2026-12-03)

- **采纳 I-1** → D1:原钉子对整个「发布纪律」节做 `includes`,而节里既有的规则段本来就含 `v<version>` 与 `GitHub Release`——删掉清单第 1 / 2 / 3 步钉子仍是绿的(审查者变异 MX-A / MX-B / MX-C 存活)。改为只读清单小节、逐步断言后三个变异全部被抓住。
- **采纳 I-2** → D2:正文里的 MUST NOT 比回退路径下的实际保证强(`lib/hooks.mjs` 在载荷落不了盘时退回管道,那条路径上 hook 不读 stdin 仍可能被报失败,结果带 `warning`)。规格以实现为准补例外,场景加前提。
- **采纳 M-1** → D3:跳过规则的用例换成不相等的起点;审查者的 MX-8(越过 `sections[1]` 往前找有 bump 的段来衔接)原先存活,现在被抓住。
- **采纳 M-2** → D3:负向断言改全表相等;补「EN 只写 `not raised`」用例(MX-9 原先存活)。
- **采纳 M-3** → D3:`section` 改名 `changelogSection`。
- **采纳 M-4** → D4:design.md 的正则改为实际实现;状态数口径统一(状态表现在 8 行,不再在别处写死数字)。
- **采纳 M-5** → D1:删一次性括号。审查者给的另一个写法(「刚发布后 registry 有传播延迟」)没有实测过,不采用。
- **采纳 M-6** → D1:第 1 步补日期后缀,并钉进守卫。
- **采纳建议 1** → D3:零 bump 分支加「CHANGELOG 在册的最后一个 bump 的终点 = 契约版本」。建议里写的是「超出提案范围,留给下一次」,但它与 M-2 是同一段代码、修的是同一个「守卫说的比做到的多」,一并做了。
- **采纳建议 5** → D3:数词表上限补用例(MX-10 原先存活)。
- **记下、不在本变更处理**:建议 2(CHANGELOG 顶部与 `448a6928` / `d6639774` 的冲突)——后合的分支合并时保留两条;建议 3(A1/A2、B1/B2 的红态在提交历史里各是单提交)——最终 squash 落地,红态由变异记录与审查者重放(MX-0)佐证;建议 4(排查其余对整节做 token 断言的钉子)——与 I-1 同病的钉子是否还有,要逐条搭变异才能判断,不在本变更范围内,记为后续顺手项。
- 变异验证(D1–D3 之后,一次性副本,9 个变异全部被抓住):删清单第 1 / 2 / 3 / 4 步、删第 1 步的日期后缀 → 清单钉子红;MX-8、MX-9、MX-10、去掉在册终点核对 → 自测用例红。守卫文件 14 / 14,全量 265 / 265。
- 派发说明的一处笔误:给审查者的说明里把 D 的分支写成了 `worktree/d6639774-run-hook-epipe`(那是变更 A 已清理的子分支);审查者按实际 ref `worktree/46bc9a3f-release-discipline-followups` 只读审查,范围以报告里写的为准。

## 收尾路由(不设勾选)

syncing(有 delta:`hook-event-integration`)→ archiving → finishing-worktree → finishing-feature。
