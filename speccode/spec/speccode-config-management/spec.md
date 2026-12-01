## Purpose

`.speccode/config.json` 与 `state/branches/*.json` 的读写策略:字段集、按分支维度隔离、原子写、备份、init 字段级幂等、路径识别对账、worktree 状态枚举、pending_operation 挂起态、ISO 8601 时间戳。

## Requirements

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

### Requirement: state/branches 文件隔离

每条 active 分支 MUST 有独立的 `.speccode/state/branches/<type>__<slug>.json` 文件,文件名格式 MUST 为 `<type>__<slug>`(type 与 slug 之间用双下划线 `__` 分隔;slug 内的连字符保留)。普通分支 state MUST 含 `branch`(全名)、`type`、`worktree`(worktree 绝对路径)、`merge_target`(恒写:普通分支 MUST 写 config.trunk,集成分支的子分支 MUST 写其集成分支名)、`status`、`created_at`、`initial_branch`;父实体 state MUST 含 `branch`、`kind: "integration"`、`children`(数组,条目仅 `{slug}` 纯身份登记——状态不存于父实体,唯一真源为各子分支 state)、`status`、`created_at`、`initial_branch`,MUST NOT 含 `worktree`。

#### Scenario: 并行多个分支
- **WHEN** 用户并行开发 feature/payment 与 feature/auth
- **THEN** `.speccode/state/branches/` 下 MUST 存在 `feature__payment.json` 与 `feature__auth.json` 两个独立文件

#### Scenario: 父实体不含 worktree 字段
- **WHEN** 集成分支 `feature/mkt-req` 的父实体 state 被读取
- **THEN** 该 state MUST 含 `kind: "integration"` 与 `children` 数组,MUST NOT 含 `worktree` 字段

#### Scenario: slug 含连字符不撞名
- **WHEN** 用户开发 feature/pay-ment
- **THEN** state 文件 MUST 为 `feature__pay-ment.json`,双下划线保证 type 与 slug 分隔无歧义

编号命名的分支同样按 `<type>__<slug>.json` 落文件名,slug 为分支名 `/` 之后的部分:feature 分支 `feature/<编号>-<标题>` → `feature__<编号>-<标题>.json`;子变更分支 `worktree/<父编号>-<标题>` → `worktree__<父编号>-<标题>.json`,其 state 的 `type` 字段 MUST 为 `worktree`(类型枚举在 feature 类型集合之外增加 `worktree`,仅供子变更分支使用)。

#### Scenario: 编号命名的分支落独立的 state 文件
- **WHEN** feature 分支 `feature/a1b2c3d4-checkout-flow` 及其子变更分支 `worktree/a1b2c3d4-cart` 各自登记 state
- **THEN** `.speccode/state/branches/` 下 MUST 存在 `feature__a1b2c3d4-checkout-flow.json` 与 `worktree__a1b2c3d4-cart.json`,后者 `type` 为 `worktree` 且通过写入门禁

过渡期(移除 state 之前),编号 feature 分支 MUST 同样登记父实体 state:文件 `feature__<编号>-<标题>.json`,`kind: "integration"`,`children` 登记各子变更 `{slug}`(slug 为 `<父编号>-<子标题>`),MUST NOT 含 `worktree`(其 worktree 经路径识别与分支名配对纳入管辖)。

#### Scenario: 编号 feature 的父实体 state
- **WHEN** 经 creating-feature 创建 `feature/a1b2c3d4-checkout-flow`,随后创建子变更 `worktree/a1b2c3d4-cart`
- **THEN** `feature__a1b2c3d4-checkout-flow.json` MUST 含 `kind: "integration"` 与 `children: [{slug: "a1b2c3d4-cart"}]`,且 MUST NOT 含 `worktree` 字段

### Requirement: 写文件原子性

任何对 `.speccode/config.json` 或 `state/branches/*.json` 的写入 MUST 采用"写临时文件 + `mv` 覆盖"模式,避免半写半旧。

#### Scenario: 写入过程异常退出
- **WHEN** AI 进程在写入 config.json 时被 kill
- **THEN** `config.json` MUST 保持写入前的完整旧内容(由 `mv` 原子性保证),不留半写状态

