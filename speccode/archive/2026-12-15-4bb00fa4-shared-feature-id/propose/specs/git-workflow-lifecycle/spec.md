# git-workflow-lifecycle Delta Specification

## MODIFIED Requirements

### Requirement: 功能分支命名规则

speccode 创建的分支 MUST 采用编号命名(规则以 branch-naming 为准):`/speccode:creating-feature` 创建 feature 分支 `<type>/<编号>-<标题>`(`type` MUST ∈ `{feature, bugfix, refactor, chore}`;`<编号>` 经 `new-branch-id` 生成,多仓同一需求场景下 SHALL 支持经 `--id <8位小写十六进制>` 传入已有编号并交由 `new-branch-id --cwd . --id <id>` 做格式与本仓唯一性校验;`<标题>` 只含 `[a-z0-9-]` 且首尾为字母或数字),`/speccode:creating-worktree` 创建子变更分支 `worktree/<父编号>-<标题>`。两个命令 MUST 在创建前用 `parse-branch` 校验拼出的分支名(`kind` MUST 分别为 `feature` 与 `sub`),非法则拒绝创建并转述引擎给出的 error,MUST NOT 静默改写用户给的标题或静默替换非法/冲突的显式编号。type 与标题的确定 MUST 按以下顺序:命令参数直给(合法则直接采用)→ 向用户询问(给出选项与推荐项);推断结果 MUST NOT 静默生效。`creating-feature` 参数直给已有编号时直接传给 `new-branch-id --id`;未给且场景涉及多仓库(或在询问环节提供可选复用项)时可询问是否复用已有编号,默认自动生成新编号。创建完成后 `creating-feature` SHALL 在输出中显式打印 `Feature-ID: <编号>` 与可直接复制到兄弟仓库的接力命令提示。`slug=topic` 约定与 `_exploring` 记忆查找 MUST NOT 再参与分支名的确定。不带编号的 `<type>/<slug>` 是旧式命名:只有当父 feature 本身是改造前创建的旧式集成分支(检出在主仓、带清单,且分支名经 `parse-branch` 解析为 `kind:"legacy"`)时,`creating-worktree` 才 MUST 照旧为它切出 `<type>/<slug>` 子分支;除此之外命令 MUST NOT 创建旧式名字的分支。

#### Scenario: 多仓复用已有编号创建 feature
- **WHEN** 用户在兄弟仓执行 `/speccode:creating-feature feature checkout-ui --id a1b2c3d4`，且 `a1b2c3d4` 未在当前仓库被占用
- **THEN** 命令 MUST 调用 `speccode new-branch-id --cwd . --id a1b2c3d4`，创建 `feature/a1b2c3d4-checkout-ui`，并在输出中打印 `Feature-ID: a1b2c3d4` 与接力提示

#### Scenario: 多仓复用编号冲突时拒绝创建
- **WHEN** 用户在兄弟仓传入 `--id a1b2c3d4`，但 `new-branch-id --cwd . --id a1b2c3d4` 返回 `{ok:false, error}`
- **THEN** 命令 MUST 原样转述引擎 error 并退出，MUST NOT 静默改用随机编号创建分支

### Requirement: 大需求父实体与集成分支

