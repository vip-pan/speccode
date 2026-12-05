# plugin-packaging Delta

## MODIFIED Requirements

### Requirement: 版本发布纪律

仓库 SHALL 维护根目录 `CHANGELOG.md`(中文条目为主体,Keep a Changelog 骨架:`Added`/`Changed`/`Fixed`/`Removed` 分组、语义化版本小节、版本间比较链接);每个版本小节顶部 SHOULD 含**英文 highlights 块**(一句话摘要该版本核心变更,面向英文 README 读者),中文条目仍为主体。任何 bump 版本的提交 MUST 同步 bump 三处版本(`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`、`package.json`),并在同一提交(或同一 PR)中同步更新 `CHANGELOG.md` 对应版本小节;版本小节标题 MUST 形如 `## [<版本>] - <YYYY-MM-DD>`,日期取定稿当天(本地日期),合并或打 tag 若跨到次日 MUST NOT 为此回改;三处版本不一致或未完成 CHANGELOG 更新的 version bump MUST NOT 合入 trunk(守卫测试钉死)。CHANGELOG 的结构同样由守卫钉死:每个版本小节恰有一条指向上一个版本的比较链接引用(首个版本小节链接其发布提交,`[Unreleased]` 的引用以最新发布版本为基线);第一个不是 `[Unreleased]` 的小节 MUST 是三处 manifest 所载的版本;已发布版本小节的条目在对应 `v<版本>` tag 存在之后 MUST NOT 被改删——守卫以 tag 快照(`git show v<版本>:CHANGELOG.md`)为参照比较小节正文(标题日期与文末的链接引用不参与;0.2.3 / 0.2.4 / 0.2.5 三段在 tag 之后补过英文摘要行,只比条目;检出早于某次发版时——tag 里有比检出最新发布版本更新的版本、而检出里还没有那个版本段——不算丢失),运行环境缺少发布 tag 时守卫 MUST 变红而非跳过(最新发布版本在 tag 推送之前、以及首个版本除外),为此两个工作流(`tests` 与 `npm publish`)的 `actions/checkout` MUST 取回 tag(`fetch-tags: true` 或 `fetch-depth: 0`),一次性副本 MUST 先取回 tag。每次发版 MUST 在主干打 `v<version>` 形式的 git tag 并创建对应 GitHub Release,release notes SHOULD 摘自 `CHANGELOG.md` 该版本小节;推送 `v*` tag SHALL 触发 npm 发布 workflow(`npm publish --access public`,凭据为仓库 `NPM_TOKEN` secret;token 未配置时发布步失败,不影响 tag/Release 既有产物)。GitHub Release 是给人看的发布标记,插件更新检测实际由 marketplace git 拉取 + `plugin.json` version 比对触发,Release 本身 MUST NOT 被当作更新机制的一部分。发版 chore 的任务清单里,只有「版本与 CHANGELOG 定稿」是变更内的可勾选任务;打 tag、建 GitHub Release、核实 npm 是合并后动作,MUST NOT 写成变更内的勾选项(`applying` 会把每个 `- [ ]` 当作待办)。

#### Scenario: version bump 三方同步
- **WHEN** 一个提交将 `plugin.json` 的 `version` 从 `x.y.z` 提升到新版本
- **THEN** 同一提交(或同一 PR)中 `.zcode-plugin/plugin.json` 与 `package.json` 同版本,且根 `CHANGELOG.md` 存在以 `## [<新版本>] - <YYYY-MM-DD>` 开头的小节(日期为定稿当天),条目为中文、按 Keep a Changelog 分组,顶部含英文 highlights 块

#### Scenario: 版本段标题日期取定稿当天
- **WHEN** 发版 chore 在某日(本地时间)定稿 CHANGELOG 版本段,PR 合并与 `v<version>` tag 在次日(本地时间)完成
- **THEN** 标题日期保持定稿当天,MUST NOT 为对齐 tag 或 Release 的日期而回改;守卫 MUST NOT 因标题日期与 tag 日期不同而变红

