# codex-worktree-adapter Delta Specification

## MODIFIED Requirements

### Requirement: Codex 分支名规则

解析器 SHALL 在已解析的原生前缀与合法 kebab-case 标题 slug 之间插入 8 位小写十六进制标识：父分支为「前缀 + 标识 + - + slug + - + feature/bugfix/refactor/chore 中的一种」，子分支复用父分支标识为「前缀 + 父标识 + - + slug + -dev」，测试分支为「前缀 + 标识 + -speccode-test」，其标识在创建时独立生成（测试检出为仓库级单例）。创建父分支时，适配器 SHALL 默认在内部随机生成标识，同时 SHALL 支持显式传入一个已有的 8 位小写十六进制标识（用于跨仓库同一需求共享 `feature-id`）；无论自动生成还是显式传入，校验与生成均 MUST 在适配器内部完成，MUST NOT 调用 speccode 引擎的编号服务；父、子分支 MUST 使用同一标识。自动生成模式下标识与既有分支重名时 SHALL 有界重试重新生成，重试耗尽 MUST 停止且不落任何工作树；显式传入标识格式非法、或与当前仓库已有同前缀分支（本地或远端跟踪）所用标识冲突时，MUST 立即停止且不重试、不落任何工作树。最终名字 MUST 通过 Git 分支名校验。

#### Scenario: 自定义命名空间
- **WHEN** 前缀为 team/、标题 slug 为 payment-api、父类型为 bugfix、生成的标识为 c3d4e5f6
- **THEN** 父名为 team/c3d4e5f6-payment-api-bugfix，同标题子名为 team/c3d4e5f6-payment-api-dev，测试分支名为 team/<测试分支创建时独立生成的标识>-speccode-test（与父标识 c3d4e5f6 不同）

#### Scenario: 标识复用与重试
- **WHEN** 同一 feature 下创建子变更，或自动生成模式下随机标识恰好与既有分支重名
- **THEN** 子分支复用父标识，测试分支在创建时生成自己的标识；自动生成重名时有界重试换标识，耗尽后停止且不创建任何工作树

#### Scenario: 跨仓显式复用父分支标识
- **WHEN** 调用 `create-feature feature payment-api a1b2c3d4`，且当前仓库中不存在使用 `a1b2c3d4` 或同形 `payment-api-feature` 的本地或远端分支
- **THEN** 父分支名 MUST 为 `<prefix>a1b2c3d4-payment-api-feature`，后续在该 feature 下创建的子变更 MUST 自动继承 `a1b2c3d4`

#### Scenario: 显式标识非法或已被本仓占用
- **WHEN** 调用 `create-feature` 传入非法标识（如 `A1B2C3D4`、空串、长度不符）或当前仓库同前缀本地/远端分支已使用的标识
- **THEN** 创建 MUST 立即失败并说明原因，MUST NOT 重试随机生成新标识，MUST NOT 创建任何工作树或分支

### Requirement: Codex 工作树归属和创建

Codex 安装产物 SHALL 按原生根和宿主配置的原生前缀创建 feature 和 child。Codex 根不是所有权依据。管理范围 MUST 由当前 Git 仓库内与精确检出路径、完整本地分支绑定的自有标记限定；子变更路由另外 MUST 匹配父分支上已提交清单的完整分支列。创建前 MUST 按「前缀 + slug + - + 类型」模式检查既有分支，同模式已存在即拒绝创建——随机标识或显式传入标识带来的名字差异 MUST NOT 绕过该守卫（防失败重跑静默造出平行 feature）。`create-feature` 接受可选的显式 8 位小写十六进制标识作为第 3 参数；Codex 版的 `creating-feature` overlay SHALL 支持向用户接收或询问已有标识，并在创建完成后打印该 8 位标识与供兄弟仓库复用的接力提示。不采用、覆盖或清理现有的同名前缀分支、宿主工作树或无法校验的旧位置。子变更以无前缀的合法标题 slug 编址文档，不从分支名分割推导。

#### Scenario: 自定义前缀与并行情形
- **WHEN** Codex 配置空前缀或多段前缀，并启动两个有不同标题的需求或子变更
- **THEN** 父工作树从 trunk 切出，子工作树从各自父分支切出；分支名遵守宿主命名规则（含各自标识）、不同标题互不覆盖，同 slug+类型冲突明确停止，不切换主仓 HEAD

#### Scenario: 同目录、同前缀用户工作树
- **WHEN** 宿主根下已有同仓库另建的工作树（包括 detached 或同前缀分支）
- **THEN** 状态与清理不得将其视为 speccode 所有，原样保留

#### Scenario: 重跑拒绝平行 feature
- **WHEN** 前次创建失败后重跑，slug 与类型相同的旧分支已存在（无论是否显式传入不同标识）
- **THEN** 创建被拒绝并明确提示，不生成带新标识的平行 feature 分支
