# sdd-document-lifecycle Delta: remove-knowledge-language

## ADDED Requirements

### Requirement: 工件语言

speccode 产出的工件(proposal/design/specs/tasks/plan 文档、PR 标题与正文、簿记 commit subject)SHALL 按以下优先级确定语言:① 项目指令文件(AGENTS.md / CLAUDE.md)中对工件语言的约定——该级经宿主把项目指令文件载入会话上下文而生效,speccode 自身不提供读取或登记机制;② 用户在会话中的直接声明;③ 会话交互语言。speccode MUST NOT 提供语言类 config 字段,产工件命令 MUST NOT 新增专门的语言询问步骤(各 skill description 既有的「无法判断时向用户提问」一般纪律不受影响);项目未作约定时 MUST NOT 注入任何缺省语言值。

#### Scenario: 项目约定优先

- **WHEN** AGENTS.md 约定「文档与 PR 用英文」,而用户以中文交互执行 proposing
- **THEN** 生成的 proposal/design/specs/tasks MUST 为英文,命令 MUST NOT 新增语言询问步骤

#### Scenario: 无约定跟随交互

- **WHEN** 项目指令文件没有语言约定,用户也没有在会话中声明,并以中文交互执行 proposing
- **THEN** 生成工件为中文

#### Scenario: 会话声明优先于交互语言

- **WHEN** 用户在会话中声明「本次 PR 标题用英文」,其余以中文交互
- **THEN** PR 标题 MUST 为英文,其余工件跟随交互语言;命令 MUST NOT 提醒经 init 重置任何字段

## REMOVED Requirements

### Requirement: 工件语言与语言守护
