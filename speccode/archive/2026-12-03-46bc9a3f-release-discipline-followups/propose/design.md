# Design: release-discipline-followups

## Context

`support/speccode-workflow/SKILL.md`「发布纪律」是发版的规则来源;`tests/docs-alignment.test.mjs` 的契约升级句断言守着 DESIGN §11 那句「契约版本自上个发布版升了 N 次(a → b)」;`hook-event-integration` 规格「hook shell 执行语义」描述载荷投递。

## Goals

- 发版 chore 有一份可勾选、被守卫钉住的任务清单模板。
- 守卫在每一种合法的 CHANGELOG 状态下都有确定的判定,并且这些判定本身有用例覆盖。
- 规格把 run-hook 修复钉住的不变量写成正向场景。

## Non-Goals

- 不改 npm 发布工作流(trusted publishing 需要维护者先在 npmjs.com 配置);不改 `plugin-packaging` 规格文字;不改两版 DESIGN 的升级句(现在仍是「升了三次(1 → 4)」,为真)。

## Decisions

- **判定抽成纯函数并自测。** `contractUpgradeProblems({ sections, design, contractVersion })` 只接收文本与数字,返回问题字符串数组;真实文件用例断言它返回空数组,自测用例用合成段断言每种状态返回的问题。状态表:
  | 状态 | 段文本 | 期望 |
  |---|---|---|
  | 刚发版 | `[Unreleased]`(无 bump)/ `[x.y.z]`(三步 bump) | 句子写「升了三次(a → b)」则通过;写错次数或区间则报错 |
  | 零 bump 发版之后 | `[Unreleased]`(无 bump)/ `[x.y.z]`(无 bump)/ 上一版(bump) | 只接受「未升」写法;仍写「升了三次」报错 |
  | `[Unreleased]` 有 bump 且衔接 | 首个 bump 起点 = 上一发布段终点 | 通过,句子按 `[Unreleased]` 的 bump 计数 |
  | `[Unreleased]` 有 bump 但不衔接 | 首个 bump 起点 ≠ 上一段终点 | 报错(衔接) |
  | 步长不为 1 / 终点 ≠ 契约版本 | — | 报错 |
  | 零 bump 发版之后的第一轮,起点不同于更早那段 | `[Unreleased]`(`9 → 10`)/ `[x.y.z]`(无 bump)/ 上一版(止于 4) | 通过——跳过衔接,不回头去接更早的段(评审 M1:起点与旧段终点相同时这条断言分不清「跳过」与「接上了更早的段」) |
  | 零 bump,而引擎契约已前进 | `[Unreleased]`(无 bump)/ `[x.y.z]`(无 bump)/ 上一版(止于 4),契约版本 ≠ 4 | 报错(CHANGELOG 在册的最后一个 bump 的终点 ≠ 引擎契约版本;评审建议 1) |
  | bump 多于数词表 | `[Unreleased]` 记 11 步 | 报错(数词表上限),不再往下判 |
- **零 bump 的判定条件 = 被选段没有任何 bump。** 选段规则不变:`[Unreleased]` 记了 bump 就以它为准,否则取最新发布段。
- **零 bump 写法由守卫固定。** 句子定位从 `/contract version was raised|MCP 契约版本/` 改为 `/contract version was (?:raised|not raised)\b|MCP 契约版本相对/`(EN 多认 `not raised`、CN 锚住「相对」;初版要求 `was raised since` 相邻,真实句子是 `was raised three times since`,由真实文件用例当场抓出),零 bump 时要求 EN 含 `was not raised since the previous release`、CN 含 `未升`,并核对 CHANGELOG 全部段里最后一个 bump 的终点等于引擎契约版本(评审建议 1:此前零 bump 分支根本不看契约版本,引擎改了契约而 CHANGELOG 没记时守卫是绿的)。
- **衔接检查只在 bump 取自 `[Unreleased]` 时做**,且上一发布段有 bump 才比;零 bump 发版之后的第一轮没有可接的终点,跳过。
- **发版清单模板写进「发布纪律」节**,四步各一行,不写版本号与测试数量;第 1 步列上版本标题的日期后缀(规格场景要求 `## [<新版本>] - <YYYY-MM-DD>`),第 4 步不写「首次发布占位版本」这类一次性说明(评审 M5 / M6)。守卫只读清单小节并逐步断言(评审 I-1:对整个「发布纪律」节做 `includes` 时,既有规则段本来就含 `v<version>` 与 `GitHub Release`,删掉清单第 1 / 2 / 3 步钉子仍是绿的)。
- **规格 delta 只加一句正文和一个场景**,既有场景原样重述,避免 syncing 时产生歧义;正文写明回退例外(评审 I-2:载荷落不了盘时 run-hook 退回管道,那条路径上不保证「正常退出的 hook 不被报失败」,结果带 `warning`)。

## Risks

- 守卫自测用的是合成段文本,与真实 CHANGELOG 的格式可能有细微差别(例如 bump 写法)→ 合成段直接照抄真实条目的 bump 句式(`契约版本 4 → 5`),真实文件用例继续存在,两者互相印证。
- 模板若将来与 `plugin-packaging` 规格脱节 → 规格是真源,模板只是落地;改规格时同步改模板与钉子。
