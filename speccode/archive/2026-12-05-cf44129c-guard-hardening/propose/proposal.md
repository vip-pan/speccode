---
tier: 2
---

# Proposal: guard-hardening

> 0.9.2 发版后记录在案的「守卫加固」后续项:三块凑一个变更——`finishing-feature`「PR 阶段的修正」整节逐块重建钉死、三条真实仓库用例不再读开发机的 git 配置、四个小项。Tier 2:只动测试与注释,外加 `runVerb` 的一个类型守卫;但逐块重建要搬运几十条整句钉子,隔离要动三个测试文件共用的 helper,需要计划与评审兜住。

## Why

1. **整句 `includes` 放过三类改写:行尾追加、步后另起一段、原样挪位。** `tests/cli.test.mjs` 钉「PR 阶段的修正」一节时,只有第 2 步靠「钉子逐字重建」堵住这三类(#85 的评审发现),其余各步与「界限」段只钉整句存在。实测往第 4 步行尾追加一句相反规则、在第 7 步之后另起一段、把第 3 步的句子原样挪到别处——三个变异对全量存活。
2. **三条在真实仓库里跑的用例读开发机的 git 系统级 / 全局配置。** 全局配置 `pull.twohead=octopus` 时,归档清单的提交步骤、测试分支循环、冲突标记守卫三条用例变红(283 / 286)。此前记录的键名 `merge.strategy` 是误记,git 不读它。#85 只给自己的演练用例做了隔离。另外,测试分支循环与落地系列的用例只在成功路径末尾清理临时仓库,断言一红就泄漏 `speccode-repo-*`。
3. **四个小项是已知的不精确处。** `runVerb` 收到非字符串 verb 时,Symbol、无原型对象、`toString` 会抛错的对象直接抛异常,能强转成合法名字的数组与对象还会被分派(规格写的是「对未知 verb MUST 返回 `{ok:false, error}`」);`lib/mcp.mjs` 一处注释把「引擎经 npm 发布」写成将来时;`tests/host-mapping.test.mjs` 的断言信息说「MCP section missing」,实际检查的是整份文档;#85 的演练没有「`--no-rebase` 压过已配置的 `pull.rebase=true`」的场景。

## What Changes

- `tests/cli.test.mjs`:「PR 阶段的修正」一节按块(引言、界限的三条与其余、七个步骤)由钉子重建相等——加一个 5 行的 `rebuilt()` helper,把现有钉子搬进命名数组,补齐四处片段缺口,第 6 步的围栏进钉子;`includes` 清单保留作可读的失败信息;描述机制的注释同步改写。
- `tests/helpers/tmprepo.mjs`:导出 `GIT_ENV`(`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=/dev/null`),`run` 带上它;`makeRepo()` 失败时先删掉建到一半的目录再抛错。
- `tests/cli.test.mjs` 的 `sh()` 与三处局部 `run`、两处局部 `git`,`tests/conflict-markers.test.mjs` 的五个调用点接入 `GIT_ENV`;#85 演练用例自带的隔离改为复用导出(行为不变);测试分支循环与落地系列的用例改用 `t.after` 清理。
- 新文件 `tests/git-env.test.mjs` 与 `tests/cli.test.mjs` 各一条守卫:钉住 `GIT_ENV` 的两个键,并用一份「敌意」全局文件(拒绝提交的 pre-commit 钩子)证明经 helper 起的 git 进程读不到它、不经 `GIT_ENV` 的对照进程读得到。前一条用例里还有一段逐行源码扫描(执行期审查后加入):被扫文件(`tests/helpers/` 下的文件与三个测试文件)里自己起的 git 进程必须把 `GIT_ENV` 交给进程,例外逐条登记并写明原因——两条行为守卫都不驱动测试分支循环与冲突标记守卫做一次真实合并,没有这段扫描时它们的 env 被删掉、套件照样全绿。
- `lib/verbs.mjs`:`runVerb` 加类型守卫——非字符串的 verb 一律按未知 verb 返回,文案里的名字由 `verbShown()` 给出(与 `lib/mcp.mjs` 的 `callTool` 同一口径:字符串原样、对象与数组走 JSON 并兜底、其余 `String()` 且在它抛错时同样兜底);`tests/verbs.test.mjs` 加一条用例(数字、`null`、布尔、BigInt、Symbol、各种对象与数组、`toString` 会抛错的函数、已撤销的可调用 Proxy)。
- `lib/mcp.mjs`:注释改成现状时态。`tests/host-mapping.test.mjs`:先切出「MCP 注册」一节再断言。#85 的演练加第 13 组场景(octopus + `pull.rebase=true` + 点名策略重跑 → 停在合并冲突、没有 rebase 进行中)。
- 规格 `mcp-frontend`「双前端共享 verb 表」:正文补一句、新增一个 scenario(经 delta)。
- `AGENTS.md`「测试约定」补一条(测试里的 git 进程关掉系统级与全局配置);`CHANGELOG.md` 新开 `[Unreleased]` 段,一条 Changed。

## Capabilities

- `mcp-frontend`(修改):双前端共享 verb 表——非字符串 verb 按未知 verb 处理,不分派、不抛错。

## Impact

- 代码:`lib/verbs.mjs` 的 `runVerb` 多一个类型守卫(两个前端都到不了抛错路径——CLI 的 argv 恒为字符串,MCP 有 `typeof` 守卫;这是实现与规格的一致性缺口,不是用户可见缺陷);`lib/mcp.mjs` 改注释,并把 `callTool` 末行的 `String()` 包进 try(终审后的修复波:与 `verbShown()` 一样对转不成文字的值兜底);`CONTRACT_VERSION` 不变(4)。
- 测试:全量 286 → 290(新文件 1 条、`tests/cli.test.mjs` 1 条、`tests/verbs.test.mjs` 1 条、`tests/host-mapping.test.mjs` 1 条);全局 `pull.twohead=octopus` 下同样 290 / 290。
- 测试基础设施:共享 helper 起的 git 进程从此看不到开发机的 git 系统级 / 全局配置;测试自己起 git 时要把 `GIT_ENV` 作为 `env` 传入。其余不带隔离的 git 调用点(17 行)不在本次范围,仍读开发机配置。
