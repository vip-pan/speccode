# codex-worktree-adapter Specification

## Purpose

为 Codex 发行物提供独立安装入口，以及供后续工作树编排使用的原生设置与命名解析；其他宿主继续使用既有入口和规则。

## Requirements

### Requirement: Codex 独立安装产物

生成器 SHALL 在显式指定的新目录中生成可通过 Codex 本地 marketplace 安装的发行物。该产物从共享 skills 单向生成，保留伴生资源并携带独立的 Codex 适配器；预览产物 MUST 停用尚未接线的创建、收尾、状态、测试和重置入口，不得回退到编号式编排。源码中的共享 skills、非 Codex 入口、npm 与引擎契约 MUST NOT 因此改变。

#### Scenario: 独立生成与安装

- **WHEN** 从源码检出为 Codex 生成本地 marketplace 并安装 speccode
- **THEN** Codex 发现共享 skills 及它们的伴生资源，安装副本含 Codex 解析器，源码与非 Codex 安装不变

#### Scenario: 拒绝覆盖

- **WHEN** 生成目标已存在
- **THEN** 生成器失败且不改动已有文件

### Requirement: Codex 原生工作树设置

Codex 解析器 SHALL 使用 Codex 自己读取的 Desktop 设置和有效 Codex Home，解析工作树根与当前仓库的分支前缀；不得读取 speccode 的 `worktree_dir`，也不得将未知或无效的宿主设置静默替换为默认值。读取失败 MUST 停止且不得打印完整用户配置。解析操作 MUST NOT 创建 Git 分支或工作树。

#### Scenario: 默认设置和覆盖

- **WHEN** Codex 原生设置未覆盖工作树根或分支前缀
- **THEN** 使用有效 Codex Home 下的 worktrees 与原生默认分支前缀；设置显式覆盖时以宿主值为准

#### Scenario: 非法设置

- **WHEN** 宿主读取失败、工作树根非绝对路径，或原生分支前缀无法组成有效 Git 分支名
- **THEN** 解析失败而不回退到 speccode 目录或编号分支

### Requirement: Codex 分支名规则

解析器 SHALL 根据已解析的原生前缀与合法 kebab-case 标题 slug 生成分支名：父分支为「前缀 + slug + - + feature/bugfix/refactor/chore 中的一种」，子分支为「前缀 + slug + -dev」。MUST NOT 自动附加 speccode 的编号。最终名字 MUST 通过 Git 分支名校验。

#### Scenario: 自定义命名空间

- **WHEN** 前缀为 team/、标题 slug 为 payment-api、父类型为 bugfix
- **THEN** 父名为 team/payment-api-bugfix，同标题子名为 team/payment-api-dev