# branch-naming Delta Specification

## MODIFIED Requirements

### Requirement: 编号生成与唯一性

引擎 SHALL 提供只读 verb `new-branch-id --cwd . [--id <8位小写十六进制>]`（及同名 MCP tool，接受可选 `id` 字符串参数），返回 `{ok:true, id}`。未提供 `id`（值为 `undefined`）时，编号 MUST 取自密码学安全的随机源，verb MUST 保证返回的编号不与仓库中任何现有分支名所用的编号相同（本地分支与远端跟踪分支，同时覆盖 `<type>/<编号>-…` 与 `worktree/<编号>-…` 两种形态），随机源连续 20 次都产出已占用的编号时 MUST 返回 `{ok:false, error}`，而不是返回一个重复编号。显式提供 `id`（包括空串、缺失参数值形成的布尔值或非字符串）时，verb MUST 校验其为合法的 8 位小写十六进制字符串（`[0-9a-f]{8}`）且未被当前仓库中任何本地或远端跟踪编号分支占用；格式非法或已被占用时 MUST 返回 `{ok:false, error}` 并写明原因，MUST NOT 静默回退到随机生成新编号；合法且未占用时 MUST 原样返回 `{ok:true, id}`，供跨仓库同一需求共享 `feature-id`。编号 MUST 在创建分支时确定一次，此后不可变；分支重命名时标题可变、编号 MUST 保持。

#### Scenario: 返回未占用的随机编号
- **WHEN** 仓库已有分支 `feature/a1b2c3d4-checkout` 与远端分支 `origin/worktree/e5f6a7b8-cart`，不带 `--id` 调用 `new-branch-id`
- **THEN** 返回的 `id` MUST 匹配 `[0-9a-f]{8}`，且 MUST NOT 为 `a1b2c3d4` 或 `e5f6a7b8`

#### Scenario: 随机源退化
- **WHEN** 不带 `--id` 调用且注入的随机源连续 20 次返回已被占用的编号
- **THEN** 生成函数 MUST 返回失败结果，verb MUST 返回 `{ok:false, error}`，error 说明重试耗尽

#### Scenario: 显式复用未占用的编号
- **WHEN** 仓库中没有使用编号 `a1b2c3d4` 的本地或远端跟踪分支，调用 `new-branch-id --cwd . --id a1b2c3d4`（或 MCP `new-branch-id({ cwd, id: "a1b2c3d4" })`）
- **THEN** MUST 返回 `{ok:true, id:"a1b2c3d4"}`

#### Scenario: 显式编号已被当前仓库占用
- **WHEN** 仓库已有本地分支 `feature/a1b2c3d4-checkout` 或远端跟踪分支 `origin/worktree/a1b2c3d4-cart`，调用 `new-branch-id --cwd . --id a1b2c3d4`
- **THEN** MUST 返回 `{ok:false, error}`，error 指出该编号已在当前仓库被占用，MUST NOT 回退生成其他编号

#### Scenario: 显式编号格式非法或缺失值
- **WHEN** 调用 `new-branch-id` 时传入 `--id A1B2C3D4`、`--id a1b2c3d`、`--id z1234567`、`--id=`、`--id`（无值）或 MCP 传入非字符串 `id`
- **THEN** MUST 返回 `{ok:false, error}`，error 指出期望 8 位小写十六进制编号（`[0-9a-f]{8}`），MUST NOT 回退生成随机编号
