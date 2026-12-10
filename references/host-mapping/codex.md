# Codex 宿主映射

> 本地市场安装已在隔离的 Codex CLI 环境冒烟验证；未验证上架官方市场或 Codex App 界面安装。其余宿主差异以行内标注为准。

## 安装

从 speccode 源码检出运行下列命令（将路径替换为上级目录已存在、目标本身尚不存在的绝对路径）。不要直接把源码仓库当作 Codex 插件安装；那样会加载未适配的共享工作树命令。

```bash
node scripts/stage-codex.mjs /absolute/path/speccode-market
codex plugin marketplace add /absolute/path/speccode-market
codex plugin add speccode@speccode-local
```

如已装有其他 speccode 插件副本，先停用旧副本，避免同时暴露两套技能。生成器不覆盖已有路径，也不修改 Codex 配置；添加市场和安装由上面的 Codex 命令完成。生成后保留市场目录，供 Codex 后续读取。要分发快照，请从干净检出生成：生成器复制资源目录的当前内容，包括其中未跟踪的普通文件。

目前是**预览版**：创建、收尾、状态、测试与重置入口会说明暂未接入 Codex 工作树流程并停止，不会回退执行共享工作树流程。其他技能仍用原有规则。工作树编排与归属检查由后续变更接入。

共享技能裸调引擎仍需要用 `npm i -g speccode`，或在源码检出中运行 `bash scripts/install-shim.sh` 将引擎加入 PATH。用 `speccode plugin-root --cwd .` 可验证引擎安装；这条命令报告的是**引擎**所在位置，不一定是 Codex 缓存中的插件位置。

### 工作树配置与命名

预览包内的 `.codex-plugin/worktree.mjs <feature|bugfix|refactor|chore|dev> <slug>` 由 Node 运行。它用 PATH 中的 `codex` 通过本地 app-server 读取当前目录生效的 Desktop 设置（`git-worktree-root` 与 `git-branch-prefix`），不读取 speccode 的 `worktree_dir`。未配置根时使用有效 Codex Home 下的 `worktrees`；未配置前缀时使用 `codex/`。例如 `team/`、`payment-api` 与 `bugfix` 生成 `team/payment-api-bugfix`，子变更用 `dev` 生成 `team/payment-api-dev`。命名不创建任何分支或工作树，不改写配置；原生 app-server 启动可能初始化 Codex Home 中的日志、数据库等运行时文件。

## MCP 注册

本节与 skill 正文的 lite 降级表正交:MCP 是引擎在场的一种形态——宿主原生 agent 经 MCP tools 直接使用引擎(tools 自描述、与 CLI verb 1:1 同名),skills 的裸调链路仍走 PATH,两条链路并行不互斥。

- **拉起命令**:已 `npm i -g speccode` 时直接 `speccode-mcp`(推荐,免 npx 冷启动);未安装时 `npx -y -p speccode speccode-mcp`(首拉较慢)。

npm 包 `speccode` 随 `v*` tag 由 CI 自动发布(已在 npm 上);也可以 `git clone` 本仓后以 `node <repo>/bin/speccode-mcp.mjs` 直调验证。

升级提示:契约版本 4 起引擎只保留 11 个 verb(10 个 MCP tool),此前版本多出的 tool(契约 3 的三个便利类,以及更早的 state / memory 与知识集类)已退役——硬编码了旧 tool 名的宿主配置会收到 `-32602 unknown tool`;契约版本见 `node bin/speccode.mjs contract-version`,现行 tool 清单见 MCP `tools/list` 与设计文档 §11。

- **项目级配置**(可随 repo 共享;宿主 MCP 配置入口,**待验证**(以下为标准 stdio 形态参考)):

```json
{
  "mcpServers": {
    "speccode": { "command": "npx", "args": ["-y", "-p", "speccode", "speccode-mcp"] }
  }
}
```

- **`cwd` 语义**:省略时 = 宿主拉起 server 的工作目录(通常即项目根);tools 的 `cwd` 参数可逐调用覆盖。

## 工具映射

| speccode 语义 | Codex 落地 |
|---|---|
| 向用户提问(一次一问、给选项) | 文本提问(Codex 无结构化提问工具);保持一次一问与选项格式 |
| 派发子代理(implementer / reviewer / explorer) | multi_agent:`spawn_agent` / `wait_agent` / `followup_task`(待验证:`followup_task` 来自同源调研,未在本仓实测) |
| 引擎调用 `speccode <verb> --cwd .` | PATH shim(上步);缺 shim 时 `node <plugin-root>/bin/speccode.mjs <verb> --cwd .` |
| 引擎调用(MCP 形态) | tools/call <verb>(写类以 payload 参数;plugin-root tool 不存在,经 CLI 或 skill 目录兜底) |
| 插件内文件引用 | 共享引擎资源可用 `speccode plugin-root --cwd .`；Codex 专用资源从宿主加载的 skill 目录上溯两级定位插件根 |

## 宿主注意

- **子代理需开启 feature**:在 `~/.codex/config.toml` 加 `[features] multi_agent = true`(待验证:flag 名随 Codex 版本演进;以 `codex` 实际工具列表为准)。未开启时,依赖子代理的 skill 按其声明的降级路由串行执行。
- `spawn_agent` 建议 `fork_turns: "none"`(隔离上下文,而非全量复制会话)。
- `wait_agent` 是事件订阅不是轮询:有本地工作时不要空等;空闲等待用 5-10 分钟的有界时段。
- 模型名不要从文档/旧会话复制进 `spawn_agent`,先对照当前 preset 的 spawn allowlist。

### MCP 已知开放项(待真机验证)

- 宿主在 `initialize` 前发请求的行为(-32002 门禁是否需要):**待验证**
- `default-branch` 的 origin/HEAD 依赖(浅克隆/脚本环境 fallback 链):**待验证**
- 工具名暴露形态(如 `mcp__speccode__<verb>` 前缀):**待验证**
