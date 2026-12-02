# code-intel-tool-integration Specification

## Purpose

认知型命令的代码智能咨询(代码索引 + 代码知识图谱 MCP 工具):基于会话可见性——当前会话中可用的代码智能工具优先、缺失则静默回退 Grep/Glob/Read,不探测、不登记 config;以及 worktree 基础目录的配置化(`worktree_dir` 由命令正文直接读取,没有对应的 verb)。

## Requirements

### Requirement: 命令咨询行为

认知型命令的代码智能咨询 SHALL 基于会话可见性,不依赖任何持久登记:命令正文以统一模板表述「若当前会话中可用的代码智能工具(如代码图谱/索引类 MCP 或 CLI),参考代码时 MUST 优先使用;不可用或不存在则静默回退 Grep/Glob/Read;任何情况下工具缺失 MUST NOT 导致报错」。命令 MUST NOT 读取 config 字段或调用探测 verb 来决定咨询行为(探测 verb 已删除);worktree 目录的解析与 `.gitignore` 提示见「worktree 基础目录配置」(命令正文直接读 config 字段,没有对应的 verb)。

#### Scenario: 会话内有代码智能工具
- **WHEN** 会话中可用代码图谱/索引类 MCP 或 CLI,命令需参考代码
- **THEN** 命令 MUST 优先使用该工具进行代码参考

#### Scenario: 会话内不可用
- **WHEN** 会话中无任何代码智能工具
- **THEN** 命令 MUST 静默回退 Grep/Glob/Read,不报错、不警告

#### Scenario: prose 零登记依赖
- **WHEN** 检查 `skills/*/SKILL.md`
- **THEN** 不存在 `config.code_intel_tools` 或 `detect-code-intel-tools` 的引用;咨询段与会话状态之外的一切登记解耦

### Requirement: worktree 基础目录配置

config SHALL 支持 `worktree_dir` 字段(默认 `.speccode/worktrees`,相对仓库根);init MUST 询问并写入(自定义值 MUST NOT 为空或纯空白)。需要它的命令(creating-feature、creating-worktree、finishing-worktree、reset、status、testing)MUST 在正文里直接读取该字段并套用同一缺省——引擎模式与 lite 模式同一规则,没有对应的 verb,键缺失时 MUST NOT 重新询问用户或写回 config;字段为空串或纯空白视为 config 损坏,MUST 报错退出并提示修正(删掉该键用缺省,或填一个值),MUST NOT 按缺省解析。`worktree_dir` 位于仓库根之内且未被 `.gitignore` 忽略时,init 与 creating-feature SHOULD 提示用户把它加入 `.gitignore`(worktree 目录是运行时数据,不进版本库);位于仓库根之外时不提示。判定「仓库内」只比较路径,路径边界按分隔符判(仓库根与 `仓库根-evil` 不算内;仓库外的路径上 `git check-ignore` 会 fatal),不调用 `git check-ignore`;判定「已忽略」用带尾斜杠的 `git check-ignore -q '<worktree_dir>/'`(目录语义——目录尚不存在时裸路径无法命中目录模式;纯 git,lite 下同样可用)。

#### Scenario: 默认值
- **WHEN** init 时用户未自定义 worktree 目录
- **THEN** `worktree_dir` MUST 写为 `.speccode/worktrees`

#### Scenario: 键缺失时按缺省解析
- **WHEN** config.json 中 `worktree_dir` 键缺失,执行任一需要 `<worktree_dir>` 的命令
- **THEN** 命令 MUST 按 `.speccode/worktrees` 解析(相对仓库根),不重新询问、不写回 config

#### Scenario: 字段为空白
- **WHEN** config.json 中 `worktree_dir` 为空串或纯空白,执行任一需要 `<worktree_dir>` 的命令
- **THEN** 命令 MUST 报错退出并提示修正(删掉该键用缺省,或填一个值),MUST NOT 按缺省解析、询问或写回

#### Scenario: worktree_dir 在仓库外
- **WHEN** `worktree_dir` 配置为仓库根之外的路径
- **THEN** 命令 MUST 静默继续,不提示 `.gitignore`

#### Scenario: worktree_dir 在仓库内且未忽略
- **WHEN** `worktree_dir` 在仓库根之内且未被 `.gitignore` 忽略
- **THEN** init 与 creating-feature MUST 提示用户建议把它加入 `.gitignore`,不因此中止

