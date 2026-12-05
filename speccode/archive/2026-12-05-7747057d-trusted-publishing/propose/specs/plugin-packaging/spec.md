# plugin-packaging Delta

## MODIFIED Requirements

### Requirement: 版本发布纪律

仓库 SHALL 维护根目录 `CHANGELOG.md`(中文条目为主体,Keep a Changelog 骨架:`Added`/`Changed`/`Fixed`/`Removed` 分组、语义化版本小节、版本间比较链接);每个版本小节顶部 SHOULD 含**英文 highlights 块**(一句话摘要该版本核心变更,面向英文 README 读者),中文条目仍为主体。任何 bump 版本的提交 MUST 同步 bump 三处版本(`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`、`package.json`),并在同一提交(或同一 PR)中同步更新 `CHANGELOG.md` 对应版本小节;三处版本不一致或未完成 CHANGELOG 更新的 version bump MUST NOT 合入 trunk(守卫测试钉死)。每次发版 MUST 在主干打 `v<version>` 形式的 git tag 并创建对应 GitHub Release,release notes SHOULD 摘自 `CHANGELOG.md` 该版本小节;推送 `v*` tag SHALL 触发 npm 发布 workflow(`npm publish --provenance --access public`),该作业 MUST 以 npm trusted publishing(OIDC)认证——工作流声明 `permissions` 的 `id-token: write` 与 `contents: read`,MUST NOT 使用长期访问令牌;npmjs.com 上该包的 Trusted Publisher 未配置、与本工作流文件不匹配或未允许直接发布时发布步失败,不影响 tag/Release 既有产物(修正配置后重跑失败的任务,tag 与 Release 不必重做)。GitHub Release 是给人看的发布标记,插件更新检测实际由 marketplace git 拉取 + `plugin.json` version 比对触发,Release 本身 MUST NOT 被当作更新机制的一部分。

#### Scenario: version bump 三方同步
- **WHEN** 一个提交将 `plugin.json` 的 `version` 从 `x.y.z` 提升到新版本
- **THEN** 同一提交(或同一 PR)中 `.zcode-plugin/plugin.json` 与 `package.json` 同版本,且根 `CHANGELOG.md` 存在以 `## [<新版本>] - <YYYY-MM-DD>` 开头的小节,条目为中文、按 Keep a Changelog 分组,顶部含英文 highlights 块

#### Scenario: 发版形态
- **WHEN** 维护者发布版本 `x.y.z`
- **THEN** 主干上存在 `vx.y.z` 标签,GitHub 上存在同名 Release(notes 与 `CHANGELOG.md` 该版本小节一致或为其摘录),且 `v*` tag 推送触发的 npm 发布 workflow 将该版本发布至 npm registry

#### Scenario: 发布以 trusted publishing 认证
- **WHEN** 检查 `.github/workflows/npm-publish.yml`
- **THEN** 它在顶层声明 `id-token: write` 与 `contents: read`,没有作业级的 `permissions` 覆盖;整个工作流不读取任何 secret,发布步不带 `NODE_AUTH_TOKEN`(守卫钉住)

#### Scenario: Release 不替代更新检测
- **WHEN** 审计插件更新机制的文档与 spec
- **THEN** 更新触发条件仅表述为「marketplace 仓库 git 拉取后 `plugin.json` version 变化」,任何文档 MUST NOT 声称 GitHub Release/tag 会触发用户侧自动更新
