# Tasks: conflict-marker-guard

> Tier 1:`/speccode:applying` 逐条实现。A1 与 A2 是一组 TDD(自测先红、实现后绿),A3 与 A4 同理。基线:`main` 全量 278(`d1a37c7`)。

## A. 守卫(TDD)

- [x] A1 `tests/conflict-markers.test.mjs`:写出 `conflictMarkers` 的骨架(恒返回空数组)与自测用例——行首的 `<<<<<<< HEAD` / `>>>>>>> main` 各报一行、行尾不带空格的 `<<<<<<<` 也算、CRLF 行尾的标记行也算、同一文本多处标记按行号升序、行中出现的标记不算、单独一行的 `=======` 不算。先确认红。
- [x] A2 实现 `conflictMarkers`:行首锚定的正则匹配两侧标记(恰好七个字符,后接空白或行尾),让 A1 转绿。
- [x] A3 同文件:`markersUnder(root)` 的骨架(恒返回空数组)与临时仓库用例——`makeRepo()` 后用 `commitFile` 提交一个带标记的 `docs/a.md` 与一个干净的 `docs/b.md`,再写一个未跟踪的带标记文件:期望恰为 `['docs/a.md:3', 'docs/a.md:7']`。先确认红。
- [x] A4 实现 `markersUnder`:在 `root` 下 `git ls-files -z -- '*.md'`,逐个读取并调用 `conflictMarkers`,让 A3 转绿。
- [x] A5 真实仓库断言:`markersUnder(ROOT)` 为空(`ROOT` 与其他测试一样由 `import.meta.url` 定位)。

## B. 记录与验证

- [x] B1 `CHANGELOG.md`:`[Unreleased]` 加一条 Added(原因、检查范围、`=======` 不拦的理由)。
- [x] B2 全量 `node --test ./tests/*.test.mjs` 全绿(278 + 3 = 281)。变异验证(一次性副本):去掉行首锚定 → 自测红;去掉 `>>>>>>>` 分支 → 自测红;把 `=======` 也当标记 → 自测红;`git ls-files` 加 `--others`(只看未跟踪文件)→ 临时仓库用例红;`markersUnder` 恒返回空 → 临时仓库用例红。(2026-12-03 实测:7 个变异全部被抓住——去掉行首锚定 / 只认开头一侧 / 把 `=======` 也当标记 / 不容忍 CRLF / 只看未跟踪文件 / 扫描恒返回空 / 允许空白前导,前四个与最后一个由自测抓住,其余由临时仓库用例抓住。其中「不容忍 CRLF」与「允许空白前导」起初存活:前者的原因是 CRLF 用例里的标记都带着标签、`\r?` 没被用到,后者是自测里没有缩进的示例——补了「CRLF 且标记后无内容」与「缩进的示例不算」两条断言后被抓住。A3 的第一次红是用例笔误造成的(`writeFileSync` 多传了一个参数,抛 TypeError),不算数;修掉后让骨架重新确认红(实际 `[]` 对期望的两行)再实现。临时仓库用例的期望因此定为两条:`docs/a.md:3` 与 `docs/a.md:7`。)
- [x] B3 code review(BASE `f77496b`..HEAD `654c973`):结论「With fixes」(Critical 0 / Important 1 / Minor 9),按 receiving-code-review 逐条核实后处理,见下方「评审处理」;修正本身记在 C 节。(条目里的 BASE 初写 `6e49fc3`,比实际的审查下界多一个 propose 提交——审查者指出,已改。)

## C. 评审后的修正

- [x] C1(Important I-1)真实仓库用例补前提断言:`git rev-parse --show-toplevel`(经 `realpathSync` 归一)必须等于 `ROOT`,否则红——不在任何仓库里(归档副本、源码包)或落在别的仓库里(会对着别人的索引空转、报一个假的「干净」)都不能报「干净」。评审建议二选一(带原因跳过,或 fail-closed);选 fail-closed:跳过会把一个条件写反、从此不再运行的守卫藏成「全绿 + 1 跳过」,而本仓的既有约定是 fail-closed(`new-branch-id fails closed outside a git repository`)。实测:检出里绿;归档副本与「嵌在别的仓库里的未跟踪目录」两种场景都是红,错误信息写明原因;副本里 `git init` + `git add -A` 后恢复绿(第二轮评审指出只 `git init` 的副本索引为空、用例空转绿,见 D 节)。
- [x] C2(Minor M-1 至 M-4,评审建议 1)补五处「文档写了、测试没钉」的断言:自测加八个与六个的反例;临时仓库加带标记的非 Markdown 文件 `docs/e.txt`(不报)、文件名含中文的 `docs/中文.md`(报,钉住 `-z`)、只 `git add` 未提交的 `staged-new.md`(报,钉住「已暂存的新文件在列」)。
- [x] C3(Minor M-5)工作树里被删而未暂存的受跟踪文件改读索引里的版本(`git show :<路径>`),报告仍成立,不再以 ENOENT 中止;临时仓库用例里删掉 `docs/a.md` 后结果不变。
- [x] C4(Minor M-9)路径去重(`Set`):未解决的合并里同一路径在索引里有三个阶段,此前同一处标记报三遍;新增用例在临时仓库里制造一次真实的合并冲突,断言恰好两处。
- [x] C5(Minor M-6 / M-7 / M-8,文档)tasks A3 的期望改成两条、B3 的 BASE 改成 `f77496b`;proposal 把「恰好七个」的上界理由、`ROOT` 必须是仓库根、缩进这条出路、diff3 基线标记与 `conflict-marker-size` 两个不覆盖写进去;「Markdown 是唯一带标记也全绿的地方」与事实不符(评审注入实测 12 个非 Markdown 文件全绿),改为事实并把扩大覆盖面记为后续项。

