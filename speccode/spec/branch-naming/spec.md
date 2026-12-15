# branch-naming Specification

## Purpose

编号分支命名：feature 分支与子变更分支的规范形式、解析与校验（`parse-branch`）、编号生成与唯一性（`new-branch-id`），以及旧式 `<type>/<slug>` 分支名的过渡容忍。父子关系由分支名里的编号表达，不依赖任何登记表。

## Requirements

### Requirement: 编号分支命名规则

speccode 管理的分支 SHALL 采用编号命名。feature 分支（需求本身）MUST 形如 `<type>/<编号>-<标题>`，`type` MUST ∈ `{feature, bugfix, refactor, chore}`；子变更分支 MUST 形如 `worktree/<父编号>-<标题>`。`<编号>` MUST 恰为 8 个小写十六进制字符（`[0-9a-f]{8}`），由 speccode 在创建分支时生成；`<标题>` MUST 匹配 `[a-z0-9]+(-[a-z0-9]+)*`（小写字母、数字与连字符，首尾为字母或数字），MUST NOT 含大写字母、下划线、空格、斜杠或非 ASCII 字符。分支名 MUST 恰含一个 `/`。子变更分支的 `<父编号>` MUST 等于其所属 feature 分支的编号，父子关系只由这个编号表达。一个 feature 只有一个子变更时，该子变更的标题 MUST 与父需求的标题相同。分支名里第一个 `-` 之前恒为编号，之后恒为标题；标题自身含 `-` 时按位置切分，不产生歧义。slug 以「8 位小写十六进制 + `-`」开头的分支名 MUST 按编号名字解析；其标题不合法时 MUST 报错，MUST NOT 退回按旧式名字解析。变更文档目录的 slug SHALL 取分支名 `/` 之后的部分（即 `<编号>-<标题>`）。

#### Scenario: 合法 feature 分支名
- **WHEN** 以标题 `checkout-flow` 创建一个功能开发需求，生成的编号为 `a1b2c3d4`
- **THEN** 分支名 MUST 为 `feature/a1b2c3d4-checkout-flow`，变更文档目录为 `speccode/changes/a1b2c3d4-checkout-flow/`

#### Scenario: 子变更分支继承父编号
- **WHEN** feature 分支 `feature/a1b2c3d4-checkout-flow` 拆出标题为 `cart` 与 `payment` 的两个子变更
- **THEN** 两个子变更分支 MUST 为 `worktree/a1b2c3d4-cart` 与 `worktree/a1b2c3d4-payment`

#### Scenario: 单子变更复制父标题
- **WHEN** feature 分支 `bugfix/e5f6a7b8-login-crash` 只有一个子变更
- **THEN** 该子变更分支 MUST 为 `worktree/e5f6a7b8-login-crash`

#### Scenario: 标题含连字符
- **WHEN** 调用 `parse-branch --branch feature/a1b2c3d4-pay-ment-api`
- **THEN** MUST 解析出 `id` 为 `a1b2c3d4`、`title` 为 `pay-ment-api`

#### Scenario: 非法标题被拒绝
- **WHEN** 提交的标题含大写字母、下划线、空格或非 ASCII 字符，或标题为空
- **THEN** 解析结果 MUST 为 `{ok:false, error}`，error MUST 指出合法字符集

### Requirement: 分支名解析

引擎 SHALL 提供只读 verb `parse-branch --cwd . --branch <分支名>`（及同名 MCP tool），对分支名做纯函数解析（不查 git、不落盘），返回 `{ok, kind, type, slug}`：feature 分支 → `kind:"feature"`，附 `id`、`title`；子变更分支 → `kind:"sub"`，附 `parentId`（父编号）、`title`；旧式分支名 → `kind:"legacy"`（见「旧式分支名的过渡容忍」）。无法识别的分支名 MUST 返回 `{ok:false, error}`，error MUST 说明违反的是哪一条（类型、斜杠个数、编号或标题）。`kind` 为 `feature` 或 `sub` 的分支名即 speccode 管理的分支名，管辖识别 SHALL 可仅凭分支名完成。未提供 `--branch` 或其值为空时 MUST 返回 `{ok:false, error}`。

#### Scenario: 解析 feature 分支
- **WHEN** 调用 `parse-branch --branch feature/a1b2c3d4-checkout-flow`
- **THEN** MUST 返回 `{ok:true, kind:"feature", type:"feature", id:"a1b2c3d4", title:"checkout-flow", slug:"a1b2c3d4-checkout-flow"}`

