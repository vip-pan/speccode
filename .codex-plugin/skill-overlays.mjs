// Only the staged Codex distribution gets these instructions. Replace precisely
// identified shared sections/lines; refuse to stage if an upstream anchor drifts.
function position(text, anchor) {
  const at = text.indexOf(anchor);
  if (at < 0 || text.indexOf(anchor, at + 1) >= 0) throw new Error('expected exactly one anchor: ' + anchor.trim());
  return at;
}

function replace(text, anchor, value) {
  const at = position(text, anchor);
  return text.slice(0, at) + value + text.slice(at + anchor.length);
}

function section(text, start, end, value) {
  const from = position(text, '\n## ' + start + '\n');
  const to = end ? position(text, '\n## ' + end + '\n') : text.length;
  if (to <= from) throw new Error('unexpected section order: ' + start);
  return text.slice(0, from) + '\n' + value.trim() + '\n' + (end ? text.slice(to) : '');
}

function line(text, prefix, value) {
  const from = position(text, '\n' + prefix);
  const end = text.indexOf('\n', from + 1);
  return text.slice(0, from + 1) + (value ? value + '\n' : '') + (end < 0 ? '' : text.slice(end + 1));
}

const runtime = [
  '> **Codex 伴生入口**:以宿主实际加载的 SKILL.md 所在目录为 `<skill base>`,不要用目标仓库或 PATH 里的其他安装。',
  '> `LIFECYCLE` 是 `<skill base>/../../.codex-plugin/lifecycle.mjs` 的绝对路径;`ENGINE` 是 `<skill base>/../../bin/speccode.mjs` 的绝对路径。每次命令传入带引号的路径和独立的参数。',
  '> 从目标仓库的检出运行 `node "$LIFECYCLE" <命令> …`;读取 stdout 的 JSON,退出非零或 `ok:false` 立即停止并原样报告,不得改用手工 Git 创建、清理或推测归属。未能定位加载目录/脚本时同样停止。',
  '> 其他引擎命令用 `node "$ENGINE" <verb> --cwd .`。所有 hook 均为 warn-only,失败只报告。已取得本次目标的 branchId 则以 feature_id 透传，null 则省略。',
].join('\n');

const initialized = '运行 `node "$ENGINE" read-config --cwd .`;`config:null` → 提示先 `/speccode:init` 并退出。';
const childContext = '运行 `node "$LIFECYCLE" context`;仅接受当前为已登记的 owned child 且父清单可读,否则停止并引导 `/speccode:creating-worktree`。从 JSON 绑定 `<W> = worktree.branch`,`<F> = feature.branch`,`<slug> = row.slug`;分支名可以没前缀或有多段前缀,绝不拆分分支名推导 slug。切到返回的 `worktree.path` 根目录执行后续读写、测试与提交,父清单身份取 `feature` 而非子检出的清单副本。';
const inspect = '运行 `node "$LIFECYCLE" inspect`(仓库任意检出均可);`repoRoot` 是主仓根,`current` 是当前 owned worktree 或 null,`worktrees`/`features`/`test` 是 helper 判定的 owned 对象;`unmanaged` 只报告,不接管。';
const removeSnapshot = '仅使用目标的精确 `branch` 与已核对的 `tip`;重读 `inspect` 后若路径/归属/tip 有变化则停下,不得换用新 tip 重试或绕过 helper。helper 也拒绝未提交(含忽略)文件及隐藏本地改动的 assume-unchanged/skip-worktree 标记,请用户自行处理或保留检出;不要代为删除。';

function createFeature(text) {
  text = replace(text, 'create a numbered feature worktree', 'create a Codex-owned feature worktree');
  text = section(text, '前置', '决定类型、标题与分支名', '## 前置\n\n' + initialized);
  text = section(text, '决定类型、标题与分支名', '创建', `
## 决定类型、标题

参数给出类型(\`feature|bugfix|refactor|chore\`)与标题则采用;缺项就询问(提供选项)。标题使用小写 ASCII 字母、数字和单连字符分词,不自动转写。多仓同一需求还支持可选参数 \`--id <8位小写十六进制>\`(或询问是否复用已有 8 位十六进制标识;未给则自动生成)。分支名由 helper 按 Codex 原生前缀、8 位十六进制标识与类型返回(标识置于标题前、类型收尾),不自行拼接或生成标识;显式标识非法或在本仓已占用时原样报错停止,不得静默替换为随机标识;子变更自动复用父分支标识,测试检出标识在创建时生成。
`);
  return section(text, '创建', '创建时推送', `
## 创建

1. 未指定复用标识时运行 \`node "$LIFECYCLE" create-feature "<type>" "<slug>"\`,指定时运行 \`node "$LIFECYCLE" create-feature "<type>" "<slug>" "<id>"\`,使用返回的 \`worktree.path\`、\`worktree.branch\`、\`worktree.slug\`、\`branchId\` 和仓库相对 \`manifestPath\`。现有检出一律不切换、不改动。后续失败只报告已完成的步骤,不回滚或删除新检出。
2. 从**实际加载的本 skill 目录**复制 \`feature-template.md\` 到 \`worktree.path/manifestPath\`。模板标题写实际分支名;目标、动机、范围、不做与关联仓库(多仓需求填入兄弟仓、主仓/契约锚点与建议合并顺序;单仓留空或写「无」)按探索素材填(目标/动机/范围/不做缺失则写「待补充」并提醒用户),建立记录用当天日期。每个已明确的子变更追加 \`| <子 slug> | — | — | planned | <说明> |\`(有依赖时填入依赖列,跨仓依赖写作 \`<repo>:<sub-slug>\`);子 slug 使用小写 ASCII 字母、数字与单连字符,同项目内避免 slug 和分支冲突。单子变更可沿用 \`worktree.slug\`,不存在列出的子变更时保持空表。不要用分支路径推导清单位置。
3. 只在新 worktree 里 add 并路径限定 commit **该清单一份文件**: \`git -C "<worktree.path>" add -- "<manifestPath>"\`;\`git -C "<worktree.path>" commit -m "docs(speccode): feature <worktree.slug> - checklist" -- "<manifestPath>"\`。确认成功后用 \`onFeatureCreated\` 钩子(载荷含 \`command\`,\`feature_branch\` 与 \`worktree_branch\` 均为返回的 feature 分支，feature_id 取 create-feature 返回的 branchId)。
4. 报告分支、\`Feature-ID: <branchId>\`、worktree 路径、清单路径与多仓接力提示(兄弟仓可用 \`/speccode:creating-feature <type> <title> --id <branchId>\` 复用同一标识),引导从新检出运行 creating-worktree。
`);
}

