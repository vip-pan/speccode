---
name: creating-worktree
description: "Add a sub-change to a feature: cut a numbered worktree branch from the feature branch (or a legacy sub-branch from an older integration parent), register its state and write the checklist row (创建子变更) Interact in the user's language; ask when it cannot be determined."
---

> **引擎可用性(lite 探测)**:命令开始时运行 `command -v speccode`——在场则一切照本命令正文调用引擎;不在场(lite 模式)则本命令内的 `speccode <verb>` 调用按下列降级表替换,其余步骤照常执行:
>
> - `read-config` → `cat "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.speccode/config.json"`(主仓根定位;文件缺失 = 未初始化,按各命令的未初始化分支处理)
> - `read-memory --branch <F>` / `list-memory` → `cat` / `ls` 记忆文件(分支键 `<type>/<slug>` 编码为文件名 `<type>__<slug>.md`;分支记忆位于其 worktree 的 `.speccode/memory/`,保留键与 `_exploring__<topic>` 位于主仓 `.speccode/memory/`)
> - `write-memory` → 手动编辑对应文件(单分支假设;append 语义 = 文件末尾补一行)
> - `write-config` → 仅 init:手写最小 config(JSON 数行,可 review);其余写类 verb 不可用
> - `plugin-root` → 本 skill 目录的上两级(`<skill base>/../..`;宿主加载 skill 时报告的 base directory)
> - `default-branch` → `git symbolic-ref --short refs/remotes/origin/HEAD`(剥 `origin/` 前缀),失败则依次 `git rev-parse --verify -q refs/heads/main`、`refs/heads/master`,全败兜底 `main`
> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)
> - `reconcile` / state 读写 / PR / 清理 → **编排不可用**:lite 模式不支持并行编排;依赖之的命令中止并提示安装引擎(`npm i -g speccode` 或宿主 PATH shim)后重跑

给当前 feature 增加一个子变更。实现在子变更分支上进行;feature 分支本身只维护清单文档。**先经 `/speccode:creating-feature` 建好 feature**,再运行本命令。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;引擎缺失 → 打印「本命令依赖编排引擎(state/对账/PR),lite 模式不可用;已中止,未做任何改动」并中止(不做任何 git/state/记忆操作)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. `speccode reconcile --cwd . --advance-pr`;`conflicts` 非空 → 报告并退出(恒应为空,出现即异常);`orphans` 非空 → 告知用户,不阻断。
3. 取 worktree 根:`speccode resolve-worktree-dir --cwd .` 取 `dir` 字段(下文记作 `<worktree_dir>`);`ok:false` → 报告 error 并退出。`<worktree_dir>` 约定相对**仓库根**(`.speccode/worktrees` 这类相对路径),而 git 把相对路径解析到**当前工作目录**——所以下文所有 `git worktree add` 都写成 `git -C <主仓根> worktree add …`,`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<worktree_dir>` 是绝对路径时 `-C` 不影响结果。下文写进 state 的「新 worktree 的绝对路径」=`<worktree_dir>` 是绝对路径时取 `<worktree_dir>/…`,否则取 `<主仓根>/<worktree_dir>/…`。

## 判定路径

当前检出的分支先经 `speccode parse-branch --cwd . --branch <当前分支>` 解析,再按顺序判定,命中即停:

1. **编号路径**:`kind` 为 `feature` → 走「编号路径」。此时命令 MUST 运行在该 feature 的 worktree 内(参数只接受子变更标题,分支名由命令拼出)。
2. **在子变更 worktree 内**:`kind` 为 `sub` → 打印「本命令在 feature worktree 内运行;子变更分支上不做这一步,清单只在 feature worktree 里修改」,MUST NOT 走旧式路径、MUST NOT 创建任何分支,退出。
3. **旧式路径**:否则在 reconcile 返回的 `features` 里找 `kind: "integration"` 且分支名经 `parse-branch` 解析为 `kind: "legacy"` 的条目:0 个 → 报错「未找到 feature:请先 `/speccode:creating-feature`」并退出(MUST NOT 从 trunk 直接切出);恰好 1 个 → 打印「检测到旧式父实体 <分支>,将从其当前 head 切出」并经用户确认;≥2 个 → 向用户提问列出供选(给出选项)。走「旧式路径」。

