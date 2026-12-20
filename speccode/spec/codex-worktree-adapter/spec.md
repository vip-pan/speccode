# codex-worktree-adapter Specification

## Purpose

为 Codex 发行物提供独立安装入口，以及供后续工作树编排使用的原生设置与命名解析；其他宿主继续使用既有入口和规则。

## Requirements

### Requirement: Codex 独立安装产物

生成器 SHALL 在显式指定的新目录中生成可通过 Codex 本地 marketplace 安装的发行物。该产物从共享 skills 单向生成，保留伴生资源并携带独立的 Codex 适配器；产物 MUST 接线 Codex 独有的创建、收尾、状态、测试、重置及子变更文档身份校验；归属无法确认时不得回退到编号式编排。源码中的共享 skills、非 Codex 入口、npm 与引擎契约 MUST NOT 因此改变。

#### Scenario: 独立生成与安装

- **WHEN** 从源码检出为 Codex 生成本地 marketplace 并安装 speccode
- **THEN** Codex 发现共享 skills 及它们的伴生资源，安装副本含 Codex 解析器，源码与非 Codex 安装不变

#### Scenario: 拒绝覆盖

- **WHEN** 生成目标已存在
- **THEN** 生成器失败且不改动已有文件

### Requirement: Codex 原生工作树设置

Codex 解析器 SHALL 使用 Codex app-server 不带 cwd 读取的宿主级 Desktop 设置和有效 Codex Home，解析工作树根与分支前缀；不得加载仓库层覆盖，不得读取 speccode 的 `worktree_dir`，也不得将未知或无效的宿主设置静默替换为默认值。读取失败 MUST 停止且不得打印完整用户配置。解析操作 MUST NOT 创建 Git 分支或工作树。

#### Scenario: 默认设置和覆盖

- **WHEN** Codex 原生设置未覆盖工作树根或分支前缀
- **THEN** 使用有效 Codex Home 下的 worktrees 与原生默认分支前缀；设置显式覆盖时以宿主值为准

#### Scenario: 工作目录不改变设置来源

- **WHEN** 在已信任且含有 Desktop 设置覆盖的仓库检出中解析设置
- **THEN** 仍以宿主级设置为准，与在该仓库其他工作树调用时一致

#### Scenario: 非法设置

- **WHEN** 宿主读取失败、工作树根非绝对路径，或原生分支前缀无法组成有效 Git 分支名
- **THEN** 解析失败而不回退到 speccode 目录或编号分支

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

### Requirement: Codex 子变更落地和 feature 收尾

子变更 SHALL 按已提交清单的完整分支名定位父分支，只在其受管工作树本地 squash。落地 MUST 保留文档、测试、确认门禁，记录准确的 Speccode-Sub trailer；重跑不得重复 squash，清理须核验检出与分支 tip 仍匹配。feature SHALL 在行状态与范围内 trailer 双向一致且无待确认项后归档，沿用单 PR 及按完整 head 名续跑的流程。自动移除 feature 检出前 MUST 绑定同一个 origin 推拉仓库，并验证同仓库 PR/MR 已将当前 head SHA 合入目标默认分支；未经确认的远端操作、未知 PR 状态和未证明归属或含有未提交、忽略文件或索引隐藏路径的检出 MUST NOT 触发自动清理。

#### Scenario: 续跑准确且保留异常工作树

- **WHEN** squash 已提交但清单未回写、测试失败，或子变更又有新提交
- **THEN** 重跑不重复 squash；只有通过复测、完整分支与提交仍匹配时才完成清单回写和受管清理

### Requirement: Codex 附属流程隔离

状态 SHALL 只读。`inspect` 返回的受管 feature 条目 SHALL 附带从分支名与已校验 slug 精确派生的只读 8 位标识 `branchId`(旧式无标识布局为 `null`),不改动既有所有权标记 schema;Codex 版 `status` SHALL 支持在显式传入多个仓库路径与可选 8 位标识时,逐仓运行只读 `inspect` 并按 `branchId` 聚合报告(单仓不可访问或非受管时仅报告该仓、不阻断其余仓库,不读写任何全局注册表)。测试 SHALL 使用与其他宿主分离的自有测试检出，采用真实合并；reset SHALL 阻止在飞受管工作树并保留非受管检出与其他宿主配置。共享技能和非 Codex adapter MUST NOT 改变。

#### Scenario: 文档到测试的连续性

- **WHEN** 在 Codex 拓扑中的子变更运行文档链、测试或重置
- **THEN** 文档链以注册的子变更 slug 为准，测试只操作当前仓库自有测试检出，重置绝不以 Codex 根或 speccode worktree_dir 批量删除

#### Scenario: inspect 派生 branchId 与跨仓只读聚合

- **WHEN** 在配置任意原生前缀（含非 `/` 前缀）的仓库中对已创建的 Codex feature 运行 `inspect`，或在 Codex `status` 中显式传入多个仓库路径与 8 位标识
- **THEN** `inspect` 返回的 `features[]` 条目 MUST 含精确派生的 8 位 `branchId`；跨仓 `status` MUST 逐仓只读 `inspect` 按 `branchId` 汇总且不写任何全局注册表

### Requirement: Codex 测试检出与共享目标分离

Codex SHALL 保留宿主前缀、8 位编号与 speccode-test 后缀。仅缺省 test_branch 时可走临时路径。配置有效时 MUST 使用最新精确远端目标准备受管检出并验证来源。inspect MUST 保持本地只读。

#### Scenario: 临时联测
- **WHEN** 未设置 test_branch 并主动调用 testing
- **THEN** 从默认主干准备 Codex 自有测试检出，支持空前缀和自定义前缀，不自动推送

#### Scenario: 远端已有团队提交
- **WHEN** staging 有主干未包含的提交，且配置 test_branch 为 staging
- **THEN** 共享检出以最新 staging SHA 为基准，不要求检出本地 staging，不使用过时缓存

#### Scenario: 显式配置异常
- **WHEN** 配置损坏、目标非法、为默认主干、不存在或无法核实
- **THEN** 停止，禁止回退主干、创建远端或修改原检出

### Requirement: Codex 共享推送与清理保护

共享模式 MUST 只向确认的完整目标普通推送受管检出的已验 SHA，MUST NOT 强推、重建或删除共享分支。

#### Scenario: 目标前进或被改写
- **WHEN** 推送前或推送时发现同事推进目标
- **THEN** 仅正常前进可重合原来源、复验并重新确认一次，删除、改写或再次失败停止，保留团队历史

#### Scenario: 检出变化
- **WHEN** 首次推送或重试前发现额外提交、待测来源变化或未提交文件
- **THEN** 中止推送，不能仅凭祖先关系判定安全

#### Scenario: 模式切换与清理
- **WHEN** 目标变更或移除，或执行 reset、--clean、rebuild-test
- **THEN** 无法验证归属、目标、干净状态及独有提交安全性时保留现场，不能按临时模式覆写共享检出

### Requirement: Codex 生成技能的一致性

生成包内 init、archiving、testing 和 reset SHALL 采用一致的 test_branch 语义，保持工作树归属与原子写入约束。

#### Scenario: 二次初始化与归档
- **WHEN** 用户选择保留、修改或移除共享目标并完成归档
- **THEN** 保留其他宿主的 worktree_dir，按最终配置给出下一步，不自动推送

#### Scenario: 共享提测验收
- **WHEN** 用户选择推送后 CI 或人工验收
- **THEN** 报告已验证提交与实际目标，等待对应结果；只重跑不得再次推送
