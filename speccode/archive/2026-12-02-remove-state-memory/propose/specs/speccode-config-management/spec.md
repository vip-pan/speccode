# speccode-config-management Delta: remove-state-memory

## MODIFIED Requirements

### Requirement: config.json 字段集

`.speccode/config.json` MUST 包含以下字段:
- `version: 3`
- `initialized_at`: ISO 8601 UTC 时间戳

init 默认写入(形状上可选、缺省语义由消费方定义):`pr_tool`(`"gh" | "glab" | "none"`,init 经 remote URL 猜测并经用户确认写入;`query-pr` 在缺失或 `none` 时拒绝实际查询)、`worktree_dir`(worktree 基础目录,缺省 `".speccode/worktrees"` 由 `resolve-worktree-dir` 单源解析)。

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
- **THEN** `speccode resolve-worktree-dir --cwd .` 返回 `dir: ".speccode/worktrees"`、`source: "default"`;创建命令按同一缺省解析

### Requirement: 写文件原子性

任何对 `.speccode/config.json` 的写入 MUST 采用"写临时文件 + `mv` 覆盖"模式,避免半写半旧。

#### Scenario: 写入过程异常退出
- **WHEN** AI 进程在写入 config.json 时被 kill
- **THEN** `config.json` MUST 保持写入前的完整旧内容(由 `mv` 原子性保证),不留半写状态

### Requirement: init 字段级幂等
`/speccode:init` 二次执行时 MUST 按字段逐个询问 `[旧值]→[新值]` diff,而非整体覆盖。

#### Scenario: 字段未变化
- **WHEN** 二次 init 时某字段值与之前一致
- **THEN** 命令 MUST 跳过该字段,不写入

#### Scenario: 字段值变化
- **WHEN** 二次 init 时 `trunk` 字段从 `"master"` 变为 `"main"`
- **THEN** 命令 MUST 显示 diff 并询问用户确认是否更新,只有用户确认后才写入

### Requirement: 写 verb stdin 契约

引擎的写 verb(`write-config`)的 JSON payload MUST 由调用前端注入为 `flags.payload`,handler MUST NOT 直接读 stdin:**CLI 前端**(`bin/speccode.mjs`)MUST 要求显式 `--json-stdin` 标志并仅在标志在场时从 stdin 读取 JSON 解析为 payload;缺少该标志时 MUST 返回 `{ok: false}` 并提示用法,MUST NOT 静默从 stdin 阻塞读或从 argv 读取超长 JSON;stdin 内容无法解析为 JSON 时 MUST 返回 `{ok:false, error:"invalid JSON on stdin"}` 且不落盘。**MCP 前端**(`bin/speccode-mcp.mjs`)MUST 以 tool 参数 `payload`(object)承载同一 JSON,并以等效于标志在场的方式调用同一 handler。两前端对同一 payload MUST 产生相同落盘结果。

#### Scenario: 缺 --json-stdin 报错
- **WHEN** 调用 `write-config --cwd .` 但不带 `--json-stdin`
- **THEN** verb MUST 返回 `{ok: false}` 与用法提示,不写任何文件

#### Scenario: 带标志正常写入
- **WHEN** 调用 `echo '<json>' | speccode.mjs write-config --cwd . --json-stdin`
- **THEN** verb MUST 从 stdin 解析 JSON 并经原子写落盘

#### Scenario: stdin 非法 JSON
- **WHEN** 调用 `echo 'not json' | speccode.mjs write-config --cwd . --json-stdin`
- **THEN** verb MUST 返回 `{ok:false, error:"invalid JSON on stdin"}`、非零退出,config.json 不被修改

#### Scenario: MCP payload 参数等效
- **WHEN** 经 `tools/call write-config`,`arguments.payload` 为合法 config 对象
- **THEN** `.speccode/config.json` 经原子写落盘,内容与经 CLI stdin 写入同一对象的结果一致

## REMOVED Requirements

### Requirement: state/branches 文件隔离

### Requirement: 对账算法

### Requirement: worktree 状态枚举

### Requirement: pending_operation 挂起状态

### Requirement: state/config 形状契约与校验

## ADDED Requirements

### Requirement: config 形状契约与校验

引擎 SHALL 提供纯函数形状校验器 `validateConfigShape(config)`,产出警告字符串数组、MUST NOT 抛错:`pr_tool` 非枚举、`worktree_dir` 非字符串、`hooks` 非字符串映射各产出警告;历史已删除字段(`trunk`/`remote`/`code_intel_tools`/`language` 等)按未知键对待,MUST NOT 产出警告(与「config.json 字段集」的历史字段容忍语义一致)。引擎 MUST NOT 提供任何 state 校验器或 lint verb;`loadConfig` 的返回形状与容错语义 MUST NOT 因本变更改变。

#### Scenario: 历史字段不产出警告
- **WHEN** `config.json` 含已删除字段 `trunk`
- **THEN** `validateConfigShape` MUST 返回空数组,`read-config` 的 `config` 原样含该键
