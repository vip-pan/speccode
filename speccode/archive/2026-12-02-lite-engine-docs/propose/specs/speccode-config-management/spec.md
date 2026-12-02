# speccode-config-management Delta: lite-engine-docs

## MODIFIED Requirements

### Requirement: config.json 字段集

`.speccode/config.json` MUST 包含以下字段:
- `version: 3`
- `initialized_at`: ISO 8601 UTC 时间戳

init 默认写入(形状上可选、缺省语义由消费方定义):`pr_tool`(`"gh" | "glab" | "none"`,init 经 remote URL 猜测并经用户确认写入;`query-pr` 在缺失或 `none` 时拒绝实际查询)、`worktree_dir`(worktree 基础目录,缺省 `".speccode/worktrees"`,相对仓库根;命令正文直接读取该字段,引擎没有对应的 verb,引擎模式与 lite 模式同一规则)。

可选字段:`hooks`(事件名 → shell 命令字符串;缺失视为全部事件无 hook,见 hook-event-integration)。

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


### Requirement: init 字段级幂等
`/speccode:init` 二次执行时 MUST 按字段逐个询问 `[旧值]→[新值]` diff,而非整体覆盖。

#### Scenario: 字段未变化
- **WHEN** 二次 init 时某字段值与之前一致
- **THEN** 命令 MUST 跳过该字段,不写入

#### Scenario: 字段值变化
- **WHEN** 二次 init 时 `worktree_dir` 字段从 `".speccode/worktrees"` 变为 `".wt"`
- **THEN** 命令 MUST 显示 diff 并询问用户确认是否更新,只有用户确认后才写入


### Requirement: 备份机制
`/speccode:init` 与 `/speccode:reset` 在覆盖 `config.json` 前 MUST 生成 `config.json.bak.<timestamp>` 备份;`backupConfig` 在生成新备份后 SHALL 执行轮转:同目录下同前缀 `config.json.bak.*` 仅保留最新 `BACKUP_KEEP`(=5,单源常量)份,更旧者删除;轮转按文件名内时间戳排序,与生成时序一致;轮转删除 MUST 仅匹配 `config.json.bak.` 前缀,绝不触碰其他文件。lite 模式(无引擎)下 init 与 reset MUST 以 `cp` + 同一前缀的保留规则完成等价的备份与轮转(见 lite-degradation 锚点段)。

#### Scenario: init 二次执行触发备份
- **WHEN** `.speccode/config.json` 已存在且用户再次执行 `/speccode:init`
- **THEN** 现有 config MUST 被备份为 `config.json.bak.<timestamp>`,再写新内容

#### Scenario: reset 触发备份
- **WHEN** 用户执行 `/speccode:reset`
- **THEN** 当前 config MUST 被备份为 `config.json.bak.<timestamp>`,再清空用户选择清理的字段

#### Scenario: 超过保留窗口的备份被轮转
- **WHEN** 目录中已存在 5 份 `config.json.bak.*` 且再次调用 `backupConfig`
- **THEN** 新备份写入后目录内恰有 6→5 份该前缀文件,最旧一份被删除,其余文件不受影响

#### Scenario: lite 下等价备份
- **WHEN** 引擎缺失时执行 init 二次运行或 reset
- **THEN** 命令 MUST 以 `cp` 生成 `config.json.bak.<timestamp>` 并只保留最新 5 份同前缀文件

#### Scenario: 不足窗口时零删除
- **WHEN** 目录中 `config.json.bak.*` 少于等于 5 份时调用 `backupConfig`
- **THEN** 仅新增一份备份,不删除任何既有文件


### Requirement: 写文件原子性

引擎对 `.speccode/config.json` 的任何写入 MUST 采用"写临时文件 + `mv` 覆盖"模式,避免半写半旧;lite 模式(无引擎)下 init 与 reset 按锚点段手写或手改 config 是唯一例外(见 lite-degradation)。

#### Scenario: 写入过程异常退出
- **WHEN** AI 进程在写入 config.json 时被 kill
- **THEN** `config.json` MUST 保持写入前的完整旧内容(由 `mv` 原子性保证),不留半写状态
