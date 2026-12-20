# 发布 0.9.7

- [x] 同一提交定稿三处版本号和 CHANGELOG 0.9.7 版本段，核对日期、英文摘要、中文分组和比较链接，运行全量测试与 npm 打包预检。

## 合并后动作

- 在 main 的发布 PR 合并提交打并推送 v0.9.7 标签，触发 npm 发布工作流。
- 创建同名 GitHub Release，说明摘自 CHANGELOG 的 0.9.7 段。
- 核实 npm 公共 registry 中 speccode@0.9.7 可用且 latest 指向 0.9.7。
