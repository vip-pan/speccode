## Purpose

`.speccode/config.json` 的读写策略:字段集、原子写、备份、init 字段级幂等、写 verb 的 stdin 契约、config 形状校验、ISO 8601 时间戳与 default-branch 运行时探测。

## Requirements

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

### Requirement: 写文件原子性

引擎对 `.speccode/config.json` 的任何写入 MUST 采用"写临时文件 + `mv` 覆盖"模式,避免半写半旧;lite 模式(无引擎)下 init 与 reset 按锚点段手写或手改 config 是唯一例外(见 lite-degradation)。

#### Scenario: 写入过程异常退出
- **WHEN** AI 进程在写入 config.json 时被 kill
- **THEN** `config.json` MUST 保持写入前的完整旧内容(由 `mv` 原子性保证),不留半写状态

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

### Requirement: init 字段级幂等

init SHALL 支持 test_branch。首次留空省略，已配置时修改或移除需确认。reset 可清除此键但不得删除共享远端。完整引擎和 lite 均须核验短名、默认主干和远端存在性。

`/speccode:init` 二次执行时 MUST 按字段逐个询问 `[旧值]→[新值]` diff,而非整体覆盖。

#### Scenario: 字段未变化
- **WHEN** 二次 init 时某字段值与之前一致
- **THEN** 命令 MUST 跳过该字段,不写入

#### Scenario: 字段值变化
- **WHEN** 二次 init 时 `worktree_dir` 字段从 `".speccode/worktrees"` 变为 `".wt"`
- **THEN** 命令 MUST 显示 diff 并询问用户确认是否更新,只有用户确认后才写入

#### Scenario: 目标不安全或无法确认
- **WHEN** 指定默认主干、非法或不存在的目标，或无法确认远端
- **THEN** 停止并保留现有配置

### Requirement: 时间戳格式
所有时间字段(`initialized_at`、`created_at`、`completed_at`) MUST 使用 ISO 8601 UTC 格式(如 `2026-07-08T12:34:56Z`)。

#### Scenario: 时间格式校验
- **WHEN** 任何时间字段被写入
- **THEN** 该字段值 MUST 能被 `Date.parse()` 解析为合法日期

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

### Requirement: default-branch 运行时探测

引擎 SHALL 提供 `default-branch --cwd .` verb(及同名 MCP tool),返回 `{ok, branch, source}`,作为主干分支名的唯一运行时来源。探测链按序:① `git symbolic-ref --short refs/remotes/origin/HEAD` 成功 → 剥 `origin/` 前缀,`source: "remote-head"`;② 本地分支 `main` 存在 → `"main"`,`source: "fallback-main"`;③ 本地分支 `master` 存在 → `"master"`,`source: "fallback-master"`;④ 兜底 `"main"`,`source: "last-resort"`。探测 MUST 仅用本地 git 命令(禁止 `git remote show` 等网络操作),每次调用即时执行、不落盘;命令层对 `last-resort` SHOULD 打印一行提示。确定性逻辑 SHALL 下沉 lib 纯函数并以注入的 git runner 单测。

#### Scenario: remote-head 路径

- **WHEN** 仓库设置了 `refs/remotes/origin/HEAD`(如标准 clone)
- **THEN** `default-branch` 返回其指向的分支名(如 `main` 或 `master`),`source: "remote-head"`

#### Scenario: 未设 origin/HEAD 时本地回退

- **WHEN** 仓库无 `refs/remotes/origin/HEAD` 且本地存在 `master` 分支、不存在 `main`
- **THEN** 返回 `branch: "master"`、`source: "fallback-master"`

#### Scenario: 恒有输出

- **WHEN** ①②③ 全部落空(空仓或异常命名)
- **THEN** 返回 `branch: "main"`、`source: "last-resort"`,exit 0

#### Scenario: prose 消费形态

- **WHEN** 检查 `skills/*/SKILL.md` 中原引用 `config.trunk` 的位置(基点判定、前置校验、路由缺省、trunk 防护)
- **THEN** 一律改为调用 `speccode default-branch --cwd .` 取 `branch` 字段;`skills/` 下 MUST NOT 残留 `config.trunk` 或 `config.remote` 字样

### Requirement: config 形状契约与校验

引擎 SHALL 提供纯函数形状校验器 `validateConfigShape(config)`,产出警告字符串数组、MUST NOT 抛错:`pr_tool` 非枚举、`worktree_dir` 非字符串、`hooks` 非字符串映射各产出警告；显式 `test_branch` 为非字符串、空白、含空格或以 origin/、refs/ 开头时也 SHALL 产出警告;历史已删除字段(`trunk`/`remote`/`code_intel_tools`/`language` 等)按未知键对待,MUST NOT 产出警告(与「config.json 字段集」的历史字段容忍语义一致)。引擎 MUST NOT 提供任何 state 校验器或 lint verb;`loadConfig` 的返回形状与容错语义 MUST NOT 因本变更改变。

#### Scenario: 历史字段不产出警告
- **WHEN** `config.json` 含已删除字段 `trunk`
- **THEN** `validateConfigShape` MUST 返回空数组,`read-config` 的 `config` 原样含该键

#### Scenario: 已有配置未指定共享分支
- **WHEN** 配置不含 test_branch
- **THEN** 不产生该字段的警告，也不推断远端目标

### Requirement: 共享测试目标写入保护

提供 test_branch 时，写入方 MUST 仅接受有效 Git 分支短名，拒绝空值、HEAD、选项式参数、引用简写和 origin/、refs/ 前缀。校验失败 MUST 在原子写前停止并指出字段名。配置持久化不依赖网络。

#### Scenario: 合法分层命名
- **WHEN** 写入 test_branch 为 qa/integration
- **THEN** 原样保存，读取值一致

#### Scenario: 非法目标
- **WHEN** CLI 或 MCP 提交 test_branch 为 null、空白、origin/staging 或 bad..name
- **THEN** 操作失败，已有文件保持原样，缺省文件不会创建