function createChild(text) {
  text = replace(text, 'cut a numbered worktree branch', 'cut a native Codex worktree branch');
  text = replace(text, ' (or a legacy sub-branch from a legacy integration branch checked out in the main repo)', ' in Codex-owned storage');
  text = section(text, '前置', '项目 setup 与基线测试(两条路径相同)', `
## 前置与创建

` + initialized + ' ' + inspect + `
只在 \`current.kind === 'feature'\` 且匹配拥有 live \`manifestPath\` 的 \`features\` 条目时继续;在子变更、测试或非托管检出里停止。\`git -C "<feature.path>" status --porcelain --untracked-files=all\` 非空则先请用户处理,不 stash、不擅自覆盖工作区。清单必须已经提交。

1. 用 \`feature.rows\` 取完整子变更 slug(「子变更」列)。参数明确指定则匹配该行;未指定时一个 \`planned\` 行就用它,多个让用户选,没有就询问(空表可提出沿用父标题的候选,不自行开工)。\`in_progress/testing\` 行只在用户明确要求重开且原分支已不存在时可用;已 \`done/cancelled\` 或分支仍存在则停下,不能复用任意同名 ref。
2. 未规划的变更必须先由用户明确确认 slug、依赖与说明,只在 owned feature 的清单里补 \`planned\` 行和带该 slug 标签的变更记录;同一提交且只提交 \`manifestPath\`。计划外不猜名字、不跳过记录。重新 inspect 读取已提交行。
3. 若选定行的 \`row.dependency\` 含 \`:\`(跨仓依赖 \`<repo>:<sub-slug>\`),先提示用户确认对应仓库的该子变更或契约已就绪(只提示不访问外部目录),确认后再继续。在返回的 owned feature 路径运行 \`node "$LIFECYCLE" create-child "<row.slug>"\`(参数是完整清单 slug,不是分支名或自行推导的标题)。helper 创建检出且回写清单行,不重复修改或提交该行;失败停下并报告,不回滚。取返回的 \`worktree.path\` 作新检出路径,确认成功后用 \`onWorktreeCreated\` 钩子(载荷含 \`command\`、父 \`feature_branch\`、子 \`worktree_branch\`，feature_id 取 inspect 匹配父项的 branchId)。

**创建后清单提交失败**:不回滚、不重新创建、不强删。如果用户明确同意恢复,重新 \`inspect\` 验证确切检出是 helper 已标记的 owned child,路径、完整分支、\`parentBranch\` 和 \`slug\` 均与原操作一致。核对父分支已提交的原计划/重开行与全部未提交 diff,定位并解决提交失败原因;仅当差异与原创建完全对应,才只补该行的完整分支和 \`in_progress\` 状态,路径限定提交 \`manifestPath\`,再进子检出重新运行 \`context\`。不能唯一核对、父已改变或有其他改动就停下,不伪造所有权标记、不兜底。
`);
  text = replace(text, '## 项目 setup 与基线测试(两条路径相同)', '## 项目 setup 与基线测试');
  return section(text, '护栏', null, `
## 护栏

- 清单只在 owned feature worktree 里修改;不在主仓 HEAD 或子变更中创建分支,也不提供旧式路径。
- 不推送,不接管不属于 helper 的分支或目录。
`);
}

function status(text) {
  text = section(text, '前置', '护栏', `
## 只读报告

` + inspect + `
- --repos 或 --id（含自然语言等价输入）优先走跨仓模式。仅 --id 时过滤当前仓并提示可加 --repos；仅 --repos 时默认取当前受管 feature 或子变更的父标识并注明来源，否则按各仓在飞标识并集分组。显式 --id 必须是 8 位小写十六进制，非法则停止，不扩大范围。只读显式路径，不读写全局注册表，不持久化路径，不扫描其他目录，不要求同标题。
- 逐仓在该路径运行只读 node "$LIFECYCLE" inspect，按 features[].branchId 精确匹配，child 用 parentBranch 找父；null 不猜。路径异常、非受管、features[].error 分别标注并继续。只统计有 manifestPath 的 live 项；无 live 时按默认分支已提交的归档清单核实交付，不能仅凭 archivePath 或标题认定已合并。Codex 归档 slug 不保证含标识，无可靠映射时标无法核验。按标识分组，逐仓报告仓库、Feature 分支、done/总数、待确认与跨仓来源、跨仓依赖、测试分支和下一步。底部合计在飞行的 done/总数、待确认数，列出全部 done/cancelled、done 均有精确 trailer 且无待确认的可收尾仓库，以及关联仓库中的上线顺序；异常、无匹配和已归档行不计入分母。
- 跨仓模式下 inspect 失败仅停止该仓的核验，报告错误并继续其他仓库。关联仓库和上线顺序从已验证的 feature.tip 和 manifestPath 指定的已提交清单读取（在该仓执行 \`git show "<feature.tip>:<manifestPath>"\`），不读工作区副本。报告后结束；以下分流仅适用于单仓模式。
- 当前是 owned child:按 \`current.parentBranch\` 精确匹配父 \`features\` 条目,再用 \`current.branch\` 与 \`current.slug\` 精确匹配同一行。没有对应行时报告未登记/可能中断,不自行补行或接管;有则报告行状态、父清单各行、本子变更和 feature 待确认项,以及 \`speccode/changes/<row.slug>/\` 或同 slug 的归档是否存在。用 exact trailer \`current.branch\` 判断是否已落地,不做部分字符串匹配。
- 当前是 owned feature:报告 \`manifestPath\`/\`archivePath\`、\`done\`/总数、各状态行、待确认 \`pending\`(带 slug 或 feature 级)、trailer 与 \`done\` 双向不一致、登记行对应的 owned 子检出(无则标记未开工/无检出)。先处理待确认项;\`planned\` 走 creating-worktree,未落地走文档链/可选 testing/finishing-worktree;有 trailer 未收尾走 finishing-worktree --resume;全部 done/cancelled 且门禁通过才建议 finishing-feature。
- 其他位置:总览每个 owned feature 的分支/路径与进度,及匹配其行的 owned child;另列 \`test\` 有无,包括当前测试检出可丢弃的提醒。需要核对测试已包含哪些子变更时,只比较已验证的 owned child tip 是否为 owned test tip 的祖先,不扫描任意同名引用。
- \`unmanaged\` 只列路径和分支/原因(如有),明确说明 Codex 不接管;有 \`features[].error\` 则报告该清单不可核验,不当作空表。无在飞 feature 时如实报告。
`);
  return replace(text, '清单一律从分支上读(`git show`),MUST NOT 读工作区副本;待确认条目的归属只看括号标签。', '清单与状态用 helper 的已提交视图,MUST NOT 读工作区的清单副本;待确认条目的归属只看返回的 slug。');
}

