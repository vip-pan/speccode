---
tier: 1
---

# Proposal: conflict-marker-guard

> 测试卫生守卫。轻档:没有任何 capability 语义变更——仓库内部的检查,不属于 speccode 的任何能力;`specs/` 为空、省略 design.md;Tier 1,由 `/speccode:applying` 按 TDD 实现。

## Why

各 feature 分支都往 `CHANGELOG.md` 的 `[Unreleased]` 顶部插条目,后合的分支必然在那里与 trunk 冲突、要手工解决(2026-12-03 #77–#80 四次交付每次都冲突)。最容易犯的错是漏掉标记;而 Markdown 里的标记不影响任何语法——现有门面守卫(`tests/docs-alignment.test.mjs`)只看 `## [版本]` 标题行与几句特定的话,标记落在 `[Unreleased]` 段内不影响任何一条:带标记的 CHANGELOG 被提交后全量 271/271 全绿(2026-12-03 演练 #77 与 #78 的合并时实测),会一路合进 trunk,直到有人去读才发现。

## What Changes

- 新增 `tests/conflict-markers.test.mjs`:
  - `conflictMarkers(text)`:返回文本里行首的两侧冲突标记(`<<<<<<<` / `>>>>>>>`,恰好七个字符,后接空白或行尾)所在行号;单独一行的 `=======` 不算——它是合法的 Markdown 标题下划线(setext heading);八个及以上也不算——那是 Markdown 的嵌套引用块。七个是 git 的默认长度,守卫与它耦合(`conflict-marker-size` 可以改,本仓库没有 `.gitattributes`)。
  - `markersUnder(root)`:先核对前提——`root` 必须是一个索引里有 Markdown 文件的仓库的顶层,否则抛错(fail-closed,信息分三种:不在任何仓库里 / 不是仓库顶层 / 索引里没有 Markdown 文件——每一种都会让 `git ls-files` 对着别的索引空转或什么都不列,报一个假的「干净」);通过后对 `root` 下 `git ls-files -z -- *.md` 列出的每个文件调用上式,返回 `<相对路径>:<行号>` 列表(只看受跟踪的文件:已暂存的新文件在列,未跟踪的不在;同一路径只列一次——未解决的合并里它在索引里有三个阶段;工作树里被删而未暂存的文件读索引里的版本,读不到就抛错、不当作干净;`-z` 让非 ASCII、带引号或反斜杠的文件名原样回来)。
  - 五个用例:识别函数的自测(两侧各含八个、六个的反例);前提的自测(仓库的子目录、任何仓库之外、只 `git init` 的空仓库各以对应的信息拒绝);临时 git 仓库里 `markersUnder` 报出带标记的受跟踪文件(含非 ASCII 与带引号的文件名、只暂存未提交的新文件、已暂存带标记的版本而工作树副本被删)与准确行号、不报未跟踪文件、不报只含 `=======` 下划线的文件、不报非 Markdown 文件、文件被删而未暂存时仍报;未解决的合并里同一路径只报一次,冲突文件被删后读不到索引副本就抛错;真实仓库 `markersUnder(ROOT)` 为空。
- `CHANGELOG.md`:`[Unreleased]` 加一条 Added。

## Capabilities

无。仓库内部的测试卫生检查,不改变任何命令、verb、tool 或文档门面的行为。

## Impact

- 代码:无行为变化;只新增一个测试文件。
- 测试:全量 +5。
- 风险:将来若有文档要在列首展示冲突标记,守卫会红——把标记写在行中,或在围栏 / 缩进代码块里缩进到列 0 以外即可;不做白名单,避免守卫自己长出例外。守卫的前提是测试在一个文件已暂存的 git 检出里运行:在 `git archive` 导出的副本或源码包里,真实仓库那条用例会红,错误信息写明需要 git 检出(副本里先 `git init` 再 `git add -A`——只 `git init` 的副本索引为空,用例会空转,所以它还断言索引里有 Markdown 文件)——选红而不选跳过,因为「跳过」会把一个不再运行的守卫藏成「全绿」。两个已知的不覆盖:diff3 / zdiff3 风格的基线标记 `|||||||`(两侧行还在时照报;只删掉两侧行而留下它时放行),以及仓库将来自己设置 `conflict-marker-size`。
- 被否的备选:把检查并入门面守卫 `tests/docs-alignment.test.mjs`——那份文件管的是 README / DESIGN 的结构与对齐,仓库范围的卫生检查放进去会让它的职责变模糊;扩展到全部受跟踪的文本文件——本变更只做 Markdown:它是最高频的冲突点(CHANGELOG、规格、清单都在那里冲突),其余类型暂不覆盖。评审实测这不是因为别处已有保险:71 个非 Markdown 受跟踪文件里有 12 个注入冲突块后套件照样全绿,其中包括随插件分发、没有任何测试读取的 `hooks/hooks.json` 与决定 CI 是否运行的 `.github/workflows/test.yml`——扩大覆盖面记为后续项。
