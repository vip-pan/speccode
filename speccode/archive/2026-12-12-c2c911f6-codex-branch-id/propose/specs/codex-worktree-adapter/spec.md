# codex-worktree-adapter Specification Delta

## MODIFIED Requirements

### Requirement: Codex 分支名规则

解析器 SHALL 在已解析的原生前缀与合法 kebab-case 标题 slug 之间插入适配器自生成的 8 位小写十六进制标识:父分支为「前缀 + 标识 + - + slug + - + feature/bugfix/refactor/chore 中的一种」,子分支复用父分支标识为「前缀 + 父标识 + - + slug + -dev」,测试分支为「前缀 + 标识 + -speccode-test」,其标识在创建时独立生成(测试检出为仓库级单例)。标识 SHALL 由适配器内部随机生成,MUST NOT 调用 speccode 引擎的编号服务;父、子分支 MUST 使用同一标识。标识与既有分支重名时 SHALL 有界重试重新生成,重试耗尽 MUST 停止且不落任何工作树。最终名字 MUST 通过 Git 分支名校验。

#### Scenario: 自定义命名空间

- **WHEN** 前缀为 team/、标题 slug 为 payment-api、父类型为 bugfix、生成的标识为 c3d4e5f6
- **THEN** 父名为 team/c3d4e5f6-payment-api-bugfix,同标题子名为 team/c3d4e5f6-payment-api-dev,测试分支名为 team/<创建时独立生成的标识>-speccode-test

#### Scenario: 标识复用与重试

- **WHEN** 同一 feature 下创建子变更,或随机标识恰好与既有分支重名
- **THEN** 子分支复用父标识,测试分支在创建时生成自己的标识;重名时有界重试换标识,耗尽后停止且不创建任何工作树

### Requirement: Codex 工作树归属和创建

Codex 安装产物 SHALL 按原生根和宿主配置的原生前缀创建 feature 和 child。Codex 根不是所有权依据。管理范围 MUST 由当前 Git 仓库内与精确检出路径、完整本地分支绑定的自有标记限定;子变更路由另外 MUST 匹配父分支上已提交清单的完整分支列。创建前 MUST 按「前缀 + slug + - + 类型」模式检查既有分支,同模式已存在即拒绝创建——随机标识带来的名字差异 MUST NOT 绕过该守卫(防失败重跑静默造出平行 feature)。不采用、覆盖或清理现有的同名前缀分支、宿主工作树或无法校验的旧位置。子变更以无前缀的合法标题 slug 编址文档,不从分支名分割推导。

#### Scenario: 自定义前缀与并行情形

- **WHEN** Codex 配置空前缀或多段前缀,并启动两个有不同标题的需求或子变更
- **THEN** 父工作树从 trunk 切出,子工作树从各自父分支切出;分支名遵守宿主命名规则(含各自标识)、不同标题互不覆盖,同 slug+类型冲突明确停止,不切换主仓 HEAD

#### Scenario: 同目录、同前缀用户工作树

- **WHEN** 宿主根下已有同仓库另建的工作树(包括 detached 或同前缀分支)
- **THEN** 状态与清理不得将其视为 speccode 所有,原样保留

#### Scenario: 重跑拒绝平行 feature

- **WHEN** 前次创建失败后重跑,slug 与类型相同的旧分支已存在(其标识不同)
- **THEN** 创建被拒绝并明确提示,不生成带新标识的平行 feature 分支