### Requirement: 备份机制
`/speccode:init` 与 `/speccode:reset` 在覆盖 `config.json` 前 MUST 生成 `config.json.bak.<timestamp>` 备份;`backupConfig` 在生成新备份后 SHALL 执行轮转:同目录下同前缀 `config.json.bak.*` 仅保留最新 `BACKUP_KEEP`(=5,单源常量)份,更旧者删除;轮转按文件名内时间戳排序,与生成时序一致;轮转删除 MUST 仅匹配 `config.json.bak.` 前缀,绝不触碰其他文件。

#### Scenario: init 二次执行触发备份
- **WHEN** `.speccode/config.json` 已存在且用户再次执行 `/speccode:init`
- **THEN** 现有 config MUST 被备份为 `config.json.bak.<timestamp>`,再写新内容

#### Scenario: reset 触发备份
- **WHEN** 用户执行 `/speccode:reset`
- **THEN** 当前 config MUST 被备份为 `config.json.bak.<timestamp>`,再清空用户选择清理的字段

#### Scenario: 超过保留窗口的备份被轮转
- **WHEN** 目录中已存在 5 份 `config.json.bak.*` 且再次调用 `backupConfig`
- **THEN** 新备份写入后目录内恰有 6→5 份该前缀文件,最旧一份被删除,其余文件不受影响

#### Scenario: 不足窗口时零删除
- **WHEN** 目录中 `config.json.bak.*` 少于等于 5 份时调用 `backupConfig`
- **THEN** 仅新增一份备份,不删除任何既有文件

### Requirement: init 字段级幂等
`/speccode:init` 二次执行时 MUST 按字段逐个询问 `[旧值]→[新值]` diff,而非整体覆盖。`state/` 目录在二次 init 时 MUST 不被清空。

#### Scenario: 字段未变化
- **WHEN** 二次 init 时某字段值与之前一致
- **THEN** 命令 MUST 跳过该字段,不写入

#### Scenario: 字段值变化
- **WHEN** 二次 init 时 `trunk` 字段从 `"master"` 变为 `"main"`
- **THEN** 命令 MUST 显示 diff 并询问用户确认是否更新,只有用户确认后才写入

#### Scenario: 二次 init 不影响 state
- **WHEN** 二次 init 时 `.speccode/state/branches/feature__payment.json` 存在
- **THEN** 该文件 MUST 在 init 过程中不被读取、修改或删除

### Requirement: 对账算法

每个涉及分支的命令(`/speccode:creating-worktree`、`/speccode:finishing-worktree`、`/speccode:finishing-feature`)开头 MUST 执行「state ↔ git」对账;`/speccode:status` MUST 先输出派生报告、再在过渡期块里对账,lite 模式(无引擎)下 MUST NOT 对账。对账扫描 `git worktree list --porcelain` 与 `state/branches/*.json`,自动补齐/标记不一致项,并推进 `pr_open` 的分支。管辖识别 MUST 为路径识别:路径位于 `config.worktree_dir` 之下的 worktree 为 speccode 管辖;worktree_dir 缺失时 MUST 回退默认值 `".speccode/worktrees"`(相对路径按仓库根解析;与 `resolve-worktree-dir` 的缺省同源单常量),对账 MUST NOT 因 config 缺失而失败。分支名前缀与 ancestry 判定 MUST NOT 参与识别(v3 中 worktree↔state 为 1:1);父实体 MUST 由 state 侧识别:旧式集成分支无 worktree;编号 feature 检出在 worktree_dir 下的 worktree 里,此时该 worktree 与父实体 state 按分支名配对。

#### Scenario: worktree 在 git 中但不在 state 中
- **WHEN** git worktree list 含路径位于 worktree_dir 之下的 worktree,但 state 中无记录
- **THEN** 对账 MUST 将其计入 orphans 并提示用户处理(半截创建),MUST NOT 静默补齐

#### Scenario: worktree 在 state 中但不在 git 中
- **WHEN** state 中有非 `completed` 分支但 git worktree list 不存在对应 worktree
- **THEN** 对账 MUST 标 `orphaned`,提示用户手动处理

#### Scenario: 对账推进 pr_open 分支
- **WHEN** 对账遇到状态为 `pr_open` 的分支,且查询其 `pr_number` 得到 MERGED
- **THEN** 对账 MUST 把该分支推进为 `completed`(记 `completed_at`),清理动作由命令层执行

