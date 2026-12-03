---
tier: 1
---

# Proposal: release-discipline-followups

> 0.9.0 发版评审留下的三条发布纪律后续。体量小,由 `/speccode:applying` 手动实现(Tier 1);含一条规格 delta——`hook-event-integration` 新增一个正向场景——所以按标准档生成 design.md 与 `specs/`,收尾时 syncing 合并 delta。

## Why

1. **发版 chore 的任务清单没有模板。** 0.9.0 的发版清单漏了 GitHub Release,0.8.0 的清单连 tag 都没写:`support/speccode-workflow/SKILL.md`「发布纪律」只写了规则(「发版打 `v<version>` tag 并建 GitHub Release」),没有落到一份可勾选的清单上(发版评审 Recommendation 2)。
2. **门面守卫的两个缺口。** `tests/docs-alignment.test.mjs` 里契约升级句的断言:①最新发布段自己没有 bump(一次不含契约变更的发版)时只能变红,消息里写着「同时改句子与断言」——下一个 patch 发版就会撞上(评审 Minor 3);②不检查新 bump 与上一发布段的衔接:`[Unreleased]` 记 `5 → 6`、上一段止于 4 时守卫是绿的(评审 Minor 4)。
3. **规格缺正向场景。** run-hook 修复钉住了「退出 0 的 hook 必须报 `ok:true`」,而 `hook-event-integration`「hook shell 执行语义」只说了载荷怎么交给 hook,「不读 stdin 的 hook 按成功处理」只由「失败不阻断」的封闭列举蕴含(run-hook 评审建议 1)。

## What Changes

- **`support/speccode-workflow/SKILL.md`「发布纪律」**:新增「发版 chore 的任务清单」——发版 chore 的 tasks.md 至少含四步:版本号三处 + CHANGELOG 定稿同一提交;合并后在主干合并提交上打 `v<version>` tag 并推送(触发 npm 发布);建 GitHub Release(notes 摘自 CHANGELOG 该版本段);核实 npm 上线(`npm view speccode@<version>`,`latest` 指向它)。不写版本号与测试数量字面量(门面守卫钉着这份文件)。
- **`tests/docs-alignment.test.mjs`**:把「选段 → 取 bump → 逐级 +1 → 终点 = `CONTRACT_VERSION` → 两版句子」的判定抽成纯函数 `contractUpgradeProblems({ sections, design, contractVersion })`(返回问题列表);原用例改为对真实文件调用并断言列表为空;新增一个自测用例,用合成的 CHANGELOG 段覆盖 design.md 状态表里的各种状态。两个新分支:零 bump(最新发布段与新 `[Unreleased]` 都没有 bump)时要求两版句子是「未升」写法,并核对 CHANGELOG 在册的最后一个 bump 的终点等于引擎契约版本;bump 取自 `[Unreleased]` 时,首个 bump 的起点必须等于上一发布段最后一个 bump 的终点(上一段没有 bump 时跳过)。
- **规格 delta `specs/hook-event-integration/spec.md`**:MODIFIED「hook shell 执行语义」——正文补一句「载荷的投递 MUST NOT 让一个正常退出的 hook 被报成失败」并写明回退例外(载荷落不了盘时退回经管道写入、结果带 `warning`),新增场景「hook 不读 stdin 且退出 0」;既有两个场景原样保留。
- **`CHANGELOG.md`**:`[Unreleased]` 加一条 Changed。

## Capabilities

- `hook-event-integration`:MODIFIED「hook shell 执行语义」(正文 +1 句 + 回退例外,场景 +1)。
- `plugin-packaging`「版本发布纪律」与 `documentation-facade`:规格文字不改;发版清单模板是把既有规格要求落成可勾选步骤,守卫新增一条钉子钉住这份模板。

## Impact

- 代码:无行为变化;只动测试与文档。
- 测试:`tests/docs-alignment.test.mjs` 新增 2 个用例(守卫自测、发版清单模板钉子);原用例的断言内容不变。
- 风险:零 bump 写法现在就固定下来(EN「The MCP contract version was not raised since the previous release」/ CN「MCP 契约版本相对上一个发布版未升」),到时若想换措辞要同时改守卫——这正是守卫的用途;衔接检查只在上一发布段有 bump 时生效,零 bump 发版之后的第一轮不做衔接(没有可接的终点)。
- 被否的备选:不抽函数、只在副本里人工演练各状态(发版时的做法)——状态每次都要重新搭,且容易漏;把零 bump 分支留到真的撞上再改(评审原建议是「可以留」)——留到下次等于把同一个坑再踩一遍。