function reset(text) {
  text = section(text, '前置', '逐字段询问清理', `
## 前置

` + inspect + `
- 任一 owned feature/child 仍存在则停止,引导完成/显式丢弃后重跑。若归属或状态不明确也停止核实。非托管或其他宿主的检出原样保留,不作为可操作对象。
- 读主仓 config(\`node "$ENGINE" read-config --cwd .\`);缺失则跳过字段与备份步骤。\`worktree_dir\` 是其他宿主可用的设置:Codex 不读取它作为位置或归属来源,如果存在就原样保留其值,不提供清除选项。
`);
  text = replace(text, '- `pr_tool` / `worktree_dir` / `hooks`(若存在)。', '- `pr_tool` / `hooks`(若存在)。');
  text = line(text, '2. 清理 worktree:', '2. 清除 test_branch 之前先展示 inspect.test 和旧目标。重新检查原配置未变，禁止删除远端或手工检出。已有绑定时必须先在原配置下清理成功才能清除目标，拒绝清理或失败即停，保留配置和现场。仅对存在的 owned `test` 询问是否清理,给出路径、分支和 tip;同意后先离开该检出,在主仓运行 `node "$LIFECYCLE" remove "<test.branch>" test "<expected-tip>"`。' + removeSnapshot + ' 脏或无法安全清理则停止,不强制删除、不 prune。');
  text = line(text, '3. 询问是否整体清理', '3. 仅询问主仓 `.speccode/` 下 `state/`、`memory/`、`sdd/`、`brainstorm/` 四个确切运行时目录;现有才询问,确认后才清理。如果任何已登记或非托管 Git 检出在目标目录里或有路径重叠,或目录归属不能核实,整个目标跳过;不跟随符号链接,不删除工作树或通用父目录。');
  return line(text, '4. 用 `write-config', '4. 重读原配置并重新 inspect，配置变化或清除目标时仍有 test 则停止。有 config 时用 `node "$ENGINE" write-config --cwd . --json-stdin` 原子写回:只删除经用户确认的字段,其他键和值(包括其他宿主的 `worktree_dir`)保持不变。');
}

function finishChild(text) {
  text = section(text, '前置', '变更文档检查(Tier 0 防线)', `
## 前置、续跑与确认门禁

` + initialized + ' ' + childContext + `
用返回的 \`repoRoot\`、\`worktree\`、\`feature\` 与 \`row\` 分别绑定主仓、子检出、落点与清单行。两个检出必须干净且无未结束的 Git 操作;使用各自确切路径,不切换到任意分支。不创建临时检出。

- \`--resume\` 与首次运行同一路径,无挂起状态字段。父 \`feature.trailers\` 中是否含完全相等的 \`worktree.branch\` 决定进度(对应提交的 exact \`Speccode-Sub: <child-branch>\` trailer;不能用子串)。有 trailer → 仍用幂等的 \`land\` 核验它对应当前子 tip,不再 squash,无论行是否已 \`done\` 都重新跑父检出全量复测,然后 mark-done/清理。无 trailer 但行已 done → 不一致,停止;无 trailer 且行可落地 → 继续门禁。
- 落地前列出 \`feature.pending\`:任何 \`slug === row.slug\` 的条目拦住,要求用户在父清单确认(\`- [x]\`)或驳回(\`- [x]\` 并保留「已驳回:」及后续处理),路径限定提交后重跑;无标签(feature 级)或其他标签只报告,不可自动修改。
- 如果还有未解决的承重 review 发现,向用户说明发现并停下,先完成修复与复审;不得把停下的审查当作可以落地。
- 用户明确要求丢弃 → 只走「丢弃路径」,不执行落地/测试门禁。
`);
  text = replace(text, '`<slug>` = 当前分支名的 slug 段。', '`<slug>` 取已绑定的 `row.slug`。');
  text = section(text, '本地 squash 路径', '收尾', `
## 本地 squash、复测与清理

1. 未落地且子检出全量测试通过,重跑 \`context\` 核对子检出与父检出仍是本轮核对的 path/branch/tip,有变化则停止,不落地未测试的提交。在子检出调用 \`node "$LIFECYCLE" land "<child-branch>"\`。未落地时由 helper 在 owned feature 检出 squash 并提交(带 exact \`Speccode-Sub: <child-branch>\` 与被 squash 的子 tip)。续跑有 trailer 时同样从子检出调用,要求 \`alreadyLanded:true\`,用于验证 exact trailer 和子 tip,不做第二次 squash。记下返回的 \`landingCommit\`、\`feature.tip\` 和 \`worktree.tip\`。冲突时停下保留现场,报告路径与冲突,由用户决定怎样解决;不自动提交、回滚或清理,不手工伪造 trailer。
2. 在确切的 \`feature.path\` 的子 shell 中复跑全量测试,主工作目录仍为 owned child。必须测试 \`land\` 返回并经 fresh \`context\` 核对的父 \`feature.tip\`;保持该值为 \`<tested-feature-tip>\`,不可用测试之后的 tip 替换。即使是 \`--resume\` 或清单已有 \`done\` 也不能跳过复测;失败即停并保留落地提交与两个检出,不回滚、不清理。对子检出或父检出在测试期间发生的无关改动先停下处理。
3. 复测通过才运行 \`node "$LIFECYCLE" mark-done "<child-branch>" "<tested-feature-tip>"\`,必须从子检出运行;动手前重跑 \`context\` 核对复测的父 tip、子 tip、父子归属和待确认项均未变,有变化先停并重新核验/复测。由 helper 核对 trailer、提交清单状态并返回 \`landingCommit\`(供续跑报告);不自行改行。失败即停,可重跑 \`--resume\`,不删除检出。
4. 离开子检出(用返回的 \`repoRoot\` 作 cwd),确认检出、分支与前面核对的 tip 未变,再运行 \`node "$LIFECYCLE" remove "<child-branch>" landed "<expected-tip>"\`。` + removeSnapshot + ' 不删除任何远端分支。失败即停止。');
  text = text.replaceAll('<目标分支>', '<F>').replaceAll('<当前分支>', '<W>');
  return section(text, '丢弃路径(仅显式要求)', null, `
## 丢弃路径(仅显式要求)

先展示本次确认的 owned 子检出路径、精确分支、tip 与相对父分支的提交列表。用户逐字输入 \`discard\` 才离开目标检出、在 \`repoRoot\` 运行 \`node "$LIFECYCLE" remove "<child-branch>" discard "<expected-tip>"\`。` + removeSnapshot + `
丢弃不落地、不建 PR、不自动写清单。若用户另行选择取消,只在 owned feature 清单里把对应行改为 \`cancelled\`,同时写一条带标签的变更记录,同一个路径限定提交;不得取消已落地行。
`);
}

