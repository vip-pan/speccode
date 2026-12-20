---
tier: 2
---

# Codex 共享测试目标适配

## Why
通用技能已支持 test_branch。Codex 生成包的 testing 仍按默认主干准备检出，并把本地测试分支名当作默认推送目标。团队的 staging 无法按配置获得已验证的提交。

## What Changes
- 缺省保留按需临时联测。配置有效时从最新共享目标准备 Codex 自有测试检出，保留宿主前缀和编号。
- 共享提测仅允许确认后将已验 SHA 普通推到精确目标。保护并发更新、旧检出、未推送提交和同名分支。
- 对齐生成包内 init、archiving、testing、reset 的配置、操作和清理指令。

## Capabilities
- codex-worktree-adapter 增加共享提测目标契约。

## Impact
修改 .codex-plugin/lifecycle.mjs、.codex-plugin/skill-overlays.mjs、tests/codex-lifecycle.test.mjs 和 tests/codex-staging.test.mjs。通过 stage-codex 生成临时插件实测。保持通用技能和其他宿主行为不变，不改本机已安装插件。
