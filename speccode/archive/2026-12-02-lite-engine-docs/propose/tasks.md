# Tasks: lite-engine-docs

> 计划阶段(writing-plans)把下面每个条目展开成带代码块与验证命令的步骤;prose 与文档改动以确定性脚本或整文件替换为主,锚点先核对再写。基线:主仓全量 255(集成分支 `feature/git-native-flow` @ `75bd82d` + 清单回写)。

## A. 测试先行

- A1 新增 `tests/docs-alignment.test.mjs`(设计 D7):README EN/CN 段数与逐段对齐、DESIGN EN/CN §1–§14 与 ToC 对齐、四份文档的命令表恰为 23 个命令、门面文档不含退役词汇与被删 verb 名、不含版本号与测试数量字面量、README Install 段的 lite 速览表与深链、DESIGN §11 的四个中止命令、GIF / tape 存在且两版引用同一 GIF。先红后绿。
- A2 既有守卫重钉:verb 表恰 11、MCP tool 恰 10、`CONTRACT_VERSION` 4;锚点段 9 行(换行后 21 个 skill 逐字一致,remove-state-memory 守卫里的 ANCHOR 钉子随之改);prose 替代处的钉子(六个 skill 的 `<worktree_dir>` 取法、init 的 `speccodeDir` / pr_tool 探测 / 下一步提示、reset 的 `speccodeDir` 与拒绝语、四个命令各自的 lite 拒绝语、十个载荷里带 `<W>` 的命令的 `<W>` 定义);`worktree_dir` 缺省值在全部 skill 与门面文档里一致。
- A3 删除被删 verb / 函数的测试用例:`resolve-speccode-dir`、`resolve-worktree-dir`、`detect-remote` 的 CLI / MCP 用例,`resolveWorktreeDir` / `worktreeDirIgnoreState` / `isPathInside` / `detectPrToolFromUrl` / `isInstalled` 的单测;被删 verb 经 CLI 返回 `unknown verb`、经 MCP 返回 `-32602 unknown tool` 的钉子补进终集守卫。

## B. 引擎与 skills(确定性脚本)

- B1 引擎:`lib/verbs.mjs` 删三个 verb 与两处 import,`lib/mcp.mjs` 删三个 tool 定义,`lib/contract.mjs` 契约 3 → 4(注释写明覆盖范围),`lib/detect.mjs` 删 `resolveWorktreeDir` / `worktreeDirIgnoreState` / `isPathInside` / `DEFAULT_WORKTREE_DIR`,`lib/prtool.mjs` 删 `detectPrToolFromUrl` / `isInstalled`;`initialize.instructions` 自报契约 4。
- B2 锚点段换一行(仍 9 行):21 个 skill 逐字同步(以 `proposing` 为基准),删 `resolve-worktree-dir` 行、加 `backup-config` 降级行。
- B3 prose 替代(设计 D3):creating-feature、creating-worktree、finishing-worktree、reset、status、testing 的 `<worktree_dir>` 取法;init 的 `speccodeDir`、pr_tool 探测、`worktree_dir` 的 gitignore 提示、下一步提示;reset 的 `speccodeDir` 与拒绝语;四个编排命令的 lite 拒绝语;八个文档流命令与两个代码审查命令的 `<W>` 定义。
- B4 `AGENTS.md`:verb / tool 计数、常用命令示例、风险编号 R1-R15、门面守卫一句话、lite 一句话边界。

## C. 门面文档(每份一个任务,中英成对提交)

- C1 `README.md` + `README_CN.md`:按设计 D4 逐节改写(保留段落:前置依赖、理念、文档地图、License;外科手术:Install、Quickstart、What Lands、Why、Commands、Compare、git clean、Contributing;重写:Basic Workflow、See It in Action 的 transcript、Two-Layer Branch Topology)。
- C2 `docs/DESIGN.md` + `docs/DESIGN_CN.md`:按设计 D5 逐节改写(§2、§3、§4、§5、§6、§7、§8、§9、§10、§11、§14;ToC 同步 §8 标题)。
- C3 demo:`docs/assets/demo.tape` 重写 fixture,vhs 重录 `demo.gif`,核对 README transcript 与 GIF 帧一致、GIF 与 caption 无版本号 / 测试数量。
- C4 `CONTRIBUTING.md`、`support/speccode-workflow/SKILL.md`、`references/host-mapping/*.md` 升级提示、`CHANGELOG.md`。
- C5 门面守卫全绿(A1 / A2);双语审查者逐段核对两版对齐与事实。

## D. 规格

- D1 八份 delta 经 syncing 合并(proposal「Modified Capabilities」);Purpose 段落里的计数 / verb 清单手改并在执行记录注明;合并后复验:主规格无被删 verb 名、「24 命令」「14 个事件」「三段」等过期计数清零。
- D2 archiving → 停在 finishing-worktree 之前(用户说「下一步」再落地);落地后清单 8/8 done,`/speccode:finishing-feature` 可收尾。

## E. 验证

- E1 全量测试(数量由计划给出)、lite 与 frontmatter 守卫、docs 对齐守卫;`node bin/speccode.mjs contract-version` 报 4;被删 verb 的 CLI / MCP 回应。
- E2 从基线提交回放整份计划,与提交树逐字节一致;文档任务的「只看计划回放」= 脚本输出与提交的文档逐字节一致。
- E3 变异抽样:锚点逐字一致性、四个拒绝语、`<worktree_dir>` 取法、docs 对齐守卫的每条断言各至少一个变异体被杀。
