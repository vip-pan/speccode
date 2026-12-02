# plugin-packaging Delta: testing

## MODIFIED Requirements

### Requirement: 命令命名空间

speccode 的全部 slash 命令 SHALL 通过 `plugin.json` 的 `name: "speccode"` 自动获得 `/speccode:` 前缀命名空间,skill markdown 位于 `skills/<name>/SKILL.md`(一 skill 一目录,调用名 = 目录名),SHALL NOT 通过 `commands/speccode/` 或 `skills/speccode/` 子目录前缀实现命名空间。

#### Scenario: 安装后命令命名空间
- **WHEN** 用户安装 speccode 插件后列出可用命令
- **THEN** 23 个命令以 `/speccode:` 前缀形式出现:`init`、`exploring`、`creating-feature`、`creating-worktree`、`proposing`、`brainstorming`、`writing-plans`、`applying`、`executing-plans`、`subagent-driven-development`、`dispatching-parallel-agents`、`test-driven-development`、`systematic-debugging`、`requesting-code-review`、`receiving-code-review`、`verification-before-completion`、`syncing`、`archiving`、`testing`、`finishing-worktree`、`finishing-feature`、`status`、`reset`

#### Scenario: 旧知识命令名不再出现
- **WHEN** 用户安装含本变更的版本后列出可用命令
- **THEN** `/speccode:memorize`、`/speccode:promote-knowledge`、`/speccode:distilling-knowledge`、`/speccode:recording-knowledge` MUST NOT 出现

#### Scenario: 旧命令名不再出现
- **WHEN** 用户安装 0.2.x 后列出可用命令
- **THEN** `/speccode:start`、`/speccode:develop-start`、`/speccode:develop-complete`、`/speccode:finish`、`/speccode:display-merge-trunk`、`/speccode:display-rebase-trunk`、`/speccode:display-reset-to-trunk` MUST NOT 出现
