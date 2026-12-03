---
tier: 1
---

# Proposal: pr-stage-fix-path

> 流程补全。含两份规格 delta——`git-workflow-lifecycle`「finishing-feature 单 PR 流程」与 `feature-checklist`「变更记录与确认门禁」——所以按标准档生成 design.md 与 `specs/`,收尾时 syncing 真正合并 delta;Tier 1,由 `/speccode:applying` 手动实现。

## Why

`finishing-feature` 在建 PR **之前**就把清单归档(归档提交随 PR 上 trunk)。归档之后,它的进度表只剩三种情况:PR 开着 → 轮询;关闭或冲突 → 报错退出;查不到 → 三选一——没有「PR 需要改代码」这一行。而清单约定「已落地的子变更不能改删,只能新增一个子变更去修正」走不通:新增子变更经 creating-worktree,需要清单还在 `speccode/features/` 下。2026-12-03 交付 #77 时正好撞上:清单已归档、PR 已开,CI 因一条有竞态的测试变红。当时直接在 feature 分支补了提交、在归档的 tasks.md 里留了痕——问题解决了,但流程里没有这条路径,等于绕过了子变更的评审与「落地后不可改」的约定;换一个会话可能重开子变更,也可能改了不记录。

## What Changes

- `skills/finishing-feature/SKILL.md`:新增「PR 阶段的修正(归档之后、合并之前)」一节——界限三条、步骤七步、记录格式;「推导进度」的引言加一句(用户要求修正时不查表,直接进修正路径——用户的要求不是观察到的状态,不占表的行);「PR 被关闭或冲突」行的提示语补一句;「护栏」加三条。既有被测试钉住的句子原样保留。
- `skills/creating-feature/feature-template.md`:「已落地的子变更…」那条约定末尾追加半句指向新节,原文保留(归档之前的含义不变)。
- 规格 delta:`git-workflow-lifecycle` MODIFIED「finishing-feature 单 PR 流程」(正文追加修正路径,场景 +7);`feature-checklist` MODIFIED「变更记录与确认门禁」(归档后的修正记入变更记录,含修正是合并提交的形态,场景 +2)。
- `docs/DESIGN.md` / `docs/DESIGN_CN.md`:§8 各加一条「归档后的修正(PR 阶段)」;§2 命令表的 finishing-feature 行与基础工作流第 13 步各补半句。
- `support/speccode-workflow/SKILL.md`(原生链路加一条说明)、`AGENTS.md`(「单 PR 直通 trunk」那条加一句)。
- `tests/cli.test.mjs`:措辞守卫,钉住新节的关键句、模板指针、support 与 AGENTS 的说明、DESIGN 双语成对。
- `CHANGELOG.md`:`[Unreleased]` 加一条 Changed。

## Capabilities

- `git-workflow-lifecycle`:MODIFIED「finishing-feature 单 PR 流程」。
- `feature-checklist`:MODIFIED「变更记录与确认门禁」。

## Impact

- 代码:引擎无变化(无 verb / tool / 契约版本变化,无新 hook 事件);只改命令正文、模板、规格、文档与测试。
- 行为:`finishing-feature` 在「归档之后、合并之前」多了一条由用户发起的修正路径;既有路径(门禁、归档、三项菜单、轮询、收尾)不变;「PR 被关闭或冲突 → 报错退出」不变,只是提示语多一句。
- 风险:界限靠判断——「改动范围一个提交信息说得清」是经验值。守住它靠三样:三条一看就知道的「超出」信号(要改提案 / 规格 / 主规格;要新增依赖、hook 事件或 config 字段;一轮评审后仍要大改),超出即停下问用户(命令不替用户判断能不能合并,只把两条出路写清:先合并再另开 feature,或手工撤销归档后走新的子变更),以及修正记录进归档清单(事后可查)。被滥用的形态是「借修正扩大范围」,护栏明令禁止。
- 被否的备选:把「重开子变更」(清单移回、加行、切分支)做成修正路径——对小修正仍然太重,而且来回移动会让「归档」失去意义;超出界限时它仍是唯一有据可依的出路,所以写成用户的手工路径,不做成命令能力;把归档挪到 PR 合并之后——归档提交就进不了同一个 PR,与「单 PR 直通 trunk」冲突;让命令在轮询里自动检测 CI 并进入修正——引擎的 `query-pr` 不报 CI 状态,而且改不改代码应由用户决定。
