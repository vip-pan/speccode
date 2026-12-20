# speccode

**面向 coding-agent CLI 的整套 SDD(规格驱动开发)与自动化开发体系——纯 prose 插件核 + 可挂载引擎。** 装上插件文档流即可运行(无需引擎在 PATH);并行编排按需经 PATH 或 MCP 挂载。speccode 把多需求并行开发、spec 文档仓内托管、PR 流程标准化固化为默认路径——全套 `/speccode:*` 命令。Claude Code 为经过持续 dogfood 的主宿主,并为 Codex、Kimi Code、ZCode、OpenCode、Pi 提供适配(各宿主状态见 [references/host-mapping/README.md](./references/host-mapping/README.md))。本仓库 dogfood 全部成果。

[English](README.md) | [简体中文](README_CN.md)

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![platform: macOS/Linux](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey)]() [![version](https://img.shields.io/badge/dynamic/json?url=https://raw.githubusercontent.com/vip-pan/speccode/main/.claude-plugin/plugin.json&query=$.version&label=version&color=blue)](https://github.com/vip-pan/speccode/releases) [![tests](https://github.com/vip-pan/speccode/actions/workflows/test.yml/badge.svg)](https://github.com/vip-pan/speccode/actions/workflows/test.yml) [![GitHub stars](https://img.shields.io/github/stars/vip-pan/speccode)]()

## 安装

**1. 安装插件**(唯一必做的一步;下面是 Claude Code 的命令,其他宿主从[宿主映射总览](./references/host-mapping/README.md)开始):

```bash
/plugin marketplace add vip-pan/speccode
/plugin install speccode@speccode
```

依赖 [Node.js ≥ 24](#前置依赖) 与 `git`。安装后命令以 `/speccode:` 前缀出现。

**2. 直接开始——speccode 的大部分现在就能跑。** 整条文档流,加上 `status`、`testing`、`init`、`reset`,在未安装引擎时全部可用:命令用普通 `cat`/`git` 读配置、手工写最小 config、跳过 hooks。只有四个编排命令会停下并提示安装引擎——分支编号与 PR 步骤离不开它。每个变更都从 `creating-feature`(四个中止命令之一)进入——所以实际上请在开工第一个需求前先加上引擎(第 3 步);没有引擎时可以 `init`、exploring、看 `status`、`reset`,但文档流需要一条 speccode 托管的子变更分支,而只有引擎在场的命令建得出它。

| 能力 | 完整引擎 | lite(PATH 上没有引擎) |
|---|---|---|
| exploring、整条文档流与全部方法论命令(exploring、proposing、brainstorming、计划、applying、SDD 执行、评审、syncing、archiving) | 运行 | 运行——分支绑定是普通 `git`,hooks 跳过 |
| `status`、`testing`、`init`、`reset` | 运行 | 运行——config 用 `cat` 读 / 手写,备份用 `cp`,PR 工具由 remote URL 与 `command -v` 判定 |
| `creating-feature`、`creating-worktree`、`finishing-worktree`、`finishing-feature` | 运行 | **中止并提示安装**——分支编号需要引擎(`finishing-feature` 另需 PR 步骤) |
| MCP 前端(verb 以 tool 形态提供) | 可用 | 不经 PATH——MCP 通道按宿主单独注册,只注册它并不会让 skills 脱离 lite |

逐命令细节见[设计文档 §11](./docs/DESIGN_CN.md#完整引擎与-lite-模式)。

**3. 需要编排时再加引擎**(编号 feature worktree、子变更分支、PR 自动化)——双通道可并存:**PATH 通道**(`npm i -g speccode`,供 skills 裸调 `speccode`;检出内 `bash scripts/install-shim.sh` 是等价通路)与 **MCP 通道**(按各宿主注册 `npx -y -p speccode speccode-mcp`,把 verb 以 tool 形态提供给宿主原生 agent;各宿主的安装入口、工具映射、MCP 注册与验证状态见 [references/host-mapping/README.md](./references/host-mapping/README.md))。维护者:npm 发布由 tag 触发 CI,以 npm trusted publishing(OIDC)认证,不使用令牌 secret;npmjs.com 上该包的 Trusted Publisher 指向 `npm-publish.yml`。

## 前置依赖

- **Node.js ≥ 24** —— 引擎运行于 Node(纯 ESM、零第三方依赖)
- `git`
- `gh` CLI(GitHub)或 `glab` CLI(GitLab)—— 可选;未安装时 `init` 会询问是否把 `pr_tool` 设为 `none`,命令会打印等价命令供你手动执行
- **Windows 不支持** —— 仅 macOS / Linux

## Quickstart (5 分钟最小闭环)

1. 先[安装](#安装)插件。
2. 在你的项目里运行 `/speccode:init` 初始化配置。(文档流无需安装引擎——编排命令需要时会引导你。)
3. 运行 `/speccode:creating-feature` 创建需求:一条编号 feature 分支,检出在自己的 worktree 里,带一份 tracked 的清单。(第一个编排命令——需要引擎。)
4. 在该 worktree 里运行 `/speccode:creating-worktree` 切出第一个子变更分支,基线测试转绿。
5. 运行 `/speccode:status` 查看全貌。

从需求到 PR 的完整路径见[基础工作流](#基础工作流)。

## 你的项目里会多出什么

- `speccode/` —— spec 文档与清单:清单在 `features/<slug>/feature.md`,另有 `changes/`、`spec/`、`archive/`。**git tracked**:存在于所有分支,随 PR 链路上 trunk。进度也在这里——在清单行与 `Speccode-Sub` 提交 trailer 里,不在任何旁路状态文件里。
- `.speccode/` —— 运行时数据:配置及其备份、SDD 与 brainstorm 工件——默认的 `worktree_dir`(`.speccode/worktrees`)下还放着 feature 与子变更 worktree 本身。**按设计不跟踪**——永不提交,speccode 也不会替你写进 `.gitignore`(worktree 目录位于仓库内且未被忽略时,`init` 与 `creating-feature` 会建议你自己把该目录加进去)。这正是下方 `git clean` 警告存在的原因。

## 为什么用 speccode

- ✅ **多需求并行** —— 双层拓扑:每个需求一个 feature worktree,只放清单;实现在从它切出的子变更分支上(`worktree/<id>-<标题>`,可多个并行)。没有注册表:worktree 归属按路径判定,需求之间互不干扰。
- ✅ **文档仓内托管** —— spec 文档与 feature 清单(分布在 `speccode/features/`、`changes/`、`spec/`、`archive/`)所有分支 tracked、落盘即提交,随 PR 链路上 trunk。清单就是簿记:变更记录、确认门禁、落地 trailer 全是普通 git。
- ✅ **流程标准化** —— 全套 `/speccode:*` 命令 + 生命周期 hooks(16 个固定事件),团队约定变成可执行原语。
- ✅ **无引擎也能跑** —— `speccode` 不在 PATH 时,SDD 文档流加上 `status`、`testing`、`init`、`reset` 完整可用;需求咨询优先会话可见的代码智能工具、缺失则回退普通读码;只有四个编排命令中止并提示安装引擎。
- ✅ **MCP 前端** —— stdio MCP server 把 CLI verb 1:1 镜像为 tool 并自报契约版本——同一引擎,两个可互换前端。
- ✅ **自托管自动化开发** —— 本仓库用 speccode 开发自身(dogfood):每次变更走完整 SDD 链路,规格主档与归档仓内托管,一个开发工作流 skill 自动化仓库自身流程。一个可运行的自动化开发体系样板,而不只是一个待安装的插件。

## 基础工作流

1. **exploring** —— 把需求聊清楚,出口确认形态(单需求 / 多个独立 / 大需求),三种形态都通向下一步。
2. **creating-feature** —— 所有变更的入口:一条编号 feature 分支,检出在自己的 worktree 里,带一份 tracked 的清单(预填子变更行)。
3. **creating-worktree** —— 从 feature 分支切出子变更分支到独立 worktree,基线测试全绿。
4. **proposing** —— 落地 proposal / design / specs / tasks 四类文档,落盘即提交,出口定层。
5. **applying**(极小需求)或 **writing-plans + subagent-driven-development / executing-plans** —— 实现。
6. **requesting-code-review** —— 派发审查子代理,技术化处理反馈。
7. **syncing → archiving** —— delta 并入规格主档,归档本次变更。
8. **finishing-worktree** —— 确认门禁、测试门禁,然后本地 squash 到 feature 分支并带 `Speccode-Sub` trailer,清单行翻为 `done`。需要联测时先运行 **testing**。
9. **finishing-feature** —— 所有行都 `done` / `cancelled` 且无待确认记录后,归档清单,开唯一的 PR → trunk。

落地前[选择测试流程](./docs/DESIGN_CN.md#测试流程)。

- A. 本地验证。不配置 `test_branch`。子变更归档后用 `/speccode:finishing-worktree` 执行本地门禁并落地，无需 CI、额外参数或测试分支。
- B. 临时联测。不配置 `test_branch`，落地前主动运行 `/speccode:testing` 才会准备基于主干的临时检出，供联合验证。通用分支为 `test/<default-branch>`，Codex 按宿主前缀和新编号生成 `<prefix><id>-speccode-test`。
- C. 共享提测。用 `/speccode:init` 将 `test_branch` 设为已有分支，如 `staging`。归档后优先引导运行 `/speccode:testing`。从最新远端基准先合入 feature，再合入所选子变更。选择推送后 CI 时，确认目标和已验 SHA 后才普通推送。禁止强推、删除或重建共享分支。

## 看它干活

![speccode 演示:init、creating-feature、creating-worktree、文档流、status、finishing-worktree、finishing-feature——一次会话从 init 到 PR](./docs/assets/demo.gif)

*压缩重放——真实会话中每条命令之间含模型思考。*

```console
$ /speccode:init                      # 写入最小 config 标记
✓ config 就绪: pr_tool=gh, worktree_dir=.speccode/worktrees
$ /speccode:creating-feature          # 编号 feature worktree + 清单
✓ feature/7c3e9b1a-checkout-api 已建在自己的 worktree,清单已提交
$ /speccode:creating-worktree         # 从 feature 切出子变更分支
✓ worktree/7c3e9b1a-checkout-api 已切出到独立 worktree,基线测试全通过
$ /speccode:proposing                 # 文档流(proposing、applying、评审)在此压缩为两行
✓ proposal/design/specs/tasks 落盘即提交
$ /speccode:applying                  ✓ 已实现、已勾选、已评审
$ /speccode:status                    # 只读、按位置自适应
  feature/7c3e9b1a-checkout-api   1 个子变更 · in_progress · 无待确认条目
$ /speccode:finishing-worktree        # 本地 squash 到 feature 分支
✓ 已带 Speccode-Sub trailer squash 落地,清单行 -> done
$ /speccode:finishing-feature         # 唯一的 PR 到 trunk
✓ 清单已归档,PR 已开 -> main
```

## 命令速览

| 组 | 命令 |
|---|---|
| 生命周期 | `init` `exploring` `creating-feature` `creating-worktree` `testing` `finishing-worktree` `finishing-feature` `status` `reset` |
| 文档流 | `proposing` `brainstorming` `writing-plans` `applying` `syncing` `archiving` |
| 方法论 | `subagent-driven-development` `executing-plans` `dispatching-parallel-agents` `test-driven-development` `systematic-debugging` `requesting-code-review` `receiving-code-review` `verification-before-completion` |

各命令作用与前置条件见 [设计文档 §2 命令表](./docs/DESIGN_CN.md#2-命令快速参考表)。

流程按需求体量分三层:极小需求可走 Tier 1(proposing 后由 `/speccode:applying` 按 tasks.md 逐条手动实现),中小型走 `writing-plans` + SDD/`executing-plans`,复杂需求先 brainstorming。

## 双层分支拓扑

```
每个需求(单子变更或大需求——同一形态):
origin/<trunk> ── feature/<id>-checkout ──┬── worktree/<id>-cart      (子变更 worktree;可并行或串行)
   ▲        只放清单,在自己的             └── worktree/<id>-payment
   │        worktree 里                          │  文档流 + 实现都在这一层
   │                                             └── /speccode:finishing-worktree:本地 squash + Speccode-Sub trailer → 清单行 done
   │                                             (按需 /speccode:testing → 临时或共享分支)
   └── /speccode:finishing-feature:门禁 → 归档清单 → 单 PR → trunk
     speccode/ spec 文档与清单在所有分支 tracked,随 PR 上 trunk
```

跨仓库同一需求可在 `/speccode:creating-feature`(及 Codex `create-feature`)传入 `--id <8 位十六进制>` 复用同一 feature-id,贯穿各仓分支、清单与 PR。完整拓扑与要点见[设计文档 §3](./docs/DESIGN_CN.md#3-双层分支拓扑图)。 `/speccode:status --repos ../api ../ui --id abcdef12` 只读汇总指定仓库，不保存路径。proposing 由主仓维护契约，兄弟仓按 Feature-ID 引用并记录本地决策。hook 优先保留合法 feature_id，否则按 feature_branch、worktree_branch 派生，无法确定则省略。

## 和谁比

| 能力 | speccode | [superpowers](https://github.com/obra/superpowers) | [spec-kit](https://github.com/github/spec-kit) | [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD) | 手工约定 |
|---|---|---|---|---|---|
| 双层分支拓扑(feature worktree + 子变更分支,并行) | ✅ | — | — | — | — |
| spec 文档仓内托管(全分支 tracked) | ✅ | 部分 | 部分 | 部分 | — |
| 多宿主安装(6 个 coding agent) | ✅(Claude Code 持续 dogfood;各宿主状态见 host-mapping) | ✅ | ✅(跨 agent CLI) | ✅(安装器 + 插件市场) | — |
| 无引擎可用(lite 文档流、status、testing) | ✅ | — | — | — | — |
| 引擎即 MCP server(1:1 tools + 契约版本) | ✅ | — | — | — | — |
| SDD 方法论(探索/文档/计划/执行/评审) | ✅(自包含移植) | ✅(来源) | ✅(自有工具包) | ✅(自有体系) | — |
| 生命周期 hooks(16 个固定事件) | ✅ | — | 部分(扩展 hook) | — | — |
| PR/MR 流程标准化 | ✅ | 部分 | — | — | — |

手工约定把「文档放哪 / 从哪个分支切 / PR 谁开」留给人脑,speccode 把三者固化为默认路径。

## 理念

测试驱动 · 系统化优于临时发挥 · 降低复杂度 · 证据优于断言 · 不要过度自信(不确定先询问)

## 文档地图

| 文档 | 内容 |
|---|---|
| [设计文档](./docs/DESIGN_CN.md) | 全套命令详表、双层拓扑、清单簿记、完整引擎与 lite 模式、风险、安装与更新(插件设计文档) |
| [CHANGELOG](./CHANGELOG.md) | 版本发布记录(Keep a Changelog):中文条目,每个版本段顶部有一行英文摘要(最早的几个版本除外) |
| [宿主映射](./references/host-mapping/README.md) | 六个受支持 coding agent 的安装入口、工具映射与验证状态 |
| [AGENTS.md](./AGENTS.md) | 开发文档真源(`CLAUDE.md` 为 Claude Code 薄壳):三层架构、测试约定、speccode 工作流 |
| `support/` | 开发工作流 skill(真源)与辅助脚本——`speccode-workflow` 经 `support/install-skills.sh` 安装到 `.claude/skills/`,供 Claude Code 懒加载 |
| `speccode/spec/` · `speccode/archive/` | SDD 规格主档与变更归档——体系自身的活文档 |

## ⚠ 执行 `git clean` 前必读

`.speccode/` 目录按设计不被 git 跟踪、**不会**被加入 `.gitignore` —— `git clean -fdx` 会删除你的 speccode 配置、其备份以及 SDD / brainstorm 工件;即便不带 `-x` 的 `-fd`,也仍会删掉配置、其备份与 `brainstorm/`——只有自忽略的 `sdd/` 幸免。需求的进度不会丢:清单与落地 trailer 都 tracked 在 `speccode/` 里。建议先 dry-run(`git clean -n`)或显式排除该路径。详见[设计文档 §14](./docs/DESIGN_CN.md#14--重要警告)。

## 贡献

本仓库由 speccode 自托管开发——完整流程见 [CONTRIBUTING.md](./CONTRIBUTING.md)。spec 变更走 `speccode/changes/` 工作流,贡献即走同一条 workflow(exploring → creating-feature → creating-worktree → proposing → 实现 → 评审 → syncing → archiving → finishing-worktree → finishing-feature)。欢迎用 speccode 给 speccode 提 PR。

clone 后运行 `bash support/install-skills.sh`,把本仓库的开发工作流 skill 安装到 `.claude/skills/`(让 `speccode-workflow` skill——双层原生链路、dogfood 约定、发布纪律——对本仓库的 Claude Code 会话可用)。

## License

MIT,见 [LICENSE](./LICENSE)。
