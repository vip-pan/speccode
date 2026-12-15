---
name: creating-feature
description: "Entry for every change: create a numbered feature worktree from trunk holding only the checklist document; sub-changes then start from creating-worktree (创建 feature) Interact in the user's language; ask when it cannot be determined."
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

创建一个需求的 feature worktree。**所有工作类型的入口**:需求、修复、重构、chore 不论大小、不论是否拆子变更,都从这里开始;feature 分支本身不做实现,只维护清单文档 `speccode/features/<分支名 / 之后的部分>/feature.md`,实现全部在子变更分支(经 `/speccode:creating-worktree` 创建)。

## 前置

0. **lite 门**:按「引擎可用性」锚点段探测;引擎缺失 → 打印「本命令依赖编排引擎(分支编号),lite 模式不可用;已中止,未做任何改动」并中止(不做任何 git 操作)。
1. `speccode read-config --cwd .` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. 取主干名:`speccode default-branch --cwd .` 取 `branch` 字段(下文记作 `<主干>`)。命令不要求当前检出在 `<主干>` 上——它不改变任何既有检出的 HEAD,可以在仓库的任意检出内运行。
3. 取 worktree 根:`<worktree_dir>` = config 的 `worktree_dir` 字段(缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)。`<worktree_dir>` 约定相对**仓库根**(`.speccode/worktrees` 这类相对路径),而 git 把相对路径解析到**当前工作目录**——所以下文所有 `git worktree add` 都写成 `git -C <主仓根> worktree add …`,`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<worktree_dir>` 是绝对路径时 `-C` 不影响结果。`<worktree_dir>` 位于仓库内且未被 `.gitignore` 忽略 → 建议用户把它加入 `.gitignore`(worktree 目录是运行时数据,不进版本库;「仓库内」只比较路径——相对的 `<worktree_dir>` 先按 `<主仓根>` 解析,路径边界按分隔符判(`<主仓根>` 与 `<主仓根>-evil` 不算内);「已忽略」用 `git -C <主仓根> check-ignore -q '<worktree_dir>/'` 判断,带尾斜杠按目录语义,退出码 0 即已忽略);MUST NOT 代用户修改 `.gitignore`。

## 决定类型、标题与分支名

1. 参数直给:命令参数里带 `type`(∈ `{feature, bugfix, refactor, chore}`)、标题或可选 `--id <8位小写十六进制>` 则直接采用;缺 `type` 或标题时就缺的那一项询问。
2. 否则向用户询问类型与标题(给出选项与推荐项);若用户未传 `--id`,一并询问是否属于多仓同一需求、需要复用已有 `feature-id`(默认新建随机编号;多仓兄弟仓传入已有 8 位小写十六进制编号)。标题只含 `[a-z0-9-]` 且首尾为字母或数字(ASCII),建议给 2–4 个单词;用户给的是中文或其他不合规写法时,请用户换一个,不做自动转写。
3. 取编号:未指定 `--id` 时运行 `speccode new-branch-id --cwd .` 取 `id` 字段;指定 `--id <id>` 时运行 `speccode new-branch-id --cwd . --id <id>` 校验格式与本仓本地/远端引用唯一性并取 `id` 字段。`ok:false` → 原样报告 error 并退出(显式 `--id` 非法或已占用时 MUST NOT 静默回退为随机编号)。
4. 拼分支名 `<type>/<id>-<标题>` 并校验:`speccode parse-branch --cwd . --branch <分支名>` 的 `kind` 必须为 `feature`;`ok:false` 或 kind 不符 → 打印「分支名 <名字> 不合法:<error>」,请用户换标题后重试,MUST NOT 静默改写标题。
5. 分支已存在(`git show-ref --verify --quiet refs/heads/<分支名>` 退出码 0)→ 提示该需求已存在、给出它的 worktree 路径(`git worktree list` 里分支名相同的一行),退出。

## 创建