#### Scenario: 对账回退被关闭的 pr_open
- **WHEN** 对账遇到 `pr_open` 的分支,但其 PR 状态为 CLOSED(未合并)
- **THEN** 对账 MUST 把该分支回退为 `in_progress` 并提示用户 PR 已关闭

#### Scenario: 无 config 时对账不崩溃
- **WHEN** `.speccode/config.json` 不存在
- **THEN** 对账 MUST 以默认 `worktree_dir: ".speccode/worktrees"` 正常执行,不报错退出

#### Scenario: 编号 feature 的 worktree 不计 orphan
- **WHEN** 编号 feature 分支检出在 worktree_dir 下的 worktree 里,且 state 中有该分支的父实体条目
- **THEN** 对账 MUST NOT 把它计入 orphans

#### Scenario: merge_target 缺失计入 orphan
- **WHEN** 某分支 state 的 `merge_target` 指向的集成分支在 git 中不存在
- **THEN** 对账 MUST 将其计入 orphans 并报告

#### Scenario: 遗留旧格式 state 目录完全隐形
- **WHEN** `.speccode/state/features/`(旧格式遗留目录)存在且含 JSON 文件
- **THEN** 对账 MUST 完全忽略该目录(不扫描、不报告 orphan、不报错),输出等价于该目录不存在

#### Scenario: status 在派生报告之后对账
- **WHEN** 执行 `/speccode:status`
- **THEN** 命令 MUST 先输出按位置自适应的派生报告,再在标注「过渡期(state 仍在)」的过渡期块里执行对账(`--advance-pr`);lite 模式下 MUST 跳过对账并声明「lite 模式:未做对账与状态推进」

### Requirement: worktree 状态枚举

`state/branches/*.json` 中每条分支(含父实体 `children` 清单条目)的 `status` MUST ∈ `{pending, in_progress, pr_open, completed}`。`pr_open` 表示已创建 PR/MR 但尚未合并,此时 state MUST 记录 `pr_number`。

#### Scenario: PR 不等待模式置为 pr_open
- **WHEN** `finishing-worktree` 选择「PR 但不等待」路径并成功创建 PR
- **THEN** 该分支状态 MUST 为 `pr_open`,且 state MUST 含 `pr_number`

#### Scenario: completed 记录时间
- **WHEN** 某分支合并完成
- **THEN** 其 state `status` MUST 为 `completed` 且 MUST 含 `completed_at`(ISO 8601 UTC);父实体 `children` 仅身份登记,MUST NOT 被写(状态由子 state 派生)

### Requirement: pending_operation 挂起状态

**已退役(landing)**:`finishing-worktree` 与 `finishing-feature` MUST NOT 再读写 `pending_operation` 字段——`--resume` 改为无状态续跑,从 git(trailer、分支与 worktree 的存在)与清单推导进度;超时后命令 MUST 只打印提示。字段在过渡期仍留在形状契约的已知键里(容忍与忽略既有值),随 remove-state-memory 一并清理。

#### Scenario: finishing-feature 超时写入挂起状态
- **WHEN** `/speccode:finishing-feature` 等待 PR→trunk 合并超时
- **THEN** feature state 文件 MUST NOT 新增或改写 `pending_operation`;命令 MUST 打印 PR 链接并提示合并后重跑 `--resume`

#### Scenario: resume 从挂起状态续跑
- **WHEN** 用户执行 `/speccode:finishing-feature --resume` 且该 feature 存在 `pending_operation`
- **THEN** 命令 MUST 按 head 分支查询 PR 状态并从 git 推导进度,不重复已完成的阶段;残留的 `pending_operation` 值 MUST 被忽略

#### Scenario: 成功完成不受残留挂起状态影响
- **WHEN** finishing-feature 或 finishing-worktree 全部成功完成
- **THEN** 残留的 `pending_operation` 值 MUST 不再影响任何后续步骤(父实体 state 随 finishing-feature 删除;子分支 state 里过渡期保留的残留值被忽略,随 remove-state-memory 清理),MUST NOT 为了清除它而写该字段

### Requirement: 时间戳格式
所有时间字段(`initialized_at`、`created_at`、`completed_at`) MUST 使用 ISO 8601 UTC 格式(如 `2026-07-08T12:34:56Z`)。

#### Scenario: 时间格式校验
- **WHEN** 任何时间字段被写入
- **THEN** 该字段值 MUST 能被 `Date.parse()` 解析为合法日期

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