function pinDelivery(text) {
  const lookup = '按「远端绑定」从确切 head 读取同仓 PR/MR';
  text = replace(text, '先按 head 查 PR:`speccode query-pr --cwd . --number <feature 分支>`(该位置接受分支名)。', lookup + '。');
  text = replace(text, '按 head 查 PR(`speccode query-pr --cwd . --number <feature 分支>`)', lookup);
  text = replace(text, '每 30s `speccode query-pr --cwd . --number <PR 号>`', '每 30s 用「远端绑定」下同一仓库与已核实的 PR/MR 编号重查');
  text = replace(text, '`gh pr list --head <feature 分支> --state all` / `glab mr list --source-branch <feature 分支> --all`(默认只列开着的,合并后的 PR 要带状态参数)', '「远端绑定」下按 head 查号(包含已合并状态)');
  text = replace(text, '`gh pr list --head <feature 分支> --state all` / `glab mr list --source-branch <feature 分支> --all`', '「远端绑定」下按 head 查号');
  text = replace(text, '已合并 → 「收尾」;仍开(给出 PR 号,或修复登录后重查)', '已合并 → 先取得可核验的 PR/MR 与 exact head tip 证据,无证据保留检出;仍开(给出 PR 号,或修复登录后重查)');
  text = replace(text, '3. `git -C <主仓根> push -u origin <feature 分支>`;pr_tool 建 PR(base=`<default-branch>`, head=`<feature 分支>`);`pr_tool=none` → 打印等效命令并中止。', '3. 从 fresh inspect 的 owned feature 精确 tip 推送到 origin 上该分支,再按「远端绑定」建 PR/MR。不用当前检出的其他分支或 ref;`tool:none` 或目标绑定失败均不执行推送/创建。');
  text = replace(text, '1. 同步 base:`git -C <主仓根> push origin <default-branch>`;non-fast-forward → 中止提示处理分叉。', '1. 选菜单第 5 或 6 项后,重新核实 delivery-target 与本地默认分支的完整 ref。如需同步 base,只向该确切 origin/base 推送;non-fast-forward → 停止。不允许 force,`tool:none` 时不推送。');
  text = text.replaceAll('`git -C <主仓根> push origin <feature 分支>`', '重新核对 delivery-target 与 owned feature tip 后按精确源 SHA/目标 ref 推送(禁止 force)');
  text = line(text, '2. 建 PR 前探测:', '2. 建 PR 前的 squash-only 探测:仅 gh 用 `gh api --hostname "<verified-host>" "repos/<verified-owner>/<verified-repo>"`(值只从 delivery-target 的 repo 拆出),若允许 merge commit/rebase 或禁用 squash,给出 squash-only 配置提示;无法读取或 glab 时静默、不阻断。');
  const anchor = '\n## 推导进度(`--resume` 与首次运行相同)\n';
  return replace(text, anchor, [
    '', '## 远端绑定(每次查询、创建、推送、清理前核验)', '',
    '运行 `node "$LIFECYCLE" delivery-target`;以输出的 `tool`、`repo`、`base` 绑定 PR 工具、带主机的仓库与 `<default-branch>`。只允许同一个验证过的 origin 拉取/推送目标;目标变化或校验失败停止,不切换成默认仓库或从环境猜测。`tool:none` 时可在本地完成清单门禁与归档,仅展示手动发布指引,不进行任何 PR 写入、推送或交付清理。',
    '- 按 head 查号:`gh pr list --repo "$DELIVERY_REPO" --head "$FEATURE_BRANCH" --state all --json number,url,headRefName,baseRefName,isCrossRepository` 或 `glab mr list --repo "$DELIVERY_REPO" --source-branch "$FEATURE_BRANCH" --all --output json`。只接受同仓、精确 head 和 base 的结果,多条且不能唯一确认则停止,不猜编号。',
    '- 按号核对或轮询:`gh pr view "$PR_NUMBER" --repo "$DELIVERY_REPO" --json number,url,state,headRefName,headRefOid,baseRefName,isCrossRepository,mergeable` 或 `glab mr view "$PR_NUMBER" --repo "$DELIVERY_REPO" --output json`。核对同仓、精确源/目标分支与 head SHA。GH 的 OPEN + CONFLICTING 或 GitLab opened + has_conflicts 判为 CONFLICTING;其余 opened/OPEN、CLOSED、MERGED 对应原状态;错误、未核实或不认识的响应是 UNKNOWN。用户提供编号时仍做同样核对。',
    '- 建 PR/MR(仅用户从菜单选择后):`gh pr create --repo "$DELIVERY_REPO" --head "$FEATURE_BRANCH" --base "$DELIVERY_BASE" --title "$TITLE" --body "$BODY"` 或 `glab mr create --repo "$DELIVERY_REPO" --source-branch "$FEATURE_BRANCH" --target-branch "$DELIVERY_BASE" --title "$TITLE" --description "$BODY"`。`DELIVERY_REPO`/`DELIVERY_BASE` 只取 helper 的 `repo`/`base`;分支与 tip 只取 owned feature。所有 PR/MR 操作都必须钉住目标仓库。',
    anchor,
  ].join('\n'));
}