## 编号路径

1. **父编号与父标题**:「判定路径」里 `speccode parse-branch --cwd . --branch <当前分支>` 的结果,`id` 即 `<父编号>`、`title` 即 `<父标题>`(不要从清单标题行或分支名里手工切分——标题自身可以含 `-`)。
2. **清单**:取 feature worktree 的根:`<feature worktree 根>` = `$(git rev-parse --show-toplevel)`(命令在 feature worktree 内运行,但可能在其子目录里,所以一律用绝对路径)。清单文件是 `<feature worktree 根>/speccode/features/<父编号>-<父标题>/feature.md`;文件不存在 → 报错「清单缺失:请先在 feature worktree 内补建清单」并退出,MUST NOT 当作空表。读它的「子变更状态表」,记下各行(子变更列去掉 `<父编号>-` 前缀即子标题、分支列、状态列)。
3. **标题**:参数直给则采用;未给时按表里的 `planned` 行决定——恰有一个 `planned` 行(不论是否还有已开工的行)→ 直接取该行的子标题(单子变更的 feature 这一行即父标题),MUST NOT 询问;一个也没有且表为空(没有预填)→ 直接取 `<父标题>`,MUST NOT 询问;一个也没有但表非空(计划内的子变更都已开工,再加的是计划外的)→ 向用户询问新子变更的标题(给出选项与推荐项),MUST NOT 静默取 `<父标题>`(计划外的子变更,名字由用户定);有两个及以上 `planned` 行 → 向用户提问列出这些行供选(给出选项),MUST NOT 自行挑一个。
4. **分支名**:`worktree/<父编号>-<标题>`,校验 `speccode parse-branch --cwd . --branch <分支名>` 的 `kind` 必须为 `sub`;`ok:false` 或 kind 不符 → 打印「分支名 <名字> 不合法:<error>」,请用户换标题后重试,MUST NOT 静默改写。分支已存在 → 提示并退出。
5. **创建**:`git -C <主仓根> worktree add <worktree_dir>/worktree/<父编号>-<标题> -b <分支名> <当前 feature 分支>`(`<主仓根>` 的取法与相对路径的说明见「前置」第 3 步)。
6. **清单回写**:编辑步骤 2 的清单文件的「子变更状态表」。行以「子变更」列定位:子变更列等于 `<父编号>-<标题>` 的行即本子变更的行——已有(它是 `planned` 行)→ 把状态改成 `in_progress`、把分支列填上 `<分支名>`,说明列保留预填时的内容(参数直给了说明则改写之,依赖同理);没有 → 追加一行 `| <父编号>-<标题> | <分支名> | <依赖,参数直给则用之,否则 —> | in_progress | <说明,参数直给则用之,否则「待补充」> |`。提交到 feature 分支(带路径限定,免得把该检出里别的暂存内容一并带走):
   ```bash
   git -C <feature worktree 根> add speccode/features/<父编号>-<父标题>/feature.md
   git -C <feature worktree 根> commit -m "docs(speccode): checklist <父编号>-<父标题> - start <父编号>-<标题>" -- speccode/features/<父编号>-<父标题>/feature.md
   ```
   回写失败 MUST NOT 回滚已创建的 worktree:报告失败原因并提示手工补行。
7. **子分支 state**:`speccode write-state --cwd . --branch <分支名> --json-stdin`,内容 `{branch: <分支名>, type: "worktree", worktree: <新 worktree 的绝对路径>, merge_target: <feature 分支名>, status: "in_progress", created_at, initial_branch: <feature 分支名>}`。
8. **父实体登记**:读父分支(`<feature 分支名>`)的 state(「前置」第 2 步的 reconcile 结果里该分支的条目),`children` 追加 `{slug: "<父编号>-<标题>"}`(已存在则跳过),经 `speccode write-state --cwd . --branch <feature 分支名> --json-stdin` 读后整写(**仅 slug,不写状态**)。
9. 触发 onWorktreeCreated 钩子:
   ```bash
   echo '{"command":"creating-worktree","feature_branch":"<feature 分支名>","worktree_branch":"<分支名>"}' | speccode run-hook --cwd . --event onWorktreeCreated
   ```
   输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。
