# Tasks: release-0-9-5

## 版本与 CHANGELOG 定稿

- [x] 三处版本号与 CHANGELOG 0.9.5 段在同一提交定稿；核对分发边界、版本比较链接，运行全量测试并评审。（版本定稿 `ab7d3cd`；全量 326/326；npm 打包 dry-run 通过；独立评审 Approved。）

## 合并后动作（不设勾选）

- 在主干的 PR 合并提交打并推送 `v0.9.5`，由 npm publish workflow 走 OIDC。
- 创建 GitHub Release，说明摘自 CHANGELOG 0.9.5 段。
- 通过 npm 公共 registry 核实 `speccode@0.9.5` 存在且 `latest` 指向 0.9.5。
