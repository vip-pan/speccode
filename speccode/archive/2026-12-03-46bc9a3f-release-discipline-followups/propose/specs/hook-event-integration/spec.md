# hook-event-integration Delta: release-discipline-followups

## MODIFIED Requirements

### Requirement: hook shell 执行语义

hook 命令 MUST 经 `sh -c` 执行,工作目录 MUST 为目标项目根,默认超时 30 秒;payload MUST 序列化为单行 JSON(含特殊字符时正确转义)写入 hook 进程 stdin;载荷的投递 MUST NOT 让一个正常退出(退出码 0)的 hook 被报成失败——hook 不读 stdin 时也一样(为此载荷通常以普通文件作为 stdin 交给 hook,hook 不应按 stdin 的类型做分支判断)。例外:载荷无法落盘(私有目录建不出来或写不进去)时退回经管道写入,结果 MUST 带 `warning` 说明;该路径下不作前述保证。

#### Scenario: 含空格的 hook 命令
- **WHEN** 配置 `"onProposed": "python3 /opt/notify me.py"`(含空格)
- **THEN** MUST 经 `sh -c` 按 shell 语义执行,不做 argv 拆分

#### Scenario: 执行工作目录
- **WHEN** hook 进程启动
- **THEN** 其 cwd MUST 为目标项目根目录(与 `--cwd` 解析一致)

#### Scenario: hook 不读 stdin 且退出 0
- **WHEN** 配置 `"onSynced": "exit 0"`(hook 不读取 stdin,在载荷交付完成之前退出),且载荷可以落盘
- **THEN** 结果 MUST 为成功(`ok:true`、不带 `error`),载荷的内容与大小不影响判定
