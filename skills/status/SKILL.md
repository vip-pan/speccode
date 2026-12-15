---
name: status
description: "Read-only, location-aware progress report derived from git and the checklists: your own sub-change inside its worktree, the feature's checklist (rows, trailers, pending confirmations, in-flight worktrees, test branch) inside a feature, the in-flight features elsewhere (状态总览) Interact in the user's language; ask when it cannot be determined."
---

> **引擎可用性(lite 探测)**:命令开始时运行 `command -v speccode`——在场则一切照本命令正文调用引擎;不在场(lite 模式)则本命令内的 `speccode <verb>` 调用按下列降级表替换,其余步骤照常执行:
>
> - `read-config` → `cat "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.speccode/config.json"`(主仓根定位;文件缺失 = 未初始化,按各命令的未初始化分支处理)
> - `write-config` → 仅 init / reset:手写或手改 config(JSON 数行,可 review);其余写类 verb 不可用
> - `plugin-root` → 本 skill 目录的上两级(`<skill base>/../..`;宿主加载 skill 时报告的 base directory)
> - `default-branch` → `git symbolic-ref --short refs/remotes/origin/HEAD`(剥 `origin/` 前缀),失败则依次 `git rev-parse --verify -q refs/heads/main`、`refs/heads/master`,全败兜底 `main`
> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)
> - `backup-config` → `cp` 主仓根 `.speccode/config.json` 为同目录 `config.json.bak.<timestamp>`(时间戳同引擎:`date -u +%Y-%m-%dT%H-%M-%S.000Z`,文件名即时间序;只保留最新 5 份;config 不存在则跳过)
> - `query-pr` / `repo-merge-config` / `new-branch-id` / `parse-branch` → **编排不可用**:lite 模式不支持并行编排;依赖之的命令中止并提示安装引擎(`npm i -g speccode` 或宿主 PATH shim)后重跑

显示 speccode 当前状态:按**当前位置**自适应,数据全部来自 git 与清单文档,只读,无副作用:MUST NOT 调用任何写 verb,MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。派生报告末尾一行 config 摘要:`trunk / pr_tool`(lite 也打印)。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;lite 模式(无引擎)下本命令照常运行,输出与完整模式相同——派生报告是纯 git 与清单;`<default-branch>` 按锚点段降级;`<worktree_dir>` 直接读 config(两种模式同一规则,见第 2 步)。
   **跨仓只读分流(显式参数)**:显式 `--repos` 或 `--id`(含自然语言等价输入)进入跨仓只读汇总,完成即返回;无参数保留原流程。仅 `--id` 时过滤当前仓并提示可加 `--repos`;仅 `--repos` 时默认取当前受管 feature 或子变更的父标识并注明来源,否则按各仓在飞标识并集分组。显式 `--id` 必须是 8 位小写十六进制,非法则停止,不扩大范围。只读显式路径,不读写全局注册表,不持久化路径,不扫描其他目录,不要求同标题。
   lite 同效:逐仓使用 `git -C "<repo>"`,路径不可访问、非仓库、未初始化或清单损坏标异常行并继续。逐仓解析主仓根、配置、默认分支,复用前置 3–5,先排除清单列收录的子变更,再按父标识匹配;不得仅凭分支名认领。无在飞匹配时用 `git -C "<repo>" ls-tree -r --name-only <default-branch> -- speccode/archive/`,仅匹配 `speccode/archive/*-<id>-*-feature/feature.md` 标「已归档 / 已交付」,查无则记无匹配,默认分支不可读标无法核验。不 fetch、不切分支、不写清单。按标识分组,逐仓报告仓库、Feature 分支、done/总数、待确认与跨仓来源、跨仓依赖、测试分支和下一步。底部合计在飞行的 done/总数、待确认数,列出全部 done/cancelled、done 均有精确 trailer 且无待确认的可收尾仓库,以及关联仓库中的上线顺序;异常、无匹配和已归档行不计入分母。
   以上分流完成即返回;无 `--repos` / `--id` 时才继续第 1–6 步。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. 取主仓根与分支:`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`(键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值);`speccode default-branch --cwd .` 取 `branch` 记作 `<default-branch>`;当前分支 `<当前分支>` = `git rev-parse --abbrev-ref HEAD`,其 `/` 之后的部分记作 `<当前 slug>`。凡向 git 传路径一律 `git -C <主仓根>` 与绝对路径;读清单一律从分支上读:`git -C <主仓根> show <分支>:speccode/features/<slug>/feature.md`,MUST NOT 读工作区里的副本。