#### Scenario: 发版 chore 的任务清单形态
- **WHEN** 起草发版 chore 的 `tasks.md`
- **THEN** 「版本与 CHANGELOG 定稿」是变更内的可勾选任务;打 tag、建 GitHub Release、核实 npm 记为合并后动作,不带勾选框

#### Scenario: CHANGELOG 结构守卫
- **WHEN** 在带有全部发布 tag 的检出里运行 `tests/docs-alignment.test.mjs`,并逐个施加:某个版本的比较链接基线写错、`[Unreleased]` 的基线停留在上一版、三处 manifest 同时落后于最新的版本段、已发布版本段被删掉一条条目
- **THEN** 每一种都变红并指明版本段;只改标题日期或文末链接引用的对照不红

#### Scenario: 已发布段守卫缺 tag 时变红
- **WHEN** 在没有发布 tag 的环境(默认 `fetch-depth: 1` 且不带 `fetch-tags` 的 CI 检出、`git archive` 导出的副本)运行 `tests/docs-alignment.test.mjs`
- **THEN** 守卫对每个缺 tag 的已发布版本(最新发布版本在 tag 推送之前、以及首个版本除外)各报一条问题并提示取回 tag,而不是跳过;取回 tag 后恢复为绿;连 tag 都列不出的副本(如 `git archive` 导出、尚未 `git init`)以一条带同样补救的错误失败,不跳过

#### Scenario: 发版形态
- **WHEN** 维护者发布版本 `x.y.z`
- **THEN** 主干上存在 `vx.y.z` 标签,GitHub 上存在同名 Release(notes 与 `CHANGELOG.md` 该版本小节一致或为其摘录),且 `v*` tag 推送触发的 npm 发布 workflow 将该版本发布至 npm registry

#### Scenario: Release 不替代更新检测
- **WHEN** 审计插件更新机制的文档与 spec
- **THEN** 更新触发条件仅表述为「marketplace 仓库 git 拉取后 `plugin.json` version 变化」,任何文档 MUST NOT 声称 GitHub Release/tag 会触发用户侧自动更新

### Requirement: 持续集成测试

仓库 SHALL 含 `.github/workflows/test.yml`,在 `push` 与 `pull_request` 事件触发时运行 `node --test ./tests/*.test.mjs`(glob 形式,避免 Node v24 `MODULE_NOT_FOUND`),MUST NOT 引入 lint 或 build 步骤(测试 ≠ build)。工作流里的 `actions/checkout` MUST 取回发布 tag(`fetch-tags: true` 或 `fetch-depth: 0`):`tests/docs-alignment.test.mjs` 的已发布段守卫以 tag 快照为参照,缺 tag 时变红(见「版本发布纪律」);`npm publish` 工作流在发布前运行同一套测试,其 checkout 同样取回 tag。所用 GitHub 官方 action(`actions/checkout`、`actions/setup-node`)MUST 取运行在 Node 24 运行时上的版本——Node 20 运行时的旧主版本已被 GitHub 弃用,运行时会给出弃用告警。根 README(EN/zh)badges 段 SHALL 含指向该 workflow 的 CI 状态徽章。

#### Scenario: CI workflow 存在且仅跑测试
- **WHEN** 检查 `.github/workflows/test.yml`
- **THEN** 触发为 `push` 与 `pull_request`;步骤为 `node --test ./tests/*.test.mjs`;不含 lint/build 步骤;`actions/checkout` 带 `fetch-tags: true`(或 `fetch-depth: 0`),`actions/checkout` 与 `actions/setup-node` 取主版本 5 或更新的版本(运行在 Node 24 上)

#### Scenario: 根 README 含 CI 徽章
- **WHEN** 检查根 README.md 与 README_CN.md badges 段
- **THEN** 含指向 `workflows/test.yml` 的 GitHub Actions 状态徽章
