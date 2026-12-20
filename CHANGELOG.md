## [0.9.7] - 2026-12-21

> EN: Teams can use an existing shared test branch with their current CI, while projects without one can run local checks or start temporary integration tests on demand.

### Added

- 可通过 `/speccode:init` 将可选配置 `test_branch` 设为已有远端分支（如 `staging`），复用团队测试环境和 CI。共享提测以最新远端提交为基准，先合入 feature，再合入所选子变更。仅在确认后普通推送已验证的提交，遇到并发快进最多重新合入、复验并确认一次。禁止强推、重建或删除共享分支。
- Codex 保留宿主分支前缀和编号，将本地测试检出与远端目标分开管理，防止多个会话重复创建测试检出，并在清理时保护未推送的共享测试提交。

### Changed

- 未配置 `test_branch` 时，子变更归档后直接引导 `finishing-worktree` 执行本地验证。需要联合测试时主动运行 `testing` 即可使用临时检出。已配置共享目标时优先引导提测。
- `finishing-feature` 在首次交付前提示核对验收范围与最终提交，按风险建议回归，不增加阻塞条件。中英文文档补充三种测试路径和清理注意事项。

## [0.9.6] - 2026-12-15

> EN: multi-repo collaboration now shares one 8-hex feature id across repositories: `new-branch-id` and Codex `create-feature` accept an explicit id, checklists and workflow docs carry cross-repo links and a `Feature-ID:` PR line, `status --repos --id` aggregates read-only views, proposals assign contract ownership, and hooks derive an optional `feature_id`. No contract bump (still 4), no BREAKING change.

### Added

- 多仓库共享 feature-id 协作支持:引擎 `new-branch-id`(CLI `--id <8位小写十六进制>` 与 MCP 可选 `id` 参数,契约版本仍为 4)与 Codex 适配器 `create-feature <type> <slug> [id]` 支持显式复用已有 8 位十六进制编号,按本仓本地与远端跟踪引用校验格式与唯一性,非法或冲突直接失败且不回退随机;`/speccode:creating-feature` 支持传入或询问复用 `--id` 并输出兄弟仓接力命令;清单模板新增可选「关联仓库」与 `<repo>:<sub-slug>` 跨仓依赖 / 跨仓变更记录约定;`/speccode:creating-worktree` 遇跨仓依赖时提示用户确认对方就绪(不访问外部目录);`/speccode:finishing-feature` 建 PR 在正文写入 `Feature-ID: <id>` 并在多仓场景提醒先对齐 PR 与按序合并。
- 支持按共享标识只读汇总显式仓库、明确提案契约归属并为 hook 提供可选 feature_id。

## [0.9.5] - 2026-12-12

> EN: Codex-owned branches now carry an adapter-generated 8-hex id between the native prefix and the title slug; children reuse the parent id, the test checkout gets its own id at creation, same-shape branches are refused and id collisions retry within bounds. Ownership still settles on worktree markers, so in-flight id-less branches keep working and nothing breaks.

- Changed: Codex 分支命名加入适配器自生成的 8 位小写十六进制标识——feature 为 `<prefix><id>-<slug>-<type>`,子变更复用父标识为 `<prefix><id>-<slug>-dev`,测试检出为 `<prefix><创建时生成的id>-speccode-test`(trunk 基单例,重建不改名);标识由 `node:crypto` 随机生成,与既有分支重名时有界重试(至多 5 次尝试);创建前按「前缀 + 标题 + '-' + 类型」及测试尾段对本地与远端跟踪分支做同形检查,命中即拒绝,防失败重跑借新标识静默造出平行 feature。归属仍由工作树 marker 与父清单分支列决定,旧的无标识在飞分支继续识别与收尾,无 BREAKING。

## [0.9.4] - 2026-12-10

> EN: Codex gains a source-staged plugin with its own worktree lifecycle, using the host’s configured root and branch prefix without taking over native Codex worktrees. This release also hardens Git merge strategy selection and test isolation. The npm package remains the shared engine; contract version 4 and the other hosts’ branch naming and worktree ownership rules are unchanged.

