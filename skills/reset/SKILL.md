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

1. `<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`speccodeDir` = `<主仓根>/.speccode`。`speccode read-config --cwd .` 加载 config(lite 按锚点段 `cat`);文件缺失 → `<worktree_dir>` 取缺省,config 相关步骤按未初始化跳过。
2. 扫描 `git worktree list --porcelain` 里路径位于 `<worktree_dir>`(= config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)之下、且不是 `<worktree_dir>/test/` 的 worktree(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径;比较前两边取 realpath):存在 → 报错「检测到在飞 worktree(<分支名>),请先 /speccode:finishing-worktree 完成并清理子变更,或经 /speccode:finishing-feature 收尾 feature」,退出;没有 → 允许。

## 逐字段询问清理

逐个向用户提问(给出选项)是否清理(是则清空该字段,否则保留):
- `pr_tool` / `worktree_dir` / `hooks`(若存在)。
- 提示:清空 `pr_tool` 后 PR 收尾流程将无法建 PR,需重编辑 config 或重新 init。

## 执行

1. 备份:运行 `speccode backup-config --cwd .`(config.json.bak.<timestamp>)。
2. 清理 worktree:`git worktree list --porcelain` 中,仅处理路径位于 `<worktree_dir>`(= config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)之下的 worktree → 逐个 `git worktree remove <path> --force` + `git branch -D <branch>`;其余(宿主环境自建)原样保留并说明。
3. 询问是否整体清理 `.speccode/state/` 与 `.speccode/memory/`(已退役机制的遗留目录,存在时才问)以及 `.speccode/sdd/`、`.speccode/brainstorm/`(visual companion 产物)(按目录整体粒度,不提供按 feature 挑选;用户确认才 `rm -rf`)。
4. 用 `write-config --json-stdin` 写回 config(仅保留用户确认保留的字段);lite 模式按锚点段降级为手改 `<speccodeDir>/config.json`——删去用户选择清理的字段、其余原样保留,写完回读一遍(JSON 数行,可 review)。
5. 打印:reset 完成,保留字段列表;可 `/speccode:init` 重建或直接 `/speccode:exploring`。
