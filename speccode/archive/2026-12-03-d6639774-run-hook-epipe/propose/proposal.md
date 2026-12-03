---
tier: 1
---

# Proposal: run-hook-epipe

> 缺陷修复。轻档:没有 capability 语义变更(`hook-event-integration` 的既有要求——载荷写入 hook 的 stdin、非零退出 / 超时 / 不可执行才告警——已经蕴含「退出 0 的 hook 必须报 ok:true」),`specs/` 为空、省略 design.md;Tier 1,由 `/speccode:applying` 按 TDD 实现。

## Why

`runHook`(`lib/hooks.mjs`)用 `spawnSync('sh', ['-c', 命令], { input: 载荷 })` 把单行 JSON 经管道写进 hook 的 stdin。hook 不读 stdin 并在父进程写完之前退出时,写入得到 EPIPE,`spawnSync` 带回 `error`,结果被折叠成 `{ ran: true, ok: false, error: 'spawnSync sh EPIPE' }`——一个成功的 hook 被报成失败。GitHub Actions 的 Linux runner 上偶发:2026-12-02 main 的 tests 工作流因 `tests/cli.test.mjs:224` 变红一次,同一条用例此前多次通过。实测(macOS,2026-12-03):载荷 256 KiB + hook `exit 0` 时确定性地复现(`error.code = EPIPE`),stdin 换成文件后同一场景返回 `status = 0`。

## What Changes

- `lib/hooks.mjs` 的默认 spawn 路径:载荷写进 `mkdtempSync` 建的私有目录(0700,位于 `os.tmpdir()`)里的 0600 文件,以 `stdio: [fd, 'pipe', 'pipe']` 作为 hook 的 stdin;hook 结束后关闭 fd 并删除目录——删除失败不抛出,不改写 hook 的判定;目录建不出来或写不进去时退回原来的管道写法。`sh -c <命令>`、工作目录(目标项目根)、默认超时 30 秒、结果映射,以及注入式 `opts.spawn` 的接口 `(command, input) => { code, signal, error, stderr }` 全部不变(默认实现在退回时于结果上附带 `warning`,`runHook` 原样带到返回值;注入式实现不要求返回它)。
- `tests/hooks.test.mjs`:回归与守卫用例——确定性触发、载荷逐字节完整、无残留目录、fd 关闭、0700 / 0600 权限、退回管道。
- `CHANGELOG.md`:新建 `[Unreleased]`,一条 Fixed;`docs/DESIGN.md` / `docs/DESIGN_CN.md` §7 的 payload 段各补一句提示。
- 可见变化:hook 的 stdin 通常是普通文件而不是流(此前是套接字,行为同管道;退回管道写法时仍是流)——`[ -S /dev/stdin ]` 从真变假,Linux 上 `[ -s /dev/stdin ]` 从假变真;`[ -p /dev/stdin ]` 前后都是假;读到 EOF 的用法(`cat`、`read -r`、`jq`)不变。

## Capabilities

无语义变更。`hook-event-integration` 的既有要求不变;回归用例把「退出 0 的 hook 必须报 ok:true」钉住。(评审建议把这条不变量写成规格里的正向场景——那会引入规格 delta,按定层规则不再是轻档;留到下次动这个 capability 时做。)

## Impact

- 代码:`lib/hooks.mjs` 一个函数;verb、MCP tool、契约版本都不动。
- 测试:`tests/hooks.test.mjs` 新增 6 个用例(全量 263 → 269);`tests/cli.test.mjs:224` 这条原来偶发的用例随之稳定。
- 风险:载荷落盘在系统临时目录下的私有目录里(0700,用完即删);载荷不含机密(分支名、路径、事件名)。临时目录不可用时退回管道写法——即原来的行为,含原来的竞态,只在这种罕见环境里出现;退回不静默,结果带 `warning`。
- 被否的备选:外层 `sh` 包一层「跑完再把 stdin 读空」——不改投递介质,但 hook 变成包装脚本的子进程,超时只会杀掉包装层,hook 本身可能继续跑;另一个备选「EPIPE 时若 `status` 是数字就按成功处理」依赖出错时退出码仍可用,`exec 0<&-` 这类主动关闭 stdin 的 hook 上不成立。