3. **清单解析**(三处共用;清单不存在 → 相应段落标「无清单」;某段缺失 → 该段按空处理并提示「清单缺该段」):「子变更状态表」的数据行(不含表头与分隔行;5 列:子变更 / 分支 / 依赖 / 状态 / 说明,列值两端空白去掉;分支列 `—` = 尚未开工);「变更记录」段里以 `- [ ]` 开头的行 = 待确认条目,归属 = 紧跟复选框的括号标签 `(<子 slug>)`(编号 feature 即 `<父编号>-<子标题>`,旧式即 `<slug>`;`<父编号>` = `<父 slug>` 开头的 8 位十六进制),没有标签 = feature 级——MUST NOT 用正文里的子变更名推断归属;`- [x]` 开头的行 = 已确认(正文以「已驳回:」开头的为已驳回,同样算已确认)。
4. **在飞 feature**(总览与位置判定共用):`git -C <主仓根> for-each-ref refs/heads --format='%(refname:short)'` 列出的本地分支里,`git -C <主仓根> cat-file -e <分支>:speccode/features/<slug>/feature.md` 成功的(`<slug>` = 分支名 `/` 之后的部分;`test/<default-branch>` 不算)为候选;候选里出现在任一候选清单「子变更状态表」分支列的,是子变更而不是 feature——单子变更沿用父标题,它的分支在同一个路径下带着父清单的副本,MUST NOT 算作在飞 feature;其余即在飞 feature。已归档的 feature 因分支上不再有清单而不在列,MUST NOT 列出。
5. **落地判定**:`git -C <主仓根> log <feature 分支> --grep='^Speccode-Sub: <分支>$' --format=%h` 非空 = 该行分支已落地(行首行尾锚定的正则——MUST NOT 用 `--fixed-strings`,那仍是子串匹配);一致性 = 清单行状态与 trailer 是否互相印证(`done` ⟺ 有 trailer;分支列为 `—` 的行视为无 trailer),与 finishing-feature 门禁同一套判定,本命令只报告、不阻止。
6. **位置判定**(按清单推导):第 4 步的某个在飞 feature 的清单分支列含 `<当前分支>` → **子变更内**(那个 feature 即 `<feature 分支>`;多于一个 → 全部列出并请用户选);否则,`git -C <主仓根> cat-file -e <当前分支>:speccode/features/<当前 slug>/feature.md` 成功 → **feature 内**(编号 feature 与旧式集成分支同一规则;单子变更的 worktree 虽带着父清单的副本,已先被上一条判为子变更内);否则 → **总览**。在 `test/<default-branch>` 的测试 worktree 里运行 → 说明「这是测试 worktree,可丢弃」,按**总览**显示。

## 子变更内(在子变更 worktree 里运行)

从 feature 分支上读清单(`<父 slug>` = `<feature 分支>` 的 slug 段),报告:

1. **本子变更**:`<子 slug>`(编号路径 = `<父编号>-<子标题>`,旧式 = `<当前 slug>`);清单行状态;是否已落地(第 5 步);变更文档是否已归档(当前 worktree 里 `speccode/archive/*-<子 slug>/` 存在)或仍在 `speccode/changes/<子 slug>/`(两者都没有 → 标「无变更文档」);带本子变更标签的待确认条目逐条列出。
2. **父清单**:状态表全部行;全部待确认条目(标注归属)。
3. **下一步**:行 `planned` → 经 `/speccode:creating-worktree` 开工;`in_progress` 且变更文档未归档 → 继续文档链(propose → plan → 执行 → syncing → archiving);已归档未落地(非 `testing` 行)→ 可选 `/speccode:testing`,再 `/speccode:finishing-worktree`(有待确认条目先确认或驳回);`testing` → 测试分支里,通过后 `/speccode:finishing-worktree`;已落地 → `/speccode:finishing-worktree --resume` 完成清理(分支与 worktree 已清理时无法在本 worktree 内运行)。

