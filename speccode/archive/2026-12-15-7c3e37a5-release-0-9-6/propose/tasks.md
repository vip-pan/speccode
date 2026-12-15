# Tasks: release-0-9-6

## 版本与 CHANGELOG 定稿

- [x] 三处版本号与 CHANGELOG 0.9.6 段在同一提交定稿；核对分发边界、版本比较链接，运行全量测试并评审。（版本定稿 `11d83a9`；全量 341/341；npm 打包 dry-run 通过。独立评审 `df74d2e..706e62b`：Ready to merge Yes，Critical 0 / Important 0 / Minor 1，已补文件末尾换行。）

## 合并后动作（不设勾选）

- 在主干的 PR 合并提交打并推送 `v0.9.6`，由 npm publish workflow 走 OIDC。
- 创建 GitHub Release，说明摘自 CHANGELOG 0.9.6 段。
- 通过 npm 公共 registry 核实 `speccode@0.9.6` 存在且 `latest` 指向 0.9.6。