function finishFeature(text) {
  text = replace(text, '(旧式集成分支则在主仓检出上运行)', '');
  text = section(text, '前置', '推导进度(`--resume` 与首次运行相同)', `
## 前置

` + initialized + ' ' + inspect + `
必须在 \`current.kind === 'feature'\` 且 \`features\` 中有该精确条目的 owned feature 中运行;无 live \`manifestPath\` 且无 committed \`archivePath\` 则停下,不提供无清单/旧式分支路径。用 \`repoRoot\`、\`feature.path\`、\`feature.branch\`、\`feature.slug\` 绑定 \`<主仓根>\`、\`<feature worktree 根>\`、\`<feature 分支>\`、\`<父 slug>\`;切到 owned feature 根继续。目标 trunk 由「远端绑定」的 base 确定。整个 feature 检出有未提交改动或未结束的 Git 操作 → 停止;对本命令自己中断的归档仅按「推导进度」核对、询问后补救,不覆盖用户改动。
`);
  text = line(text, '| 清单目录与归档目录都不存在', '');
  text = replace(text, '归档目录存在就不查下表', '仅 helper 返回 committed `archivePath` 时不查下表');
  text = replace(text, '先按 head 查 PR:', '先重新 inspect 绑定当前 owned feature。`manifestPath` 代表 live 清单,仅 `archivePath` 代表已提交归档;不得按目录名推断 PR head 或归档进度。先按 head 查 PR:');
  text = section(text, '门禁(清单为准)', '归档清单', `
## 门禁(清单为准)

先用 \`inspect.worktrees\` 确认无属于本 feature 的 owned child(按精确 \`parentBranch\`);若有则保留 live 清单并引导逐个 finishing-worktree --resume 或确认丢弃,不提前归档。对 live \`manifestPath\` 的首次归档路径执行 \`node "$LIFECYCLE" feature-gate "<feature-branch>"\`,要求每行 \`done/cancelled\`、每个 \`done\` 有 exact \`Speccode-Sub\` trailer,反向也一致,所有待确认条目清零。门禁失败原样列出并停止:请经 finishing-worktree --resume 补齐或在父清单确认/驳回并路径限定提交。MUST NOT 伪造 trailer 或自动修清单。已归档时先走续跑归档核对;涉及修正、建 PR 或清理前,从 owned feature 根对 committed archive 重新执行同一门禁,不以 live 清单缺失当作成功。
`);
  text = replace(text, '清单目录不存在(无清单的旧式集成分支)→ 跳过归档;否则 ', '取 live `manifestPath` 所在目录作为待移清单目录;');
  text = replace(text, '提交命令失败时 HEAD 还是上一个提交(旧式集成分支上那是用户自己的提交,可能已经推送)', '提交命令失败时 HEAD 还是上一个提交(可能已经推送)');
  text = replace(text, 'Feature-ID: <8位编号>`(从当前 feature 分支提取;无编号旧式分支可省略)', 'Feature-ID: <8位标识>`(取当前 owned feature 的 8 位标识)');
  text = replace(text, '首次运行:**先向用户呈现第 5–7 项的三项菜单**', '归档提交、续跑补救或 PR 阶段的修正之后,在 owned feature 根重新 inspect 和 `feature-gate` 核验 committed `archivePath`、门禁与 tip。执行任何 PR/推送动作前确认仍是这一 feature;状态变化时停止并重推导。首次运行:**先向用户呈现第 5–7 项的三项菜单**');
  text = replace(text, '归档目录存在的各行(清单目录已不存在),继续之前先重跑', '仅以 inspect 的已提交 `archivePath` 定位归档(保留原归档日期,不猜测);即使用户显式选择「PR 阶段的修正」也不能跳过本节的归档核对与归档门禁。归档目录存在的各行(清单目录已不存在),继续之前先重跑');
  text = replace(text, '`<feature worktree 根>` = `$(git rev-parse --show-toplevel)`;归档目录', '归档目录');
  text = replace(text, '检出有未提交改动 → 报告并停止:编号 feature 查整个 worktree(`git -C <feature worktree 根> status --porcelain` 非空);旧式集成分支查归档目录(`git -C <主仓根> status --porcelain -- speccode/archive/<归档日期>-<父 slug>-feature` 非空——归档之后清单不在 `speccode/features/` 下,「门禁」一节的护栏对它是空检查)。', '检出有未提交改动 → 报告并停止:`git -C <feature worktree 根> status --porcelain --untracked-files=all` 非空。');
  text = replace(text, '编号 feature 的 worktree 里可以 `git -C <feature worktree 根> restore --staged --worktree .`,旧式集成分支只 `git -C <主仓根> restore --staged --worktree -- <那些路径>`,MUST NOT 不带路径地 restore 整个检出', '只 `git -C <feature worktree 根> restore --staged --worktree -- <那些路径>`,MUST NOT restore 整个检出');
  text = line(text, '2. 清理 feature worktree 与本地分支:', '2. **只在确认交付后清理**:必须有确切 feature head 对应的、base 为 `<default-branch>` 的 PR 已 `MERGED` 的证据;按续跑表核实:用户口头报告不足以清理;配置的 gh/glab 必须能确认同仓、正确 base、确切 head 和 head SHA 的 PR/MR 已合并,与本地待删除 tip 一致。查不到或不一致就原样保留检出。归档核对通过且路径/分支/tip 未变,在主仓运行 `node "$LIFECYCLE" remove "<feature-branch>" delivered "<expected-tip>"`。' + removeSnapshot + ' 保留远端分支,不 prune。');
  text = line(text, '3. 编号 feature:主仓检出的 HEAD', '3. 仅在主仓确实检出 `<default-branch>` 且干净时可 `git -C "<主仓根>" fetch origin` 并 `git -C "<主仓根>" pull --ff-only --no-autostash origin "<default-branch>"`(失败仅警告);否则报告并保持现有检出不动,不 checkout。');
  text = line(text, '- MUST NOT 在用户不知情的情况下 stash 用户改动。编号 feature:', '- MUST NOT stash、覆盖或删除用户改动。owned feature 检出不干净则报告并停止,不归档、不推送、不清理。');
  return pinDelivery(text);
}

