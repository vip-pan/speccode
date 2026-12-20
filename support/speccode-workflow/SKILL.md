---
description: 本仓库(speccode 插件)自身的开发工作流与发布纪律——原生链路顺序、dogfood 约定、版本发布时 CHANGELOG 同步规则。在本仓库做开发或发布时加载。
---

# speccode 仓库开发工作流

## 原生链路(双层拓扑)(dogfood)

本仓库自身的开发由 speccode 自托管(dogfood),不依赖任何外部 spec/方法论工具。变更走原生链路:

```
/speccode:exploring(形态确认三岔:单普通需求 / 多个独立普通需求 / 大需求)
→ /speccode:creating-feature(所有变更的入口:编号 feature worktree + 清单;单子变更沿用父标题,大需求预填多行)
→ /speccode:creating-worktree(在 feature worktree 内切出 worktree/<编号>-<标题> 子变更分支)
→ /speccode:proposing(落四类文档,并定层 Tier 1/2/3 写入 proposal.md frontmatter)
→ [Tier 3:/speccode:brainstorming,硬门禁,结论回写 propose/]
→ [Tier 2/3:/speccode:writing-plans → /speccode:subagent-driven-development 或 /speccode:executing-plans 二选一
   | Tier 1:/speccode:applying 按 tasks.md 逐条实现]
→ (有落地文档:/speccode:syncing(delta 合并进 speccode/spec/)→ /speccode:archiving,顺序硬约束)
→ [/speccode:testing 按需临时联测或共享提测]
→ /speccode:finishing-worktree(确认门禁 + 测试门禁 → 带 Speccode-Sub trailer 本地 squash 到 feature 分支,清单行翻 done)
→ /speccode:finishing-feature(门禁 → 首次交付仅提示回归 → 归档清单 → feature 分支单 PR 直通 trunk;每个 feature 都经过)
```

- 未设 `test_branch` 时归档后直接走本地门禁，无需 CI。需要临时联测才主动运行 `/speccode:testing`。用 `/speccode:init` 配置已有共享目标（如 `staging`）后优先提示联测，不自动执行。共享提测从最新远端先合 feature 再合所选子变更，选择推送后 CI 且确认目标与已验 SHA 后才普通推送。只重跑不推送，禁止强推、删除或重建共享目标。
- 所有需求同一形态:feature worktree 只放清单,子变更分支放实现;没有注册表,身份与进度从分支名、清单、`Speccode-Sub` trailer 与 `git worktree list` 推导。
- 「单 PR 直通 trunk」是 finishing-feature 的行为(所有 feature);finishing-worktree 只做本地 squash,不发 PR。
- 清单归档之后、PR 合并之前的小修正(CI 变红、评审意见、与 trunk 冲突)按 `finishing-feature`「PR 阶段的修正」处理:直接追加提交到 feature 分支,改动了已交付内容就记入归档清单的「变更记录」(只同步 trunk 不记),不另开子变更;超出界限(新增行为、扩大范围)就停下问用户,由用户选择先合并再另开 feature,或手工撤销归档后走新的子变更。
- 规格主档在 `speccode/spec/`,归档在 `speccode/archive/`。
- 脑暴文档由 brainstorming 原生落到 `speccode/changes/<slug>/brainstorm/`,落盘即提交。

## 发布纪律

bump 版本(`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json` 三处同步)的提交**必须同步更新** `CHANGELOG.md` 对应版本小节(见 `speccode/spec/plugin-packaging/spec.md`「版本发布纪律」);发版打 `v<version>` tag 并建 GitHub Release(notes 摘自 CHANGELOG);syncing 顺序 = 先 bump+CHANGELOG 再 sync,使「version 与 CHANGELOG 最新小节一致」合并后立即为真。

release bump 类 chore 与其它变更走同一链路(creating-feature → creating-worktree 入口,finishing-worktree → finishing-feature 收尾),其中文档侧走 proposing 轻档(空 delta,design.md/specs/ 可省;空 delta 轻档专属 Tier 1)→ `/speccode:applying` → syncing → archiving,不再零文档直提。

### 发版 chore 的任务清单

release chore 的 `tasks.md` 至少含下面四步(第 1 步在变更内可勾选;第 2–4 步只能合并后执行,记为不设勾选的「合并后动作」;可按当次发版追加):

1. **版本与 CHANGELOG 定稿**:三处版本号(`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`)与 `CHANGELOG.md` 该版本段(标题带日期后缀 `## [<版本>] - <YYYY-MM-DD>`,日期取定稿当天——合并或打 tag 若跨到次日,不回改;英文 highlights 行、分组条目、比较链接)在同一个提交里定稿——门面守卫钉着「每个 manifest 版本在 CHANGELOG 有对应版本段」。
2. **tag**:PR 合并后,在主干的合并提交上打 `v<version>` tag 并推送——它触发 npm 发布 workflow。
3. **GitHub Release**:建同名 Release,notes 摘自 `CHANGELOG.md` 该版本段(体例照上一版:`> EN:` highlights 行 + 浓缩分组 + 链接)。
4. **核实 npm**:`npm view speccode@<version>` 能查到该版本且 `latest` 指向它;发布失败只影响 npm(`gh run rerun <id> --failed` 可重跑),tag 与 Release 不必重做。
