## MODIFIED Requirements

### Requirement: pr_tool 安装校验
`/speccode:init` 在确定 pr_tool 的猜测值后 MUST 探测该 CLI 是否已安装(`command -v gh` / `command -v glab`);未安装时 MUST 告知用户并询问是否降级为 `"none"`——最终值一律经用户确认后才落盘,MUST NOT 擅自改写。

#### Scenario: gh 未安装
- **WHEN** 探测结果应为 `gh` 且 `command -v gh` 退出码非 0
- **THEN** init 输出 MUST 包含「未检测到该 CLI」的提示并询问是否降级;用户选择降级时 `config.pr_tool` MUST 写为 `"none"`

#### Scenario: 用户保留未安装的 CLI
- **WHEN** 探测结果应为 `gh`、`command -v gh` 退出码非 0,且用户选择保留 `gh`
- **THEN** `config.pr_tool` MUST 写为 `"gh"`(与 init 的「探测结果一律经用户确认后才落盘」一致)

#### Scenario: glab 已安装
- **WHEN** 探测结果应为 `glab`、`command -v glab` 退出码为 0,且用户确认 `glab`
- **THEN** `config.pr_tool` MUST 写为 `"glab"`