function testing(text) {
  text = section(text, '前置', '菜单(恰好三项)', `
## 前置

` + initialized + ' ' + inspect + `
主仓配置读取失败或非对象即停。按 \`test_branch\` 键存在性分流，存在即共享，损坏或验证失败停止，绝不降级。缺键且无旧共享绑定才用临时菜单。\`--clean\` 只走清理，\`--ask\` 重新询问测试约定。其他情况:当前是 owned feature 则选它;当前是已登记的 owned child 则用 \`context\` 取其父 feature;其余只从 \`features\` 中有 live \`manifestPath\` 的 owned feature 请用户选择。无法确认精确路径、分支或已提交清单则停。使用 feature 的 \`path/manifestPath\` 作清单回写位置、\`slug\` 作父 slug;从已提交清单读测试来源与命令,不读子检出副本。\`repoRoot\` 作主仓根。
`);
  text = line(text, '`--clean`:跳过菜单与前置第 2、4、5 步', '`--clean`:只执行清理。`--ask`:进入「测试约定」时重新询问。');
  text = section(text, '测试 worktree(第 1、3 项;第 2 项要求它已存在)', '状态回写(合入之后)', `
## 共享提测

仅提供「合入并测试」和「只重跑测试」。禁止共享强推、远端删除和从 trunk 重建。所有远端操作在主仓执行。以主仓配置的短名为目标，拒绝非字符串、空串、空白、NUL、以 -、origin/ 或 refs/ 开头、HEAD、@，用 git check-ref-format 检查完整 refs/heads/ 引用。复核\`node "$ENGINE" default-branch --cwd .\` 和 \`git ls-remote --symref origin HEAD\`，拒绝任一主干、查询错误、多个或非 refs/heads/ 符号引用。无符号引用时仍核实本地解析的主干。记录 \`git remote get-url --all origin\` 和 \`git remote get-url --push --all origin\` 的唯一且相同地址，拒绝镜像推送。用 \`git ls-remote --exit-code --heads origin refs/heads/<testTarget>\` 只接受唯一精确同名引用。

每次重新 inspect，核对 owned test 路径、分支、创建基准、预期 tip 和归属，拒绝锁定或进行中的 Git 操作。inspect 不验证目标。共享模式已有 test 时从该检出的 \`git rev-parse --absolute-git-dir\` 只读核实 \`speccode-shared-test/target.json\` 与 \`speccode-shared-test.json\` 均为普通文件、目录无链接，两份内容都严格等于 \`JSON.stringify({name: testTarget, base: inspect.test.base})\`。临时模式要求两处绑定连同绑定目录均不存在。残缺、错配或无法证明即停，不改写绑定。
- 合入并测试每轮即使已有检出也运行 \`node "$LIFECYCLE" create-test\`。使用 create-test 返回的 testTarget 和 testBase；本地分支仅由 worktree.branch 指定。复核 testTarget 等于配置、worktree.tip 和远端 SHA 等于 testBase，重新 inspect 核实绑定。展示路径、本地分支、目标和基准，进入下方公共合入步骤 3–5。
- 只重跑保持 HEAD 且不推送。要求已有干净且绑定匹配的检出，不运行 create-test。展示现有 SHA，核实创建基准是 HEAD 的祖先，并检查创建基准仍在远端历史中（按下文抓取并核对）。只核对已包含来源，进入测试约定和执行测试，CI 仅查看此 SHA 既有结果。

## 测试 worktree、合入对象与重建

步骤 1、2 仅用于临时菜单。临时只重跑同样要求已有且无共享绑定，保持 HEAD，跳过合入和状态回写。

1. 只复用 \`inspect.test\` 对应的 owned 检出,不认目录、手工 worktree 或分支名猜测。只重跑要求它已经存在。合入或重建时若不存在 owned test,运行 \`node "$LIFECYCLE" create-test\`,用返回的 \`worktree.path\`、\`worktree.branch\` 和 \`worktree.tip\`。默认分支由 helper 解析。需要最新 trunk 可先显式 fetch 默认分支;无远端时说明只使用本地 tip,fetch 失败时报告并停止,不隐瞒使用陈旧 tip。
2. 重建时展示旧 owned test 的路径、分支、tip,让用户确认。重新 inspect 核对后运行 \`node "$LIFECYCLE" rebuild-test "<expected-tip>"\`。只在该 owned test 中安全回到已解析的 trunk tip;路径与分支不变。` + removeSnapshot + `
   拒绝脏、陈旧或非托管的检出;不 reset --hard、不 clean、不 prune、不删除残留目录或手工引用。
3. 合入前重新 inspect,核对 owned test、父 feature 与选中子变更的精确 \`path/branch/tip\`。只选择该 feature 的 \`rows\` 登记的在飞 owned children(排除 \`done/cancelled\`、无分支与有 exact landed trailer 的行)。无 owned 检出则说明,不得用同名本地或远端 ref 补位。按清单顺序列出,默认全部,用户可选子集;无合格行则先询问是否仅测 feature。提示子检出未提交改动不包含在测试结果中。
4. 固定本轮父、子来源 SHA，重试也沿用。共享时从 testBase 开始记录预期 HEAD 和空列表。临时模式从当前 tip 开始。每步先用 \`git merge-base --is-ancestor <来源 SHA> <预期 HEAD>\` 判断，返回 0 表示已包含的无操作来源，合入后 HEAD 必须不变，单独登记；返回 1 时成功后核实新提交恰有双亲，按顺序记录「新 SHA 预期 HEAD 来源 SHA」，更新预期 HEAD。其他返回码或不符即停。历史检查与合入禁用 replace 对象。即使 pull.twohead=octopus 也显式使用 ort。测试检出必须干净且无未结束 Git 操作。先 feature,再逐个子变更,仅合入已固定且核实的精确 tip:\`git -C "<test.path>" merge -s ort --no-ff --no-edit --no-autostash --no-overwrite-ignore "<verified-tip>"\`。每次合入前重读配置并重新 inspect 核对绑定、路径、归属和预期 tip（重试允许下文逐笔核对的清单提交，但合入原 SHA）;测试 tip 每步只能按自己成功的合入结果推进,有意外变化就停。MUST NOT squash。冲突先记文件,只 abort 本次在已验证测试检出发起的 merge,停止并引导回父/子检出解决;无冲突的非零退出只报告停止,不自动 abort。仅临时模式下，若旧测试分支含后来落地子变更的原始提交,建议重建后再跑;不在测试检出解决并提交冲突。
5. 合入成功后重新核对来源、检出及 HEAD。两种 hook 的 test_branch 共享时填 testTarget，临时填本地分支。触发 \`onTestMerged\`(warn-only;载荷含 \`command\`、\`feature_branch\`、实际合入的 \`worktree_branches\`、\`test_branch\`)。再在 owned feature 更新状态（重试不重复回写已核对的状态）,并执行测试约定。仅重跑路径不更新状态;只对已验证的 owned tip 做祖先核对,说明哪些新提交未包含在测试中。
`);
  text = line(text, '回写前 `git -C <写回位置>', '回写前重新 inspect 核对 owned feature 的 path/branch/tip 仍是纳入测试的版本;`git -C "<写回位置>" status --porcelain --untracked-files=all -- "<manifestPath>"` 非空或登记行状态变化 → 停止并请用户处理。只把本轮已合入的 `row.slug` 行从 `in_progress` 改为 `testing`,已是 `testing` 的不动;无变化则不提交。有变化才路径限定提交:');
  text = replace(text, 'git -C <写回位置> add speccode/features/<父 slug>/feature.md', 'git -C "<写回位置>" add -- "<manifestPath>"');
  text = replace(text, '-- speccode/features/<父 slug>/feature.md', '-- "<manifestPath>"');
  text = replace(text, '## 执行测试', `## 共享推送与复验

共享「合入并测试」先按「执行测试」顺序执行，仅在选择推送后 CI 且所选本地测试通过后进入本节推送步骤。只在此处推送，不再执行临时推送。最后的预期 HEAD 为 verified-sha，测试前后、首次和重试推送前以及重置前均须复验：
- 重读主仓配置，重新 inspect 核实绑定、所有权、来源和实际 HEAD。父分支仅允许从原 SHA 连续追加逐笔核对过的本轮清单状态和测试约定提交，保留原 SHA 用于合入和复验。核对登记行、路径与实际 diff，任何其他变化或写回失败即停。测试检出必须干净且无进行中操作，含未跟踪、忽略文件、assume-unchanged 或 skip-worktree 均停止。
- 在测试检出用 \`git --no-replace-objects rev-list --first-parent --reverse --parents <testBase>..<verified-sha>\` 核对完整第一父链。逐行逐字比对本轮列表、顺序及双亲，空列表要求 verified-sha 等于 testBase。逐步核对已包含的无操作来源确为当时 HEAD 的祖先。用 merge-base --is-ancestor 核实基准及每个来源均为 verified-sha 的祖先。任何额外提交、错误或不符立即停止。
- 重做共享目标校验，核实 URL 未变，展示地址、本地分支、origin 完整目标、基准及已验 SHA。每次用户确认后再做全部复验，远端仍为 testBase 才以主仓为 cwd、分离参数执行普通推送：
\`git push --no-follow-tags origin <verified-sha>:refs/heads/<testTarget>\`
普通推送无法消除最后一刻删除后重建的竞态，需服务端保护创建和删除。

推送前发现并发前进或普通推送明确因非快进被拒，共用额度最多重试一次。\`git fetch --no-tags --refmap= origin refs/heads/<testTarget>\` 成功才取 \`git rev-parse --verify FETCH_HEAD^{commit}\` 为 next，与唯一精确远端引用核对。要求 next 不等于 testBase 且 \`git merge-base --is-ancestor <testBase> <next>\` 成功。展示待重置的本地检出、当前 SHA 和 next，询问是否允许重置。用户确认后、重置前立即重复全部复验，要求远端仍等于 next，配置、归属、来源、干净状态、HEAD 和第一父链均未变，且独有历史全为本轮合并。任一条件不满足即停，全部通过才在本地受管测试检出执行 \`git -C "<test.path>" reset --keep <next>\`。重新 inspect 核对 HEAD 为 next，以 next 替换 testBase，清空合并记录，按原顺序重合原 SHA，重走钩子、重测并再次复验和确认。新一轮取代旧轮，不再返回旧轮推送。远端删除、改写、再次变化、来源或配置变化、权限或网络错误均立即停止。推送最终失败按 ci 失败上报。
成功后只查看对应 SHA 的流水线，展示 \`gh run list --branch <testTarget> --commit <verified-sha>\` 或 GitLab 流水线页，不轮询。CI 与人工结果必须匹配实际提交或对应构建。

## 执行测试

各项执行前后重新 inspect，核实来源（仅允许上述清单回写）、配置、绑定和被测 HEAD 未变。未选择来源仅报告合入，所选 CI 或人工结果缺失或不匹配则报告待验收，均不得记为通过。`);
  const results = '任一项失败或用户中止 → 报告未通过并停止,保留 `testing` 状态,修复在子变更检出;全部来源通过才报告通过并按本轮合入或祖先核对列出的 owned 子变更引导 finishing-worktree。只合入 feature 时通过则推进下一 planned 行或 finishing-feature;失败引导开修复子变更。结果不写入清单。';
  text = line(text, '任一项失败或用户中止 →', results);
  text = replace(text, '成功后为本地测试分支设置对应 origin 上游。', '成功后只报告实际目标和 SHA，不改变上游。');
  text = replace(text, '写回失败 → 报告并继续(本次按用户的回答执行)', '写回失败 → 共享模式停止，临时模式报告并按本次回答继续');
  text = replace(text, '临时推送（含重推）前', '以下仅限临时模式，目标只用已核对的 worktree.branch，重查 inspect 和绑定缺失，禁止推送任一默认主干。临时推送（含重推）前');
  text = section(text, '清理(`--clean`)', '护栏', `
## 清理(\`--clean\`)

重读主仓配置并核实绑定未变，共享模式重新核实 origin 地址和目标，仅由 remove 校验共享远端包含创建基准和当前 tip，失败保留现场。只处理 \`inspect.test\`。不存在则报告,不寻找同名 ref;存在则展示准确路径、分支、tip 并确认。先离开目标检出,从主仓运行 \`node "$LIFECYCLE" remove "<test.branch>" test "<expected-tip>"\`。` + removeSnapshot + `
脏或冲突都停止,不删任何远端分支、不 prune。
`);
  return line(text, '- 所有 `git worktree` 操作', '- 创建、重建与清理只经 lifecycle helper。清单回写 MUST 带路径限定,绝不在子或测试检出改清单。');
}

