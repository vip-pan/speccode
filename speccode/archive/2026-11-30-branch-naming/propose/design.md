# Design: branch-naming

## Context

- 现状：`lib/slug.mjs` 是命名的唯一实现——`TYPES`（四个类型）、`validateSlug`（`^[a-z0-9-]+$`）、`validateBranch`（`<type>/<slug>`）、`branchToStateName` / `stateNameToBranch`（`<type>__<slug>`）。`lib/state.mjs` 用 `TYPES` 校验 state 的 `type`，`lib/memory.mjs` 用 `validateBranch` 校验分支键。
- 命名规则的主规格在 `git-workflow-lifecycle`「功能分支命名规则」；21 个 skill 以文字引用 `<type>/<slug>` 形态（trunk 防护、slug 段计算等）。
- 约束：本需求用旧版流程建设，自己的在飞分支（`feature/git-native-flow`、`feature/branch-naming`）都是旧式名字；后续子变更（`feature-worktree`、`landing`、`checklist-status`）才把命令接到新命名上。
- 用户已定：编号小写十六进制；旧式名字识别为 legacy 并容忍；标题仅 ASCII；编号生成与解析放进引擎（两个 verb）。

## Goals

- 一个纯函数就能回答“这个分支名是什么、属于谁、合不合法”，不查 git、不落盘。
- 编号在创建时生成一次，保证不与现有分支撞号。
- 在飞的旧式分支零影响；`branchToStateName` 等既有函数对新名字同样成立。
- 每条规则都有单测钉住，后续子变更接线时不需要再碰命名逻辑。

## Non-Goals

- 改 creating-feature / creating-worktree / finishing-* 的行为（`feature-worktree`、`landing`）。
- 由 `parentId` 反查父分支的分支名（需要列 git 分支；归 `checklist-status` 的派生逻辑）。
- 清退旧式名字。

## Decisions

1. **纯增量，不替换旧函数。** `validateSlug`、`branchToStateName`、`stateNameToBranch`、`TYPES` 原样保留；新增 `FEATURE_TYPES`、`SUB_TYPE`、`BRANCH_TYPES`、`BRANCH_ID_RE`、`TITLE_RE`、`parseBranchName`、`generateBranchId`。被否的备选：把 `validateBranch` 改成只认新名字——在飞的旧分支会立刻无法收尾。
2. **`validateBranch` 放宽为“三种合法形态都接受”。** 它是 memory 与 state 路径的分支键守卫，新名字的分支必须能通过它。被否的备选：`validateBranch` 只认旧式、另加一个新校验——两套“合法”并存，调用方容易选错。
3. **`parseBranchName` 按位置切分，不靠正则回溯。** 规则：恰好一个 `/`；`/` 之前是类型；之后按第一个 `-` 切成编号与标题。先判编号形态（`[0-9a-f]{8}` + `-` + 合法标题），再判旧式形态。一个旧式名字若恰好处处符合编号形态（如 `feature/deadbeef-pay`），按编号名字解析——形态决定，无法也不需要区分。slug 以「8 位小写十六进制 + `-`」开头就按编号名字处理，标题不合法时报错而不是退回旧式（否则 `feature/a1b2c3d4-` 这种标题为空的名字会被旧式规则放过，因为旧式 slug 允许连字符结尾）；第一个 `-` 之前不是恰好 8 位小写十六进制的名字（如 `refactor/a1b2c3d4x-checkout`）按旧式解析。（写计划时在临时目录里跑过解析器的边界用例后补上的规则。）
4. **`worktree/` 不是旧式名字的容忍对象。** 旧式名字只在四个 feature 类型下被容忍；`worktree/` 必须带父编号。
5. **`generateBranchId` 是注入随机源的纯函数**，默认用 `node:crypto` 的 `randomBytes`（4 字节 → 8 个十六进制字符）。verb `new-branch-id` 负责查重与重试（上限 20 次），查重范围是 `git for-each-ref` 列出的本地分支与远端跟踪分支里，符合 `<type>/<编号>-…` 或 `worktree/<编号>-…` 形态的编号。被否的备选：把查重也做进纯函数——需要 git，就不再是纯函数；放在 verb 层可以用临时仓库端到端测。
6. **`parse-branch` 与 `new-branch-id` 都是只读 verb**，不写任何文件；MCP tool 与 verb 同名同形。属增量变更，`CONTRACT_VERSION` 不变。
7. **state 类型枚举加 `worktree`。** `lib/state.mjs` 的形状校验与写入门禁改用 `BRANCH_TYPES`；子变更分支的 state `type` 为 `worktree`。state 将在 `remove-state-memory` 退役，这里只为过渡期不卡住后续子变更。
8. **本子变更不改任何 skill。** 两个新 verb 目前没有调用方；lite 锚点段不加降级行，等 `feature-worktree`、`landing` 接线时再加。
9. **主规格的处理**：`branch-naming` 作为新 capability（带 Purpose，供 syncing 播种新主规格）；旧的「功能分支命名规则」只在开头加一句过渡说明，其余逐字保留——它描述的 type/slug 确定顺序（含 memory 承接）在创建命令改造前仍然有效，整体重写留给 `feature-worktree` 与 `remove-state-memory`。

## Risks

- **`validateBranch` 放宽后放进非法名字** → 放宽只针对三种明确定义的形态；类型集合、斜杠个数、编号与标题各有用例（含 `wip/x`、`feature/a/b`、`feature/A1B2C3D-x` 等反例）。
- **编号查重漏掉某种分支来源** → `for-each-ref` 同时列 `refs/heads` 与 `refs/remotes`；测试在临时仓库里造本地分支与远端跟踪分支各一个。
- **旧式名字与新名字的边界模糊** → 用例钉住 `feature/deadbeef-pay` 按编号名字解析、`feature/payment-api` 按旧式解析。
- **后续子变更接线时才发现接口不够用** → `parseBranchName` 的返回字段在 spec 里逐项写明；需要更多派生（由 `parentId` 反查父分支名）时在后续子变更新增函数，不改本函数的返回形状。

## Open Questions

无。
