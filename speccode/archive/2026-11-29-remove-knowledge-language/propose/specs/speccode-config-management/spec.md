# speccode-config-management Delta: remove-knowledge-language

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
- **THEN** `speccode resolve-worktree-dir --cwd .` 返回 `dir: ".speccode/worktrees"`、`source: "default"`;对账与创建命令按同一缺省解析

### Requirement: 写 verb stdin 契约

引擎的写 verb(`write-config` / `write-state` / `write-memory` / `rename-memory`)的 JSON payload MUST 由调用前端注入为 `flags.payload`,handler MUST NOT 直接读 stdin:**CLI 前端**(`bin/speccode.mjs`)MUST 要求显式 `--json-stdin` 标志并仅在标志在场时从 stdin 读取 JSON 解析为 payload;缺少该标志时 MUST 返回 `{ok: false}` 并提示用法,MUST NOT 静默从 stdin 阻塞读或从 argv 读取超长 JSON;stdin 内容无法解析为 JSON 时 MUST 返回 `{ok:false, error:"invalid JSON on stdin"}` 且不落盘。**MCP 前端**(`bin/speccode-mcp.mjs`)MUST 以 tool 参数 `payload`(object)承载同一 JSON,并以等效于标志在场的方式调用同一 handler。两前端对同一 payload MUST 产生相同落盘结果。

#### Scenario: 缺 --json-stdin 报错
- **WHEN** 调用 `write-config --cwd .` 但不带 `--json-stdin`
- **THEN** verb MUST 返回 `{ok: false}` 与用法提示,不写任何文件

#### Scenario: 带标志正常写入
- **WHEN** 调用 `echo '<json>' | speccode.mjs write-state --cwd . --branch feature/x --json-stdin`
- **THEN** verb MUST 从 stdin 解析 JSON 并经原子写落盘

#### Scenario: stdin 非法 JSON
- **WHEN** 调用 `echo 'not json' | speccode.mjs write-config --cwd . --json-stdin`
- **THEN** verb MUST 返回 `{ok:false, error:"invalid JSON on stdin"}`、非零退出,config.json 不被修改

#### Scenario: MCP payload 参数等效
- **WHEN** 经 `tools/call write-config`,`arguments.payload` 为合法 config 对象
- **THEN** `.speccode/config.json` 经原子写落盘,内容与经 CLI stdin 写入同一对象的结果一致

### Requirement: state/config 形状契约与校验

引擎 SHALL 提供两个纯函数形状校验器,产出警告字符串数组、MUST NOT 抛错:

- `validateStateShape(state)`:v3 普通分支必填 `branch`、`type` ∈ TYPES 枚举、`worktree`(string)、`merge_target`、`status` ∈ 状态枚举、`created_at`(ISO 8601)、`initial_branch`;父实体(`kind:"integration"`)必填 `children`( `{slug}` 数组)且 MUST NOT 含 `worktree`;时间戳字段非 ISO、`worktree` 非字符串、未知顶层键各产出一条警告。
- `validateConfigShape(config)`:`pr_tool` 非枚举、`worktree_dir` 非字符串、`hooks` 非字符串映射各产出警告;历史已删除字段(`trunk`/`remote`/`code_intel_tools`/`language` 等)按未知键对待,MUST NOT 产出警告(与「config.json 字段集」的历史字段容忍语义一致)。

引擎 SHALL 提供只读 verb `lint-state --cwd .`(时间戳校验为形状级——`Z` 结尾 ISO 形态;不校验语义日期;不可解析的 JSON 文件 MUST 被描述为 `unparseable JSON` 警告而非报错):输出 `{ok, config:{warnings}, states:[{branch,warnings}]}`,仅扫描 `state/branches/` 条目。

`writeState` SHALL 在写入前对 payload 做门禁(违规抛错,不落盘),门禁对一切 payload 统一生效、不区分形状:payload `branch` 与登记键(`--branch` 参数)不一致、`status` 非法、`type` 非法、`created_at` 非 ISO、父实体 `children` 非数组;未知顶层键与可选键(`completed_at`/`pr_number`/`note`/`pending_operation`)MUST NOT 被拒绝。`readState`/`loadConfig` 的返回形状与容错语义 MUST NOT 因本变更改变。

#### Scenario: lint-state 报告坏枚举

- **WHEN** 某条目 `status` 为 `"done"`(非法枚举)
- **THEN** `lint-state` 输出的该条目 `warnings` 含 status 非法警告;exit 0 不抛错

#### Scenario: lint-state 不扫描旧格式目录

- **WHEN** `.speccode/state/features/` 存在且含条目
- **THEN** `lint-state` 输出的 `states` MUST NOT 含来自该目录的条目

#### Scenario: writeState 门禁拒绝键不一致

- **WHEN** 经 `write-state --branch feature/a` 写入 payload 的 `branch` 为 `feature/b`
- **THEN** verb 返回 `{ok:false,error}`,不落盘任何文件

#### Scenario: 未知顶层键不拦截

- **WHEN** v3 payload 含合法必填集与额外 `surprise` 字段(未知键),经 `write-state` 写入
- **THEN** 写入成功,`validateStateShape` 对 `surprise` 产出 informational 警告

## REMOVED Requirements

### Requirement: language 字段校验与登记
