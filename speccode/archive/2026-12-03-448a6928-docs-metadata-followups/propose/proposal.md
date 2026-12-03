---
tier: 1
---

# Proposal: docs-metadata-followups

> 0.9.0 发版后的文档与元数据收尾。体量小,由 `/speccode:applying` 手动实现(Tier 1);含一条规格 delta——`pr-tool-integration`「pr_tool 安装校验」的文字与 init 正文对齐——所以按标准档生成 design.md 与 `specs/`,收尾时 syncing 真正合并 delta。

## Why

npm 包 `speccode` 已发布(0.9.0 在 npm 的 `latest`),发版 chore 留到「发版后」处理的几处文档与元数据问题现在才成立。它们都不影响行为,但其中第一项会误导用户:

1. **「待首次发布」已为假**(10 个文件 18 行):`README.md:31`、`README_CN.md:31`、`docs/DESIGN.md:283–284`、`docs/DESIGN_CN.md:283–284`、`references/host-mapping/README.md:7,17`、`references/host-mapping/{codex,kimi-code,opencode,pi}.md:22,26`、`references/host-mapping/zcode.md:28,32`——告诉用户 `npm i -g speccode` 与 `npx -y -p speccode speccode-mcp` 还不可用;没有任何测试会因此变红(发版评审 Minor 1(b)、复审 Minor 1)。
2. **`package.json` 的 `repository` 是字符串**,npm 发布时自动转成对象并告警(`npm pkg fix` 可修)。
3. **`CHANGELOG.md` 的 `[0.1.0]` 引用指向旧仓名** `speccode-development`,其余引用都是 `speccode`(发版评审 Minor 6)。
4. **`tests/cli.test.mjs`「the old landing form is refused by git…」依赖新版 git 的报错文案**(`already used by worktree`);git 2.39.5 的文案是 `is already checked out at`,在基线上同样红(run-hook 评审 2026-12-03 在 Linux 容器里复现)。
5. **README 双语对比表的 lite 与 MCP 能力行没有守卫**:`documentation-facade` 有场景「对比表能力行」,两行也都在,但 `tests/docs-alignment.test.mjs` 不检查。
6. **`pr-tool-integration`「pr_tool 安装校验」的文字落后于 init 正文**:规格写「未安装则降级为 `"none"` 并提示用户」、场景写「`config.pr_tool` MUST 被写为 `"none"`」;init(`skills/init/SKILL.md` 第 27–29 行)是「告知用户未检测到该 CLI,询问是否降级」,且「探测结果一律经用户确认后才落盘」。

## What Changes

- **措辞(10 个文件 18 行)**:按现状改写——PATH 通道 `npm i -g speccode` 可用,检出内的 `bash scripts/install-shim.sh` 作为等价通路保留但不再说「发布前」;MCP 通道 `npx -y -p speccode speccode-mcp` 可用;host-mapping 总览表 Claude Code 行的 npx / npm 形态标记从「待首次发布」改为「待验证」(发布已成功,冒烟验证没做过);五个宿主文档里「npm 形态待首次发布」的分句删除(所在条目本就带 `**待验证**` 标记);其余「待验证 / 开放项」约定不变。宿主文档「安装」第 2 步同时把 `npm i -g speccode` 列为首选、shim 脚本作为检出内的等价通路(评审建议 4)。
- **守卫 `tests/docs-alignment.test.mjs`**(新增两条):① 四份门面文档与 `references/host-mapping/*.md` 不含「待首次发布」类措辞(`待首次发布` / `首次发布` / `first publish` / `first npm publish`);② README 双语对比表(以表头行定位)含一行 `lite` 与一行 `MCP server`。
- **`package.json`**:`repository` 改为 `npm pkg fix` 的对象形式。
- **`CHANGELOG.md`**:`[0.1.0]` 的链接引用改指现仓的提交;`[Unreleased]` 加一条 Changed。
- **`tests/cli.test.mjs`**:git 文案正则放宽为 `/already (checked out|used by worktree) at/`,断言信息写明两种文案。
- **规格 delta `specs/pr-tool-integration/spec.md`**:MODIFIED「pr_tool 安装校验」——未安装时告知并询问是否降级;最终值经用户确认后才落盘;补一个「用户保留未安装的 CLI」的场景。

## Capabilities

- `pr-tool-integration`:MODIFIED「pr_tool 安装校验」(文字与场景对齐 init 现行行为,行为不变)。
- `documentation-facade`:规格文字不改;新增守卫落实既有场景「对比表能力行」,措辞守卫扩展该规格已要求的「门面文档由守卫钉死」。

## Impact

- 代码:无行为变化;`package.json` 只有 `repository` 的形状变化(npm 页面的仓库链接不变)。
- 测试:`tests/docs-alignment.test.mjs` 新增 2 个用例;`tests/cli.test.mjs` 改 1 处断言;`tests/zcode-adapter.test.mjs` 的 npm metadata 用例加一条 `repository` 形状的断言。
- 风险:措辞守卫的短语表可能误伤将来合法的「首次发布」叙述——范围限定在不讲历史的门面文档与 host-mapping;对比表守卫若将来改表头会红,错误信息写明定位方式。
- 被否的备选:只改措辞不加守卫(发版评审指出的问题正是「没有测试会变红」);把「待首次发布」整句删掉而不是改成「待验证」(会让 host-mapping 的验证状态失真)。
