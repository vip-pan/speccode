---
name: init
description: "Initialize or update the speccode environment: write the minimal .speccode/config.json marker (config v3 — version, initialized_at, optional pr_tool / worktree_dir / hooks); the config carries no host- or environment-coupled fields, so multiple agents can share one project (初始化) Interact in the user's language; ask when it cannot be determined."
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

初始化或更新 speccode 配置。config 是纯标记 + 少量可选项,不含任何宿主或环境耦合字段。

## 前置

`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`speccodeDir` = `<主仓根>/.speccode`。
运行 `speccode read-config --cwd .` 判断是否已初始化:
- 配置读取失败或现有文件无法解析为 JSON 对象 → 提示修正并退出，不覆盖原文件。
- `config` 为 null → 全新 init(走"全新流程")
- `config` 非 null → 二次 init(走"幂等流程")

## 全新流程

1. **探测 pr_tool**:`git remote get-url origin` 取远端 URL——含 `github.com` → 猜测 `gh`,含 `gitlab` → 猜测 `glab`,其他或没有 origin → 猜测 `none`(记作 `prToolGuess`);`prToolGuess` 为 `none` 时 `installed` 直接记 `false`,否则 `command -v <猜测的 CLI>` 判断它是否已安装(记作 `installed`)。
   - 若 `installed=false` 且 `prToolGuess≠none`:告知用户"探测到应使用 <tool>,但未检测到该 CLI",询问是否降级为 `none`。
   - 向用户提问确认(给出选项)最终 `pr_tool`(gh / glab / none)。
2. **询问 worktree_dir**:worktree 存放的基础目录,默认 `.speccode/worktrees`,请用户确认或自定义(相对项目根的路径;自定义值 MUST NOT 为空或纯空白)。目录位于仓库内且未被 `.gitignore` 忽略 → 建议用户把它加入 `.gitignore`(worktree 目录是运行时数据,不进版本库;「仓库内」只比较路径——相对的 `<worktree_dir>` 先按 `<主仓根>` 解析,路径边界按分隔符判(`<主仓根>` 与 `<主仓根>-evil` 不算内);「已忽略」用 `git -C <主仓根> check-ignore -q '<worktree_dir>/'` 判断,带尾斜杠按目录语义,退出码 0 即已忽略——纯 git,lite 下同样可用);位于仓库外时不提示;MUST NOT 代用户修改 `.gitignore`。
   - **共享目标校验**：询问 test_branch，首次留空则省略该键。二次 init 保留现值为默认，test_branch 的修改或移除必须逐字段确认。显式空串、非字符串、含空白或 NUL、以 -、origin/ 或 refs/ 开头、HEAD 和 @ 都停止。完整引擎和 lite 同样执行以下 Git 检查，参数分别传递，禁止拼接执行用户输入。
   - 以 target 表示短名。与 default-branch 解析的默认主干相同则停止。运行 git check-ref-format "refs/heads/$target" 和 git ls-remote --exit-code --heads origin "refs/heads/$target"。要求成功且第二列恰为 refs/heads/$target；失败、不唯一或不可达均停止，保留旧配置。对照 git ls-remote --symref origin HEAD 的远端默认引用，亦禁止指向该主干。远端默认引用查询失败或返回多个符号引用时停止；返回的唯一符号引用不在 `refs/heads/` 下时也停止。查询成功但没有符号引用时（例如远端 HEAD 已分离），沿用 default-branch 解析的默认主干，并仍要求精确目标检查通过。
   - 全新 init 在组装前校验，二次 init 在逐字段确认后校验最终保留或改用的值。仅在用户确认移除后从配置中删除该键。键存在但值不合法时提示修正或明确移除，不按缺省处理。
3. **询问 hooks(可选)**:告知用户可在 SDD 各节点挂 shell 命令(如 IM 通知),事件名固定 16 个:onExplored / onFeatureCreated / onWorktreeCreated / onProposed / onBrainstormed / onPlanned / onTaskCompleted / onCodeReviewRequested / onCodeReviewCompleted / onWorktreeFinished / onFeatureFinished / onPrOpened / onSynced / onArchived / onTestMerged / onTested。
   - 用户选择配置 → 逐项询问「事件名 + shell 命令」,组装为 `hooks` 对象。
   - 用户跳过 → **不写入 `hooks` 字段**(缺失即无 hook)。
4. **组装 config v3** 并通过 `echo '<json>' | speccode write-config --cwd . --json-stdin` 写入(lite 模式:`mkdir -p <speccodeDir>` 后手写到 `<speccodeDir>/config.json`):`version: 3`、`initialized_at`(ISO 8601 UTC)、`pr_tool`、`worktree_dir`;`hooks` 仅在用户配置时存在，`test_branch` 仅在用户配置且共享目标校验通过时存在。
5. **squash 探测**(lite 模式跳过本步并说明——`repo-merge-config` 属锚点段「编排不可用」行,本命令不因此中止):init 完成 config 写入后运行 `speccode repo-merge-config --cwd .`;`squashOnly:false` → 打印警告「建议在仓库设置启用 squash-only 合并」+ 设置指引(不阻断);`config:null`(glab/none/失败)→ 静默跳过。
6. 打印 config 摘要 + 下一步指引(`/speccode:exploring` 探索需求,或 `/speccode:creating-feature` 创建第一个 feature——所有变更都从它开始)。

## 幂等流程(二次 init)

1. 备份现有 config(`backup-config` verb → `config.json.bak.<timestamp>`)。
2. 重新走全新流程的询问,得到"新值候选"。
3. 逐字段比较旧 config 与新值:值未变 → 跳过;值变化 → 向用户提问展示(给出选项) `[旧值] → [新值]`,询问"保持 / 改用新值 / 清除";旧值为空串或纯空白的 `worktree_dir` MUST NOT 选「保持」(那是 config 损坏,见全新流程第 2 步),提示改用新值或清除该键。
   - `test_branch` 纳入逐字段 diff，按「共享目标校验」检查最终值。
4. 字段集之外的未知键(含历史已删除字段,如 `trunk` / `remote` / `host` / `language`)不进 diff、不被消费,整体重写时自然消失。
5. 用 `write-config --json-stdin` 写回(lite 模式:按锚点段手改 `<speccodeDir>/config.json` 的对应字段);随后同全新流程第 5 步跑 `repo-merge-config` squash 探测(lite 模式同样跳过),打印摘要。

   - lite 手写配置仅包含已确认并通过校验的 `test_branch`，经确认移除时删除该键。

## 约束
- 全程不修改 `.gitignore`,不删除任何本地文件。
- 写 config 在引擎模式下一律通过 `write-config --json-stdin` verb(内部原子写),不由 AI 手写文件;lite 模式按锚点段降级为例外——手写最小 config(JSON 数行,可 review)。
- 探测结果(pr_tool 猜测)一律经用户确认后才落盘——不确定就先询问,不猜测。
