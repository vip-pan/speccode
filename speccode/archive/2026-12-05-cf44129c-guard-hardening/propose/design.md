# Design: guard-hardening

## Context

- `tests/cli.test.mjs` 里钉「PR 阶段的修正」一节的是用例 `finishing-feature carries the PR-stage fix path; …`。节切片从 `## PR 阶段的修正(归档之后、合并之前)` 到 `## 收尾`;第 2 步由 15 条钉子按读序拼接后与切片 `assert.equal`(#85 的机制),其余各步与「界限」段只钉整句 `includes`,另有一些计数(七步、`merge --abort` 节内两次、三条禁令节内一次全文两次)。
- 该节的行结构:`skills/finishing-feature/SKILL.md` 第 85–118 行;七步之间没有空行;界限段的五段之间空行不均匀(第 99–100 两行相邻);第 6 步含一个缩进的围栏代码块。现有钉子拼不成整行的缺口共四处(第 100 行的「——」、第 111 行的「trailer——」、第 113 行的「——」、第 118 行的全角冒号)。
- 在真实仓库里跑的三条用例(归档清单的提交步骤 `tests/cli.test.mjs:820`、测试分支循环 `:2230`、冲突标记守卫 `tests/conflict-markers.test.mjs:144`)起 git 时不带 `env`;#85 的演练用例自带 `GIT_CONFIG_NOSYSTEM=1` / `GIT_CONFIG_GLOBAL=/dev/null`。让两头合并被拒的配置键只有 `pull.twohead`(`merge.strategy` 不是 git 读的键):`git merge` 用它选单头合并的默认策略,octopus 脚本对单个头直接 `exit 2`。
- `runVerb` 的未知 verb 分支在 `try` 之外:`Object.hasOwn(VERBS, verb)` 与模板字符串都会对 Symbol、无原型对象、`toString` 会抛错的对象抛异常;`['contract-version']` 这类值被 `hasOwn` 强转后命中真实 handler。MCP 侧的 `callTool` 已有 `typeof name === 'string'` 守卫与 `shown` 文案逻辑(#80)。
- `tests/host-mapping.test.mjs` 的 `each host doc has an MCP registration section…` 用 `md.includes(tok)` 检查整份文档:`cwd`、`mcpServers` 两个 token 在 MCP 节之外也出现,所以删掉 MCP 节里的那几句不会红。
- #85 的演练有 12 组场景;配置了 `pull.rebase` 的只有第 12 组,它不调用点名策略的重跑命令。

## Goals

- 「PR 阶段的修正」一节的任何一句被增、删、改写、挪位,全量都变红。
- 开发机的 git 系统级 / 全局配置不再影响这三条真实仓库用例;断言失败时不再泄漏临时仓库。
- `runVerb` 对任何输入都是全函数,与规格的「未知 verb MUST 返回 `{ok:false, error}`」一致。
- 四个小项改准。

## Non-Goals

- 不改任何 skill 正文、规格语义(只补 scenario)与 AGENTS.md 里关于 `runVerb` 的说法。
- 其余不带隔离的 git 调用点(17 行:被扫文件里登记为例外的 5 行遗留,与其余 5 个测试文件里的 12 行)不逐一处理。
- 「整节一次重建」的总闸不做;不给 C.4 的变异另写守卫(现有第 1 组场景已经抓住它)。
- `verbShown()` 与 `callTool` 的 `shown` 逻辑各留一份(把两份合成一份要改 `callTool` 的代码,超出本次范围;终审后的修复波只把 `callTool` 末行的 `String()` 包进 try——与 `verbShown()` 一样对 `typeof === 'function'` 而转不成文字的值兜底,是修复波带进来的一行代码改动)。

## Decisions

1. **逐块重建(方案一),不做整节一次相等(方案二)。** 一节拆成 13 块(引言一块、界限五块、七个步骤;`rebuilt()` 调用 12 次,第 2 步沿用原有的整步相等),每块 `assert.equal(切片, 钉子拼接 + 尾部)`。否决方案二的理由:失败时要打印两段长文本才能定位,连空行数也被钉死;逐块的失败信息直接指明是哪一块。代价是 `tests/cli.test.mjs` 净增 52 行。终审后的修复波补上标题与节尾的间隙:引言块延到 `### 界限` 标题(尾部带标题与空行),界限的收尾禁令块延到 `### 步骤` 标题,另断言节首恰为节标题接引言;节的终点锚到下一节(`## 收尾(PR MERGED 后)`)的完整标题行——标题下插入一段、标题行尾追加一句、第 7 步之后另起一个以「收尾」开头的小节,都变红。
2. **钉子只搬不抄,`includes` 清单保留。** 现有钉子按块搬进命名数组,清单里改为展开;`includes` 先给出可读的失败信息,重建相等再兜住三类改写。四处片段缺口与第 6 步的围栏必须进钉子,否则重建永远不等。
3. **隔离放在共享 helper。** `tests/helpers/tmprepo.mjs` 导出 `GIT_ENV`,`run` 带上它;`sh()` 与三个测试文件里的局部封装接入;#85 演练自带的两个常量改为复用导出(同样的键、同样的展开,行为不变)。
4. **两条回归守卫。** 新文件 `tests/git-env.test.mjs` 钉 `GIT_ENV` 的两个键,并用一份「敌意」全局文件(`init.defaultBranch = gitenv-probe` + 拒绝提交的 pre-commit 钩子)做对照:不经 `GIT_ENV` 的子进程读得到,经 `GIT_ENV` 的读不到,`makeRepo()` + `commitFile()` 成功。`tests/cli.test.mjs` 另一条钉 `sh()`。新文件的那条用例里还有一段**源码扫描**:被扫文件(`tests/helpers/` 下的每个 `.mjs`、`tests/cli.test.mjs`、`tests/conflict-markers.test.mjs`、`tests/git-env.test.mjs`)里每一行自己起的 git 进程都必须把 `GIT_ENV` 交给进程(`env: GIT_ENV` 或展开进 env 对象;同一行注释里提到不算),例外逐条白名单(两条守卫的三处对照,以及设计划在范围外的五处遗留),每条白名单必须仍恰好匹配一行、所在行一旦带上 `GIT_ENV` 就要删掉条目。理由:测试分支循环与冲突标记守卫经局部封装起 git,没有任何敌意配置驱动它们做一次真实合并——没有这段扫描时,把它们的 env 删掉、套件照样全绿,只有配了 `pull.twohead=octopus` 的机器才重新变红(执行期 Task 2 的审查发现;原先「`sh()` 是两条演练用例得到隔离的唯一通道」的说法不成立,已更正)。扫描的前提(每个调用写在一行内、一行只起一个进程、白名单条目不冗余、扫描代码不命中自己)由断言钉住,前提不成立时变红而不是静默放过。已知边界有四条。(1) 进程环境里已经预设了那两个开关时(比如外层 shell 设了 `GIT_CONFIG_GLOBAL=/dev/null`),「只缺两个键」的回退分不出来。(2) 识别面:扫描认得 `spawnSync` / `execFileSync` / `execFile` / `spawn` 起的带引号(可带路径)的 `git`,`execSync` / `exec` 的命令行里出现 `git` 这个词,以及 `sh` / `bash` 等带 `-c` 类参数的形态(单引号、双引号、模板字符串都算);`GIT_ENV` 得是那次调用的 `env` 选项(注释或字符串里出现不算)。认不得、且有意不追:命令放在变量里、import 改名、`-c` 之前带别的选项、不带 `-c` 地起一个脚本、名字与括号之间换行、同一行里别的调用的 `env` 替它作保、展开 `GIT_ENV` 之后再盖掉两个开关、`tests/helpers/` 子目录里或非 `.mjs` 的 helper——这些写法本仓没有。(3) 经环境变量带进来的配置(`GIT_CONFIG_COUNT` / `GIT_CONFIG_KEY_n`、`GIT_CONFIG_PARAMETERS`)不受两个开关影响:开发机 shell 以这种形态配了 `pull.twohead=octopus` 时,本分支全量 286 / 290——红的是三条事故用例加 #85 演练的第 8 组;基线 `be6e365` 在同一形态下是 282 / 286,红的也是这 4 条。不是本次变更引入的,提案说的是系统级 / 全局配置文件;把 `GIT_CONFIG_COUNT: '0'` 加进 `GIT_ENV` 可以收掉前一个通道(终审者在副本里试过),留给后续子变更。(4) `GIT_ENV` 是模块加载时的快照:测试运行时改 `process.env` 再走 helper,改动到不了 git(这是两条守卫成立的前提)。
5. **清理用 `t.after`,建到一半的仓库也清。** `landingRepo(t)` / `testingRepo(t)` 在 `makeRepo()` 之后登记清理;`makeRepo()` 失败时先删掉目录再抛错(守卫自己的红路径会留一个半成品仓库)。
6. **`runVerb` 加类型守卫,而不是收窄规格措辞。** 规格用 MUST 表达「未知 verb 返回 `{ok:false, error}`」,非字符串按字面就是未知 verb;为了一个两个前端都到不了的实现细节去削弱 MUST 不值得。文案逻辑照 `callTool`。`verbShown()` 与 `callTool` 对 `typeof === 'function'` 的值(自身 `toString` 抛错的函数、已撤销的可调用 Proxy)同样返回固定文案——末行 `String()` 也在 try 之内,「任何输入」字面成立。
7. **场景 13 的定位是直接证据,不是新增击杀力。** 「重跑命令去掉 `--no-rebase`」已被第 1 组场景抓住(分支已分叉、未配置 `pull.rebase` 时 `git pull` 直接退出 128);第 13 组证明的是「`--no-rebase` 压过已配置的 `pull.rebase=true`」这条语义本身;带对照组:同一配置下不带 `--no-rebase` 的 pull 停在 rebase 里(看 `rebase-merge` 目录——停住的 rebase 里 `status --porcelain` 是空的),证明配置生效、是这条 flag 把重跑挡在 rebase 之外。

## Risks

- **重建相等把空行与围栏缩进也钉死。** 以后改该节任何一处(哪怕只调空行)都要同步钉子——这是刻意的前提:该节是本仓最敏感的一段正文,#85 的评审在它身上找到过 54 个变异里的 38 个存活。
- **其余调用点仍读开发机配置。** 全局 `commit.gpgsign=true` 之类仍会让别的用例变红;记为后续观察项。执行期实测(git 2.50.1)已有两处会被打红:`tests/cli.test.mjs` 文件头附近的 `git worktree add`(敌意全局 `core.hooksPath` 配一个失败的 post-checkout 钩子时退出 1)与 `tests/conflict-markers.test.mjs` 里两处 `git add`(敌意全局 `core.excludesFile` 命中该文件时退出 1)——按范围纪律本次不动,排在后续清单最前面。另:经 `runCli` / `runCliStdin` 起的引擎进程没有隔离(三条事故用例只调 `default-branch`,影响不到);`tests/cli.test.mjs` 里 36 处直接 `makeRepo()` 只有 5 处登记了 `t.after`(归档清单用例的 `withChecklist` 是修复波补的),其余靠用例末尾的手工清理,断言失败即泄漏。
- **场景 13 在别的 git 版本上的稳定性**没有实测(本机 git 2.50.1);CI 的 Linux runner 会在 PR 上跑一遍。
- **隔离守卫的已知边界**(见决策 4)。

## Open Questions

无。
