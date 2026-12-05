---
tier: 2
---

# Proposal: release-discipline-ci

> 0.9.2 发版后记录在案的「发版纪律与 CI」后续项,四件事凑一个变更:CHANGELOG 补三条守卫、两个工作流的 action 升级、README 对 CHANGELOG 的描述、发布纪律文本。Tier 2:守卫有设计取舍(第三条守卫从发布 tag 派生、缺 tag 时 fail-closed),新增测试代码量大,需要计划与评审兜住。

## Why

1. **CHANGELOG 有四处事实此前只能人工核对**:比较链接引用、标题日期、英文摘要行、发布段的条目文字。0.9.1 与 0.9.2 两次发版的任务清单都记下了存活的探针(标题改回 `[Unreleased]` 之外的变异全量照旧全绿)。另外两种状态现有守卫分不出来:三处 manifest 同时落后一个版本;CHANGELOG 先于 manifest 定稿。
2. **每次 CI 运行带两条告警**:`actions/checkout@v4` 与 `actions/setup-node@v4` 仍是 Node 20 运行时(GitHub 已弃用,被强制跑在 Node 24 上);setup-node v4 只要给了 `registry-url` 就向 `.npmrc` 写 `always-auth`,npm 告警它将在下个大版本停止工作。
3. **发布纪律文本与实际做法不符**:第 39 行说发版清单四步「每步都在变更内可勾选」,而两次发版的 `tasks.md` 都把第 2–4 步记为不设勾选的合并后动作(`applying` 会把每个 `- [ ]` 当成待办)。0.9.2 的合并跨了零点,暴露出「标题日期取哪一天」没有约定——三版的标题日期事实上都等于定稿提交的本地日期。

## What Changes

- `tests/docs-alignment.test.mjs` 新增三条真文件守卫与两条纯函数自测(CHANGELOG 的解析逻辑上提为模块级,同一文件只留一份):
  - **链接引用**:每个版本标题形如 `## [x.y.z] - YYYY-MM-DD`,恰有一条指向上一个版本的比较链接引用;首个版本链接它的发布提交,它的上一个版本以该提交为基线;`[Unreleased]` 的引用以最新发布版本为基线(允许只有引用没有标题——发版后的常态);除 `[Unreleased]` 外不许有版本引用而无标题(名字不是版本号的引用式链接定义不参与),不许重复。仓库 URL 由 `package.json` 的 `repository.url` 派生。
  - **最新发布段**:第一个不是 `[Unreleased]` 的版本段恰为三处 manifest 所载的版本。
  - **已发布段**:版本段的正文与 `git show v<版本>:CHANGELOG.md` 里同一段逐字节相同(首尾空白除外)——标题日期与文末的链接引用不参与;检出早于某次发版时(tag 里有比检出最新发布版本更新的版本、而检出里还没有那个版本段)不算丢失;缺 tag 时对每个已发布版本(最新发布版本在 tag 推送之前、以及首个版本除外)各报一条问题,不跳过,消息里给出 CI 与本地副本两种补救;0.2.3 / 0.2.4 / 0.2.5 三段在 tag 之后补过英文摘要行,只比条目。
- 两个工作流(`.github/workflows/test.yml`、`npm-publish.yml`):`actions/checkout@v4` → `@v7` 并加 `fetch-tags: true`(已发布段守卫需要 tag);`actions/setup-node@v4` → `@v7`;其余输入不变。
- `README.md` / `README_CN.md` 文档地图里 CHANGELOG 一行:「全中文 / all in Chinese」改为「中文条目,每个版本段顶部有一行英文摘要(最早的几个版本除外)」——最早的四个版本段没有英文摘要行,措辞对全部版本段属实。
- `support/speccode-workflow/SKILL.md`「发版 chore 的任务清单」:引言行改为「第 1 步在变更内可勾选;第 2–4 步只能合并后执行,记为不设勾选的合并后动作」;第 1 步补「日期取定稿当天——合并或打 tag 若跨到次日,不回改」。守卫加五条钉子(引言存在、引言里的两个短语、标题日期取定稿当天、跨到次日不回改)。
- `AGENTS.md`:门面守卫那句补上 CHANGELOG 的三条;测试约定补一条(副本或不带 tag 的浅克隆里跑全量之前先取回 tag)。
- 规格:`plugin-packaging` 的「版本发布纪律」与「持续集成测试」两条 requirement 经 delta 修改。
- `CHANGELOG.md`:新开 `[Unreleased]` 段,一条 Changed。

## Capabilities

- `plugin-packaging`(修改):版本发布纪律(标题日期的约定、任务清单的形态、CHANGELOG 结构守卫);持续集成测试(checkout 取回 tag;action 取 Node 24 运行时的版本)。

## Impact

- 代码:引擎零改动;`CONTRACT_VERSION` 不变(4)。
- 测试:全量 286 → 291(5 条新用例)。`tests/docs-alignment.test.mjs` 的已发布段守卫读发布 tag:CI 的 checkout 必须 `fetch-tags: true`,`git archive` 导出的副本没有 `.git`,要先 `git init` 并暂存文件、再取回 tag,否则 fail-closed(对 19 个缺 tag 的已发布版本各报一条;没有 `.git` 时报一条带补救的可读错误)。
- CI:`test.yml` 开 PR 即可验证;`npm-publish.yml` 只在下次推 tag 时验证——它在 `npm publish` 之前跑同一套测试,所以守卫与 `fetch-tags` 必须同一个变更落地。
- 文档:README 双语、`support/speccode-workflow`(合并后本机要重跑 `bash support/install-skills.sh`)、AGENTS.md、两份主规格。
