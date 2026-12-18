## ADDED Requirements

### Requirement: 共享测试目标写入保护

提供 test_branch 时，写入方 MUST 仅接受有效 Git 分支短名，拒绝空值、HEAD、选项式参数、引用简写和 origin/、refs/ 前缀。校验失败 MUST 在原子写前停止并指出字段名。配置持久化不依赖网络。

#### Scenario: 合法分层命名
- **WHEN** 写入 test_branch 为 qa/integration
- **THEN** 原样保存，读取值一致

#### Scenario: 非法目标
- **WHEN** CLI 或 MCP 提交 test_branch 为 null、空白、origin/staging 或 bad..name
- **THEN** 操作失败，已有文件保持原样，缺省文件不会创建

## MODIFIED Requirements

### Requirement: config.json 字段集

`.speccode/config.json` MUST 包含以下字段:
- `version: 3`
- `initialized_at`: ISO 8601 UTC 时间戳

init 默认写入(形状上可选、缺省语义由消费方定义):`pr_tool`(`"gh" | "glab" | "none"`,init 经 remote URL 猜测并经用户确认写入;`query-pr` 在缺失或 `none` 时拒绝实际查询)、`worktree_dir`(worktree 基础目录,缺省 `".speccode/worktrees"`,相对仓库根;命令正文直接读取该字段,引擎没有对应的 verb,引擎模式与 lite 模式同一规则)。

可选字段:`test_branch`（origin 下已有共享测试分支短名，缺省时 MUST NOT 自动补值）、`hooks`(事件名 → shell 命令字符串;缺失视为全部事件无 hook,见 hook-event-integration)。

`trunk`、`remote`、`code_intel_tools`、`language` 为历史已删除字段:引擎不定义退役字段机制,字段集之外的未知键(含上述四键与更早版本的 `host`、`worktree_prefix`)在读取时按普通未知键容忍与忽略,不产出警告、不被引擎消费、不进 init 字段 diff;init 整体重写 config 时它们自然消失(沿用既有未知键语义,不设特殊清理机制)。

主干分支名 SHALL 经 `default-branch` verb 运行时解析(见「default-branch 运行时探测」),MUST NOT 作为 config 字段存在;git remote 名恒为 `origin`(引擎内单源常量),MUST NOT 作为 config 字段存在。同一项目的 `.speccode/` 因此不含任何宿主或环境耦合字段,多 agent 共用天然成立。

#### Scenario: 首次 init 后最小形状

- **WHEN** 用户执行 `/speccode:init` 并接受全部默认
- **THEN** `.speccode/config.json` MUST 存在,`version` 为 `3`,含 `initialized_at`、`pr_tool`、`worktree_dir`,且不含 `trunk`、`remote`、`code_intel_tools`、`language`

#### Scenario: 含历史已删除字段的 config 读取不报错

- **WHEN** config 中残留历史版本的已删除字段(如 `trunk`、`remote`、`code_intel_tools`、`language`、`host` 或更早版本的 `worktree_prefix`)
- **THEN** 引擎各 verb 读取该 config 时 MUST 正常工作不报错,该字段被作为未知键忽略,`validateConfigShape` 对其 MUST NOT 产出警告

#### Scenario: worktree_dir 缺省中性

- **WHEN** config 存在但不含 `worktree_dir` 字段(或字段被手删)
- **THEN** 创建与收尾命令按同一缺省解析(`<worktree_dir>` = `.speccode/worktrees`),MUST NOT 因键缺失而重新询问用户或写回 config

### Requirement: config 形状契约与校验

引擎 SHALL 提供纯函数形状校验器 `validateConfigShape(config)`,产出警告字符串数组、MUST NOT 抛错:`pr_tool` 非枚举、`worktree_dir` 非字符串、`hooks` 非字符串映射各产出警告；显式 `test_branch` 为非字符串、空白、含空格或以 origin/、refs/ 开头时也 SHALL 产出警告;历史已删除字段(`trunk`/`remote`/`code_intel_tools`/`language` 等)按未知键对待,MUST NOT 产出警告(与「config.json 字段集」的历史字段容忍语义一致)。引擎 MUST NOT 提供任何 state 校验器或 lint verb;`loadConfig` 的返回形状与容错语义 MUST NOT 因本变更改变。

#### Scenario: 历史字段不产出警告
- **WHEN** `config.json` 含已删除字段 `trunk`
- **THEN** `validateConfigShape` MUST 返回空数组,`read-config` 的 `config` 原样含该键

#### Scenario: 已有配置未指定共享分支
- **WHEN** 配置不含 test_branch
- **THEN** 不产生该字段的警告，也不推断远端目标

## REMOVED Requirements

## RENAMED Requirements
