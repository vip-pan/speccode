# git-workflow-lifecycle Delta: branch-naming

## MODIFIED Requirements

### Requirement: 功能分支命名规则

自引入编号命名(见 branch-naming)起,本条描述的 `<type>/<slug>` 是过渡期的旧式命名:在 `/speccode:creating-feature` 与 `/speccode:creating-worktree` 改造为编号命名之前,二者仍按本条创建分支;旧式分支名 MUST 继续被识别为合法(见 branch-naming「旧式分支名的过渡容忍」),编号命名的规则以 branch-naming 为准。改造完成前,分支名(worktree 分支与集成分支同规)MUST 形如 `<type>/<slug>`,恰好一个 `/`;`type` MUST ∈ `{feature, bugfix, refactor, chore}`;`slug` MUST 只含 `[a-z0-9-]`。`/speccode:creating-worktree` 与 `/speccode:creating-feature` MUST 校验该规则,非法则拒绝并提示用户。type/slug 的确定 MUST 按以下顺序:命令参数直给(合法则直接采用,slug 即探索 topic 名,按 slug=topic 约定查找 `_exploring/<slug>`)→ `list-memory` 列出既有 `_exploring` topic 供用户选择(选定 topic 的记忆文件内容作为 type 推断来源,slug 预填 topic 名)→ AskUserQuestion 询问;推断结果 MUST NOT 静默生效,MUST 以预置推荐项形式经用户确认。MUST NOT 以扫描 `speccode/changes/` 作为推断来源(该目录仅存在于开发分支,trunk 上永不命中);MUST NOT 将未与 slug 匹配的探索 topic 内容混入推断或骨架。探索结论的承接(rename-memory 原子迁移)宿主 MUST 为 `creating-worktree`(普通需求与集成分支的子需求)与 `creating-feature`(大需求父 topic)。

#### Scenario: 合法 worktree 分支名
- **WHEN** 用户提供 slug `payment-api`,type 经上述顺序确定并经用户确认为 feature
- **THEN** worktree 分支名 MUST 为 `feature/payment-api`,对应 state 文件 `feature__payment-api.json`

#### Scenario: 非法 slug 被拒绝
- **WHEN** 用户提供的 slug 含大写字母、下划线、空格或额外的 `/`
- **THEN** `/speccode:creating-worktree` MUST 拒绝创建并提示合法字符集 `[a-z0-9-]`

#### Scenario: topic 承接宿主为 creating-worktree
- **WHEN** 命令参数直给 `feature/payment-rework`,且 `_exploring/payment-rework` 存在记忆文件
- **THEN** `/speccode:creating-worktree` MUST 以该文件为 type 推断来源(推断仍经确认),并在创建完成后经 rename-memory 承接为该分支的记忆文件

#### Scenario: 大需求父分支命名
- **WHEN** 大需求 `marketing-requirements-manage` 经 creating-feature 创建集成分支
- **THEN** 分支名 MUST 为 `feature/marketing-requirements-manage`,子分支(如 `feature/marketing-requirements-list`)MUST 从集成分支当前 head 切出

#### Scenario: 无信号时直接询问
- **WHEN** 命令参数未直给分支名,且 `list-memory` 返回空清单
- **THEN** 命令 MUST 直接以 AskUserQuestion 询问 type 与 slug,不扫描 `speccode/changes/`
