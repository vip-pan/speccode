# speccode

[English](DESIGN.md) | [简体中文](DESIGN_CN.md)

> 用户门面(安装 / Quickstart / 对比定位)见根 [README_CN.md](../README_CN.md);本文档是插件设计文档。

## 1. speccode 是什么

speccode 是一个面向 coding-agent CLI 的流程编排插件——Claude Code 为经过持续 dogfood 的主宿主,并提供 Codex、Kimi Code、ZCode、OpenCode、Pi 适配(各宿主安装状态见 §11 的多宿主入口表)——用一组 `/speccode:*` slash 命令把「多需求并行开发 + spec 文档托管 + PR/MR 流程标准化」这些此前靠人工约定维系的做法,变成可执行原语。

**适用场景**:在同一仓库内**并行开发多个需求**的小团队或个人开发者——当你需要同时跑几个需求、把一个大需求拆成多个一起上线的子变更,又不想在「文档放哪」「该从哪个分支切」「PR 谁来开」这些问题上反复纠结时,speccode 提供了一条端到端的默认路径。

speccode 内置完整的 SDD 方法论(探索 → 文档 → 计划 → 子代理执行 → 评审 → 收尾)与生命周期 hooks。分支拓扑为**双层**,且对所有需求同一形态:一条 feature 分支检出在自己的 worktree 里、只放一份 tracked 的清单;实现放在从它切出的子变更分支上(第 3 节)。**没有旁路状态文件,会话记忆也已退役**:需求的身份、落点与进度全部只读地派生自分支名、清单、`Speccode-Sub` 提交 trailer 与 `git worktree list`(第 8 节)。引擎刻意很小——PR 工具、hooks、config 原子写与 MCP 前端;其余一切都是普通 git 加文档。方法论部分移植自 superpowers(v6.2.0)并自包含在插件内,目标项目**零外部依赖**。

## 依赖与前置要求(适用于全文档)

- `git`(核心:worktree / merge / rebase 等全部操作基于 git)
- `gh` CLI(GitHub remote)或 `glab` CLI(GitLab remote)——可选;用于创建/查询 PR/MR;未安装时 `pr_tool` 降级为 `none`(init 会告知),命令会打印等效命令供用户手动执行,不会因缺少 CLI 而失败
- Node.js **≥ 24**(引擎运行在 Node 之上;纯 ESM、零第三方依赖)

## 目录

