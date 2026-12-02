# lite-degradation Specification

## Purpose

无引擎(`speccode` 不在 PATH)时 prose 核心的可用性契约:读类命令直读文件完整可用,编排命令显式拒绝并引导安装,hooks 静默跳过,SDD 家族经伴生脚本天然可用——无一处假装等价。

## Requirements

### Requirement: 引擎可用性锚点段

每个含引擎 verb 调用的 skill(正文出现 `speccode <verb>` 调用形态者——反引号内联形态,或围栏代码块里行首(可带缩进)或管道之后带 `--cwd` 的命令行;`/speccode:` 命令名引用不计)SHALL 在 frontmatter 之后、首个 `##` 标题之前包含**同一段逐字一致**的「引擎可用性」锚点段(9 行),内容 MUST 包含:探测命令 `command -v speccode`;读类降级表(read-config → cat 主仓根 `.speccode/config.json`);写类降级(write-config → 仅 init / reset 手写或手改 config 例外);`plugin-root` → 宿主报告的 skill 目录上两级;`default-branch` → git 三连(symbolic-ref origin/HEAD → 本地 main → 本地 master);`run-hook` → 静默跳过;`backup-config` → `cp` 主仓根 `.speccode/config.json` 为同目录 `config.json.bak.<timestamp>`(时间戳同引擎格式 `date -u +%Y-%m-%dT%H-%M-%S.000Z`,文件名即时间序;只保留最新 5 份;config 不存在则跳过);编排类(`query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch`)不可用 + 安装引导(`npm i -g speccode` 或宿主 PATH shim)。`worktree_dir` 不在降级表里:引擎模式与 lite 模式同一规则——命令正文直接读 config 的 `worktree_dir`,缺省 `.speccode/worktrees`(相对仓库根),没有对应的 verb。主仓根定位 = `dirname $(git rev-parse --path-format=absolute --git-common-dir)`、worktree 根 = `git rev-parse --show-toplevel`(纯 git,POSIX 一行)。零引擎调用的 skill MUST NOT 含锚点段。调用判定 MUST 同时覆盖内联与围栏两种形态。锚点段逐字一致性 MUST 由守卫测试钉死(全量比对)。

#### Scenario: 锚点段存在且一致
- **WHEN** 对全部 skills 运行守卫:提取含引擎调用的 skill 的锚点段
- **THEN** 每个含调用的 skill 均含锚点段,且全部锚点段逐字节相等(9 行);零调用 skill(verification-before-completion / dispatching-parallel-agents;test-driven-development 因 `$(speccode plugin-root …)` 模板引用实际携带锚点)不含

#### Scenario: 读类 lite 直达
- **WHEN** 引擎不在 PATH,执行命令前置步骤里的 read-config 等价物
- **THEN** 按锚点段降级表 `cat` 主仓根 `.speccode/config.json`;文件不存在视为未初始化,按各命令的未初始化分支处理

#### Scenario: hooks 静默
- **WHEN** lite 下命令到达 run-hook 调用点
- **THEN** 按 anchor 段跳过,命令继续;不产生错误(warn-only 语义的 lite 等价)

#### Scenario: 备份在 lite 下可用
- **WHEN** lite 下 init 二次执行或 reset 到达备份步骤
- **THEN** 按锚点段降级为 `cp` 生成 `config.json.bak.<timestamp>`,同前缀只保留最新 5 份

#### Scenario: worktree_dir 两种模式同一规则
- **WHEN** 任一需要 `<worktree_dir>` 的命令取它的值
- **THEN** 引擎在场与否都直接读 config 的 `worktree_dir`,缺省 `.speccode/worktrees`,不调用任何 verb

#### Scenario: 围栏内的引擎调用也算调用
- **WHEN** 某 skill 正文只在 bash 围栏里出现 `echo '…' | speccode run-hook --cwd . --event …`、没有任何反引号内联调用
- **THEN** 守卫 MUST 把它判为含引擎调用的 skill,要求它携带锚点段

### Requirement: 编排命令的 lite 拒绝

creating-feature / creating-worktree / finishing-worktree / finishing-feature 四命令在探测到引擎缺失时 SHALL 在步骤开头打印「本命令依赖编排引擎(<原因>),lite 模式不可用;已中止,未做任何改动」并中止——`<原因>` 按命令如实给出,只列引擎能力:creating-feature、creating-worktree、finishing-worktree 为「分支编号」(`new-branch-id` / `parse-branch`),finishing-feature 为「分支编号 / PR」(另需 `query-pr` / `repo-merge-config`);「清理」MUST NOT 出现在原因里——清理按 `worktree_dir` 的路径规则进行,是纯 git;MUST NOT 提供半套 worktree/PR 的手动替代步骤(那会制造无法收尾的分支)。status 与 testing 命令在 lite 下照常运行:派生报告与测试分支循环的核心是纯 git 与清单,按锚点段降级表取 config 与主干名。init 与 reset 在 lite 下照常运行:`write-config` 降级为仅 init / reset 的手写、手改例外、`backup-config` 降级为 `cp`,pr_tool 由 `git remote get-url origin` 与 `command -v <猜测的 CLI>` 判定,`repo-merge-config` 不可用时跳过 squash 设置探测。

#### Scenario: creating-worktree lite 中止
- **WHEN** 引擎缺失时执行 /speccode:creating-worktree
- **THEN** 打印中止语并退出;无 git worktree / 分支被创建

#### Scenario: 拒绝语按命令如实
- **WHEN** 审计四个编排命令的 lite 拒绝语
- **THEN** 只有 finishing-feature 的原因含「PR」,四个原因都不含「清理」,与上表一致;四句的其余部分逐字相同

#### Scenario: status lite 只读
- **WHEN** 引擎缺失时执行 /speccode:status
- **THEN** 命令以 git 命令(log / worktree list / show)与清单文档汇总只读信息,输出与完整模式相同

#### Scenario: init 与 reset lite 可用
- **WHEN** 引擎缺失时执行 /speccode:init 或 /speccode:reset
- **THEN** 命令按锚点段降级完成手写 / 手改 config、`cp` 备份与 pr_tool 判定(init 跳过 squash 探测),不中止

#### Scenario: 无半套编排
- **WHEN** 审计四个编排命令的 prose
- **THEN** 不存在「手动建 worktree 后手工收尾」或「手动合并后手工回写」类替代步骤

#### Scenario: 文档流命令的 lite F 绑定
- **WHEN** lite 模式下执行 proposing / brainstorming / writing-plans / applying / executing-plans / subagent-driven-development / syncing / archiving 的分支绑定步骤(引擎路径与 lite 路径相同)
- **THEN** 命令 MUST 降级为 `git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出)——文档流在 lite 下完整可用