## feature 内(在 feature worktree 或旧式集成分支的检出上运行)

`<feature 分支>` = `<当前分支>`,`<父 slug>` = `<当前 slug>`;清单从 feature 分支上读(不用工作区副本)。报告:

1. **进度**:各状态的行数与行,`done` / 总行数。
2. **一致性**:每个 `done` 行是否有 trailer;本 feature 的 trailer 是否都有对应的 `done` 行(编号 feature 只核对以 `worktree/<父编号>-` 开头的分支名,旧式集成分支限定 `origin/<default-branch>..<feature 分支>`——`origin/<default-branch>` 不存在时改用本地 `<default-branch>`,两者都没有则一致性一项标「无法核对范围」(只读命令不 fetch);反向检查的命令是 `git -C <主仓根> log <feature 分支> --format='%(trailers:key=Speccode-Sub,valueonly)'`(旧式集成分支把 `<feature 分支>` 换成 `origin/<default-branch>..<feature 分支>`,没有远端引用时 `<default-branch>..<feature 分支>`));不一致逐条列出,提示「先经 `/speccode:finishing-worktree --resume` 补齐」。
3. **待确认条目**:全部,逐条标注归属(括号标签 / feature 级),给出数量;并说明门禁:子变更落地前其带标签的待确认条目必须清零(`finishing-worktree`),发 PR 前全表必须清零(`finishing-feature`)。
4. **在飞的子变更 worktree**:`git -C <主仓根> worktree list --porcelain` 里分支名等于清单分支列的那些,各自路径;清单行不是 `done` / `cancelled` 而没有 worktree 的 → 标「无 worktree」,分支列 `—` 的行标「尚未开工」。
5. **测试分支**:`<测试分支>` = `test/<default-branch>`;`git -C <主仓根> rev-parse --verify --quiet <测试分支>` 失败 → 「无」;存在 → `git -C <主仓根> branch --merged <测试分支>` 与清单分支列的交集 = 已包含的子变更(`--merged` 只列 tip 已在测试分支里的分支——合入后又有新提交的子变更分支不在列表里);测试 worktree 是否检出。
6. **下一步**(按顺序取第一条命中的):有待确认条目 → 先确认或驳回;有 `planned` 行 → 下一个子变更经 `/speccode:creating-worktree`;有未落地行 → 推进其文档链、`/speccode:testing`、`/speccode:finishing-worktree`(`testing` 行且分支仍在 → 测试通过后 `/speccode:finishing-worktree`,或重跑 `/speccode:testing`;分支列有分支名而 `git -C <主仓根> rev-parse --verify --quiet <分支>` 失败 = 已被丢弃:要放弃就按清单「约定」改行 `cancelled` 并写带标签的记录条目,要继续就经 `/speccode:creating-worktree` 重开);全部 `done` / `cancelled` 且无待确认 → `/speccode:finishing-feature`。

## 总览(trunk 或其他位置)

每个在飞 feature(第 4 步)一行:分支名、`done` / 总行数、待确认数、检出情况(`git -C <主仓根> worktree list --porcelain` 里该分支的那一行——旧式集成分支检出在主仓 → 「主仓」;没有 → 「未检出」);其下缩进列出属于它的子变更 worktree(分支名在该 feature 清单分支列里的),没有则不列。然后一行测试分支(存在与否;存在则列出它已包含的在飞子变更分支——`git -C <主仓根> branch --merged <测试分支>` 与各在飞 feature 清单分支列的交集)。`<worktree_dir>/test/` 的测试 worktree 与在飞 feature 自己的 worktree 不算未登记(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径,比较前两边取 realpath);`git -C <主仓根> worktree list --porcelain` 里路径在 `<worktree_dir>` 下、却不属于任何在飞 feature 的 worktree → 单独一行「未登记的 worktree」提示。没有在飞的 feature → 打印「当前没有在飞的 feature」。

## 护栏

- 只读:MUST NOT 调用任何写 verb,MUST NOT 改清单,MUST NOT 改变任何检出的 HEAD。
- 清单一律从分支上读(`git show`),MUST NOT 读工作区副本;待确认条目的归属只看括号标签。
- 在测试 worktree 里运行按总览显示,并说明它可丢弃。