function init(text) {
  text = replace(text, 'optional pr_tool / worktree_dir / hooks', 'optional pr_tool / hooks / test_branch');
  text = line(text, '2. **询问 worktree_dir**:', '2. Codex worktree 使用原生设置,不在项目配置选择目录。全新 init 不写 `worktree_dir`;二次 init 遇到该键时原值透传给其他宿主,不消费、不校正或删除。');
  text = replace(text, '完整引擎和 lite 同样执行', '在主仓执行');
  text = replace(text, '与 default-branch 解析', '与 `node "$ENGINE" default-branch --cwd .` 解析');
  text = line(text, '   - lite 手写配置', '');
  text = line(text, '4. **组装 config v3**', '4. 组装 config v3 时仅在校验并确认后加入 `test_branch`。首次留空省略，二次仅经确认修改或清除，保留原 `worktree_dir`。写入前重新读主仓配置并运行 `node "$LIFECYCLE" inspect`，配置变化或归属不明即停。新增、修改或移除目标时如已有 inspect.test，先保留原配置，引导在原配置下 /speccode:testing --clean 后重试，禁止改绑。其余字段为 `version: 3`、`initialized_at`(ISO 8601 UTC)、`pr_tool`;`hooks` 仅用户配置时存在。用 `node "$ENGINE" write-config --cwd . --json-stdin` 保存(二次 init 先走幂等流程,不提前写入)。');
  text = replace(text, '(lite 模式跳过本步并说明——`repo-merge-config` 属锚点段「编排不可用」行,本命令不因此中止)', '');
  text = line(text, '3. 逐字段比较旧 config 与新值:', '3. 对 `pr_tool`/`hooks`/`test_branch` 比较旧值与候选值;变化则请用户选择保持 / 采用 / 清除。原有 `worktree_dir` 透传,不参与询问或 diff。');
  text = line(text, '5. 用 `write-config --json-stdin` 写回', '5. 再执行全新流程第 4 步的写入前检查（含 inspect.test），确认原配置和绑定未变，才用 `node "$ENGINE" write-config --cwd . --json-stdin` 写回;随后同全新流程运行 squash 探测,打印摘要。');
  return line(text, '- 写 config 在引擎模式下', '- 写 config 一律经 staged engine 的 `write-config --json-stdin` 原子写入,不手写文件。');
}

