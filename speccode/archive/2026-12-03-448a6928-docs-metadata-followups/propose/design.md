# Design: docs-metadata-followups

## Context

npm 包 `speccode` 已发布(0.9.0,`latest`),门面与宿主映射文档里 18 行仍写着「待首次发布」。同批处理的还有几处元数据与守卫的小问题:`package.json` 的 `repository` 是字符串(npm 发布时告警)、CHANGELOG 的 `[0.1.0]` 指向旧仓名、`tests/cli.test.mjs` 依赖新版 git 的报错文案、README 对比表的 lite / MCP 两行没有守卫、`pr-tool-integration`「pr_tool 安装校验」的文字落后于 init 正文。

## Goals

- 文档只说现在为真的事,并且有守卫——同类措辞不会再静默过期。
- 修正只碰文字、元数据与测试,不改任何命令的行为。

## Non-Goals

- 不改 init 的行为;不处理发布纪律(发版清单、门面守卫的零 bump 分支与衔接检查、npm 发布工作流);不动历史 CHANGELOG 条目。

## Decisions

- **措辞守卫放在 `tests/docs-alignment.test.mjs`,范围 = 四份门面文档 + `references/host-mapping/*.md`。** 判据是短语表(`首次发布` / `待发布` / `尚未发布` / `发布后可用` / `first publish` / `not yet published` / `after publish` / `once published`;评审 M3 之后补了同义写法、去掉了冗余子串),不是语义判断——守卫的职责是让下一轮改动的人看见。CHANGELOG 不在范围内(历史条目记录当时的事实);`support/` 也不在(发版清单里可以合法地说「全新包的首次发布」)。git 文案正则放宽时,断言信息写明两种文案各自对应的 git 版本(评审 M1:初版只写在注释里)。
- **host-mapping 的 npx / npm 形态从「待首次发布」改成「待验证」**,而不是删掉标记:发布已成功,但这一形态的冒烟验证没做过;与各文档既有的 `**待验证**` 约定和「MCP 已知开放项」清单一致(`tests/host-mapping.test.mjs` 钉着这两样)。
- **对比表守卫按表头定位。** README 的对比表以 `| Capability | speccode |` / `| 能力 | speccode |` 开头;守卫取出这张表的行,要求一行含 `MCP server`,另一行含 `lite` 且含 engine / 引擎 / 文档 / document(评审 M4 之后收紧:只按 `lite` 一个词匹配时,删掉该行再把词挪到别的行标签里仍能通过)。不钉整行文字(对比表的措辞会随功能演进),只钉规格场景要求的两行存在。
- **`repository` 改成 `npm pkg fix` 会给出的对象形式**(`{ "type": "git", "url": "git+https://github.com/vip-pan/speccode.git" }`)。实现时发现本机 npm 的 `npm pkg fix` 会把整个 `package.json` 重排成多行(diff 很吵),而它的语义改动只有这一项——所以按它的输出手改这一行,其余保持文件原有的紧凑格式(在临时副本上对照过);`npm pkg set repository.type=…` 对字符串值直接报 `EOVERRIDEVALUE`,也走不通。
- **git 文案正则放宽为 `/already (checked out|used by worktree) at/`**:git 2.39 的文案是 `is already checked out at`,新版是 `is already used by worktree at`;被测事实是「git 拒绝检出被另一个 worktree 持有的分支」,不是某一版 git 的措辞。
- **规格 delta 只改场景与一句正文**:「未安装 → 告知并询问是否降级;最终值经用户确认」是 init 现行行为,把规格文字对齐到它;不借机改写该 requirement 的其他部分。

## Risks

- 措辞守卫的短语表可能误伤将来合法的「首次发布」叙述(例如一篇讲发版史的文档)→ 范围限定在门面文档与 host-mapping,这些文档不讲历史;真要用时改短语表是一行的事。
- 对比表守卫在表头改名时会红 → 错误信息写明「以表头行定位」,改表头的人一眼能修。
