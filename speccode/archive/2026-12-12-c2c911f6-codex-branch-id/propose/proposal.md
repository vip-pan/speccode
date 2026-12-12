---
tier: 2
---

# proposal — Codex 分支命名加入 8 位十六进制标识

## Why

0.9.4 起 Codex 专用工作树流程改为跟随 Codex 宿主前缀、不再走 speccode 编号规则,分支名里没有任何身份位;父子(与测试)关系无法从分支名表达,与主链路「编号分支、父子关系由编号表达」的拓扑哲学不一致。

## What Changes

- Codex 分支命名加入 8 位小写十六进制标识:feature 为 `<prefix><id>-<slug>-<type>`,标识置于 slug 之前、类型后缀仍收尾。
- 子变更(`dev`)复用父 feature 的标识:`<prefix><父id>-<slug>-dev`;测试分支也带标识:`<prefix><id>-speccode-test`,替代固定 `<prefix>speccode-test`。
- 标识由适配器内部 crypto 随机生成(自包含,不调引擎 new-branch-id);`branchFree` 撞名时有界重试换标识。
- 保留「同 slug+类型模式已存在仍拒绝」守卫:随机标识不得让失败重跑静默造出平行 feature。
- 同步 skill-overlays 文案、host-mapping/codex.md 命名章节、codex 两个守卫测试与 CHANGELOG([Unreleased])。

无 BREAKING:归属校验本就靠 marker + 清单分支列,不靠分支名;旧布局的既有分支继续被识别与收尾。

## Capabilities

- codex-worktree-adapter(修改:分支名规则、工作树归属和创建)

## Impact

- `.codex-plugin/worktree.mjs`(命名生成 + 纯函数测试注入)
- `.codex-plugin/lifecycle.mjs`(create 路径、守卫、测试分支命名)
- `.codex-plugin/skill-overlays.mjs`(命名文案)
- `references/host-mapping/codex.md`(工作树配置与命名章节)
- `tests/codex-worktree.test.mjs`、`tests/codex-lifecycle.test.mjs`
- `CHANGELOG.md`([Unreleased])

不动引擎(verb/MCP/parse-branch/new-branch-id)、其他宿主编号规则、归属校验机制、宿主配置读取。
