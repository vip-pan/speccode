---
name: proposing
description: "Land exploration conclusions as proposal/design/specs/tasks documents (speccode/changes/<slug>/propose/), committing on save (提案文档) Interact in the user's language; ask when it cannot be determined."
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

根据 exploring 的结论,通过提问完善粗略想法、探索需求漏洞,把需求落地为结构化文档。**应在开发分支(`<type>/<slug>`、非 trunk)上运行**(`git rev-parse --abbrev-ref HEAD` 校验)。

## 前置

1. `read-config` 加载 config;为 null → 提示先 `/speccode:init` 并退出。
2. `git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出;下文 hook 载荷里的 `<W>` 即 F)。
3. 计算 slug = F 的 slug 段(`feature/payment-api` → `payment-api`)。
4. **冲突检查**:若 `speccode/changes/<slug>/` 已存在且未归档 → 向用户提问(给出选项)询问:「续写补充 / 先 archiving 再重建 / 取消」。取消 → 退出;先归档 → 引导用户先执行 `/speccode:archiving` 后重跑本命令;续写 → 在既有内容上增量修改。
5. **代码智能工具咨询**:若当前会话中可用的代码智能工具(如代码图谱/索引类 MCP 或 CLI),参考代码时 MUST 优先使用;不可用或不存在则静默回退 Grep/Glob/Read;任何情况下工具缺失 MUST NOT 导致报错。本项不读取任何配置登记,探测与登记机制已随 config v3 瘦身退役。

## 需求澄清(提问环节)

在写文档前,先把探索结论对齐成可落地的需求:
- 从会话上下文梳理 exploring 结论;上下文不足时,一次一个问题地询问(目的、约束、成功标准),优先选择题。
- 主动探索需求漏洞:边界场景、错误处理、与既有功能的交互。
- **定层(建议 + 用户确认)**:文档生成完成后,按复杂度输出三岔定层建议并经向用户提问确认(给出选项,用户可改):**Tier 1**(极小,proposing 产物足以覆盖需求,无 plan 跟进,后续 applying 手动实现)/ **Tier 2**(中小型,大部分场景,后续 writing-plans → SDD 或 executing-plans)/ **Tier 3**(大型或仍有不明确、寻求更优解,后续 brainstorming → writing-plans 硬门禁)。Tier 2/3 建议 MUST 校验 specs/ 下存在非空 delta,否则拒绝该定层(提示降为 Tier 1 或补充 delta)。确认结果写入 proposal.md frontmatter `tier:` 字段。

**多仓分工(按需激活)**:从本仓已提交的父清单读取「概要 → 关联仓库」(按子分支列定位父项,Codex 用 context 的 feature),忽略模板说明、空值和「无」。仅有实际关联或会话明确为多仓时确认共享 Feature-ID 及角色:主仓(契约源)或兄弟仓(消费/协同仓);单仓跳过。不得跨目录读写外部仓库。

## 生成四类文档

在 `speccode/changes/<slug>/propose/` 下生成(目录不存在则创建):

标准档(delta 非空)生成以下四类;轻档(本次变更无任何 capability 语义变更,如版本发布类 chore)允许省略 design.md 且 specs/ 为空,proposal.md 与 tasks.md 照常生成。

1. **proposal.md** — Why(1-2 句问题/机会)/ What Changes(具体改动点列表,BREAKING 标注)/ Capabilities(新增或修改的能力清单,kebab-case)/ Impact(受影响的代码、系统)。
2. **design.md** — Context(现状与约束)/ Goals / Non-Goals / Decisions(关键技术选择,含被否备选与理由)/ Risks(风险 → 缓解)/ Open Questions(可无)。内容简单时允许精简,但 Decisions 不得为空壳。
3. **specs/\<capability\>/spec.md** — 每个受影响能力一个 delta 文件,四段式:
   - `## ADDED Requirements` / `## MODIFIED Requirements` / `## REMOVED Requirements` / `## RENAMED Requirements`(FROM:/TO: 格式)
   - 每条 requirement:`### Requirement: <名称>` + 含 SHALL/MUST 的正文 + 至少一个 `#### Scenario:`(WHEN/THEN 可验证)
   - MODIFIED/REMOVED 的名称必须与既有主规格(`speccode/spec/<capability>/spec.md`,若存在)逐字一致
   - 新增 capability(主规格尚不存在)的 delta SHOULD 带 `## Purpose` 段,供 syncing 播种新建主规格;修改既有 capability 的 delta 不带。
4. **tasks.md** — 实现步骤清单,`- [ ]` 复选框,按依赖排序分组。
5. **frontmatter `tier:` 字段**——proposal.md 头部 YAML frontmatter 写入定层确认结果(取值 1|2|3);该字段单写者 = 本命令,其余命令 MUST NOT 修改;tier 只路由流程门禁,不豁免任何质量契约(TDD、code review、全量测试全层适用)。

每写完一个文件展示一行进度("已创建 proposal.md")。全部写完后展示摘要:需求目录路径、四类文档清单、定层结论(tier)。

**多仓文档分工**:多仓时 proposal.md 的 Impact 标 Feature-ID;主仓列受影响兄弟仓,在 design.md 写全接口契约、Schema、兼容性边界与上线顺序。兄弟仓在 Impact 标主仓契约锚点,design.md 只引用结论并写本仓适配和非空 Decisions,不抄协议;轻档仍可省略设计。tasks.md 前置写 `<repo>:<sub-slug>`。契约调整时提示用户在受影响兄弟仓 feature.md 的变更记录添加无子标签的 feature 级 `- [ ]` 待确认条目,不代写。保留 tier、路径和归档规则。

## 落盘即提交(必须)

文档生成完成后 MUST 立即:
```bash
git add speccode/changes/<slug>/
git commit -m "docs(speccode): propose <slug>"
```

commit 成功后触发 onProposed 钩子:

```bash
echo '{"command":"proposing","feature_branch":"<F>","worktree_branch":"<W>"}' | speccode run-hook --cwd . --event onProposed
```

输出 `hook.ok=false` 或含 `warning` 时打印警告(含事件名与错误摘要),MUST NOT 阻断主流程。

## 下一步引导

- Tier 3:建议 `/speccode:brainstorming` 精化设计(会回写本目录文档保持一致;brainstorm 后 MUST writing-plans)。
- Tier 2:建议 `/speccode:writing-plans` 编写实现计划。
- Tier 1:建议 `/speccode:applying` 按 tasks.md 逐条手动实现(完成后必经 requesting-code-review)。

## 护栏

- 文档是 delta 不是主规格;不直接改 `speccode/spec/`(那是 syncing 的职责)。
- 提问优先选择题;一次一个问题;不确定就先问,不盲目猜测。
- 冲突检查未过不写文档;落盘必提交,不把未提交的文档留给下一命令。
- tier 字段是本命令的唯一写点;轻档判定依据是 specs/ 是否为空,MUST NOT 凭主观体量判断。