const planScope = '只接受已绑定子检出内 `speccode/changes/<slug>/plan/` 下的计划;显式路径必须解析在这个目录中(拒绝指向其他变更或外部目录),再交给伴生脚本。';
const contexts = {
  proposing(text) {
    text = replace(text, '**应在开发分支(`<type>/<slug>`、非 trunk)上运行**(`git rev-parse --abbrev-ref HEAD` 校验)。', '**只在已登记的 Codex 子变更检出运行**。');
    text = line(text, '2. `git rev-parse --abbrev-ref HEAD` 取当前分支为 F', '2. ' + childContext);
    return line(text, '3. 计算 slug = F 的 slug 段', '');
  },
  brainstorming: withTrunkGuard(1),
  'writing-plans': withTrunkGuard(1),
  applying: withTrunkGuard(2),
  syncing: withTrunkGuard(2, '`speccode/changes/<slug>/` 不存在 → 报错「未找到需求目录,请先 /speccode:proposing」,退出。'),
  archiving(text) {
    text = line(text, '归档提交完成后，根据', '归档提交完成后，重新运行 `node "$ENGINE" read-config --cwd .`，按主仓配置对象是否存在 `test_branch` 键分流。');
    return withTrunkGuard(2, '若用户显式指定 slug,必须与 `row.slug` 完全一致;否则停止,不得在此检出归档其他子变更。`speccode/changes/<slug>/` 不存在 → 报错退出。')(text);
  },
  'subagent-driven-development'(text) {
    text = line(text, '确保工作发生在隔离工作区中:', '');
    return line(text, '**绑定功能分支**:', '**绑定子检出与计划**:' + childContext + ' ' + planScope);
  },
  'executing-plans'(text) {
    text = line(text, '1. 确认已在 speccode worktree 中', '');
    return line(text, '2. **绑定功能分支**:', '2. **绑定子检出与计划**:' + childContext + ' ' + planScope);
  },
};

function withTrunkGuard(step, followup = '') {
  return (text) => {
    text = line(text, step + '. **trunk 防护**:', step + '. ' + (step === 1 ? initialized + ' ' : '') + childContext);
    return line(text, (step + 1) + (followup ? '. 确定 slug:' : '. `git rev-parse --abbrev-ref HEAD` 取当前分支为 F'),
      followup ? (step + 1) + '. ' + followup : '');
  };
}

const lifecycleOverlays = {
  'creating-feature': createFeature,
  'creating-worktree': createChild,
  'finishing-worktree': finishChild,
  'finishing-feature': finishFeature,
  status,
  reset,
  testing,
  init,
};

const overlays = { ...lifecycleOverlays, ...contexts };
export const codexOverlaySkills = Object.keys(overlays);

export function overlaySkill(skill, text) {
  if (!Object.hasOwn(overlays, skill)) return text;
  const transform = overlays[skill];
  try {
    const from = position(text, '\n> **引擎可用性(lite 探测)**:');
    const to = text.indexOf('\n\n', from + 1);
    if (to < 0 || !text.slice(from, to).includes('lite 模式不支持并行编排')) throw new Error('unexpected engine section');
    text = text.slice(0, from) + '\n' + runtime + text.slice(to);
    text = transform(text);
    if (Object.hasOwn(contexts, skill)) {
      text = text.replaceAll('`<type>/<slug>`、非 trunk', '由 context 验证归属');
    }
    // Stage the engine from the same installation too, selecting only known CLI calls.
    return text.replace(/\bspeccode (?=(?:read-config|backup-config|default-branch|plugin-root|query-pr|repo-merge-config|run-hook) --cwd)/g, 'node "$ENGINE" ')
      .replaceAll('`read-config` 加载 config', '`node "$ENGINE" read-config --cwd .` 加载 config');
  } catch (error) {
    throw new Error('Codex overlay for ' + skill + ': ' + error.message, { cause: error });
  }
}