## 评审处理(code review,2026-12-03)

- 结论「With fixes」(Critical 0 / Important 1 / Minor 9)。Important I-1 与 Minor M-1 至 M-6、M-8、M-9 全部采纳 → C1–C5。
- **M-7 部分采纳**:提案里那句否决理由是错的,已改成事实。范围没有扩大:本变更经用户确认的范围是受跟踪的 Markdown,扩大覆盖面牵涉「哪些文件算文本」的判断,记为后续项;评审点名的两个文件是 `hooks/hooks.json`(随插件分发,无测试读取)与 `.github/workflows/test.yml`(带标记时 GitHub 拒收工作流,CI 不跑而本地全绿)。
- **建议 1**(同一个提交里补 M-1 至 M-4)→ C2。**建议 2**(diff3 的 `|||||||`)与**建议 3**(`conflict-marker-size`)→ 记为已知不覆盖,写进 proposal 的风险段与测试文件的注释。**建议 5**(去重)→ C4。**建议 6**(AGENTS.md 的「测试约定」提一句)**不采纳**:清单写明本变更不改 `AGENTS.md`;可与扩大覆盖面一并留给后续项。
- 审查者自设的 8 个变异里 5 个存活(上界放开、下界放开、pathspec 放宽为 `*`、去掉 `-z`、只看已提交文件)——全部对应补上的断言。修正后重跑变异(一次性副本,15 个全部被抓住):原先 7 个;评审的 5 个;新增「不去重」「被删文件读成空」「前提断言取反」3 个。未解决的合并用例的期望起初写死行号且算错(git 把公共行留在冲突块外,标记在第 4、8 行),改为从冲突文件本身读出标记行并断言恰好两处。全量 281 → 282(原第三个用例保留,新增一个用例)。
- 审查者报告的「Expected 与实际不符」:① 我预告 HEAD 的归档副本上 281/281/0,实际 281/280/1——即 I-1,现在是有意为之的红;② 受跟踪 Markdown 是 516 个,不是 513(513 是 `main` 基线的数,本变更自己加了三个文档)——是我报数时用了 main 的数;③ tasks B3 的 BASE 多算一个提交;④ A3 的期望文字与断言不一致。均已更正。
- 过程披露的核实:审查者在一次性副本里用了 git 写操作(`init` / `add` / `commit` / `checkout -b` / `merge` / `reset` 等),全部发生在 `mktemp -d` 的副本里;本 worktree 上没有执行过任何被禁止的命令,结束时 `git status --porcelain --ignored` 为空。审查者另记下一条既有性质:套件假设系统临时目录不在任何 git 仓库内(`tests/verbs.test.mjs` 的「new-branch-id fails closed outside a git repository」),把 `TMPDIR` 设进已 `git init` 的副本里会让它假红。

## D. 第二轮评审处理(2026-12-03)

- [x] D1(Minor m1)自测补收尾一侧的反例(八个、六个的 `>`):此前只放开 `>>>>>>>` 一侧的上界或下界,两个变异都存活。
- [x] D2(Minor m2)回退读不到索引副本时抛错(未解决的合并里冲突文件被删 → `git show` 退出 128;blob 超出缓冲 → ENOBUFS),并给 `spawnSync` 加 64 MiB 的 `maxBuffer`。此前一律折叠成空串——与 I-1 要消灭的「假的干净」同类。未解决的合并用例补一条断言钉住。
- [x] D3(Minor m3 + m4)前提移进 `markersUnder` 自身(`requireCheckout`):不在任何仓库里、不是仓库顶层、索引里没有 Markdown 文件,各以一条可读的信息抛错;新增用例在每次运行里检验这三种拒绝。此前前提内联在真实仓库用例里,在正常检出里删掉它不会红;只 `git init` 不 `git add` 的副本索引为空、用例空转绿。提案、注释与本文件里「副本里 `git init` 即可」的措辞改成「先 `git init` 再 `git add -A`」。
- [x] D4(观察,顺手)临时仓库用例加名字带 `"` 的文件(`core.quotepath` 无论取什么值,`-z` 都被钉住)与「已暂存带标记的版本、工作树副本被删」(索引版本与 `HEAD` 版本在此可区分,读 `HEAD:` 的变异此前存活)。
- 结论「Yes」(Critical 0 / Important 0 / Minor 4):第一轮的 I-1 与采纳的 Minor 逐条确认到位,本文件记录的 15 个变异复现 15/15 被抓住;四条 Minor 全部采纳 → D1–D3,两条便宜的观察 → D4。
- 变异复验(一次性副本,25 个全部被抓住):第一轮的 15 个按现行文件重建;第二轮的 m1(两个)、m2、N-3、m3(删任一前提)、m4,加「扫描跳过前提」;另在只 `git init` 的副本与无 `.git` 的副本里确认真实仓库用例红、信息对应。全量 282 → 283(新增「前提拒绝」用例)。
- 不计量的观察:`feature.md`「不做」段里 Markdown-only 的旧理由在 feature 分支上更正(清单只在 feature worktree 改);`GIT_DIR` 泄漏、受跟踪文件被目录顶替、`.MD` 大写扩展名三条记为已知不覆盖;CHANGELOG 补半句(守卫要求测试在 git 检出内运行)。
- 过程披露的核实:第二轮审查者全程只读,副本与一次性仓库都在 `mktemp -d` 目录里并已删除;结束时 worktree 干净、HEAD 仍为 `ba3982c`——我核对属实。

## 收尾路由(不设勾选)

syncing(无 delta:报告后停止)→ archiving → finishing-worktree → finishing-feature。