编号命名生效后,「集成分支」就是 feature 分支本身:子变更经 `/speccode:creating-worktree` 从所属 feature 分支当前 head 切出;feature 的身份 = 带清单的分支(编号 feature 分支,或检出在主仓的旧式集成分支),没有任何注册表。`creating-worktree` 创建子分支时 MUST 把开工状态回写进清单文档的子变更状态表(该子变更已有的 `planned` 行翻成 `in_progress` 并填上分支名,没有则新增一行;见 feature-checklist)。若本子变更在清单状态表里的「依赖」列包含带 `:` 的跨仓依赖(`<repo>:<sub-slug>`),`creating-worktree` SHALL 在创建前向用户提示该跨仓依赖并提醒确认对应仓库的子变更或契约已就绪(只读提示,MUST NOT 访问或探测外部仓库目录)。creating-worktree 的父实体判定 MUST 按序消歧:①当前检出的分支经 `parse-branch` 解析为 `kind:"feature"` → 它就是父实体(编号路径,命令 MUST 在该 feature worktree 内运行);②解析为 `kind:"sub"`(子变更 worktree 内)→ 报错退出并说明清单只在 feature worktree 里修改,MUST NOT 走旧式路径、MUST NOT 创建分支;③否则主仓检出的当前分支带清单且经 `parse-branch` 解析为 `kind:"legacy"` → 它就是旧式父 feature(清单回写经 `git -C <主仓根>` 提交在主仓检出的父 feature 分支上;MUST NOT 自行 `checkout`);不满足 → 报错并引导先执行 `/speccode:creating-feature`。子分支间的并行/串行 MUST NOT 引入依赖机制:并行兄弟从同一 head 切出,串行后序在先序合入 feature 分支后再切(切点即依赖);子变更进度板 MUST 经 `/speccode:status` 从清单文档与 trailer 派生渲染(身份来自清单「子变更状态表」,状态来自清单行与 `Speccode-Sub` trailer,串并行由用户依进度板决策)。

#### Scenario: 子变更含跨仓依赖时提醒确认
- **WHEN** 清单里子变更 `a1b2c3d4-store` 的「依赖」列为 `order-service:a1b2c3d4-api`，用户经 `creating-worktree` 创建该子变更
- **THEN** 命令 MUST 在切出前提醒用户确认 `order-service:a1b2c3d4-api`（或其接口契约）已就绪，且 MUST NOT 访问外部仓库目录

### Requirement: finishing-feature 单 PR 流程

`/speccode:finishing-feature` MUST 先推导进度(归档目录与 PR 状态),未归档时经 finish 阻塞门禁,随后归档清单(`git mv speccode/features/<slug> speccode/archive/<YYYY-MM-DD>-<slug>-feature`,目标已存在则把内容放进去不报错;提交 `docs(speccode): archive feature <slug>`),再创建并阻塞等待唯一 PR(feature 分支→trunk);合并后 MUST 清理 feature worktree 与本地分支(远端分支保留作历史;旧式集成分支检出在主仓时 MUST 先切回 trunk 再删本地分支)、触发 onFeatureFinished,主仓检出的 HEAD MUST 已在 trunk(本命令 MUST NOT 改变任何既有检出的 HEAD;不在 trunk 时只 `fetch`、跳过 `pull`),只需 `fetch & pull`;全程 MUST NOT 创建 `-complete` 分支、MUST NOT 执行任何文档剥离操作。PR 菜单 MUST 恰好为三项:「PR + 等待合并」「PR + 不等待」「保留 worktree」,且 MUST 在推送与建 PR 之前呈现(「保留 worktree」= 不推送、不建 PR)。对于编号 feature，建 PR 时 PR 正文 SHALL 包含 `Feature-ID: <父编号>`，以便在代码托管平台按编号全局检索同一需求的跨仓 PR；若归档清单「概要」的「关联仓库」非空（且非「无」），建 PR 时正文 SHALL 一并附上该关联仓库信息，且在首次呈现三项 PR 菜单前 SHALL 提醒用户本需求涉及多仓协同（建议先选「PR + 不等待」对齐各仓 PR，再按清单约定的顺序合并，合并后逐仓重跑 `--resume` 收尾），该提醒只提示不阻断。其余 `--resume` 推导、未提交改动护栏与「PR 阶段的修正」路径保持既有全部规则不变。

#### Scenario: 编号 feature 建 PR 正文携带 Feature-ID 与关联仓库提醒
- **WHEN** 编号 feature `feature/a1b2c3d4-checkout-ui` 的清单「概要」登记了「关联仓库: order-service（先合）、web-frontend」，门禁通过并归档后进入「单 PR 流程」
- **THEN** 命令 MUST 在呈现三项 PR 菜单前打印多仓对齐与合并顺序提醒，并在实际建 PR 时于 PR 正文写入 `Feature-ID: a1b2c3d4` 及关联仓库信息