1. [speccode 是什么](#1-speccode-是什么)
2. [命令快速参考表](#2-命令快速参考表)
3. [双层分支拓扑图](#3-双层分支拓扑图)
4. [开发流程](#4-开发流程)
5. [文档目录](#5-文档目录)
6. [`.speccode/` 目录结构](#6-speccode-目录结构)
7. [hooks](#7-hooks)
8. [清单即簿记](#8-清单即簿记)
9. [代码智能工具](#9-代码智能工具)
10. [风险与缓解(R1–R15)](#10-风险与缓解r1r15)
11. [安装与更新](#11-安装与更新)
12. [理念](#12-理念)
13. [未解决问题](#13-未解决问题)
14. [⚠ 重要警告](#14--重要警告)

## 2. 命令快速参考表

生命周期:

| 命令 | 作用 | 前置条件(在哪个分支上运行) |
|---|---|---|
| `/speccode:init` | 初始化/更新:由 remote URL 探测 PR 工具并经用户确认;询问 worktree 目录、可选的 `test_branch` 与 hooks;写入最小 `.speccode/config.json`(config v3);先备份已有 config;探测仓库的 squash 合并设置 | 任意分支(首次通常在 trunk) |
| `/speccode:exploring` | 探索需求(不产出文档;结论留在会话上下文、作为清单素材;优先用代码智能工具;出口做三岔需求形态确认,三种形态都通向 creating-feature) | trunk(其余位置仅警告) |
| `/speccode:creating-feature` | 所有变更的入口:一条编号 feature 分支(`feature|bugfix|refactor|chore/<8 位十六进制编号>-<标题>`)检出在自己的 worktree 里,带 tracked 的清单(预填 `planned` 子变更行);不推送 | 任意检出(不改变任何既有 HEAD) |
| `/speccode:creating-worktree` | 新增子变更:从 feature 分支切出 `worktree/<编号>-<标题>`,把清单行翻为 `in_progress`,项目 setup 与基线测试 | 在 feature worktree 内 |
| `/speccode:testing` | 按需在临时或共享环境真实合并并测试 (`--ask`, `--clean`) | 子变更 worktree、feature worktree,或选一个 feature |
| `/speccode:finishing-worktree` | 确认门禁与测试门禁,然后带 `Speccode-Sub` trailer 本地 squash 到 feature 分支,复测,清单行 → `done`,清理;无状态 `--resume`;丢弃需逐字输入 `discard` | 在子变更 worktree 内 |
| `/speccode:finishing-feature` | 每个 feature 的终局:门禁(每行 `done`/`cancelled`,每个 `done` 行各有 trailer;无待确认记录)→ 归档清单 → 单 PR 到 trunk(阻塞到合并)→ 清理;无状态 `--resume`;归档后的小修正直接追加提交到 feature 分支(§8) | 在 feature worktree 内 |
| `/speccode:status` | 只读、按位置自适应的报告(子变更内 / feature 内 / trunk 总览),派生自 git 与清单,末尾一行 config 摘要;有无引擎输出相同 | 任意位置 |
| `/speccode:reset` | 重置环境:`worktree_dir` 下有 worktree 时拒绝(测试 worktree 除外);逐字段询问是否清空 config;备份;移除这些 worktree;询问是否清理遗留目录与工件目录 | 无在飞 worktree |

文档流(每步落盘即提交):

| 命令 | 作用 | 前置条件(在哪个分支上运行) |
|---|---|---|
| `/speccode:proposing` | 落地四类文档(proposal/design/specs/tasks)到 `speccode/changes/<slug>/propose/`;出口定层(Tier 1/2/3),写进 proposal.md frontmatter 的 `tier:` 字段;轻档(空 specs delta)可省略 design.md/specs/ | 子变更分支 |
| `/speccode:brainstorming` | 苏格拉底式设计打磨;设计落在 `brainstorm/`,并回写 propose/ 保持一致 | 子变更分支 |
| `/speccode:writing-plans` | 详细实现计划(先看 brainstorm/,propose/ 兜底),落在 `plan/` | 子变更分支 |
| `/speccode:applying` | Tier 1 变更的手动执行器:按 tasks.md 逐条实现(无计划),勾选 + 簿记提交,必经代码评审 | 子变更分支 |
| `/speccode:syncing` | 把 spec delta 并入 `speccode/spec/` 主规格(吸收 brainstorm 残余;幂等) | 子变更分支 |
| `/speccode:archiving` | 归档:把 changes/<slug>/ 移到 `speccode/archive/<YYYY-MM-DD>-<slug>/` | 子变更分支 |

方法论:

| 命令 | 作用 | 前置条件(在哪个分支上运行) |
|---|---|---|
| `/speccode:subagent-driven-development` | 每个任务派发一个全新子代理 + 双重审查 + 全队终审;账本恢复 | 子变更分支(使用计划) |
| `/speccode:executing-plans` | 在本会话内分批执行计划,带人工检查点 | 子变更分支(使用计划) |
| `/speccode:dispatching-parallel-agents` | 并发子代理工作流(独立失败域) | — |
| `/speccode:test-driven-development` | RED-GREEN-REFACTOR 循环(含铁律与反模式表) | — |
| `/speccode:systematic-debugging` | 四阶段根因流程 + 纵深防御 + 条件等待技巧 | — |
| `/speccode:requesting-code-review` | 派发审查子代理(规格符合性 + 代码质量) | — |
| `/speccode:receiving-code-review` | 技术化处理评审反馈(不做表演性认同) | — |
| `/speccode:verification-before-completion` | 证据先于断言:宣称完成前必须先运行验证 | — |

## 3. 双层分支拓扑图

```
origin/<trunk>(trunk;规格文档与归档 tracked;名称运行时解析、从不存储)
   │
   │  /speccode:creating-feature(每个需求;各一个 feature worktree,可多个并行)
   ▼
feature/<id>-checkout        ← 检出在自己 worktree 里的 feature 分支(<worktree_dir>/feature/<id>-checkout);只放清单
   │                           speccode/features/<id>-checkout/feature.md(概要 · 约定 · 子变更状态表 · 变更记录)
   │
   │  /speccode:creating-worktree(从 feature 分支切出;子变更可并行或串行)
   ├──────────────────────────────┬──────────────────────────────┐
   ▼                              ▼                              ▼
worktree/<id>-cart          worktree/<id>-payment          worktree/<id>-search    ← 子变更分支,各在自己的 worktree 里
   │  文档流(proposing → brainstorming → writing-plans → applying → … → syncing → archiving)
   │  与实现都在这一层
   └── /speccode:finishing-worktree:确认门禁 + 测试门禁 → 本地 squash + Speccode-Sub trailer → 清单行 done
   │       (按需 /speccode:testing → 临时或共享分支)
   ▼
feature/<id>-checkout        (feature 头前进;一行只在它的 Speccode-Sub trailer 落在这条分支上后才算已落地)
   │
   │  /speccode:finishing-feature(门禁 → 归档清单 → 单 PR → trunk)
   ▼
origin/<trunk>               (整个需求一次 PR 落地;feature 分支留作历史)
```

要点:

- **trunk**:主干分支(名称运行时经 `default-branch` verb 解析:`origin/HEAD` → 本地 `main` → 本地 `master` → `"main"`),规格文档 tracked。
- **feature 分支** `<type>/<8 位编号>-<标题>`(`type` ∈ `feature`、`bugfix`、`refactor`、`chore`):由 `/speccode:creating-feature` 创建为 `worktree_dir` 下的 worktree,只放清单文档。feature 永不放实现;主仓检出的 HEAD 永不被占用——这正是多个需求能并行的基础。多仓库同一需求可在兄弟仓传入 `--id <8 位十六进制>`(经 `new-branch-id --id` 或 Codex `create-feature <type> <slug> [id]` 做格式与本仓本地/远端唯一性校验,非法或冲突直接报错、不回退随机)复用同一 feature-id,同时保留各仓独立标题与自治清单。 `/speccode:status --repos ../api ../ui --id abcdef12` 只读汇总指定仓库，不保存路径。proposing 由主仓维护契约，兄弟仓按 Feature-ID 引用并记录本地决策。hook 优先保留合法 feature_id，否则按 feature_branch、worktree_branch 派生，无法确定则省略。
- **子变更分支** `worktree/<编号>-<标题>`:由 `/speccode:creating-worktree` 从 feature 分支切出;父 feature 由名字里的编号表达。单子变更沿用 feature 的标题。
- **没有注册表**:feature 的身份就是带清单的分支;子变更的身份就是清单「子变更状态表」里的那一行;「已落地」意味着 feature 分支上有 `Speccode-Sub: <分支>` trailer。worktree 归属按路径判定(在 `worktree_dir` 下),从不按分支名前缀。本设计之前的不带编号 `<type>/<slug>` 分支仍被当作旧式集成分支接受,直到在飞的那些收尾。
- **`speccode/` 文档在所有分支 tracked**,随 PR 链路上 trunk。

## 4. 开发流程

从需求到交付的默认路径——对每个 feature 都一样:

1. `/speccode:exploring` —— 在 trunk 上探索需求;结论留在会话上下文,作为清单素材交接;出口做**需求形态确认**,三种结果:单普通需求 / 多个独立普通需求 / 大需求(一个 feature、多个子变更)。三种都通向下一步。
2. `/speccode:creating-feature` —— 创建 feature worktree 与清单(预填子变更的 `planned` 行)。
3. `/speccode:creating-worktree` —— 在 feature worktree 内切出子变更分支;跑基线测试。
4. `/speccode:proposing` —— 落地四类文档:proposal/design/specs/tasks;出口给变更定层(Tier 1 极小 / Tier 2 中小 / Tier 3 复杂,写进 proposal.md frontmatter 的 `tier:` 字段)以路由后续链路;轻档(空 specs delta)可省略 design.md/specs/。
5. (Tier 3)`/speccode:brainstorming` —— 打磨设计并回写 propose/。
6. (Tier 2/3)`/speccode:writing-plans` —— 产出详细实现计划。
7. `/speccode:applying`(Tier 1:按 tasks.md 逐条手动实现)或 `/speccode:subagent-driven-development` / `/speccode:executing-plans` —— 执行(方法论命令如 `/speccode:dispatching-parallel-agents`、`/speccode:systematic-debugging`、`/speccode:verification-before-completion`、`/speccode:test-driven-development` 按需随时调用)。
8. `/speccode:requesting-code-review` —— 派发审查子代理;用 `/speccode:receiving-code-review` 处理反馈。
9. `/speccode:syncing` —— 把 delta 并入主规格。
10. `/speccode:archiving` —— 归档 changes/<slug>/。
11. 按需运行 `/speccode:testing`（见[测试流程](#测试流程)）。
12. `/speccode:finishing-worktree` —— 确认门禁(没有带本子变更标签的待确认记录)、测试门禁、带 `Speccode-Sub` trailer 本地 squash 到 feature 分支、复测、清单行 → `done`、清理子变更 worktree。
13. `/speccode:finishing-feature` —— 所有行都 `done` 或 `cancelled`(每个 `done` 行各有 trailer)且无待确认记录后:把清单归档到 `speccode/archive/<日期>-<slug>-feature/`,从 feature 分支开唯一的 PR → trunk(阻塞到合并),清理 feature worktree。归档与合并之间的小修正直接追加提交到 feature 分支(§8)。主仓检出全程停在 trunk。

### 测试流程

- A. 本地验证。不配置 `test_branch`。子变更归档后用 `/speccode:finishing-worktree` 执行本地门禁并落地，无需 CI、额外参数或测试分支。
- B. 临时联测。不配置 `test_branch`，落地前主动运行 `/speccode:testing` 才会准备基于主干的临时检出，供联合验证。通用分支为 `test/<default-branch>`，Codex 按宿主前缀和新编号生成 `<prefix><id>-speccode-test`。
- C. 共享提测。用 `/speccode:init` 将 `test_branch` 设为已有分支，如 `staging`。归档后优先引导运行 `/speccode:testing`。从最新远端基准先合入 feature，再合入所选子变更。选择推送后 CI 时，确认目标和已验 SHA 后才普通推送。

首次 init 留空即省略该键，再次执行默认保留原值，修改或移除需明确确认。切换模式或目标前，先检查旧检出并将需保留的文件和提交转移到别处，再按原配置执行 `/speccode:testing --clean`。通用宿主在确认临时检出的归属后会执行 `git worktree remove --force` 和 `git branch -D`。共享检出在归属不明、有脏文件或有未推送的独有提交时会保留现场。显式空值、非法短名、默认主干或 `origin` 上的目标不存在、不唯一、不可达时停止，配置非法不得回退到临时模式。

通用宿主的两种联测均在 `<worktree_dir>/test/` 真实合并，本地分支名与共享目标独立。禁止强推、删除或重建共享分支，团队应在服务端禁止强推和删除，并限制分支创建。若目标在最后一次检查后被删除，普通推送仍可能重建它。共享模式下只重跑测试不合入、不推送，只能查看该 SHA 已有的 CI 结果。

推送前先执行所选本地检查。仅当目标正常快进且来源未变时，才可从新基准最多重试一次，按原顺序重新合入相同提交、复验并再次确认新 SHA 后再推送。冲突、历史改写、再次前进或检查失败即停。所选 CI 与人工验收在取得对应 SHA 的结果前均为待验收，结果仅覆盖该构建。

首次交付通过门禁后、清单归档前，`finishing-feature` 核对最终 feature 与现有构建及覆盖证据。混入其他需求、覆盖不全或后续修复时，建议针对性回归。证据不足则标为未核实。提示不阻塞交付，不自动提测，已归档续跑跳过。

## 5. 文档目录

speccode 的规格文档放在仓库的 `speccode/` 目录,**所有分支 tracked**,随 PR 链路上 trunk:

```
speccode/
├── features/<slug>/feature.md   # feature 清单(creating-feature 创建;finishing-feature 归档)
├── changes/<slug>/          # 进行中的需求文档
│   ├── propose/             # proposal.md / design.md / specs/ / tasks.md(proposing 产出;轻档可省略 design.md/specs/)
│   ├── brainstorm/          # 设计打磨文档(brainstorming 产出)
│   └── plan/                # 实现计划(writing-plans 产出)
├── spec/<capability>/       # 主规格(syncing 并入 delta 的地方)
└── archive/<YYYY-MM-DD>-<slug>/   # 归档(archiving 整目录移动,从不删除)
```

约定:

- **落盘即提交**:proposing / brainstorming / writing-plans / applying(逐条簿记提交)/ syncing / archiving 各自在产出文档后立即提交,文档历史与代码历史留在同一条分支上一起走。
- **同一 feature 多轮重建不冲突**:changes/<slug>/ 一旦归档,目录即释放,同一 slug 可以经 proposing 再开新一轮;未归档就重建时,proposing 会问「继续 / 先归档 / 取消」。
- **清单即簿记**(第 8 节):子变更行、变更记录与确认门禁只在 feature 分支上编辑,提交带路径限定。
- **speccode 不保存项目知识**:仓内知识库已退役;过程知识放进你的指令文件(AGENTS.md / CLAUDE.md)或外部记忆组件。业务知识交给外部 RAG 系统。

> 插件侧辅助资源:`references/` 含 visual companion(brainstorming 的可视化伙伴,见 `references/visual-companion.md`)、评审提示与调试方法论;全部随插件源码跟踪。

## 6. `.speccode/` 目录结构

```
.speccode/
├── config.json                          # 配置(config v3),由 init / reset 经 write-config verb 写入
├── config.json.bak.<timestamp>          # init / reset 改写 config 前的显式备份(backup-config verb;只保留最新 5 份)
├── sdd/                                 # SDD 执行工件:任务简报 / 审查包 / 账本(经 .gitignore 自忽略)
└── brainstorm/                          # brainstorming 的 visual companion 工件
```

- **`config.json`**:全局静态配置——**config v3 是一个标记,不是环境登记表**:必填字段为 `version`(=3)与 `initialized_at`;`init` 另写入 `pr_tool`(由 remote URL 探测、经用户确认)与 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根);可选字段 `"test_branch": "staging"` 指定共享目标。`hooks` 只在用户配置时存在。`trunk` / `remote` / 代码智能工具登记 / `language` 是**退役**(历史已删除)字段:旧配置残留的键就是普通未知键——读取时容忍、从不消费——下次 init 整体重写时自然消失。主干名运行时经 `default-branch` verb 解析,从不存进 config。命令直接从 config 读 `worktree_dir` 并套用同一缺省,有无引擎都一样;相对的 `worktree_dir` 按仓库根解析,所以每个命令传路径给 git 时都以 `git -C <主仓根>` 锚定。
- **`sdd/`**:SDD 执行工件,属于**当前 worktree 根**(不是主仓根),随 `git worktree remove` 一起清理;同样自忽略。
- **`brainstorm/`**:visual companion 工件;`reset` 时按询问清理。
- **改造前遗留的 `state/` 与 `memory/` 目录**无人读取;`reset` 会询问是否删除。
- 引擎每次写 `config.json` 都用「写临时文件 + rename 覆盖」的原子策略,避免进程被打断时出现半截状态。**备份不是 `write-config` 的自动行为**:`config.json.bak.<timestamp>` 由 init 与 reset 流程在改写前显式调用 `backup-config` 产生;备份会轮转——每次新备份只保留同前缀 `config.json.bak.*` 最新的 5 份(只按前缀匹配,绝不动其他文件)。config 的整体重写只发生在 `init`(全新或幂等)与 `reset`。没有引擎时,命令用 `cp` 做同样的备份,并手写或手改 config(原子策略的唯一例外,见 §11)。

## 7. hooks

config 的 `hooks` 字段把固定的生命周期事件映射到 shell 命令,在对应节点由命令经 `run-hook` verb 触发。

**16 个固定事件**(枚举封闭,未知事件名不运行——返回 `ok: true` 并带 `warning`):

| 事件 | 触发者 |
|---|---|
| `onExplored` | exploring |
| `onFeatureCreated` | creating-feature |
| `onWorktreeCreated` | creating-worktree |
| `onProposed` | proposing |
| `onBrainstormed` | brainstorming |
| `onPlanned` | writing-plans |
| `onTaskCompleted` | applying(每条 tasks.md 条目)、subagent-driven-development / executing-plans(每个任务) |
| `onCodeReviewRequested` | requesting-code-review |
| `onCodeReviewCompleted` | receiving-code-review |
| `onTestMerged` | testing(真实合并完成后) |
| `onTested` | testing(每个测试来源出结果) |
| `onWorktreeFinished` | finishing-worktree |
| `onPrOpened` | finishing-feature |
| `onFeatureFinished` | finishing-feature |
| `onSynced` | syncing |
| `onArchived` | archiving |

**payload**:hook 命令从 **stdin 读单行 JSON**,字段为 `event`、`timestamp`(ISO 8601 UTC)、`repo_root`、`cwd`、`command`,以及按可得性附加的 `feature_branch` / `worktree_branch` / `pr_number` / `task` / `worktree_branches` / `test_branch` / `source` / `result`(`pr_number` 只随 PR 出现——finishing-feature)。stdin 通常是普通文件(只有在建不出私有目录时才是流),hook 不要按它的类型做分支判断(`[ -S /dev/stdin ]`、`[ -s /dev/stdin ]`);读到 EOF 的用法不变。

**失败语义:只警告(warn-only)**。每个 hook 超时 30 秒;hook 缺失、超时、非零退出或抛错,`run-hook` 都恒为 exit 0,错误折叠进返回 JSON 的 `hook` 字段——**hook 永远不能打断主命令**。没有引擎时,hooks 静默跳过。

**用法示例**(IM 通知桩):

```json
"hooks": {
  "onPrOpened": "read -r p; curl -s -X POST https://im.example.com/notify -H 'Content-Type: application/json' -d \"$p\"",
  "onFeatureFinished": "read -r p; echo \"feature done: $p\" >> /tmp/speccode-hooks.log"
}
```

**威胁模型**:hook 经 `sh -c` 执行,拥有当前用户的全部权限;安全层面的理由见 R11。

**内置的工具输入清洗器**:插件自带一个 PreToolUse hook(`hooks/hooks.json`),
在对话框渲染前剥离 `AskUserQuestion` 工具输入里多余的回车(U+000D)——
某些模型后端会往 `tool_use` 参数里注入回车,把问题文本弄乱。
清洗逻辑在 `lib/sanitize.mjs`(纯函数,有单测);
hook shell 是 fail-open:任何错误都把原始输入原样放行。

## 8. 清单即簿记

speccode 不保存状态文件;会话记忆已退役。命令需要的关于需求身份与进度的一切,都派生自 git 和每个 feature 一份 tracked 文档:清单 `speccode/features/<slug>/feature.md`,由 `/speccode:creating-feature` 创建,只在 feature 分支上编辑(提交带路径限定),由 `/speccode:finishing-feature` 归档到 `speccode/archive/<日期>-<slug>-feature/`。

- **段落**:概要(目标、动机、范围、不做,以及多仓需求可选的关联仓库与建议合并顺序——exploring 的交接)、约定(仓库专属约定,如测试来源与测试命令)、**子变更状态表**、留给 proposing 的细节、**变更记录**。
- **子变更状态表**:每个子变更一行——标题、分支、依赖(仓内写 `<子变更>`,跨仓写 `<repo>:<sub-slug>`,`creating-worktree` 仅作提示确认而不读外部目录)、状态、说明。行状态为 `planned | in_progress | testing | done | cancelled`;`creating-worktree` 把 `planned` 行翻为 `in_progress` 并填上分支名,`testing` 翻为 `testing`,`finishing-worktree` 在子变更落地时翻为 `done`;`finishing-feature` 建 PR 在正文写入 `Feature-ID: <id>`,并在记录了关联仓库时提醒先对齐 PR 与按序合并。
- **变更记录与确认门禁**:变更记录是带日期的列表条目;括号标签 `(<子变更>)` 把它归属到子变更,无标签即 feature 级。未勾选的 `- [ ]` 条目是待确认裁决——确认后改 `- [x]`,驳回则改 `- [x]` 并以「已驳回:」开头、保留。`finishing-worktree` 对带有本子变更标签的待确认记录拒绝落地;`finishing-feature` 对任何待确认记录拒绝收尾。命令绝不代用户改清单里的记录。
- **落地 = 一个 trailer**:`finishing-worktree` 把子变更 squash 到 feature 分支,提交带 trailer `Speccode-Sub: <子变更分支>`;「已落地」只认这个 trailer(`git log --grep='^Speccode-Sub: <分支>$'`,行首行尾锚定),从不看祖先关系(squash 会丢掉它)。清单行是它的派生视图;不一致时报告,绝不自动修复。
- **`status` 只读派生一切**:在子变更内报告该子变更的阶段;在 feature 内报告行进度、清单与 trailer 的一致性、待确认记录、子变更 worktree 与测试分支;在 trunk 上列在飞的 feature(带清单、且名字不出现在任何清单分支列里的分支——单子变更沿用 feature 标题,因此带着一份清单副本),并单独标出不属于任何 feature 的 `worktree_dir` 下 worktree。
- **无状态续跑**:`finishing-worktree --resume` 与 `finishing-feature --resume` 每次都从 trailer、清单行与 PR 状态重新推导进度;不存在挂起操作字段。
- **归档后的修正(PR 阶段)**:归档与合并之间的小修正——已落地子变更交付的内容自身的缺陷(测试竞态、断言写错、笔误),或只是与 trunk 同步——直接作为追加提交落到 feature 分支:不改写历史、不带 `Speccode-Sub` trailer、同步 trunk 用合并而不是 rebase(出现冲突时合并不带路径限定地结束,记录写在它之后的提交里)、只有动了引擎代码、命令正文或行为才需要评审(删除、跳过或放宽测试视同改行为),改动了已交付内容时在同一次提交里向归档清单写一条已确认的变更记录(只同步 trunk 不写)。更大的修正不在那个 PR 里做:命令停下,交给用户选择——先合并再另开 feature,或手工撤销归档后走新的子变更。

## 9. 代码智能工具

代码智能工具(代码图 / 索引类 MCP server 与 CLI)仍是 `/speccode:exploring`、`/speccode:proposing`、`/speccode:brainstorming` **优先咨询的助手**——但插件不管理它们。此前的 init 期探测与登记流程——探测已装插件、MCP 配置、CLI 与项目目录,再把确认后的清单登记进 config——已于 2026-10 随 config 瘦身**退役**。咨询**以会话可见性为准**:命令使用当前会话实际暴露的代码智能工具,工具缺失或调用失败时回退普通读码、绝不报错——代码智能是增强,不是依赖,不向 config 写入也不从 config 读取任何相关内容。

退役的探测机制没有留下任何残余:每个需要 worktree 目录的命令都直接从 config 读(`worktree_dir`,缺省 `.speccode/worktrees`)——有无引擎同一规则——`init` / `creating-feature` 在它位于仓库内且未被忽略时建议把它加入 `.gitignore`。

## 10. 风险与缓解(R1–R15)

> 编号沿用历史风险表:R1 / R7 / R10 随 v0.1 的四层拓扑(里程碑分支层 + 临时收尾分支)一起退役,见 [CHANGELOG.md](../CHANGELOG.md);R2 / R9 / R12 随状态文件一起退役。退役条目保留编号,交叉引用保持稳定;其余条目按现行命令持续更新。

- **R2 —— cherry-pick 跨 feature 时祖先关系检查会误判** → *随状态文件退役。* worktree 归属是**路径识别**(在 `worktree_dir` 下),「已落地」是提交 trailer;不做任何祖先关系检查。
- **R3 —— init 逐字段幂等流程中,用户可能误改 `pr_tool` 等字段** → 缓解:每个值变化的字段确认时 MUST 展示 `[旧值] → [新值]` diff,只在用户选择「改用新值」后才写入。
- **R4 —— `.speccode/` 不在 `.gitignore` 里,`git clean -fdx` 会抹掉 config** → 缓解:在本文档与 README 中明确警告;命令层不做强制保护(与「插件不修改 `.gitignore`、不覆盖用户的 git 机制」的原则一致)。丢的东西可恢复:config 重跑 `init` 即可;需求进度从不在那里(在 tracked 的清单与 trailer 里)。见第 14 节的重要警告。
- **R5 —— 阻塞等 PR 合并默认 30 分钟超时,长评审可能不够** → 缓解:超时是软限制;超时后命令打印 PR 链接,`--resume` 稍后继续(按 head 分支查 PR),不写任何挂起状态字段,命令永远不会永久卡死。
- **R6 —— worktree 目录可配置,缺省 `.speccode/worktrees`** → 缓解:每个命令都把相对的 `worktree_dir` 按仓库根解析(`git -C <主仓根>` + 绝对路径),`.speccode/` 是 untracked 的运行时数据域;目录位于仓库内且未被忽略时,`init` 与 `creating-feature` 建议把它加入 `.gitignore`。
- **R8 —— 跨平台(Windows / macOS / Linux)路径与命令差异** → 缓解:实现优先覆盖 macOS / Linux,Windows 不在范围内;命令实现尽量依赖 `git` / `gh` / `glab` 自身的跨平台行为,而不在 shell 层做平台判断。
- **R9 —— `pr_open` 分支靠对账推进** → *随状态文件退役。* 已合并的 PR 由 `finishing-feature --resume` 发现(按 head 分支查 PR 状态);没有任何东西需要推进。
- **R11 —— hook 经 `sh -c` 执行,拥有当前用户全部权限** → 缓解与威胁模型:① 失败语义只警告(30 秒超时,`run-hook` 恒 exit 0),hook 破坏不了主流程;② `config.hooks` 是安全的,因为 `.speccode/` **按约定不跟踪**——hook 命令永远无法经 clone / PR / merge 进入别人的仓库,写 config 的只有本地用户自己的 `init` 与 `reset`;③ hook 载荷值在结构上受 `slug.mjs` 约束(type 是封闭枚举,编号是 8 位小写十六进制,标题匹配 `[a-z0-9]+(-[a-z0-9]+)*`),路径类字段由引擎生成,不含任意用户输入。
- **R12 —— 并发写记忆是后写覆盖先写** → *随状态文件退役。* 没有会话记忆可写。
- **R13 —— trunk 上的文档抖动** → 规格文档在所有分支 tracked,多个 feature 并行落地会不断改动 trunk 上的 `speccode/`,扩大合并冲突面。缓解:`syncing` 只做**增量、幂等合并**(重跑不留脏改动);`archiving` **移动**整个目录而非删除,审查 diff 干净、历史可追溯;文档与代码同一次 PR 上 trunk,评审时可见。
- **R14 —— 单子变更沿用 feature 标题,它的分支上因此带着一份 feature 清单副本** → 缓解:每一处「这是不是 feature」的判定都**先看清单的分支列**、再看清单路径(`status`、`testing`、`finishing-worktree`),在飞 feature 也排除出现在任何清单分支列里的分支。已知角落:清单行没来得及翻转的半截单子变更,在补上那一行之前会显示成第二个在飞 feature——可恢复,也是「一切从清单派生、不解析分支名」的固有代价。
- **R15 —— feature 清单归档后残留的子变更 worktree**(分支上仍带着旧清单副本)→ 它在 `status` 里显示为 feature,而不是不属于任何 feature 的 worktree。已知角落,如实记录而不打补丁:命名空间兜底(「`worktree/` 开头就是子变更」)会与「位置按清单派生、不看分支名」的规则冲突。

## 11. 安装与更新

每个版本的完整变更记录见仓库根的 [CHANGELOG.md](../CHANGELOG.md)。

### 升级操作

对用户而言,升级插件是一组 Claude Code 命令,而不是重新 clone:

```text
/plugin marketplace update speccode   # 刷新 marketplace 缓存(git pull)
→ plugin.json 的 version 变化触发更新检查
→ /plugin install speccode@speccode   # 按提示更新安装
```

注意:GitHub Releases / tags 只是给人看的发布标记,**不触发自动更新**;更新检查完全由 marketplace git pull 之后的 `plugin.json` 版本比较驱动。

### 多宿主安装入口表

Claude Code 是主宿主;另外五个宿主从同一个仓库安装(以共享 `skills/` 为源的薄 adapter)。标注「未验证」的条目尚未在真机上验证——总览表与各宿主映射文档见 `references/host-mapping/README.md`。

| 宿主 | 入口 | 映射 | 状态 |
|---|---|---|---|
| Claude Code | marketplace | 原生 | 主宿主,持续 dogfood |
| Codex | `node scripts/stage-codex.mjs <new-dir>` | `references/host-mapping/codex.md` | CLI 本地预览安装已验证；工作树流程暂不可用 |
| Kimi Code | `.kimi-plugin/plugin.json` | manifest `skillInstructions` + 映射文档 | 安装未验证 |
| ZCode | `.zcode-plugin/plugin.json`(官方六键形态) | `references/host-mapping/zcode.md` | manifest schema / 安装通路 / skill frontmatter 已验证(2026-09-17);工具名未验证 |
| OpenCode | `.opencode/INSTALL.md` | `references/host-mapping/opencode.md` | 未验证 |
| Pi | `.pi/extensions/speccode.ts` | `references/host-mapping/pi.md` | 未验证(扩展 API 为假设) |

### 引擎挂载通道

引擎经两条通道之一到达 skills(可并存):

- **PATH 通道**(skills 裸调 `speccode` verb):`npm i -g speccode`——或用检出内 `bash scripts/install-shim.sh`,或直接 `node <repo>/bin/speccode.mjs`。每台机器一条 PATH 通道。
- **MCP 通道**(宿主原生 agent 以 MCP tool 形态使用引擎 verb):`npx -y -p speccode speccode-mcp`;各宿主注册样例见 `references/host-mapping/`。

发布由 tag 触发 CI(`v*` tag),以 npm trusted publishing(OIDC)认证,不使用令牌 secret。

引擎刻意很小——11 个 verb:PR 工具(`query-pr`、`repo-merge-config`)、hooks(`run-hook`)、config 原子写(`read-config`、`write-config`、`backup-config`)、MCP 前端自报(`contract-version`)、分支命名(`new-branch-id`、`parse-branch`)、主干名(`default-branch`),以及定位内置模板的 `plugin-root`。其余一切——worktree、测试分支、squash 落地、status、清单——都是 skill 里的普通 git 加文档。

### 完整引擎与 lite 模式

每个含引擎调用的命令开头运行 `command -v speccode` 探测。引擎在场时,含引擎调用的 skill 按正文调用 verb;不在场(lite 模式)时,这些调用按一张简短的降级表替换,该表在所有含引擎调用的 skill 里逐字一致:

| verb | lite 降级 |
|---|---|
| `read-config` | `cat` 主仓根的 `.speccode/config.json`(缺失 = 未初始化) |
| `write-config` | 仅 init / reset:手写或手改 config;没有其他可用的写 verb |
| `plugin-root` | 宿主报告的 skill 目录的上两级 |
| `default-branch` | `git symbolic-ref --short refs/remotes/origin/HEAD`,再本地 `main`,再本地 `master`,都没有则 `main` |
| `run-hook` | 静默跳过(hook 本就只警告) |
| `backup-config` | `cp` config 为 `config.json.bak.<timestamp>`(时间戳与引擎同格式,只保留最新 5 份,config 不存在则跳过) |
| `query-pr`、`repo-merge-config`、`new-branch-id`、`parse-branch` | **编排不可用**——依赖之的命令中止并指路安装(仅 init 跳过 squash 探测后继续) |

`worktree_dir` 不需要一行:命令直接从 config 读它(缺省 `.speccode/worktrees`),有无引擎都一样。

逐命令:

| 命令 | 完整引擎 | lite(无引擎) |
|---|---|---|
| `init` | 经引擎写 config、备份、探测 squash 设置 | 运行:手写最小 config、`cp` 备份、PR 工具由 `git remote get-url origin` + `command -v` 判定;跳过 squash 探测 |
| `reset` | 经引擎读取、备份并改写 config | 运行:`cp` 备份,config 手改 |
| `exploring` | 触发 `onExplored` hook;解析主干名 | 运行(hook 跳过;主干名按锚点段降级) |
| `creating-feature`、`creating-worktree` | 编号命名、分支解析 | **中止**——需要 `new-branch-id` / `parse-branch` |
| `proposing`、`brainstorming`、`writing-plans`、`applying`、`executing-plans`、`subagent-driven-development`、`syncing`、`archiving`、`requesting-code-review`、`receiving-code-review` | 分支绑定、hooks(`brainstorming`、`executing-plans`、`subagent-driven-development` 与 `requesting-code-review` 另经 `plugin-root` 取内置模板) | 运行:分支用普通 `git rev-parse --abbrev-ref HEAD` 绑定;hooks 跳过;`plugin-root` 降级为 skill 目录 |
| `dispatching-parallel-agents`、`test-driven-development`、`systematic-debugging`、`verification-before-completion` | 经 `plugin-root` 取内置模板(`test-driven-development`、`systematic-debugging`),或零引擎调用(`dispatching-parallel-agents`、`verification-before-completion`) | 运行:`plugin-root` 降级为 skill 目录 |
| `testing` | `default-branch`、hooks | 运行:核心是纯 git |
| `finishing-worktree` | 分支解析(落地目标取自分支名);squash 与清理是纯 git | **中止** |
| `finishing-feature` | 分支解析、PR;清理是纯 git | **中止** |
| `status` | `default-branch` 等 | 运行,输出与完整模式相同 |

四个中止命令打印 `本命令依赖编排引擎(<原因>),lite 模式不可用;已中止,未做任何改动`,原因对该命令如实(分支编号,finishing-feature 另需 PR),不做任何 git 改动,也不提供半手动的 worktree 或 PR 路径——半截的编排事后无法收尾。

### 无状态引擎的升级要点

这次重构是破坏性的;细节见 CHANGELOG 各条:

- `.speccode/state/` 与 `.speccode/memory/` 不再被读写。遗留目录无害;`/speccode:reset` 会询问是否删除,也可以手工删。
- `creating-feature` 是**所有**变更的入口;`creating-worktree` 在 feature worktree 内从 feature 分支切出子变更分支。
- `finishing-worktree` 本地落到 feature 分支(不发 PR);`finishing-feature` 为每个 feature 开唯一的 PR 到 trunk。
- `config.language` 已退役;`init` 不再询问。
- 仓内的 `speccode/knowledge/` 知识集已失效;还想保留的内容请搬进你的指令文件或外部记忆组件。
- MCP 契约版本相对上一个发布版未升(仍是 4;无状态重构本身把它从 1 升上来):知识集、state、memory 与便利类 tool 仍是退役状态,回应 `unknown tool`;确切清单见 CHANGELOG。

## 12. 理念

speccode 的方法论命令继承五条工作理念:

1. **测试驱动**
2. **系统化优于临时发挥**
3. **降低复杂度**
4. **证据优于断言**
5. **不要过度自信(不确定先询问)**

## 13. 未解决问题

- **Windows 未支持**:当前实现只覆盖 macOS / Linux,不处理 Windows 路径分隔符、shell 差异等问题(见 R8)。是否需要在每个命令文件里重复标注「仅 macOS / Linux」,还是只在一处统一说明——目前倾向于只在本文档(本节 + 文首依赖块)集中说明,不在每个命令 markdown 文件里重复。

## 14. ⚠ 重要警告

`.speccode/` 目录在用户项目中**不会被 git 跟踪,也不会被加入 `.gitignore`**——这是插件的显式设计决策(speccode 与 git 原生机制解耦,所有跟踪管理都走显式命令,不代用户修改 `.gitignore`)。

**这意味着**:如果你在该仓库执行 `git clean -fdx`,`.speccode/config.json`、其备份、`sdd/`、`brainstorm/` 全部会被当作「未跟踪/被忽略文件」一并删除,直接丢失当前的 speccode 配置与 SDD / brainstorm 工件(对应风险 R4)。任何需求的进度都**不会**丢:清单与 `Speccode-Sub` trailer 都 tracked 在 `speccode/` 里。

`git clean -fd`(不带 `-x`)稍微温和:`sdd/` 因插件自写的 `.gitignore`(内容 `*`)而被判定为 ignored,`-fd` 不伤它;但 `config.json` 与 `config.json.bak.*` 仍是普通 untracked 文件,**`-fd` 一样会删除**。

**建议**:

- 执行 `git clean` 系列命令前,先确认 `-x` 与 `-f` 的作用范围;必要时用 `git clean -n` 先 dry-run,或显式排除 `.speccode/` 路径。
- 如果确实丢失了 `config.json`,重新执行 `/speccode:init` 即可重建。别的都不需要重建:feature 的进度读自它的清单与 trailer,两者都是 tracked 的。
