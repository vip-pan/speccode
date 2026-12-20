---
name: reset
description: "Reset the speccode environment: clear worktrees and retired directories, ask per-field whether to clear config (requires no in-flight worktrees) Interact in the user's language; ask when it cannot be determined."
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

重置 speccode 环境。不接受 `--force`。

## 前置

1. `<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`speccodeDir` = `<主仓根>/.speccode`。`speccode read-config --cwd .` 加载 config(lite 按锚点段 `cat`);完整引擎（检查返回的 config）和 lite（解析原文件）均先检查配置。读取失败、解析失败或现有文件不是 JSON 对象（含数组、字符串、数字、布尔值和 null）时提示修正并退出，禁止进入临时模式或执行清理。只有确认文件缺失才按未初始化处理 → `<worktree_dir>` 取缺省,config 相关步骤按未初始化跳过。
2. 扫描 `git worktree list --porcelain` 里路径位于 `<worktree_dir>`(= config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)之下、且不是 `<worktree_dir>/test/` 的 worktree(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径;比较前两边取 realpath):存在 → 报错「检测到在飞 worktree(<分支名>),请先 /speccode:finishing-worktree 完成并清理子变更,或经 /speccode:finishing-feature 收尾 feature」,退出;没有 → 允许。

保存原始配置的 test_branch（含键是否存在）与 worktree_dir，供本轮清理使用。下列规则在执行第 2 步时优先生效。

**共享清理保护**：在清除 test_branch 之前检查原值。禁止删除远端、按名称认领本地分支或移除手工检出；归属不明、脏文件、未推送的独有提交一律保留并报告。仅对核实归属的共享检出执行 testing「共享清理预检」，先核实上游再移除，预检失败必须保留完整检出和分支并报告。共享清理结束即退出该资源处理，不能进入强制删除或远端删除询问。即使共享目标叫 test/main 也一样。

先用主仓的 git worktree list --porcelain 核对唯一真实路径 <worktree_dir>/test/ 和 refs/heads/test/<default-branch>，并读取该检出的 git reflog show --format="%H %gs" HEAD。共享配置存在时按 testing「共享提测」核验创建记录和基准，另要求状态干净且本地 HEAD 是最新已核实远端目标的祖先。目标不可用、校验失败或检出缺失时保留本地资源并报告，结束该资源处理。

即使配置已移除，发现 speccode-shared-test: 记录仍保留并报告，禁止临时复用、重建、推送或清理。临时模式仅在路径和分支均空闲时允许 testing 新建，清理时两者均不存在则直接跳过该资源。已有资源必须同时匹配上述路径和分支，且 HEAD 最早的非空操作说明恰为 speccode-temp-test:refs/heads/test/<default-branch>: updating HEAD。记录缺失、手工检出、分支单独残留或归属不明时保留并停止该资源的操作。

## 逐字段询问清理

逐个向用户提问(给出选项)是否清理(是则清空该字段,否则保留):
- `pr_tool` / `worktree_dir` / `hooks`(若存在)。
- `test_branch`(若存在)。
- 提示:清空 `pr_tool` 后 PR 收尾流程将无法建 PR,需重编辑 config 或重新 init。

## 执行

1. 备份:运行 `speccode backup-config --cwd .`(config.json.bak.<timestamp>)。

2. 清理 worktree:仅对通过上述临时归属检查的资源执行以下强制操作。`git worktree list --porcelain` 中,仅处理路径位于 `<worktree_dir>`(= config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)之下的 worktree → 逐个 `git worktree remove <path> --force` + `git branch -D <branch>`;其余(宿主环境自建)原样保留并说明。
3. 询问是否整体清理 `.speccode/state/` 与 `.speccode/memory/`(已退役机制的遗留目录,存在时才问)以及 `.speccode/sdd/`、`.speccode/brainstorm/`(visual companion 产物)(按目录整体粒度,不提供按 feature 挑选;用户确认才 `rm -rf`)。
4. 用 `write-config --json-stdin` 写回 config(仅保留用户确认保留的字段);lite 模式按锚点段降级为手改 `<speccodeDir>/config.json`——删去用户选择清理的字段、其余原样保留,写完回读一遍(JSON 数行,可 review)。
5. 打印:reset 完成,保留字段列表;可 `/speccode:init` 重建或直接 `/speccode:exploring`。
