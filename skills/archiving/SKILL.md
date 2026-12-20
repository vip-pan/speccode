---
name: archiving
description: "Archive the finished change: move speccode/changes/<slug>/ into speccode/archive/<YYYY-MM-DD>-<slug>/, committing on save Interact in the user's language; ask when it cannot be determined."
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

把已完成的需求变更归档。**应在开发分支(`<type>/<slug>`、非 trunk)上运行**(syncing 之后、finishing-worktree 之前)。

## 前置

1. `read-config` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. **trunk 防护**:`git rev-parse --abbrev-ref HEAD` 必须为非 trunk 的 `<type>/<slug>` 形态分支;否则退出并提示「请在开发分支上运行本命令」(防止直提 trunk)。
3. 确定 slug:`git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出;下文 hook 载荷里的 `<W>` 即 F),默认取 F 的 slug 段;用户也可在命令参数中显式指定。`speccode/changes/<slug>/` 不存在 → 报错退出。

## 归档前检查(警告不硬阻断)

1. **任务完成检查(按现存勾选清单计数)**:tasks.md 仍有勾选语义(存在 `- [ ]`)→ 数它的未完成条目;tasks.md 已被 plan 接管(无勾选、含接管标记)或 plan/ 存在 → 数 plan/ 下计划的未完成 step。两处都无勾选语义 → 跳过该检查。有未完成 → 展示数量并询问是否继续归档;用户确认才继续。
2. **sync 状态评估**:对照 `changes/<slug>/propose/specs/` 的 delta 与 `speccode/spec/` 主规格,判断是否还有未合并的变更(逐 capability:ADDED 是否都在、MODIFIED 是否已应用、REMOVED 是否已删、RENAMED 是否已改名)。
   - 有未合并 → 展示差异摘要,向用户提问(给出选项):「先 syncing(推荐) / 不归档 / 仍然归档」。
     - 先 syncing → 按 `/speccode:syncing` 的流程**同步执行**(不后台化——移动目录会抽掉 syncing 正在读的文件),完成后 MUST 重新逐 capability 复验全部 delta(不只是 syncing 报告触碰的那些);复验不一致 → 报告并停止,不归档。
     - 不归档 → 退出。
     - 仍然归档 → 继续。
   - `propose/specs/` 为空(轻档,无 delta)→ 判定「无 delta,已同步」,直接进入移动。
   - 已全部合并 → 直接进入移动。

## 执行归档

1. `mkdir -p speccode/archive`。
2. 目标名:目录名已以 `YYYY-MM-DD-` 开头 → 原样使用;否则加当天日期前缀 `YYYY-MM-DD-<slug>`。**绝不叠加第二个日期。**
3. **目标已存在检查**:`speccode/archive/<目标名>/` 已存在 → 报错退出,并给出可行动建议(改用 `<slug>-round2` 类目录名 / 次日归档 / 手动合并目录)。MUST NOT 覆盖。
4. `mv speccode/changes/<slug> speccode/archive/<目标名>`。

## 落盘即提交(必须)

```bash
git add speccode/changes/<slug> speccode/archive/
git commit -m "docs(speccode): archive <slug>"
```

(`git add` 同时写两个路径,让 git 记录为移动。)

commit 成功后触发 onArchived 钩子:

```bash
echo '{"command":"archiving","feature_branch":"<F>","worktree_branch":"<W>"}' | speccode run-hook --cwd . --event onArchived
```

输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。

## 输出摘要

展示:归档的需求、归档目标路径、sync 状态(已同步 / 用户选择跳过 / 无 delta)、警告(未完成任务数等)。

## 下一步引导

归档提交完成后，根据 `read-config` 读到的配置对象中是否有 `test_branch` 键分流，lite 同样检查现有 JSON。

test_branch 缺省时直接引导 /speccode:finishing-worktree；需要临时联测时可先主动调用 /speccode:testing。
已配置 test_branch 时优先引导 /speccode:testing，不得自动执行或推送。配置损坏时提示修正，不退回临时模式。现有配置无法读取或解析为 JSON 对象、值不符合 init 的共享目标短名规则或 `git check-ref-format` 检查失败时均按配置损坏处理。共享目标的远端检查由用户主动调用 testing 后执行。

## 护栏

- 警告(未完成任务、未 sync)只提示与确认,不硬阻断;目标已存在是唯一的硬错误。
- 日期前缀不叠加;已存在不覆盖。
- 归档在当前 worktree 分支上提交,文档随既有 PR 链路上 trunk;绝不直提 trunk。
