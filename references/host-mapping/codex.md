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

生成包中的创建、收尾、状态、测试、重置及子变更文档流程使用 Codex 适配。只在已确认归属的工作树上执行，不回退到共享的编号式流程；同仓库通过其他宿主安装时规则不变。

共享技能裸调引擎仍需要用 `npm i -g speccode`，或在源码检出中运行 `bash scripts/install-shim.sh` 将引擎加入 PATH。用 `speccode plugin-root --cwd .` 可验证引擎安装；这条命令报告的是**引擎**所在位置，不一定是 Codex 缓存中的插件位置。

### 工作树配置与命名

生成包内的 `.codex-plugin/worktree.mjs <feature|bugfix|refactor|chore|dev> <slug>` 只解析设置与名字。它用 PATH 中的 `codex` 通过本地 app-server 读取宿主级 Desktop 设置（`git-worktree-root` 与 `git-branch-prefix`），不加载仓库层覆盖或 speccode 的 `worktree_dir`。未配置根时使用有效 Codex Home 下的 `worktrees`；未配置前缀时使用 `codex/`，显式空前缀保留。分支名携带 speccode 自生成的 8 位小写十六进制标识:例如前缀 `team/`、标题 `payment-api`、类型 `bugfix` 生成 `team/<标识>-payment-api-bugfix`(标识置于标题前、类型收尾);同标题子变更为 `team/<同一标识>-payment-api-dev`,复用父标识;测试检出为 `team/<创建时生成的标识>-speccode-test`。同形冲突(同前缀下同标题同类型、或同名测试尾段的既有分支,含远端跟踪分支)直接停止,不自动加编号;随机标识与既有分支重名时在限界内换标识重试；多仓同一需求可在 `create-feature <type> <slug> [id]` 传入已有 8 位小写十六进制标识复用（适配器内部做格式与本仓同前缀本地/远端占用校验，不调用引擎编号服务，非法或冲突直接停止，子变更自动继承）。原生 app-server 启动可能初始化 Codex Home 中的日志、数据库等运行时文件。

### 归属与收尾

状态报告使用 `.codex-plugin/lifecycle.mjs inspect` 的受管视图。--repos 逐仓只读 inspect，--id 按 features[].branchId 过滤；旧布局 null 不推断，marker 不变。

speccode 用 Git 在 Codex 工作树根下的独立子目录创建检出，但不把它们注册为 Codex 的会话工作树，也不接管 Codex 或用户原有的工作树。归属来自当前仓库的私有 Git 工作树元数据；子变更还须匹配父清单上已提交的完整分支名。先在父清单登记子变更标题，再创建；移动、重建或更名使归属校验失败时应保留检出，不能按路径或前缀认领。

子变更 squash 到父分支，feature 用一次 PR/MR 进入默认分支。清理只在主仓检出运行，不强制移除；有未提交或被 Git 忽略的文件时先自行转移或清理。归档后须由配置的 `gh` / `glab` 对同一个 `origin` 推拉项目确认 PR/MR 的来源仓库、目标分支和合并的 head SHA 都与当前 feature 匹配，才会移除本地 feature 工作树；无法验证时保留。

未配置 `test_branch` 时，归档后直接用 `finishing-worktree` 走本地门禁，无需 CI。主动运行 `testing` 才按需创建临时检出。用 `init` 配置已有共享目标（如 `staging`）后，归档优先提示 `testing`，本地仍用 `<prefix><id>-speccode-test`，远端目标独立。切换前按旧配置安全清理受管检出。共享提测从最新远端基准先合 feature 再合所选子变更，仅选择推送后 CI 并确认目标及已验 SHA 后才普通推送。禁止强推、删除或重建共享目标。首次交付前仅提示回归，不自动提测。详见 speccode 源码检出目录下 `docs/DESIGN_CN.md` 的「测试流程」一节。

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