#### Scenario: 解析子变更分支
- **WHEN** 调用 `parse-branch --branch worktree/a1b2c3d4-cart`
- **THEN** MUST 返回 `{ok:true, kind:"sub", type:"worktree", parentId:"a1b2c3d4", title:"cart", slug:"a1b2c3d4-cart"}`

#### Scenario: 编号形态的名字标题不合法
- **WHEN** 调用 `parse-branch --branch feature/a1b2c3d4-`，或 `feature/a1b2c3d4-Pay`
- **THEN** MUST 返回 `{ok:false, error}`，error 含 `invalid title`

#### Scenario: 既非编号也非旧式的名字
- **WHEN** 调用 `parse-branch --branch feature/A1B2C3D-checkout`，或 `feature/a1b2c3d4_checkOut`
- **THEN** MUST 返回 `{ok:false, error}`，error 含 `8-char lowercase hex id`

#### Scenario: 非法类型与斜杠个数
- **WHEN** 调用 `parse-branch --branch wip/a1b2c3d4-checkout`，或 `feature/a1b2c3d4-check/out`
- **THEN** MUST 返回 `{ok:false, error}`，error 分别指出类型不合法、斜杠个数不合法

#### Scenario: 缺少分支名参数
- **WHEN** 调用 `parse-branch` 时未带 `--branch`
- **THEN** MUST 返回 `{ok:false, error}`（`parse-branch requires --branch <name>`）

### Requirement: 编号生成与唯一性

引擎 SHALL 提供只读 verb `new-branch-id --cwd . [--id <8位小写十六进制>]`（及同名 MCP tool，接受可选 `id` 字符串参数），返回 `{ok:true, id}`。未提供 `id`（值为 `undefined`）时，编号 MUST 取自密码学安全的随机源，verb MUST 保证返回的编号不与仓库中任何现有分支名所用的编号相同（本地分支与远端跟踪分支，同时覆盖 `<type>/<编号>-…` 与 `worktree/<编号>-…` 两种形态），随机源连续 20 次都产出已占用的编号时 MUST 返回 `{ok:false, error}`，而不是返回一个重复编号。显式提供 `id`（包括空串、缺失参数值形成的布尔值或非字符串）时，verb MUST 校验其为合法的 8 位小写十六进制字符串（`[0-9a-f]{8}`）且未被当前仓库中任何本地或远端跟踪编号分支占用；格式非法或已被占用时 MUST 返回 `{ok:false, error}` 并写明原因，MUST NOT 静默回退到随机生成新编号；合法且未占用时 MUST 原样返回 `{ok:true, id}`，供跨仓库同一需求共享 `feature-id`。编号 MUST 在创建分支时确定一次，此后不可变；分支重命名时标题可变、编号 MUST 保持。

#### Scenario: 返回未占用的编号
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

### Requirement: 旧式分支名的过渡容忍

在创建命令改造为编号命名之前创建的分支，形如 `<type>/<slug>`（`type` ∈ `{feature, bugfix, refactor, chore}`，`slug` 匹配 `[a-z0-9-]+`，且不符合编号命名形态）SHALL 被识别为 `kind:"legacy"`：`parse-branch` MUST 返回 `{ok:true, kind:"legacy", type, slug}`，引擎的分支键校验（`validateBranch`）MUST 接受它，使其可以继续走完后续流程。旧式名字与编号名字按形态区分；恰好处处符合编号形态的名字按编号名字解析。编号命名生效后，命令 MUST NOT 再创建旧式名字的分支。`worktree/` 前缀只接受带父编号的子变更形态，不属于旧式名字的容忍范围。

#### Scenario: 旧式分支名被容忍
- **WHEN** 调用 `parse-branch --branch feature/payment-api`
- **THEN** MUST 返回 `{ok:true, kind:"legacy", type:"feature", slug:"payment-api"}`

#### Scenario: 形似编号但位数不符的名字按旧式解析
- **WHEN** 调用 `parse-branch --branch refactor/a1b2c3d4x-checkout`（第一个 `-` 之前有 9 个字符）
- **THEN** MUST 返回 `{ok:true, kind:"legacy", type:"refactor", slug:"a1b2c3d4x-checkout"}`

#### Scenario: 旧式名字通过分支键校验
- **WHEN** 以 `refactor/commands-to-skills` 调用 `validateBranch`
- **THEN** MUST 返回 `true`，`branchToStateName` MUST 返回 `refactor__commands-to-skills`

#### Scenario: 不在容忍范围的名字
- **WHEN** 调用 `parse-branch --branch wip/payment` 或 `worktree/payment`
- **THEN** MUST 返回 `{ok:false, error}`