- Added: Codex 专用工作树流程（[#92](https://github.com/vip-pan/speccode/pull/92)）。从本版源码生成并安装本地市场包，见 [Codex 安装指引](./references/host-mapping/codex.md#安装)。创建时读取 Codex 宿主配置的工作树根和分支前缀，不再走 speccode 的编号分支规则；收尾按 Git 工作树归属验证，不接管 Codex 原生或用户手建的检出。Claude Code 等其他宿主不启用这套适配，保留原有分支命名与工作树归属规则；npm 包仍分发通用引擎，不包含 Codex 本地市场生成器。

- Changed: 守卫加固——`tests/cli.test.mjs` 里 `finishing-feature`「PR 阶段的修正」一节原来只有第 2 步由钉子逐字重建,其余各步与「界限」段只钉整句存在:实测往第 4 步行尾追加一句相反规则、在第 7 步之后另起一段、把第 3 步的句子原样挪到别处,三个变异对全量存活。现在整节按块(引言、界限的五块、七个步骤)由钉子重建相等——三条标题行并入各自结尾的块,节首钉住节标题紧接引言,节尾锚到下一节的完整标题;钉子只搬不抄,补齐四处片段缺口并新增三条钉子(第 6 步的两行围栏、界限的收尾禁令);同样的三个变异,连同标题行前后插入的改写,都被杀死。归档清单的提交步骤、测试分支循环、冲突标记守卫这三条在真实仓库里跑的用例不再读开发机的 git 配置:`tests/helpers/tmprepo.mjs` 导出 `GIT_ENV`(关掉系统级与全局配置),`makeRepo()` / `commitFile()`、`tests/cli.test.mjs` 的 `sh()` 与这三条用例自己起的 git 进程都带上它(落地系列里一处预期被 git 拒绝的遗留调用除外)——此前全局配置 `pull.twohead=octopus` 时这三条会变红。新增 `tests/git-env.test.mjs` 钉住 `GIT_ENV` 的两个键,并用敌意全局文件证明 helper 起的 git 进程读不到它;同一用例里的源码扫描守住 `tests/helpers/` 顶层的 `.mjs` 文件、`tests/cli.test.mjs`、`tests/conflict-markers.test.mjs`、`tests/git-env.test.mjs`——其中自己起的 git 进程必须把 `GIT_ENV` 交给进程,例外逐条登记并写明原因;`tests/cli.test.mjs` 另有一条守卫钉 `sh()`。其余测试文件里仍有十余处自己起的 git 进程尚未接入,仍读开发机配置;`makeRepo()` 失败时不再留下建到一半的目录,测试分支循环与落地系列的用例改用 `t.after` 清理(断言失败时不再泄漏临时仓库)。`runVerb` 对非字符串的 verb 一律按未知 verb 返回 `{ok:false, error}`(文案与 MCP 侧 `callTool` 同一口径,两者对无法转成文字的值都用固定措辞兜底),不再抛错,也不再把能强转成合法名字的数组或对象分派出去;规格 `mcp-frontend`「双前端共享 verb 表」补一个 scenario。另有三处小修正:`lib/mcp.mjs` 一处写成将来时的注释改为现状;`tests/host-mapping.test.mjs` 的断言改为真的只看「MCP 注册」一节(信息如实);#85 的 octopus 演练补第 13 组场景(`--no-rebase` 压过已配置的 `pull.rebase=true`)。
- Changed: octopus 后续——`finishing-feature`「PR 阶段的修正」第 2 步的同步 `pull` 发起前先探测 `git config --get pull.twohead`,配置为 `octopus` 时第一次 `pull` 就以点名策略的形式(`-c pull.twohead=recursive`)发起,删除「先裸 `pull` 被拒、再点名重跑一次」的路径:实测被拒的 octopus 合并在 `submodule.recurse=true` 时会静默还原子模块工作区的未提交改动(`git-merge-octopus` 内部递归进子模块 reset,不留 stash、无提示;未设置该配置时留下脏条目 ` M sub`),重跑救不回;`/speccode:testing` 的两处合并发起前同样先探测,octopus 配置下第一次合并就以 `merge -s ort` 点名策略发起,不再先裸合并被拒再重跑。规格 `git-workflow-lifecycle` 与 `test-branch-loop` 同步。

## [0.9.3] - 2026-12-05

> EN: npm publishing now authenticates by trusted publishing (OIDC) — the publish job grants `id-token: write` and runs `npm publish --provenance` without any token secret, so the long-lived `NPM_TOKEN` is no longer part of the release path (the package's Trusted Publisher on npmjs.com must name `npm-publish.yml`; a missing or mismatched one fails the publish job only); a guard keeps the workflow token-free. The release discipline is guarded as well: three CHANGELOG guards check the link references of every version section, that the newest released section is the manifests' version, and that no released section changed after its tag; the release chore's checklist is pinned (heading date = the day of finalization; tag, GitHub Release and the npm verification are post-merge steps), and CI runs `actions/checkout` and `actions/setup-node` on their Node 24 majors with `fetch-tags: true`. No contract bump (still 4), no BREAKING change.

- Changed: npm 发布改用 trusted publishing(OIDC)——`.github/workflows/npm-publish.yml` 在顶层声明 `permissions`(`id-token: write`、`contents: read`),发布步改为 `npm publish --provenance --access public`,不再带 `NODE_AUTH_TOKEN`。依据:npm 官方文档写明,带 Bypass 2FA 的 granular access token 直接发布新版本的能力将在 2027 年 1 月被移除。合并前提:先在 npmjs.com 上为该包配置 Trusted Publisher(GitHub 用户或组织 `vip-pan`、仓库 `speccode`、工作流文件名 `npm-publish.yml`,并允许直接 `npm publish`),配置后 48 小时内完成一次成功发布;Trusted Publisher 未配置或与本工作流不匹配时只有发布步失败,tag 与 GitHub Release 不受影响(修正配置后 `gh run rerun <id> --failed`)。`tests/zcode-adapter.test.mjs` 新增守卫,钉住发布工作流声明了 `id-token: write` 且不含令牌;`AGENTS.md`、README 双语、DESIGN 双语里把 `NPM_TOKEN` 写成现行事实的句子同步。规格 `plugin-packaging`「版本发布纪律」同步。
- Changed: 发版纪律与 CI——`tests/docs-alignment.test.mjs` 新增三条 CHANGELOG 守卫。其一,链接引用:每个版本标题(格式 `## [<版本>] - <YYYY-MM-DD>`)恰有一条指向上一个版本的比较链接引用,首发版本链接它的发布提交、其上一个版本以该提交为基线,`[Unreleased]` 的引用以最新发布版本为基线,除 `[Unreleased]` 外不允许有版本引用而无标题(名字不是版本号的引用式链接定义不参与)。其二,第一个不是 `[Unreleased]` 的版本段恰为三处 manifest 所载的版本——补上「三处 manifest 同时落后」「CHANGELOG 先于 manifest 定稿」两个此前存活的缺口。其三,已发布版本段的正文与它的 tag 快照(`git show v<版本>:CHANGELOG.md`)逐字节相同(首尾空白除外),标题日期与文末的链接引用不参与;0.2.3 / 0.2.4 / 0.2.5 三段在 tag 之后补过英文摘要行,只比条目;检出早于某次发版时(该版本的 tag 已存在而检出里还没有那个版本段)不算丢失,合入 trunk 之后自然消失;缺 tag 时变红而不跳过(最新发布版本在 tag 推送之前、以及首发版本除外),消息里给出 CI 与本地副本两种补救。这些地方此前靠发版时人工核对(0.9.1 与 0.9.2 的发版清单都记下过存活的探针)。`support/speccode-workflow`「发版 chore 的任务清单」改为「第 1 步在变更内可勾选;第 2–4 步只能合并后执行,记为不设勾选的合并后动作」,并新增约定:版本段标题日期取定稿当天,合并或打 tag 若跨到次日不回改;守卫钉住这两点。README 双语对 CHANGELOG 的描述不再写「全中文」,改为「中文条目,每个版本段顶部有一行英文摘要(最早的几个版本除外)」。两个工作流的 `actions/checkout` 与 `actions/setup-node` 升到运行在 Node 24 上的主版本(不再触发「Node.js 20 is deprecated」告警;`actions/setup-node` v6 起不再向 `.npmrc` 写 `always-auth`),`actions/checkout` 加 `fetch-tags: true`——已发布段守卫在 CI 里需要 tag;其余输入不变。规格 `plugin-packaging`「版本发布纪律」与「持续集成测试」同步。

## [0.9.2] - 2026-12-04

> EN: the refused sync pull gets a next step — when `git pull --no-rebase --no-autostash origin <default-branch>` exits non-zero with no `MERGE_HEAD` (a user with `pull.twohead=octopus` hits this whenever trunk and the feature branch touched the same file), the PR-stage fix path of `finishing-feature` no longer reads it as synced: it probes `pull.twohead`, reruns once with the named strategy (`git -c pull.twohead=recursive pull …`, the user's config untouched) under octopus, and otherwise reports the pull's output and `git status --porcelain` and stops; the main spec carries the same clause and scenario; no contract bump (still 4), no BREAKING change.

- Fixed: `finishing-feature`「PR 阶段的修正」第 2 步补上「同步用的 `pull` 以非零退出、而 `MERGE_HEAD` 不在」时的下一步——此前只交代了「`MERGE_HEAD` 还在」一种未完成状态,其余都读作 pull 完成;用户配置了 `pull.twohead=octopus` 时,trunk 与 feature 分支改到同一个文件(改的是不同行、本可干净合并时也一样)会让 `git pull --no-rebase --no-autostash` 直接退出(退出 2,输出 `Merge with strategy octopus failed`),照旧文会被读成「已同步、没有冲突」。现在:非零退出且 `MERGE_HEAD` 不在 = 这次 pull 没有正常结束,MUST NOT 当作已同步继续(检出未必原样,以 `status --porcelain` 为准);`git config --get pull.twohead` 是 `octopus` → 用 `git -c pull.twohead=recursive pull --no-rebase --no-autostash origin <default-branch>` 重跑(不改用户配置);配置不是 `octopus`、或重跑后仍失败(远端连不上、工作区有与 trunk 重叠的未提交改动时也是这样退出)→ 报告最后一次 pull 的输出与 `status --porcelain` 并停下。主规格「finishing-feature 单 PR 流程」同步加一句与一个 scenario;新增真实仓库演练用例(命令从正文取;十二组场景,含检出过程中过滤器失败、autostash 与 `pull.rebase`;第 2 步(到第 3 步之前)整块由钉子逐字重建)。

## [0.9.1] - 2026-12-04

> EN: hardening after the git-native flow — `finishing-feature` gains a PR-stage fix path between the archive and the merge, and its archive step no longer gets stuck (the commit is checked by three commands and completed with a new commit; a resume rechecks first); a Markdown conflict-marker guard keeps merge markers out of the tracked docs; `runVerb` and MCP `callTool` treat names inherited from `Object.prototype` as unknown instead of handlers; `run-hook` no longer reports a hook that exits before reading stdin as failed; release discipline gains a release chore checklist and a contract-upgrade guard for every CHANGELOG state; the facade docs state that the npm package is published; no contract bump (still 4), no BREAKING change.

- Fixed: `finishing-feature`「归档清单」的提交步骤照字面执行会卡住,其中一条分支还会提交出错误结果——`git mv`(目标目录已存在时是 `git rm -r -q`)已经把旧路径移出索引,紧接着的 `git add speccode/features/<父 slug> …` 必然 fatal(`pathspec … did not match any files`);目标目录已存在时 `cp -R` 拷进去的清单文件只靠这一步暂存,它失败之后带路径的 `git commit` 照样成功,提交里旧位置删了、新位置没有清单。现在 `git add` 只带新路径,提交保持带新旧两个路径(少了旧路径 = 半改名,少了新路径 = 清单不进提交),提交后核对三条命令(`feature.md` 在提交里的新位置、旧位置不在提交里、两个路径下没有落下的改动),任一条不符就补全并重跑提交命令——补救一律是新提交,不 `commit --amend`(提交命令失败时 HEAD 还是上一个提交);补救里的命令按动词指代,不按序号。「推导进度」表里归档目录存在的各行在继续之前先重跑这三条核对(日期取归档目录名里的):PR 已合并而核对不符 → 只报告,由用户决定;PR 未合并 → 第一或第二条不符才补救,只有第三条不符(多半是归档之后出现的无关文件;目标目录里原有同名清单时的缺文件残局也是这个样子,核对上分不开)→ 列出路径报告用户、不 `git add`;补救落下的新提交在 PR 开着时先呈给用户过目再推送;清单目录与归档目录同时存在(停在目标已存在分支的中途)按未归档处理;「PR 阶段的修正」第 1 步做同一组核对。守卫把归档步骤的代码块逐行钉死(恰为那五条命令)、八行进度表的顺序,并在真实临时仓库里演练两条分支与主要的不完成状态(缺文件、半改名、提交被钩子拒绝、合并进行中、两目录并存、归档完成后出现的无关文件、日期绑定、归档嵌套)。
- Fixed: `runVerb` 与 MCP `callTool` 只认分派表自身的键——此前 `VERBS[verb]` / `TOOL_META[name]` 是裸下标查表,`toString` / `constructor` / `__proto__` 这类 `Object.prototype` 上的名字会命中继承成员:`speccode toString` 以退出码 0 打印 `"[object Undefined]"`,`speccode constructor` 把参数对象当结果打印,`tools/call` 对 `toString` / `constructor` 返回 `isError:false` 的伪结果;现在这些名字按未知 verb(`{ok:false, error:"unknown verb: <名字>"}`,CLI 退出码 1)与未知 tool(`-32602 unknown tool: <名字>`)处理。非字符串的 `name` 一律回 `-32602`:会抛错的对象(如带不可调用 `toString` 的对象、循环引用)此前落到 `-32603 internal error`;对象 / 数组的文案改为 JSON 形式(如 `[object Object]` → `{}`),数字 / 布尔 / `null` / `undefined` 的文案不变。合法 verb / tool 的行为、错误文案与契约版本不变。
- Fixed: `run-hook` 对不读 stdin 的 hook 不再误报失败——此前载荷经管道写入 hook 进程的 stdin,hook 在写入完成之前退出时写入得到 `spawnSync sh EPIPE`,被折叠成 `hook.ok=false`(GitHub Actions 的 Linux runner 上偶发:main 的 tests 工作流因 `tests/cli.test.mjs` 的 run-hook 用例红过一次);现在载荷放在一个私有目录(0700)里的 0600 文件中作为 hook 的 stdin,hook 结束后删除目录,删除失败也不改写 hook 的判定;目录建不出来或载荷写不进去时退回原来的管道写法,结果带一条 `warning`(`payload not staged (<原因>); piped to the hook`),`ok` 仍由 hook 的退出状态决定。可见变化:hook 看到的 stdin 通常是普通文件而不是流(此前是套接字,行为同管道;退回管道写法时仍是流)——`[ -S /dev/stdin ]` 从真变假,Linux 上 `[ -s /dev/stdin ]` 从假变真;`sh -c <命令>`、工作目录、超时与 warn-only 语义不变。

- Changed: `finishing-feature` 新增「PR 阶段的修正(归档之后、合并之前)」——清单归档后、PR 合并前,CI 变红 / 评审要求修改 / 与 trunk 冲突时,由用户发起的小修正直接追加提交到 feature 分支(不带 `Speccode-Sub` trailer、不改写已推送的历史、同步 trunk 用合并(显式 `--no-autostash`);出现冲突时合并不带路径限定地结束,记录写在合并之后的提交里;合并的索引里进了无关文件先 `restore --staged` 移出,放弃未推送的修正用 `reset --keep`),改动了已交付内容才与修正同一次提交写进归档清单的「变更记录」(只同步 trunk 不写);动引擎代码、命令正文或用户可见行为才强制 code review(删除、跳过或放宽测试视同改行为);超出界限(新增行为、扩大范围)停下问用户,由用户选择先合并再另开 feature,或手工撤销归档后走新的子变更。推导进度的引言相应加一句,清单模板的约定行追加指向新节的半句、「变更记录」行补一句新条目类型;`git-workflow-lifecycle` 与 `feature-checklist` 规格同步。
- Changed: 发布纪律的三条后续——`support/speccode-workflow` 的「发布纪律」新增发版 chore 的任务清单(版本与 CHANGELOG 定稿同提交、`v<version>` tag、GitHub Release、核实 npm 上线),门面守卫钉住这份清单;门面守卫里契约升级句的判定抽成纯函数并自测,补两个分支——最新发布段自己没有 bump 时要求设计文档写「未升」并核对 CHANGELOG 在册的最后一个 bump 的终点等于引擎契约版本、`[Unreleased]` 的首个 bump 必须接上一发布段的终点;`hook-event-integration` 规格「hook shell 执行语义」补正向场景「不读 stdin 且退出 0 的 hook 按成功处理」。
- Changed: 发版后的文档与元数据收尾——npm 包已发布,门面文档与宿主映射文档里「npm 包待首次发布」的说法(10 个文件 18 行)改为现状,host-mapping 里 npx / npm 形态的标记改为「待验证」;`package.json` 的 `repository` 改为对象形式(`npm publish` 不再为此告警);`[0.1.0]` 的链接引用改指现仓;`tests/docs-alignment.test.mjs` 新增两条守卫(门面文档与 host-mapping 不得再出现「待首次发布」类措辞;README 双语对比表含 lite 与 MCP 能力行);`tests/cli.test.mjs` 对 git 报错文案的断言放宽(`is already checked out at` / `is already used by worktree at` 都接受,对应新旧两版 git);`tests/zcode-adapter.test.mjs` 钉住 `repository` 的对象形式;`pr-tool-integration` 规格「pr_tool 安装校验」的文字对齐 init 现行行为(未安装时询问是否降级,最终值经用户确认后才落盘),行为不变。

- Added: `tests/conflict-markers.test.mjs`——受跟踪的 Markdown(`git ls-files '*.md'`)不得带行首的合并冲突标记(`<<<<<<<` / `>>>>>>>`,恰好七个字符;单独一行的 `=======` 是合法的标题下划线,不拦)。各 feature 都往 `[Unreleased]` 顶部插条目,后合的分支必然在这里冲突、要手工解决;漏掉标记时门面守卫只看版本标题与特定句子,带标记的 CHANGELOG 全量测试照样全绿,会一路合进主干。守卫要求测试在文件已暂存的 git 检出里运行:不在任何仓库里、不是仓库顶层或索引为空都直接红,不跳过。

## [0.9.0] - 2026-12-03

> EN: the git-native flow — every requirement is a numbered feature branch (`<type>/<id>-<title>`) checked out in its own worktree that holds only a tracked checklist; sub-changes are cut from it as `worktree/<id>-<title>` branches and land by squash with a `Speccode-Sub` trailer, and one PR per feature goes to trunk; the engine is stateless and settles at 11 verbs / 10 MCP tools (contract 4) — state, memory, reconcile and the knowledge set are retired; README and DESIGN rewritten for the stateless engine; BREAKING across the board.

- Removed: **BREAKING** 三个便利 verb 与同名 MCP tool——`resolve-speccode-dir` / `resolve-worktree-dir` / `detect-remote` 删除(verb 14 → 11,tool 13 → 10,`CONTRACT_VERSION` 3 → 4):它们的逻辑是一条 git 命令或一次字段读取,回到命令正文——`speccodeDir` = `<主仓根>/.speccode`,`<worktree_dir>` 直接读 config 的 `worktree_dir`(缺省 `.speccode/worktrees`;空串或纯空白不再折叠成缺省,而是报错并提示修正),pr_tool 由 `git remote get-url origin` 与 `command -v` 判定;随之删除失去调用方的 `resolveWorktreeDir` / `worktreeDirIgnoreState` / `isPathInside` / `DEFAULT_WORKTREE_DIR` / `detectPrToolFromUrl` / `isInstalled`。升级路径:硬编码了这三个 tool 名的 MCP 配置改为读 config 或直接用 git;lite 锚点段换一行、改一行(`resolve-worktree-dir` 降级行删除;补上一直缺失的 `backup-config` → `cp` 降级行,时间戳与引擎同格式;`write-config` 的手写例外从「仅 init」扩到 reset),仍为 9 行。
- Changed: 门面文档四份按无 state 引擎重写——README EN/CN(15 段;Install 段新增「能力 × 完整引擎 / lite」速览表并深链设计文档 §11;Quickstart、工作流、命令速览、拓扑图、对比表、transcript 全部按现行流程)与 DESIGN EN/CN(§1–§14 节号不变;§8「memory」原位替换为「清单即簿记」;§11 新增「完整引擎与 lite 模式」按命令详表与升级要点;风险表 R2 / R9 / R12 标注退役、新增 R14 / R15;§7 更正为「未知事件名不运行,返回 `ok: true` 并带 `warning`」——旧文误写为拒绝);demo GIF 按新流程重录——tape 除开头 source 会话脚本的一行外只键入真命令,输出来自会话脚本 `docs/assets/demo.sh`(斜杠命名的 shell 函数),录制期间不再键入任何输出文本或辅助命令。
- Changed: 四个编排命令的 lite 拒绝语按命令如实,只列引擎能力(creating-feature / creating-worktree / finishing-worktree「分支编号」,finishing-feature「分支编号 / PR」;「清理」不再列为依赖——它只按 `worktree_dir` 的路径规则进行,是纯 git);十个载荷里带 `<W>` 的命令(八个文档流命令与 requesting-code-review / receiving-code-review——后两者的 `<F>` 同样一直没有定义)在绑定分支处定义 `<W>` = 当前分支;init 的下一步提示改指 `/speccode:creating-feature`;reset 的在飞检查拒绝语同时指明 finishing-feature;init 与 creating-feature 在 `worktree_dir` 位于仓库内且未被忽略时建议加入 `.gitignore`(判定法:`git -C <主仓根> check-ignore -q '<worktree_dir>/'`);init 在 lite 下跳过 squash 探测,reset 在 lite 下手改 config——此前这两条路径在正文里都没有写。CONTRIBUTING、开发流程 skill、host-mapping 的升级提示同步。
- Added: `tests/docs-alignment.test.mjs`——门面文档守卫(README / DESIGN 两版逐段对齐、命令表恰为 23 个命令、不含退役词汇与版本号 / 测试数量字面量、Install 段的 lite 速览表与深链、demo 三件套与 transcript 一致、四份文档的每条链接可解析、hooks 表的事件与触发命令对到引擎枚举与各 skill 的 `run-hook` 调用点、基础工作流的命令序列中英一致);`tests/lite-engine-docs.test.mjs`——引擎终集与 prose 替代的钉子。

- Removed: **BREAKING** state、reconcile 与 memory——`.speccode/state/` 与 `.speccode/memory/` 不再被任何命令读写;删除 verb 与同名 MCP tool `reconcile` / `write-state` / `delete-state` / `lint-state` / `feature-progress` / `read-memory` / `write-memory` / `list-memory` / `purge-memory` / `rename-memory`(verb 24 → 14,tool 23 → 13),`lib/state.mjs` / `lib/reconcile.mjs` / `lib/memory.mjs` 删除。升级路径:进度读清单「子变更状态表」与 `git log --grep='^Speccode-Sub: <分支>$'`,在飞 worktree 看 `git worktree list` 或 `/speccode:status`;遗留的两个目录由 `/speccode:reset` 的整体清理或手工删除。
- Changed: **BREAKING** 契约版本 2 → 3(`CONTRACT_VERSION`)——verb 与 tool 集缩小属 prose 可见的不兼容变更。
- Changed: **BREAKING** 命令不再有记忆步骤——12 个 skill 的记忆步骤(入口读 / 出口写 / 长会话主动记忆,以及 `creating-worktree` 的承接、`finishing-worktree` 的清理、`finishing-feature` 的父记忆清理、`status` 的滞留记忆行)删除,lite 锚点段去掉记忆降级行并新增 `resolve-worktree-dir` 的降级(锚点仍逐字一致,9 行)。升级路径:决策、进度与探索结论写进清单文档(概要段、子变更状态表、变更记录),不再有分支记忆。
- Changed: **BREAKING** 编排命令不再依赖 state——`creating-feature` 不登记父实体;`creating-worktree` 的旧式父 feature = 主仓检出的带清单非编号分支,清单行是唯一簿记;`finishing-worktree` 的目标分支由分支名或清单分支列派生(清单里没有行 → 拒绝落地);`finishing-feature` 的门禁 4 条 → 3 条(过渡期 state 门禁随 state 一起消失);`status` 去掉过渡期块、lite 下完整可用;`reset` 的在飞检查改为 worktree 识别并把遗留的 `state/`、`memory/` 目录并入整体清理询问;编排命令入口不再对账(残留 worktree 的可见性由 `status` 总览与 `reset` 承接);`finishing-worktree` 不再有「目标为 trunk」的路径(PR 菜单 / PR 等待 / `onPrOpened` / hook payload 的 `pr_number` 一并删除——子变更只经 feature 的 PR 上 trunk,`onPrOpened` 自此只由 `finishing-feature` 触发);`status` 与 `testing` 的位置判定先看清单分支列、再看清单路径(单子变更沿用父标题,它的 worktree 带着父清单的副本,按路径会把它误判成 feature)。
- Removed: **BREAKING** 知识集能力——`distilling-knowledge` / `recording-knowledge` 两个 skill、`read-knowledge` / `read-consumed-archives` / `write-consumed-archives` / `write-knowledge` 四个 verb 与同名 MCP tool、`lib/knowledge.mjs` 与 `speccode/knowledge/` 知识层整体移除,认知型命令入口不再读知识集。升级路径:项目知识改由外部记忆组件维护,speccode 只保留 `speccode/spec/` 与 `speccode/archive/`;用户仓库里既有的 `speccode/knowledge/` 目录会变为惰性内容(speccode 不再读写它),需自行迁移或删除。
- Removed: **BREAKING** config 的 `language` 字段——init 不再询问工作语言,产工件命令不再带「语言守护」,`write-config` 不再校验该字段。升级路径:工件语言约定写进 AGENTS.md / CLAUDE.md(优先;该约定经宿主载入项目指令文件生效,speccode 自身不提供登记机制),或在会话中直接声明,否则跟随交互语言;残留的 `language` 键按未知键容忍与忽略。
- Changed: **BREAKING** 契约版本 1 → 2(`CONTRACT_VERSION`)——知识 verb 与 MCP tool 的删除属 prose 可见的不兼容变更。
- Changed: **BREAKING** `creating-feature` 成为所有工作类型的入口——不再是大需求专用的 opt-in 命令,也不再在主仓检出里 `git checkout -b` 集成分支并推送;它在 worktree_dir 下创建编号命名的 feature worktree(不再占用主仓检出的 HEAD,两个需求可并行),按模板生成入库的清单文档 `speccode/features/<编号>-<标题>/feature.md`(概要 / 约定 / 子变更状态表 / 留给 proposing 的细节 / 变更记录),按探索结论里列出的子变更把状态表预填为 `planned` 行,并登记过渡期的父实体 state。升级路径:普通需求也先 `creating-feature` 再 `creating-worktree`。
- Changed: **BREAKING** `creating-worktree` 改为「给当前 feature 增加子变更」——编号路径在 feature worktree 内运行,从 feature 分支顶端切出 `worktree/<父编号>-<标题>`(单子变更沿用父标题),子分支 state 的 `type` 为 `worktree`、`merge_target` 指向 feature 分支,并把清单里该子变更的行置为 `in_progress`(翻转预填的 `planned` 行,没有则新增);没有父实体时不再从 trunk 直接切出,而是引导 `creating-feature`;在子变更 worktree 内运行直接报错。改造前创建的旧式集成分支仍按原流程切出 `<type>/<slug>` 子分支(含记忆承接;分支名不再经 topic 列表选择,改为直接询问)。
- Changed: **BREAKING** `exploring` 的出口——三种需求形态一律引导 `creating-feature`;探索结论不再写入 `_exploring/<topic>` 记忆,改为整理成清单概要段的素材。升级路径:依赖探索 topic 记忆的流程改用清单文档。
- Changed: **BREAKING** `finishing-worktree` 的本地 squash 改在 feature 分支的检出里做(编号 feature 即其 worktree;不再在主仓 `checkout` 目标分支)——落地提交带 trailer `Speccode-Sub: <子变更分支全名>`,「子变更已落地」改为只认 trailer(`git log --grep='^Speccode-Sub: <分支>$'`,锚定正则),清单状态行翻成 `done` 并带路径限定提交;`--resume` 改为无状态续跑(从 git 与清单推导进度)。升级路径:目标检出有已暂存改动、或有与 squash 写入路径重叠的未暂存/未跟踪文件时先停下处理,或经确认走临时检出 + `merge --ff-only --autostash`;没有 state 登记的手工分支现在会被拒绝(先经 `creating-feature` / `creating-worktree` 创建,或登记 state)。
- Changed: **BREAKING** `finishing-feature` 的门禁与归档——门禁改为「清单所有行 `done`/`cancelled` 且每个 `done` 行有 trailer」(过渡期同时看父实体 children),先把清单归档到 `speccode/archive/<日期>-<slug>-feature/`,再 feature 分支 → trunk 一次 PR;合并后清理 feature worktree。`pending_operation` 字段不再被两个收尾命令读写(字段保留、值被忽略)。升级路径:清单与 trailer 不一致时先经 `finishing-worktree --resume` 补齐;升级前已落地的子变更(清单行 `done` 但没有 trailer、分支与 worktree 已不存在)在终局时经确认用带 trailer 的空提交补记;等待 PR 超时后重跑 `--resume`,按 head 分支查 PR。
- Changed: **BREAKING** `/speccode:status` 输出改版——按位置自适应的只读派生报告(子变更 worktree 内:自身阶段 + 从 feature 分支实时读取的父清单;feature 内:清单进度、清单与 trailer 的一致性、待确认条目、在飞子变更 worktree、测试分支;其他位置:在飞 feature 总览),数据全部来自 git 与清单文档,不再按 state 渲染分支列表与 `pending_operation`(含父实体的 children 状态树;记忆文件不再逐条列出,只留滞留记忆一行提示);config 摘要仍在(派生报告末尾,lite 也打印);state 相关行(对账 / lint / 滞留记忆)过渡期单独标注,lite 模式跳过。升级路径:依赖旧输出格式的脚本改为读清单文档 `speccode/features/<slug>/feature.md`(子变更状态表 = 进度,`git log --grep='^Speccode-Sub: <分支>$'` = 已落地)。
- Added: 变更记录条目规则与两道确认门禁——条目 `- [ ] (<子 slug>) <YYYY-MM-DD> …`(括号标签归属到子变更,无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头且保留;两者都只在 feature 分支上以路径限定提交改);`finishing-worktree` 落地前拦本子变更的待确认条目,`finishing-feature` 拦全表,两者都不自动改清单;清单模板的「约定」段预置该规则与各状态的写入者;取消子变更 = 其 worktree 与分支若还在,先经丢弃路径清理,再改行 `cancelled` + 带标签的记录(同一提交,路径限定;已落地的行不能取消);`/speccode:testing` 只合 feature 分支通过后按剩余 `planned` 行分别引导。
- Added: `/speccode:testing`——测试分支循环:先把 feature 分支、再将在飞的子变更以 `merge --no-ff` 真实合并进基于 trunk 的测试分支 `test/<default-branch>`(被测内容 = trunk + feature 分支的全部已落地内容 + 在飞子变更;检出在 `<worktree_dir>/test/` 的专用 worktree,不带编号、不登记 state、可随时重建、永远不是事实来源),按清单记录的测试来源(本地运行 / 推送后 CI / 人工测试)做集成测试;测试来源与命令问一次记进清单「约定」段;合入后清单行翻成 `testing`;冲突即 `merge --abort` 停止。同时:对账不再把 `<worktree_dir>/test/` 下的测试 worktree 报成孤儿;hooks 事件 14 → 16(新增 `onTestMerged`、`onTested`);收尾路由在 archiving 与 finishing-worktree 之间提示可选的 testing(不自动衔接)。
- Added: 编号分支命名——feature 分支 `<type>/<8 位编号>-<标题>`、子变更分支 `worktree/<父编号>-<标题>`(编号为 8 位小写十六进制,标题匹配 `[a-z0-9]+(-[a-z0-9]+)*`);新增只读 verb 与同名 MCP tool `parse-branch`(解析 feature / sub / legacy 三种形态)与 `new-branch-id`(生成不与现有本地、远端跟踪分支撞号的编号)。不带编号的旧式 `<type>/<slug>` 分支名继续被识别并接受(非破坏性;例外:以「8 位小写十六进制 + `-`」开头、但标题不符合上述模式的旧式名字——如 `feature/deadbeef-`——现在报错);state 类型枚举增加 `worktree`。创建命令已接线(见上方 creating-feature 与 creating-worktree 两条)。

## [0.8.0] - 2026-10-22

> EN: the prose-core split — the plugin works without its engine (lite document flow in 22 skills), the engine mounts via PATH or MCP with a self-reported contract version, memories live in their worktrees, config is a marker; two BREAKING retirements (SDD verbs → companion scripts; trunk/remote/code_intel_tools fields → default-branch verb).

- Added: npm 引擎分发通道——根 `package.json`(`npm i -g speccode` 全宿主引擎 PATH;`v*` tag CI 自动发布,需一次性配置仓库 secret `NPM_TOKEN`)。
- Added: MCP 前端——`bin/speccode-mcp.mjs`(stdio JSON-RPC 2.0,零依赖手写协议最小面:initialize / initialized / ping / tools/list / tools/call;tools 与 verb 1:1 同名,写类 tool 以 `payload` 参数替代 stdin,verb 失败映射 `isError`);npm `bin` 增 `speccode-mcp`。
- Added: 契约版本——`lib/contract.mjs` 的 `CONTRACT_VERSION` 与 `contract-version` verb/tool(自报 contractVersion / engineVersion / protocolVersions),MCP `initialize.instructions` 携带契约版本。
- Changed: verb 表下沉 `lib/verbs.mjs`(导出 `VERBS` / `runVerb` / `STDIN_MODE`),`bin/speccode.mjs` 收缩为薄壳;写 verb 的 stdin 非法 JSON 统一返回 `invalid JSON on stdin`。
- Fixed: 两个引擎前端的入口守卫改为 realpath 比对——此前 `process.argv[1].endsWith('speccode.mjs')` 在 npm bin 符号链接(名为 `speccode`)下为假,`npm i -g speccode` 后裸调静默零输出。
- Added: SDD 伴生脚本 `task-start.mjs` / `task-done.mjs`(ledger 脚本化:BASE+brief 一次取得;完成行仅在验证命令通过(note 模式则按注记)时单次追加写入)。
- Changed: **BREAKING** SDD 执行机器由引擎 verb 改为伴生脚本(`skills/subagent-driven-development/scripts/`,node ESM、自包含、不 import lib、随插件分发零安装)——`sdd-workspace` / `task-brief` / `review-package` / `tick-task` 四个 verb 与同名 MCP tool 删除,升级路径:改调对应脚本 CLI(位置参数、单行 JSON 输出不变);`lib/sdd.mjs` 移除。
- Added: `default-branch` verb(及 MCP tool)——主干分支名运行时探测(origin/HEAD → 本地 main → 本地 master → 兜底 main,仅本地 git 命令),取代 config 的 `trunk` 字段。
- Changed: **BREAKING** config 瘦身为标记语义——删除 `trunk` / `remote` / `code_intel_tools` 字段(必填仅 `version` + `initialized_at`)与 `detect-code-intel-tools` verb/tool;残留旧键按未知键容忍与忽略、二次 init 整体重写时自然消失;升级路径:命令改用 `default-branch`,代码智能咨询改会话可见性(会话中可用的代码智能工具优先,否则回退 Grep/Glob/Read);init 询问面收缩为 pr_tool / worktree_dir / language / hooks。
- Changed: memory 归属分支键驱动——`<type>/<slug>` 记忆落其 state 登记的 worktree(`.speccode/memory/`,自忽略),主仓退化为保留键/父实体/回退三层居所;承接升级跨目录事务(先建后移,EXDEV 兜底);finishing-worktree 在 worktree remove 前必经 purge、finishing-feature 清父主记忆;`list-memory` 聚合双目录并标注 `home`。调用形状(verb/tool/CLI)零变化;行为语义:同 feature 多 worktree 不再共享记忆(定位 = 本轮工作笔记,持久知识归 knowledge/ 与 archive/)。
- Changed: lite 降级语义——22 个含引擎调用的 skill 携带逐字一致的「引擎可用性」锚点段(读类 cat/git 直读、write-memory 手动编辑、plugin-root 经宿主 skill 目录、default-branch git 三连、run-hook 静默跳过、write-config 仅 init 手写例外);编排命令(creating-*/finishing-*)lite 显式中止、status 降级只读、知识蒸馏写不可用——无引擎(`speccode` 不在 PATH)时 SDD 文档流完整可用,并行编排引导安装。
- Added: 宿主 MCP 接线指引——references/host-mapping 六文档新增「MCP 注册」节(标准 stdio:npx -y -p speccode speccode-mcp,npm 包待首次发布;项目级配置可随 repo 共享)、总览表 MCP 列与双通道通用步骤、工具映射 MCP 行;-32002 / origin-HEAD / 工具名前缀为待真机验证开放项(引擎零预置);tests/host-mapping.test.mjs 守卫钉死。
- Changed: 门面文档与现行架构对齐——DESIGN 双语改写标记语义/探测退役/memory 归属/双通道安装(cli.test DESIGN 守卫同提交翻转);README 双语 Install 双通道 + Quickstart 现行输出 + Why 补 lite/MCP 卖点。
- Changed: README 双语叙事重组——定位句改「纯 prose 插件核 + 可挂载引擎」(lite 第一屏)、Install 三段递进(插件→lite 即用→编排加引擎)、对比表 +lite/+MCP 两行、demo fixture 对齐现行 init 输出(GIF 重录)。

## [0.7.3] - 2026-09-17

> EN: docs-only patch — the ZCode host-mapping notes drop their last historical "researched in the mold of Kimi Code" comparison wording; with the adapter verified against the official ZCode plugin shape, the notes state facts directly and point at the page-top verification block.

### Changed
- 文档清理:`references/host-mapping/zcode.md` 宿主注意段移除「按类 Kimi Code 形态调研」历史对比措辞(ZCode 已核销为官方插件形态,直陈事实并指向页首验证状态块;全仓唯一活跃残留)。

## [0.7.2] - 2026-09-17

> EN: all 24 skills regain a `name` frontmatter key whose value equals the directory name — ZCode drops skills whose frontmatter lacks `name` (the whole plugin was unusable there), while the name==dirname invariant keeps every host that ignores, uses, or misreads the field on the same invocation path, so the 0.5.1 VS Code Unknown-command bug cannot recur; the ZCode adapter manifest is realigned to the official six-key plugin shape (version restored — real installs showed 0.0.0 — with the Kimi-only `skillInstructions` field removed); CI guard tests pin both invariants.

### Fixed
- **ZCode 整包不可用修复**:ZCode 官方规范要求 SKILL.md frontmatter 必含 `name`(缺失即丢弃该 skill),0.6.0 收敛为仅 `description` 后 24 个 skill 在 ZCode 全部无法加载。现全部加回 `name: <目录名>`(值与目录名逐字一致、不加引号,置于 `description` 之前)。0.5.1 移除 `name` 的病根实为「name ≠ 调用名」(当时是展示型标题,VS Code 扩展拼出 `/speccode:SpecCode: …` 报 Unknown command);`name` == 目录名后,忽略、使用、误读该字段的三类宿主收敛到同一调用路径,该类问题结构性不复发。新增守卫测试 `tests/skill-frontmatter.test.mjs`(name==dirname、闭合键集、第 2 行样式、description ≤1024)。
- **ZCode manifest 对齐官方形态**:`.zcode-plugin/plugin.json` 按「Kimi 同款」假设残留的 `homepage`/`repository`/`keywords`/`_note`/`skillInstructions`(Kimi 专属,ZCode 不识别)移除,补 `version`(官方 11 插件全样本恒含;本机实测缺失时插件列表显示 0.0.0——版本显示已实证恢复,更新检测按 version 比对推断受益但机制未实证),`skills` 改官方目录名写法 `"skills"`;`version` 与 `.claude-plugin/plugin.json` 的同步由守卫测试 `tests/zcode-adapter.test.mjs` 钉死,`cli.test.mjs` host-adapters 守卫随新契约更新。工具映射语义无损迁移至 `references/host-mapping/zcode.md`。

### Changed
- 规格 `plugin-packaging`「skill frontmatter 契约」反转:从「MUST NOT 含 name」改为「MUST 含 name 且 name == 目录名」;规格 `host-adapters`「六宿主 adapter 清单与形态」:ZCode 子句从「按 Kimi 同款形态」改为官方形态契约(两处 delta 经 syncing 应用)。`references/host-mapping/zcode.md`:frontmatter 要求、manifest schema、安装通路(marketplace,本机实证)三项核销为已验证,仅工具名仍待验证。

## [0.7.1] - 2026-09-07

> EN: speccode goes multi-language — `config.language` (BCP-47 free tag, init asks with conversation-derived recommendation, missing = follow interaction language with zero migration), interaction mirrors the user's language (the「全程中文交互」hard rule retires with a variant-aware guard), artifacts follow the configured team language with guards in ten artifact-producing commands, the facade (plugin.json / marketplace.json / all 24 descriptions) turns English, and the lib is language-neutral (knowledge index heading parameterized).

### Added
- 多国语言支持(语言模型 v4):config 新增可选 `language` 字段(BCP-47 自由 tag,init 询问登记,缺失=跟随交互语言);工件语言显式化,产工件命令带语言一致性守护

### Changed
- 交互语言纪律:「全程中文交互」硬规则退役,改为镜像用户语言(无法判断时提问确认);24 个命令 description 与插件门面(plugin.json/marketplace.json)转英文
- 引擎语言中立:知识索引标题参数化(`write-knowledge` mode index 必填 `heading`);`detect-host` 用法报错转英文

## [0.7.0] - 2026-09-06

> EN: speccode goes multi-host — the repo flattens into a single-repo plugin (root = plugin root = marketplace, renamed to `speccode`), all 24 skills become host-neutral with a `speccode <verb>` PATH shim, the engine gains host detection (`config.host` + `detect-host`), thin adapters ship for Codex / Kimi Code / ZCode / OpenCode / Pi, and the facade is repositioned accordingly.

### Added

- **五宿主 adapter**(薄 manifest 指向共享 `skills/`,零内容拷贝):`.codex-plugin/plugin.json`、`.kimi-plugin/plugin.json`(+`skillInstructions` 工具映射)、`.zcode-plugin/plugin.json`(按 Kimi 同款,待验证标注)、`.opencode/INSTALL.md`、`.pi/extensions/speccode.ts`;`references/host-mapping/` 五份三段式宿主映射文档(codex 含 multi_agent 子代理机制教学)与总览表。新增 capability `host-adapters`。
- **PATH shim 安装器**:`scripts/install-shim.sh`——symlink `bin/speccode` 进 PATH(默认 `~/.local/bin`,可 `--dest` 覆盖;失败打印手动命令并非零退出),供非 Claude Code 宿主运行 `speccode <verb>`。
- **宿主探测**:新增只读 verb `detect-host`(分层启发 + `--host` 显式覆盖,枚举 claude-code/codex/zcode/opencode/pi/kimi-code/generic,未知回退 generic 不报错);config v3 新增可选 `host` 字段(init 探测并经用户确认写入);code_intel 探测按宿主分流(非 claude-code 宿主跳过 `~/.claude` 专属探测,bin/项目目录探测恒开)。新增 capability `host-detection`。

### Changed

- **BREAKING · 仓库扁平化单仓**:插件根从 `plugins/speccode/` 迁至仓库根(marketplace `source: "./"`,`.claude-plugin/` 内 `plugin.json` 与 `marketplace.json` 并存);插件设计文档迁至 `docs/DESIGN.md` + `docs/DESIGN_CN.md`;`AGENTS.md` 升为开发文档真源,`CLAUDE.md` 收敛为 `@AGENTS.md` 薄壳;测试目录迁 `tests/`,CI glob 同步。规格主档 `plugin-packaging` requirement 随布局整体更新。
- **BREAKING · 仓库与 marketplace 改名 `speccode`**:`/plugin marketplace add vip-pan/speccode`、`/plugin install speccode@speccode`;旧 URL 经 GitHub 重定向保活,存量安装继续可用,但新装指引与文档均已改新名。
- **BREAKING · worktree_dir 缺省中性化(仅影响新项目)**:`worktree_dir` 缺省由 `.claude/worktrees` 改为 `.speccode/worktrees`(`DEFAULT_WORKTREE_DIR` 单源常量,reconcile 回退同步);存量 config 显式值不受影响。
- **prose 宿主中立 + 引擎 shim**:24 个 skill 正文零宿主专属 token(`AskUserQuestion`/`${CLAUDE_PLUGIN_ROOT}`/子代理类型等全部移出,grep 守卫测试固化);引擎调用统一为 `speccode <verb>`(新增符号链接安全的 `bin/speccode` wrapper,`speccode.mjs` 保留手动调试直调);新增只读 verb `plugin-root` 自定位插件根,替代宿主变量引用;提问与子代理派发走宿主中立语义,三个子代理依赖型命令显式声明降级路由。新增 capability `host-neutral-prose`。
- **门面多宿主改写**:README 双语定位改为「Claude Code 主宿主 + 五宿主适配」(验证状态如实分级,指向宿主映射总览表);marketplace description 展开;v2 残留的「三层分支拓扑」措辞统一修正为双层;文档地图补宿主映射条目。

### Removed

- **旧 `plugins/speccode/` 嵌套布局**:插件根扁平至仓库根后整层移除(设计文档与 AGENTS.md/CLAUDE.md 分工随之重组,见 Changed 首条)。

## [0.6.0] - 2026-09-04

> EN: Migrate all 24 slash commands to the officially recommended `skills/` layout (`skills/<name>/SKILL.md`) — invocation names unchanged (`/speccode:<name>`), frontmatter trimmed to `description` only (nonstandard `category`/`tags` removed, following the 0.5.1 `name` removal), and skills now participate in model auto-invocation per their descriptions.

### Changed

- **命令布局迁移旧命令目录 → skills/(全部 24 个)**:命令 markdown 迁至 `plugins/speccode/skills/<name>/SKILL.md`(一 skill 一目录,调用名 = 目录名,`/speccode:<name>` 调用形态与迁移前完全一致);frontmatter 收敛为只含 `description`——非标 `category`/`tags` 随 `name` 之后一并移除,frontmatter 不再有非官方字段。skills 是官方对新插件的主推面,该迁移消灭「非标字段被 IDE 客户端捡用」整类问题(0.5.1 的 VS Code 菜单 name 歧义即此类显例),并解锁 `paths`/`when_to_use`/`context` 等 skill 专有字段的后续演进空间。
- **语义增益:命令可被模型自动调用**:迁移前命令仅用户显式调用;skills 布局下 Claude 可按各 skill 的 description 触发时机自动调用(如实现功能时自动加载 test-driven-development),用户显式调用语义不变。
- 命令正文对 `references/` 的引用全部为 `${CLAUDE_PLUGIN_ROOT}/references/...` 绝对路径,迁移零波及;引擎零改动;测试仅 6 处读路径随布局迁移,断言零改动,测试基线不变。

## [0.5.1] - 2026-09-04

> EN: Drop the nonstandard `name` frontmatter field from all 24 command markdown files. IDE extensions may misread it as the slash-command path, showing entries like `/speccode:SpecCode: Exploring` that fail with "Unknown command" — per official docs, `commands/*.md` ignores `name` and invocation names come from filenames.

### Fixed

- **命令 frontmatter 移除非标 `name` 字段**(全部 24 个命令):修复 VS Code slash 菜单误显示 `/speccode:SpecCode: …` 且选中报 Unknown command 的问题。官方文档明文 `commands/*.md` 忽略 `name`(调用名 = 文件名),IDE 扩展会违规捡用为菜单条目;更新插件后菜单回落 `/speccode:<命令名>` 正确形态。`category`/`tags` 同为非标字段但无证据参与症状,留待 0.6.0 skills 迁移清理。

## [0.5.0] - 2026-09-03

> EN: The knowledge set becomes a capability-keyed current-state snapshot — distilled blocks keyed by `cap/<slug>`, upserted and freshness-audited against the specs each run (carry-forward/stale/superseded retire; hand-written sections become gate-driven tidyable via `replace-hand`) — plus a three-tier dev flow (Tier 1/2/3) with the new `applying` command.

### BREAKING

- **知识集能力键制(写入侧)**:蒸馏块 marker 从 `distilled-from: <source>` 改为 `distilled-from: cap/<slug>`(slug 匹配 `^[a-z0-9-]+$`,文件内唯一),块的出处(archive 包名 / spec capability)以纯文本记在 body 内;同能力键 upsert,演进以覆盖表达、退役即删不留墓碑。写侧(`write-knowledge` 的 `replace-distilled`)只接受能力键格式:存量旧 source 块(`archive/<名>/`、`spec/<名>/`)读侧照常解析,升级后首次 `/speccode:distilling-knowledge` 运行经人工闸门映射为能力键(零工具迁移,无需预处理);未经映射的旧 source 块写入被引擎校验拒绝。
- **`append-hand` 模式退役**:`write-knowledge` 的 `append-hand` 被新 `replace-hand` 模式(手写区整写:新内容 + 整理后既有手写段一次写入,蒸馏块字节级保留)吸收,调用该模式现返回 `unknown mode: append-hand` + exit 1。插件命令层已全部切换,受影响面为裸调该 verb 的外部脚本。
- **规范布局归位**:任何 `replace-distilled` / `replace-hand` 写入都把文件归位为「手写段在前、蒸馏块在后」(手写内容逐行字节保留、仅位置重排,尾部空行折叠)——升级后首次知识集写入会产生一次性布局重排 diff,之后幂等。

### Added

- **开发流程三层分级(Tier 1/2/3)+ `applying` 命令**(第 24 个命令):proposing 定层写入 proposal.md frontmatter `tier:` 字段;Tier 1(极小)→ `/speccode:applying` 按 tasks.md 勾选清单逐条手动实现(勾选回填 + 簿记 commit);Tier 2(中小型,默认)→ writing-plans → SDD/executing-plans;Tier 3(大型/仍有不明确)→ 先 brainstorming 再 writing-plans。轻档:空 delta(specs/ 为空,如版本发布)专属 Tier 1,design.md 可省。review 无条件化:三条执行路径的完成点都必经 requesting-code-review。

### Changed

- **知识集三机制退役 → 新鲜度审查**:carry-forward、stale-by-source、superseded-by-package 退役,块存废改由每次 distilling 运行的新鲜度审查决定(真值锚 = `speccode/spec/` 主规格;删除/合并必须附理由经人工闸门;闸门 diff 只展示变化块);`consumed_archives` sidecar 降级为纯读成本控制,删除 sidecar 重跑仍是强制全量重读的官方逃生口。
- **recording-knowledge 手写段可维护**:字节冻结解除 → 闸门驱动可改,每次运行整理本次写入 topic 的手写段(合并重复、删除过时附理由;权威 = 在场用户,不以 spec 为真值)。
- 本仓 dogfood:知识集经首次闸门迁移 110 块 → 49 块(能力键化 + 同文件同键合并)。
- 门面与 spec 计数对齐:根 README 9→11 capabilities、命令清单 22→24、plugin-packaging spec 去数字化。

## [0.4.0] - 2026-09-03

> EN: Knowledge maintenance joins the unified entry — distilling/recording now run on state-registered `chore/knowledge-*` worktree branches and finish via finishing-worktree, killing the squash-only false-"unfinished" bug.

### BREAKING

- **知识维护迁入统一入口**:distilling-knowledge / recording-knowledge 不再从 trunk 裸 bootstrap `chore/knowledge-*` 维护分支(0.2.5 的 trunk 直通机制移除);改为运行于 state 登记的 `chore/knowledge-*` worktree 分支(trunk 上运行时由命令引导经 `/speccode:creating-worktree` 以 type=`chore` 创建),收尾经 `/speccode:finishing-worktree`(测试门禁 + 按 `merge_target` 的 PR 路由 + squash 探测 + 切回 merge_target)取代内置非阻塞直通 PR。升级时在途的旧裸维护分支无 state 登记,新版不识别、不可续跑——用新 slug 建分支后 cherry-pick 在途提交。知识维护现需过测试门禁(纯 docs 变更即绿)。
- 引导创建时防护大需求父实体劫持:creating-worktree 检测到父实体并提议集成基点时,知识命令 MUST 坚持基点 trunk(知识维护不挂在任何大需求下)。

### Fixed

- **squash-only 合并下的「未完成」误判**:`git branch --no-merged` 对 squash 合并过的分支永真,导致已收尾的维护分支被永远视为未完成、每次运行弹续跑询问且 PR 查重无法命中;「未完成」判定改为 state 查询(status ∈ {pending, in_progress, pr_open}),squash 合并后 state 已推进/删除,误报消失。

### Changed

- knowledge-set 主规格「知识维护分支与直通 PR」requirement 重写(7 scenarios,含 squash 误报回归锚点),经 syncing 合入;README ×2(中英)同步两命令运行位置描述。

## [0.3.0] - 2026-09-03

> EN: Two-layer branch topology (v3) — the default feature layer is removed: dev branches cut straight from trunk, integration branches become opt-in for large requirements.

### BREAKING

- **双层分支拓扑(v3,feature 层移除)**:普通需求从 trunk 直接切 `<type>/<slug>` 开发分支(git worktree,一步直达;`worktree-` 统一前缀退役);`creating-feature` / `finishing-feature` 语义改为「集成分支 + 父实体 state」的创建与收尾,仅大需求(多阶段、all-or-nothing 上线)opt-in 使用,子分支从集成当前 head 切出、终局一次 PR squash 上 trunk(children 全 completed 门禁)。
- **config v2 → v3**:`worktree_prefix` 字段退役,升级经 `/speccode:init` 字段 diff 逐项确认(接受 → 移除遗留字段;拒绝 → 整体保持 v2 原样,不存在混合态)。
- **state 目录改名 `state/features/` → `state/branches/`**:v3 schema 为 `{branch, type, worktree, merge_target(恒写), status, created_at, initial_branch}`,父实体为 `{branch, kind:"integration", children:[{slug}], …}`;v2 遗留文件双格式原样读写、不强制迁移,init 提供一次性显式迁移(`migrate-state` + reconcile 验证)。
- **合并模式四项收敛为三项**(PR+等待 / PR+不等待 / 保留):「本地 squash」模式对 trunk 目标移除——子→集成本地 squash 成为该合并形态的唯一路径;合并动作保持人点合并,`repo-merge-config` 探测非 squash-only 设置时警告 + 指路(否决插件代合并)。

### Added

- **探索记忆 per-topic 化**:新增 `list-memory` / `rename-memory` verb 与 lib `validateMemoryBranch` / `listMemory` / `renameMemory`;exploring 以 topic 列表退出(新写入落 `_exploring/<topic>`,单文件 `_exploring` 遗留读兼容),creating-feature 经原子 rename 承接探索记忆(替代旧 merge+clear)。
- **exploring 出口三岔确认**:探索结束时确认需求形态——单普通需求 / 多个独立普通需求 / 大需求(集成);agent 信号建议 + 用户确认,大需求形态与子需求清单落档 topic。
- `migrate-state` verb:`state/features/` → `state/branches/` 一次性显式迁移(逐文件 v2→v3 转换;`worktrees` 多于一条的文件跳过并提示先按 v2 收尾)。
- `repo-merge-config` verb:经 `gh`/`glab` 探测仓库合并设置(squash-only 判定),init 与 finishing-worktree 建 PR 前调用。

### Changed

- **reconcile 重写为纯路径识别**:路径位于 `config.worktree_dir` 之下的 worktree 即管辖对象,与分支名无关;ancestry / `worktree_overrides` / conflicts 归属逻辑删除(worktree↔state 1:1)。
- **children 仅身份、状态派生**:父实体 `children` 只登记 `{slug}`,任何命令 MUST NOT 写父实体状态;门禁与 status 渲染实时从子分支 state 派生(单写者原则)。
- **依赖 = 切点即依赖**:子分支一律从集成当前 head 切出,无依赖图/阻塞机制。
- `init`:幂等流程新增 v1/v2→v3 迁移 diff、state 迁移步骤与 squash-only 探测;trunk 防护从「`worktree-` 前缀」改为「非 trunk 的 `<type>/<slug>` 形态判断」(syncing / archiving / brainstorming / dispatching-parallel-agents 等 8 处同改)。
- **exploring 前置**:MUST 在 trunk 执行(不符仅警告不阻断),启动先 `fetch & pull`。
- 收尾惯例:合并动作完成后切换到目标分支(trunk 或集成分支)并 `fetch & pull`。

## [0.2.6] - 2026-09-02

> EN: New bundled PreToolUse sanitizer hook strips GLM-injected CRs from AskUserQuestion tool input, ending garbled Chinese question rendering.

### Added

- **AskUserQuestion CR 清洗 hook**:插件自带 PreToolUse hook(`hooks/hooks.json` + `lib/sanitize.mjs`),在工具执行前剥离 AskUserQuestion 参数内全部 CR(U+000D),消除 GLM 系模型 tool_use 参数注入 CR 导致的提问乱码;清洗为 lib 纯函数(可单测),hook 壳 fail-open(任何异常 exit 0 放行原输入),启用插件即生效,目标项目零污染。

## [0.2.5] - 2026-08-16

> EN: Knowledge commands (distilling/recording) now run from trunk — bootstrap a chore/knowledge-* maintenance branch + direct PR to trunk, no longer bound to feature/worktree state.

### BREAKING
- `distilling-knowledge` / `recording-knowledge`:改为从 trunk 运行(不再要求 worktree 分支);trunk 上 bootstrap `chore/knowledge-*` 维护分支 + 直通 PR 回 trunk,不再绑 feature/worktree state;维护摘要改写 trunk 级 `.speccode/memory/_knowledge.md`。在 worktree/feature 分支运行会被拒(提示回 trunk)。

## [0.2.4] - 2026-08-16

> EN: Code-intel rename (knowledge_tools → code_intel_tools); plan task checkboxes via tick-task; distilling-knowledge reads archive incrementally (consumed_archives sidecar).

### Added

- **plan 进度勾选**:新增 `tick-task --plan <P> --task <N>` verb 与引擎函数 `sdd.tickTask(planFile, n)`——把 plan 文档中 Task N 区段内 fence 外的 `- [ ]` step checkbox 勾选为 `- [x]`,`atomic.writeTextAtomic` 原子落盘,输出 `ticked`(本次勾选行)/ `already`(此前已勾选行);幂等(本次无勾选则不改写文件),Task N 不存在时 `{ok:false,error}` + exit 1 且不动 plan。
- `sdd`:导出 `scanPlan(lines)`——plan 区段扫描的单一真源(每行标注 `{inFence, taskNo}`),由 `extractTaskBrief` 与 `tickTask` 共用,保证抽取与勾选看到同一套区段。
- **code-intel-rename(代码智能工具命名调整)**:`config` 字段 `knowledge_tools` → `code_intel_tools`;`detect.mjs` 导出 `detectCodeIntelTools` / `CODE_INTEL_TOOL_DETECTORS`(原 `detectKnowledgeTools` / `KNOWLEDGE_TOOL_DETECTORS`);CLI verb `detect-knowledge-tools` → `detect-code-intel-tools`。`knowledge` 词根回归 SDD 知识集(`knowledge-set` / `recording-knowledge` / `distilling-knowledge` / `read-knowledge` 不变)。
- `syncing`:新增「capability RENAME 处理」段——delta 顶部 `<!-- speccode:rename-from: <旧cap> -->` 元数据 → `git mv speccode/spec/<旧>/ <新>/`(新目录已存在则跳过,幂等;旧新都不存在走新建主规格路径)→ 继续常规合并;旧目录随 mv 消失无空壳。含 capability 并存护栏、顶部范围(首个非空行)、旧目录不存在分支、交叉引用提示。

### Changed

- `executing-plans` / `subagent-driven-development`:在每个 task 完成点(标记 completed / ledger 写 `complete` 行、`onTaskCompleted` 之后)调用 `tick-task` 勾选 plan checkbox,`ticked` 非空时 commit `docs(speccode): tick task <N>`、为空时跳过 commit(幂等重跑无变化可提,避免 "nothing to commit" 非零退出被误判为失败)。勾选 commit 落在审查之后,不进 `review-package` 的 base..head diff;ledger 仍是崩溃恢复的唯一权威,checkbox 仅作完成态派生视图。
- `sdd` plan 扫描按 CommonMark 收紧 fence 与区段边界:开栏的 K 个反引号只能被 `>=` K 个反引号且其后无内容的行闭合(嵌套/加长 fence,如 ````markdown 块内含 ```bash,不再在块内翻转状态导致块内素材被当正文);`Task N` 区段止于下一个同级或更高级标题(不再吞掉 `## 收尾` / `## Self-Review` 等尾部章节)。影响 `task-brief` 与 `tick-task` 两者。
- **BREAKING(命令改名)**:知识集两条写入命令更名并对齐动名词构词——`/speccode:memorize` → `/speccode:recording-knowledge`(记录/直写 hand-written 段),`/speccode:promote-knowledge` → `/speccode:distilling-knowledge`(从 spec/ + archive/ 全量蒸馏)。旧命令文件删除,不留跳转 stub。
- **BREAKING(marker 写侧格式)**:蒸馏块 marker 写侧改为 `<!-- distilled-from: <source> --> … <!-- /distilled -->`;读侧永久兼容旧 `<!-- promoted-from: -->`/`<!-- /promoted -->`。存量 knowledge 文件无需手动迁移——首次运行 distilling-knowledge 经全量重建自动重写为新格式,hand-written 段逐字节保留。
- **BREAKING(内部契约)**:`write-knowledge` verb 的 mode `replace-promoted` → `replace-distilled`;lib 导出 `parsePromotedBlocks`/`replacePromotedBlocks` → `parseDistilledBlocks`/`replaceDistilledBlocks`。
- **distilling-knowledge 增量读 archive**:archive/ 读取从全量改为增量——只读"尚未消费"的归档包(经新增 sidecar `speccode/knowledge/_distilled.meta.json` 的 `consumed_archives` 追踪);已消费包整包跳过、其蒸馏块原样 carry forward(归档包不可变,无信息损失)。新增 `read-consumed-archives`/`write-consumed-archives` 两 verb 与 lib helper(`distilledMetaPath`/`readConsumedArchives`/`writeConsumedArchives`/`addConsumedArchives`/`archiveRoot`/`unconsumedArchives`/`listArchiveBundles`)。首次运行(sidecar 缺失)一次性全量读+种子;删 sidecar 即强制全量重蒸作官方逃生口(不设 `--full`)。闸门区分 stale(归档包已删)与 superseded(被新包取代)。非 BREAKING:既有 knowledge 集/旧 marker 格式/`replaceDistilledBlocks` 重建语义不变。
- 6 命令(`exploring`/`proposing`/`brainstorming`/`distilling-knowledge`/`init`/`reset`)prose:「知识库工具咨询」→「代码智能工具咨询」;`knowledge_tools` 字段引用 → `code_intel_tools`;`detect-knowledge-tools` verb 调用 → `detect-code-intel-tools`。`README.md`/`README_CN.md`(中英)字段集 + §9 标题 + 探测描述 + 命令表同步;根 `README.md`/`README_CN.md` quickstart 同步;`CLAUDE.md` Codemap MCP 段无 `knowledge_tools` 措辞,未动。
- **BREAKING(字段 + capability RENAME)**:`config.knowledge_tools` → `config.code_intel_tools`(不兼容,用户重新 `/speccode:init`);spec capability 目录 `speccode/spec/knowledge-tool-integration/` → `code-intel-tool-integration/`(经 syncing `rename-from` 机制执行);`sdd-document-lifecycle`(exploring requirement)与 `speccode-config-management`(字段集)MODIFIED 同步 `knowledge_tools`→`code_intel_tools`。

### 内部规格演进

- `knowledge-set`:晋升命令 → 蒸馏命令、直写命令 → 记录命令(RENAMED),来源标记改「写侧新格式 + 读侧双格式」;`plugin-packaging`:命令命名空间枚举 21 → 23(补录知识两条命令)。
- `knowledge-set`:蒸馏命令 archive 读取改增量(sidecar `_distilled.meta.json` 追踪 `consumed_archives`、已消费包块 carry-forward、stale/superseded 闸门区分);新增「蒸馏消费追踪」requirement。
- `sdd-document-lifecycle`:新增「plan 执行进度勾选」requirement(完成点勾选 + `ticked` 空则跳过 commit + 勾选不进审查 diff + ledger 恢复权威);「SDD 工件生成 verb」由三 verb 改为四 verb(补 `tick-task` 契约),并钉入 `task-brief`/`tick-task` 共用区段扫描、CommonMark fence 长度闭合、任务区段止于同级或更高级标题(MODIFIED)。
- `code-intel-tool-integration`(RENAMED from `knowledge-tool-integration`):字段 `knowledge_tools`→`code_intel_tools`、verb `detect-knowledge-tools`→`detect-code-intel-tools`、Purpose/requirement 名/措辞改;新增 syncing「capability RENAME 处理」requirement(delta `rename-from` 元数据 + git mv + 幂等 + 并存护栏 + 交叉引用)。
- `sdd-document-lifecycle`:MODIFIED exploring requirement(`config.knowledge_tools`→`config.code_intel_tools` 措辞随迁)。
- `speccode-config-management`:MODIFIED config 字段集(`knowledge_tools`→`code_intel_tools`)。

## [0.2.3] - 2026-08-13

> EN: Repositioned as an SDD + automated development system; worktree-dir gitignore fatal fix; unified finishing routing across four commands.

0.2.2 之后六轮收尾的 patch 发布:仓库外 worktree 目录的 gitignore 校验 fatal 修复、开发完成收尾路由统一、speccode 定位重写为「SDD + 自动化开发系统」并新增 workflow skill、归档结构去 superpowers/openspec 残留。

### Fixed

- `creating-worktree`:`worktree_dir` 指向仓库外目录时,原裸调 `git check-ignore -q <dir>` 会 `fatal` + exit 128;改用 `detect.worktreeDirIgnoreState` 三态判定——仓库外目录(`scope: outside`)静默放行、不调 git,仅仓库内分支才跑 `check-ignore`(且查询带尾斜杠以正确判定目录语义,避免 `.wt/` 模式误判)。

### Added

- `detect`:导出 `isPathInside`(路径归属判定,前缀补分隔符防 `/repo` vs `/repo-evil` 兄弟前缀误判)、`worktreeDirIgnoreState`(三态 gitignore 判定,返回 `{scope, ignored?}`)。
- CLI:`resolve-worktree-dir` verb 返回新增 `ignore` 字段(`{scope: outside | inside, ignored?: boolean}`)。

### Changed

- 收尾路由统一:`executing-plans` / `subagent-driven-development` / `creating-worktree` / `finishing-worktree` 四命令统一「`speccode/changes/<slug>/` 存在 → `syncing` → `archiving` → `finishing-worktree`,否则直接 `finishing-worktree`」收尾路由(顺序硬约束:syncing/archiving 需在 `worktree-*` 分支上运行,finishing-worktree 会移除 worktree);`finishing-worktree` 新增「未归档变更检查」warn-only(存在未归档文档时打印建议、不阻断)。
- 仓库定位重写:根 `README.md` / `README_CN.md` / `CLAUDE.md` 将 speccode 重定位为「SDD + 自动化开发系统」;新增 `skills/speccode-workflow` skill 与 `scripts/install-skills.sh` 安装脚本(本机懒加载)。
- 归档结构:移除 superpowers/openspec 残留标记(`.openspec.yaml`),归档目录统一 `propose/` 子布局。
- 双语 README 门面重构与英文 README 补全。

### 内部规格演进

- `git-workflow-lifecycle`:钉入收尾路由与对账 orphan 判定;`knowledge-tool-integration`:worktree_dir 三态 ignore 判定 delta 归位;worktree squash 演进。

## [0.2.2] - 2026-08-11

四轮 dogfood 修复:creating-feature 推断来源、reconcile orphan 虚警、memory append 边界、visual-companion scheme 门禁与死 CSS;规格层版本断言改为不随发版漂移的不变量。

### Fixed

- `creating-feature`:type 推断原扫描在 trunk 永不命中的 `speccode/changes/`(v0.1 遗留漂移);推断顺序改为「命令参数直给 > `_exploring` 记忆推断 > 询问」,推断结果预置推荐项经用户确认,不静默生效。
- `reconcile`:已完成(completed)且 git 侧已清理的 worktree 登记项不再计为 orphan——消除 squash/PR 合并后 finishing-feature 门禁对已完成 worktree 的虚警。
- `memory`:append 模式在条目边界缺失时(前条无尾换行且新条无头换行)自动补恰好一个换行符,随同一次 O_APPEND 写落盘;不再产生粘连行。
- `visual-companion`:plugin.json `homepage` 渲染前校验 http/https scheme,非法值(如 `javascript:...`)回退默认仓库 URL。

### Changed

- `visual-companion`:删除 logo 移除后失效的 4 处 CSS 属性(`.brand a` 的 `gap`、`.brand-copy` 的 `translateY`)。
- 规格演进:「memory 原子写」按模式精确化(replace=临时文件+rename;append=单次 O_APPEND,归位既有实现漂移);git-workflow-lifecycle 新增「对账 orphan 判定」、钉入 type 推断来源顺序;「plugin.json 元数据」版本断言改为「与 CHANGELOG 最新小节一致」不变量,不再钉字面量。

## [0.2.1] - 2026-08-10

自托管转换与 visual companion 品牌修正:本仓开发流程整体切换为 speccode 自托管(dogfood),规格主档迁入 `speccode/`;修复 visual-companion 的品牌残留与版本探路错误。

### Fixed

- `visual-companion` 页脚恒渲染 "Superpowers vunknown":版本探路上溯深度错误(探测 `plugins/` 下不存在的 manifest),改为读 `plugins/speccode/.claude-plugin/plugin.json`(版本与 homepage 单一数据源)。
- `creating-feature` 的 type 推断扫描 v0.1 遗留路径 `openspec/changes/`,改为 `speccode/changes/`。

### Changed

- `visual-companion` 品牌条 speccode 化:纯文本 `speccode v<version>` + 链接读 plugin.json `homepage`;移除第三方远程 logo 与遥测关停死开关(远程资源消失后开关失去作用对象),页面不再发起任何第三方远程请求;frame 标题改 `speccode Brainstorming`。
- `plugin.json` keywords 移除 `openspec`。
- 仓库自托管转换:规格主档与归档迁入 `speccode/spec/`、`speccode/archive/`(openspec/ 移除);CLAUDE.md/README 工作流节更新为 v2 原生链路;plugin-packaging 规格新增「references 自包含与品牌中立」requirement(12 → 13 条)。

## [0.2.0] - 2026-08-09

v2 全量迭代:四层拓扑收敛为三层、SDD 方法论与文档生命周期命令自包含内置、新增 hooks 与 memory 机制。含多项 BREAKING 变更,0.1 用户请按 `plugins/speccode/README.md`「从 0.1 迁移」节升级。

### ⚠ BREAKING

- **三层拓扑收敛**:删除 display 分支与 `<feature>-complete` 临时分支;`display-merge-trunk` / `display-rebase-trunk` / `display-reset-to-trunk` 三个命令下线;`finishing-feature` 简化为单 PR 直通 trunk。
- **docstrip 机制退休**:spec 文档(目标项目 `speccode/` 目录)在包括 trunk 在内的所有分支一律 git tracked;`git rm --cached` 剥离、`commit --amend` 折叠、display-reset 四步走全部移除。
- **4 个命令改名,无别名**:`start`→`creating-feature`、`develop-start`→`creating-worktree`、`develop-complete`→`finishing-worktree`、`finish`→`finishing-feature`。
- **config v2**:删除 `display`、`spec_tools`、`untracked_permanent` 字段;新增 `hooks`、`knowledge_tools`、`worktree_dir`;`version` 升 2,需重新 `/speccode:init` 升级。

### Added

- 新增 14 个命令(总数 10 → 21):文档生命周期 6 个(`exploring` / `proposing` / `brainstorming` / `writing-plans` / `syncing` / `archiving`)+ 执行方法论 8 个(`executing-plans` / `subagent-driven-development` / `dispatching-parallel-agents` / `test-driven-development` / `systematic-debugging` / `requesting-code-review` / `receiving-code-review` / `verification-before-completion`)。superpowers 能力自包含移植,目标项目零外部依赖。
- 目标项目 SDD 文档布局:`speccode/changes/<slug>/{propose,brainstorm,plan}/`、`speccode/spec/`、`speccode/archive/<YYYY-MM-DD>-<slug>/`;所有文档命令「落盘即 commit」。
- hooks(配置驱动事件点):14 个固定生命周期事件,hook 进程经 stdin 收单行 JSON,warn-only 失败语义(30s 超时,`run-hook` 永远 exit 0)。
- memory(feature 级跨会话记忆):主仓 `.speccode/memory/<type>__<slug>.md`,原子写;命令入口读/出口写,内置「超大会话主动书写」判据。
- `init` 探测代码知识库工具(understand-anything / CodeGraph / Graphify / CodeMap / LightRAG)并逐项确认登记;新增 `worktree_dir` 询问与写回。
- `creating-worktree` 融合 using-git-worktrees:worktree 目录可配置、`git check-ignore` 校验、新项目依赖 setup、基线测试、完成后引导 `proposing`。
- `finishing-worktree` 融合 finishing-a-development-branch:合并前跑全量测试、四选菜单(PR 等待 / PR 不等待 / 本地 squash / 保留)、丢弃需逐字输入 `discard`。
- 引擎新增 9 个 verb:`run-hook` / `read-memory` / `write-memory` / `detect-knowledge-tools` / `resolve-worktree-dir` / `query-pr` / `sdd-workspace` / `task-brief` / `review-package`;PR 状态查询支持 CONFLICTING 五态。

### Changed

- PR 等待从阻塞式 `wait_for_pr_merge` 改为 `query-pr` 单次查询 + 命令层轮询(30s / 30min,超时写 `pending_operation` 供 `--resume` 续跑)。
- 写 verb 强制 `--json-stdin`(从 stdin 读 JSON,缺 flag 返回 `{ok:false}`)。
- `reconcile` 的 worktree 前缀改读 `config.worktree_prefix`(带 `'worktree-'` 兜底)。
- `plugin.json` keywords 扩充(`sdd` / `tdd` / `hooks` / `memory` 等)。

### Removed

- 删除 `lib/docstrip.mjs`、`lib/waitmerge.mjs` 及对应测试。
- 移除 `spec-docs-tracking-control` capability(其「文档永远 tracked」语义并入 `sdd-document-lifecycle`)。

## [0.1.0] - 2026-07-14

首个可用版本:多需求并行开发 + spec 文档托管 + PR/MR 流程标准化的 10 命令工作流。

### Added

- 10 个 `/speccode:*` slash 命令:`init`、`start`、`develop-start`、`develop-complete`、`finish`、`status`、`display-merge-trunk`、`display-rebase-trunk`、`display-reset-to-trunk`、`reset`。
- trunk / display / feature / worktree 四层分支拓扑;spec 文档在 display 与 feature 分支 tracked、在 trunk 不跟踪。
- `.speccode/` 配置目录:`config.json` 静态全局配置、`state/features/<type>__<slug>.json` 按 feature 状态文件、`backup/` 本地文档备份区。
- 对账算法:涉及 worktree 的命令入口扫描 `git worktree list` ↔ `state/features/`,自动补齐/标记不一致,并把 `pr_open` 推进为 `completed`。
- `wait_for_pr_merge` 共享原语:30s 轮询 PR/MR,30min 超时;超时/中断写 `pending_operation` 供 `--resume` 续跑。
- 「文档剥离四步走」与 finish 阶段 `commit --amend` 折叠:保证 trunk 上功能提交为单一语义 commit,display reset 不误删文档。
- GitHub / GitLab remote 探测,自动选择 `gh` / `glab` CLI,无 CLI 时降级为打印等效命令。

[Unreleased]: https://github.com/vip-pan/speccode/compare/v0.9.7...HEAD
[0.9.7]: https://github.com/vip-pan/speccode/compare/v0.9.6...v0.9.7
[0.9.6]: https://github.com/vip-pan/speccode/compare/v0.9.5...v0.9.6
[0.9.5]: https://github.com/vip-pan/speccode/compare/v0.9.4...v0.9.5
[0.9.4]: https://github.com/vip-pan/speccode/compare/v0.9.3...v0.9.4
[0.9.3]: https://github.com/vip-pan/speccode/compare/v0.9.2...v0.9.3
[0.9.2]: https://github.com/vip-pan/speccode/compare/v0.9.1...v0.9.2
[0.9.1]: https://github.com/vip-pan/speccode/compare/v0.9.0...v0.9.1
[0.9.0]: https://github.com/vip-pan/speccode/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/vip-pan/speccode/compare/v0.7.3...v0.8.0
[0.7.3]: https://github.com/vip-pan/speccode/compare/v0.7.2...v0.7.3
[0.7.2]: https://github.com/vip-pan/speccode/compare/v0.7.1...v0.7.2
[0.7.1]: https://github.com/vip-pan/speccode/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/vip-pan/speccode/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/vip-pan/speccode/compare/v0.5.1...v0.6.0
[0.5.1]: https://github.com/vip-pan/speccode/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/vip-pan/speccode/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/vip-pan/speccode/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/vip-pan/speccode/compare/v0.2.6...v0.3.0
[0.2.6]: https://github.com/vip-pan/speccode/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/vip-pan/speccode/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/vip-pan/speccode/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/vip-pan/speccode/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/vip-pan/speccode/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/vip-pan/speccode/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/vip-pan/speccode/compare/99797ad...v0.2.0
[0.1.0]: https://github.com/vip-pan/speccode/commit/99797ad