10. 编号路径 MUST NOT 承接任何记忆(不调用 `rename-memory`)。

## 旧式路径

供改造前创建的旧式父实体(检出在主仓、无 worktree)继续使用;分支命名、切点与 state 登记与改造前一致,清单回写是新增的,topic 列表选择已随 exploring 停写 topic 而取消:

1. **分支名**:`<type>/<slug>`(`type` ∈ `{feature, bugfix, refactor, chore}`,`slug` 匹配 `^[a-z0-9-]+$`,恰好一个 `/`);参数直给完整分支名则直接采用,否则向用户询问(给出选项与推荐项);非法 → 拒绝并提示合法字符集。
2. **创建**:`git -C <主仓根> worktree add <worktree_dir>/<分支名> -b <分支名> <父实体分支>`(`<主仓根>` 的取法与相对路径的说明见「前置」第 3 步)。
3. **子分支 state**:`speccode write-state --cwd . --branch <分支名> --json-stdin`,内容 `{branch, type: <type>, worktree: <绝对路径>, merge_target: <父实体分支>, status: "in_progress", created_at, initial_branch: <父实体分支>}`。
4. **父实体登记**:读父实体 state(「前置」第 2 步的 reconcile 结果里该分支的条目),`children` 追加 `{slug: "<slug>"}`(已存在则跳过),经 `write-state` 读后整写(**仅 slug,不写状态**)。
5. **清单回写**(清单存在时):先确认 `<主仓根>` 的检出在 `<父实体分支>` 上(`git -C <主仓根> rev-parse --abbrev-ref HEAD`),不在 → 报错「主仓检出不在 <父实体分支> 上,未回写清单」并跳过本步;`<主仓根>/speccode/features/<父 slug>/feature.md` 存在 → 在「子变更状态表」追加一行 `| <slug> | <分支名> | — | in_progress | <一句话说明> |`,提交到父实体分支(带路径限定):
   ```bash
   git -C <主仓根> add speccode/features/<父 slug>/feature.md
   git -C <主仓根> commit -m "docs(speccode): checklist <父 slug> - start <slug>" -- speccode/features/<父 slug>/feature.md
   ```
6. **承接探索结论**(slug=topic 命中时才迁):`speccode rename-memory --cwd . --branch _exploring/<slug> --to <分支名> --json-stdin`(stdin `{}`)。三种结果:ok → 在新 worktree 的分支记忆开头补创建时间;`not found`(主仓没有同名 topic)→ 分支记忆里 exploring 结论段写「无」;`already exists` → 报告并跳过。target 经 state 解析落**本 worktree** 的 `.speccode/memory/`。move 失败不回滚 worktree。
7. 触发 onWorktreeCreated 钩子(payload 同编号路径,`feature_branch` 为父实体分支名)。

## 项目 setup 与基线测试(两条路径相同)

按标记文件执行 setup(`package.json`→`npm install`、`Cargo.toml`→`cargo build`、`requirements.txt`→`pip install`、`pyproject.toml`→`poetry install`、`go.mod`→`go mod download`),随后在新 worktree 内运行基线测试;基线失败 MUST 报告摘要并询问「继续开发还是先行调查」,不擅自继续。

## 完成后引导

worktree 已创建于 `<路径>`,请 `cd` 过去开发。手动模式询问是否执行 `/speccode:proposing`;auto 模式自动衔接;判断依据不充分 MUST 询问。

## 护栏

- MUST NOT 在没有父实体(当前不是编号 feature、state 里也没有旧式父实体)时创建分支——引导 `/speccode:creating-feature`。
- MUST NOT 改变当前检出的 HEAD 或工作区(清单回写的提交除外)。
- 编号路径下 MUST NOT 创建旧式名字的分支;旧式路径只服务于 `kind:"legacy"` 的父实体。
- 标题不合法时 MUST 原样转述引擎的 error,不改写、不转写。
- 清单只在 feature worktree 里修改;从子变更 worktree 运行本命令一律报错退出。