1. `git -C <主仓根> worktree add <worktree_dir>/<分支名> -b <分支名> <主干>`(`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`<worktree_dir>` 约定相对仓库根,而 `git worktree add` 把相对路径解析到**当前工作目录**,所以必须用 `-C <主仓根>` 把路径锚定在主仓根——否则从别的检出或子目录运行时 worktree 会建错位置、脱离托管目录。父目录不存在时 git 会自动创建)(第 1 步建好 worktree 之后任一步失败:报告做到了哪一步,MUST NOT 自行回滚或删除已建的 worktree——半截创建由 `/speccode:status` 总览列为「未登记的 worktree」,是设计的发现路径)。
2. 在新 worktree 里创建清单文档。先确定它的路径:`<worktree 路径>` = `<worktree_dir>` 是绝对路径时取 `<worktree_dir>/<分支名>`,否则取 `<主仓根>/<worktree_dir>/<分支名>`(必须拼成绝对路径——下面的 `git -C` 会把相对路径解析到当前工作目录)。复制本 skill 目录下的 `feature-template.md` 到 `<worktree 路径>/speccode/features/<分支名 / 之后的部分>/feature.md`;把标题行里的占位符 `<分支名 / 之后的部分>` 换成实际值;把概要段的目标、动机、范围、不做四条填成探索结论(exploring 交来的素材;没有素材就各写一句「待补充」并提示用户补全),多仓需求把「关联仓库」填上兄弟仓库、主仓/契约锚点与建议合并顺序(单仓留空或写「无」);把变更记录里的 `<创建日期>` 换成当天日期。**预填子变更状态表**:素材的「范围」里逐条列出的、属于本 feature 的子变更标题(多个独立需求逐个创建 feature 时,每个 feature 只带属于它自己的那几条),每个在「子变更状态表」追加一行 `| <编号>-<子标题> | — | — | planned | <一句话说明,素材里有则用,否则写「待补充」> |`(有依赖时把第三列改为依赖项,跨仓依赖写作 `<repo>:<sub-slug>`;子标题只含 `[a-z0-9-]` 且首尾为字母或数字,不合法的先请用户改;`<编号>` 是本 feature 的编号,`<编号>-<子标题>` 就是将来的分支 slug);只有一个子变更时照旧写这一行,标题取本需求的标题(单子变更复制父标题);素材里没有列出任何子变更时不预填,表保持为空。然后在该 worktree 内提交:
   ```bash
   git -C <worktree 路径> add speccode/features/<分支名 / 之后的部分>/feature.md
   git -C <worktree 路径> commit -m "docs(speccode): feature <分支名 / 之后的部分> - checklist" -- speccode/features/<分支名 / 之后的部分>/feature.md
   ```
3. 触发 onFeatureCreated 钩子:
   ```bash
   echo '{"command":"creating-feature","feature_branch":"<分支名>","worktree_branch":"<分支名>"}' | speccode run-hook --cwd . --event onFeatureCreated
   ```
   输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。
4. 打印:feature 已创建,`Feature-ID: <id>`,worktree 在 `<worktree 路径>`,清单在 `speccode/features/<分支名 / 之后的部分>/feature.md`;多仓接力提示:兄弟仓可运行 `/speccode:creating-feature <type> <title> --id <id>` 复用同一编号;请 `cd` 过去,经 `/speccode:creating-worktree` 创建第一个子变更(单个子变更会沿用本需求的标题)。

## 创建时推送

- 创建时 MUST NOT 推送远端:分支此刻只有一个文档提交,推送留到 `/speccode:finishing-feature` 发 PR 时(或用户明确要求)。

## 完成后引导

手动模式询问是否执行 `/speccode:creating-worktree`(在新建的 feature worktree 内);auto 模式自动衔接;判断依据不充分 MUST 询问。

## 护栏

- MUST NOT 在主仓(或任何既有检出)里 `git checkout -b`、`git checkout <分支名>` 或 `git push`。
- 标题不合法时 MUST 原样转述引擎的 error,不改写、不截断、不转写用户的标题。
- 显式 `--id` 格式不合法或在本仓已占用时 MUST 原样转述引擎的 error 并退出,MUST NOT 静默回退为随机编号。
- 既有检出的 HEAD 与工作区 MUST 保持不变。
