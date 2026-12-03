# feature/d6639774-run-hook-epipe — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:`run-hook` 对不读 stdin 的 hook 不再误报失败。`lib/hooks.mjs` 的 `runHook` 现在用 `spawnSync('sh', ['-c', <命令>], { input })` 把载荷经管道写进 hook 进程的 stdin;hook 在父进程写完之前退出时写入得到 EPIPE,结果被折叠成 `hook.ok=false`(错误摘要「spawnSync sh EPIPE」)。改为不依赖管道竞态的投递方式,hook 的结果只由它自己的退出状态决定。
- **动机**:2026-12-02 main 的 tests 工作流因 `tests/cli.test.mjs:224`「run-hook from a subdirectory runs the hook at the main repo root」偶发变红(`spawnSync sh EPIPE`);同一条用例此前多次通过。所有不读 stdin 的 hook(例如只发通知的)在 Linux 上都可能被误报为失败。这是 0.9.0 发版评审后清单的第②项。实测(2026-12-03,macOS):载荷 256 KiB + hook `exit 0` 时管道写法确定性地得到 `error.code=EPIPE`;stdin 改为短期文件后同一场景返回 `status=0`,读 stdin 的 hook 仍逐字节拿到载荷,退出码与超时语义不变。
- **范围**:`lib/hooks.mjs` 里 `runHook` 的默认 spawn 路径(注入的 `opts.spawn` 不变,仍是 `(command, input) => { code, signal, error, stderr }`);`tests/hooks.test.mjs` 的回归用例——含一个确定性的触发(大于管道缓冲的载荷 + 不读 stdin 的 hook)与「读 stdin 的 hook 拿到完整载荷」「临时文件用完即删」;`CHANGELOG.md` 的 `[Unreleased]` 加一条 Fixed。规格无 delta(`hook-event-integration` 的既有要求已蕴含「退出 0 的 hook 必须报 ok:true」,回归用例把这一点钉住)。子变更:`run-hook-epipe`。
- **不做**:不改超时值(默认 30 秒)、warn-only 语义、`sh -c` 的执行方式与工作目录、载荷结构;不引入异步执行;注入式 spawn 的接口不变。其它候选(`runVerb` / `callTool` 原型名、文档措辞等)另开变更。

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| d6639774-run-hook-epipe | worktree/d6639774-run-hook-epipe | — | in_progress | 修复 run-hook 对不读 stdin 的 hook 的 EPIPE 误报(lib/hooks.mjs)+ 回归用例 + CHANGELOG |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。

## 留给 proposing 的细节

- 定层建议:轻档 Tier 1(proposal + tasks,specs 为空),`applying` 按 TDD 实现(先写确定性的失败用例,再改 `runHook`),完成后经 requesting-code-review。
- 候选方案(实现时二选一,记进 proposal):① stdin 改为短期文件(`os.tmpdir()` 下 0600 的临时文件,`stdio: [fd, 'pipe', 'pipe']`,用完即删)——`sh -c <命令>` 原样执行,退出码与超时语义不变,hook 看到的 stdin 从管道变为普通文件;② 外层 `sh` 包一层「跑完再把 stdin 读空」——不改投递介质,但 hook 变成包装脚本的子进程,超时只会杀掉包装层。已实测①,倾向①。

## 变更记录

- 2026-12-03 建立需求。
