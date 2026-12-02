# lite-engine-docs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use /speccode:subagent-driven-development
> (recommended) or /speccode:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 引擎 verb 定稿(退役 `resolve-speccode-dir` / `resolve-worktree-dir` / `detect-remote`,verb 14 → 11、MCP tool 13 → 10、`CONTRACT_VERSION` 3 → 4);lite 边界按命令写明(锚点段换一行,四个编排命令的拒绝语各自如实);README EN/CN 与 DESIGN EN/CN 四份门面文档按无 state 引擎重写并重录 demo;新增门面守卫 `tests/docs-alignment.test.mjs` 与引擎 / prose 终集守卫 `tests/lite-engine-docs.test.mjs`;AGENTS.md、CONTRIBUTING、开发流程 skill、host-mapping、CHANGELOG 同步。设计见 `propose/design.md`(D1–D10)。

**Architecture:** 纯删减 + prose 替代 + 整文件替换,不新增引擎能力。引擎删三个 verb / tool 与六个失去调用方的函数;skill 侧的 prose 编辑由一段确定性 Python 脚本完成(锚点全部先核对再写,任一失败打印 `NOT WRITTEN`、不写任何文件);四份门面文档、demo tape 与会话脚本以**整文件**形态作为本计划的代码块(实现者只负责落成文件、跑校验、提交);既有测试的重切同样由脚本完成。所有数字以本计划回放(从基线提交 `ed0cd08` 的干净副本依次应用 Task 1–7)为准。

**Tech Stack:** Node ≥ 24 内置模块(`node:test` / `node:assert`),真实 git 临时仓库(`tests/helpers/tmprepo.mjs`);prose / 测试转换用 Python 3 标准库(仅本计划执行期间使用,不进仓库);demo 用 vhs + ttyd + ffmpeg(本机已装;Task 6 用到)。

## Global Constraints

- **引擎终集**:verb 恰为 `backup-config` / `contract-version` / `default-branch` / `new-branch-id` / `parse-branch` / `plugin-root` / `query-pr` / `read-config` / `repo-merge-config` / `run-hook` / `write-config`(11 个);MCP tool = 同集去掉 `plugin-root`(10 个);`STDIN_MODE` 不变(`write-config: payload`、`run-hook: fragment`);`CONTRACT_VERSION` = 4。
- **删除清单**:`lib/verbs.mjs` 的三个 verb、`lib/mcp.mjs` 的三个 tool、`lib/detect.mjs` 的 `resolveWorktreeDir` / `worktreeDirIgnoreState` / `isPathInside` / `DEFAULT_WORKTREE_DIR`(文件只剩 `resolveDefaultBranch`)、`lib/prtool.mjs` 的 `detectPrToolFromUrl` / `isInstalled`。**保留** `plugin-root`(16 处模板引用的兜底)与 `backup-config`(init / reset 都用,轮转保留 5 份)。
- **lite 锚点段**:仍为 9 行——删「`resolve-worktree-dir` → …」一行,在 `run-hook` 行之后加「`backup-config` → `cp` …」一行;21 个带引擎调用的 skill 逐字一致;`tests/lite.test.mjs`、`tests/remove-state-memory.test.mjs` 的锚点钉子重钉。
- **`<worktree_dir>` 的取法**:引擎模式与 lite 模式同一规则——命令直接读 config 的 `worktree_dir`,缺省 `.speccode/worktrees`;全部 skill、门面文档与 AGENTS.md 里该缺省值拼写一致,`.claude/worktrees` 不得出现。
- **MUST NOT 残留**:`skills/`、`lib/`、`bin/`、`hooks/`、`references/` 与 adapter 目录中不再出现三个被删 verb 名(remove-state-memory 守卫的退役词表已加入它们;`lib/contract.mjs` 的注释也不例外);门面文档(README ×2、DESIGN ×2、CONTRIBUTING、support/)不含退役词汇——除非同一行明写「退役 / retired / 遗留 / 不再」。
- **门面文档规则**:README 两版 15 段、顺序不变、逐行行数相同;DESIGN 两版 §1–§14 节号不变、ToC 锚点可解析、行数相同;命令表恰为 23 个命令;不出现任何 `x.y.z` 版本字面量(唯一例外:第三方方法论移植来源 `6.2.0`)与测试数量;README Install 段含「能力 × 完整引擎 / lite」速览表与指向 DESIGN §11「完整引擎与 lite 模式」小节的深链;README EN 的 transcript 与 demo tape 的命令顺序一致(transcript 多出一行压缩的 applying)。
- **既有钉子**:除 Task 1 脚本明确删除 / 重切的用例外全部钉子 MUST 继续满足。被删除的 13 个用例全部是被删 verb / 函数的行为测试;重切的钉子逐条写在 `led-tests.py` 里。
- **转换脚本的使用方式**:每个脚本代码块落成 `/tmp/led-<name>.py`(Task 1 的两个 `.mjs` 落成 `tests/` 下的新文件;Task 4–6 的文档落成对应路径),在 **worktree 根**运行 `python3 /tmp/led-<name>.py . [phase]`;脚本先核对全部锚点,任一失败打印 `NOT WRITTEN` 并退出 1——此时 MUST 停下报告,MUST NOT 手工改文件绕过。脚本只用于本计划的执行,不提交进仓库。
- **提交纪律**:每个 Task 一次路径限定提交;MUST NOT `git add -A`;MUST NOT 触碰 `speccode/changes/lite-engine-docs/propose/`(规格 delta 与设计已定稿;执行期间的修订只由控制器在计划修订时一并提交)。基线 255;本计划完成后 263(删 13 个旧用例、新增 21 个,净增 8)。
- **specs 不动**:`speccode/spec/*.md` 由 syncing 合并 delta 时改(含 `code-intel-tool-integration` 那条仍写 `.claude/worktrees` 的旧需求);`references/*.md` 方法论提示不动。

---

### Task 1: 测试先行——两个新守卫,既有测试的删除与重切

**Files:**
- Create: `tests/docs-alignment.test.mjs`(12 个用例:README / DESIGN 两版结构对齐与 ToC、四份命令表恰为 23、退役词汇、版本号与测试数量、README 的 lite 速览表与深链、DESIGN 的 lite 边界 / 风险表 / 清单簿记、demo 四件套(GIF / tape / 会话脚本 / README 引用)与 transcript、锚点段换行、`worktree_dir` 缺省拼写、四份文档的每条链接(页内锚点 / 相对目标 / 目标锚点)与基础工作流的命令序列、DESIGN 的 hooks 表(事件枚举与每个事件的触发命令))
- Create: `tests/lite-engine-docs.test.mjs`(9 个用例:引擎终集与契约 4、被删 verb 的 CLI / MCP 回应、死函数已删、skill 不再调用被删 verb 且 `worktree_dir` 取法一致、init / reset 的 `speccodeDir` 与 pr_tool 探测、逐命令拒绝语、`<W>` 定义、lite 下 `<worktree_dir>` 不经锚点段 / init 跳过 squash 探测 / reset 手改 config、AGENTS.md)
- Modify: `tests/cli.test.mjs`(删 9 个、换 1 个、重切 5 处)、`tests/verbs.test.mjs`、`tests/lite.test.mjs`、`tests/detect.test.mjs`(删 4 个)、`tests/prtool.test.mjs`(删 1 个)、`tests/mcp.test.mjs`、`tests/remove-state-memory.test.mjs`(终集 / 锚点 / 拒绝语 / prose 钉子)

- [x] **Step 1: 写入两个新守卫文件**

把下面两个代码块分别落成 `tests/docs-alignment.test.mjs` 与 `tests/lite-engine-docs.test.mjs`(整文件;代码块首尾的五个反引号行不是文件内容)。

`````javascript
// docs-alignment.test.mjs — the facade documents (README EN/CN, DESIGN EN/CN) describe the current architecture,
// the two language versions stay structurally aligned, and nothing hardcodes versions or test counts.
// Before lite-engine-docs these documents were guarded by nothing and had drifted behind every unreleased change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOOK_EVENTS } from '../lib/hooks.mjs';
import { CONTRACT_VERSION } from '../lib/contract.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const README = { en: read('README.md'), cn: read('README_CN.md') };
const DESIGN = { en: read('docs/DESIGN.md'), cn: read('docs/DESIGN_CN.md') };
const TAPE = read('docs/assets/demo.tape');
const SESSION = read('docs/assets/demo.sh');
const ORCHESTRATION = ['creating-feature', 'creating-worktree', 'finishing-worktree', 'finishing-feature'];

// GitHub heading anchors come from github-slugger: lowercase, remove the code points below, then every space becomes
// one hyphen. The class is github-slugger@2.0.0 `regex.js` verbatim (https://unpkg.com/github-slugger@2.0.0/regex.js —
// generated upstream, do not edit by hand). Note what it removes: BMP symbols such as ⚠ go, so「14. ⚠ Important
// Warning」anchors as `14--important-warning`.
const GITHUB_SLUGGER_REMOVAL = /[\0-\x1F!-,\.\/:-@\[-\^`\{-\xA9\xAB-\xB4\xB6-\xB9\xBB-\xBF\xD7\xF7\u02C2-\u02C5\u02D2-\u02DF\u02E5-\u02EB\u02ED\u02EF-\u02FF\u0375\u0378\u0379\u037E\u0380-\u0385\u0387\u038B\u038D\u03A2\u03F6\u0482\u0530\u0557\u0558\u055A-\u055F\u0589-\u0590\u05BE\u05C0\u05C3\u05C6\u05C8-\u05CF\u05EB-\u05EE\u05F3-\u060F\u061B-\u061F\u066A-\u066D\u06D4\u06DD\u06DE\u06E9\u06FD\u06FE\u0700-\u070F\u074B\u074C\u07B2-\u07BF\u07F6-\u07F9\u07FB\u07FC\u07FE\u07FF\u082E-\u083F\u085C-\u085F\u086B-\u089F\u08B5\u08C8-\u08D2\u08E2\u0964\u0965\u0970\u0984\u098D\u098E\u0991\u0992\u09A9\u09B1\u09B3-\u09B5\u09BA\u09BB\u09C5\u09C6\u09C9\u09CA\u09CF-\u09D6\u09D8-\u09DB\u09DE\u09E4\u09E5\u09F2-\u09FB\u09FD\u09FF\u0A00\u0A04\u0A0B-\u0A0E\u0A11\u0A12\u0A29\u0A31\u0A34\u0A37\u0A3A\u0A3B\u0A3D\u0A43-\u0A46\u0A49\u0A4A\u0A4E-\u0A50\u0A52-\u0A58\u0A5D\u0A5F-\u0A65\u0A76-\u0A80\u0A84\u0A8E\u0A92\u0AA9\u0AB1\u0AB4\u0ABA\u0ABB\u0AC6\u0ACA\u0ACE\u0ACF\u0AD1-\u0ADF\u0AE4\u0AE5\u0AF0-\u0AF8\u0B00\u0B04\u0B0D\u0B0E\u0B11\u0B12\u0B29\u0B31\u0B34\u0B3A\u0B3B\u0B45\u0B46\u0B49\u0B4A\u0B4E-\u0B54\u0B58-\u0B5B\u0B5E\u0B64\u0B65\u0B70\u0B72-\u0B81\u0B84\u0B8B-\u0B8D\u0B91\u0B96-\u0B98\u0B9B\u0B9D\u0BA0-\u0BA2\u0BA5-\u0BA7\u0BAB-\u0BAD\u0BBA-\u0BBD\u0BC3-\u0BC5\u0BC9\u0BCE\u0BCF\u0BD1-\u0BD6\u0BD8-\u0BE5\u0BF0-\u0BFF\u0C0D\u0C11\u0C29\u0C3A-\u0C3C\u0C45\u0C49\u0C4E-\u0C54\u0C57\u0C5B-\u0C5F\u0C64\u0C65\u0C70-\u0C7F\u0C84\u0C8D\u0C91\u0CA9\u0CB4\u0CBA\u0CBB\u0CC5\u0CC9\u0CCE-\u0CD4\u0CD7-\u0CDD\u0CDF\u0CE4\u0CE5\u0CF0\u0CF3-\u0CFF\u0D0D\u0D11\u0D45\u0D49\u0D4F-\u0D53\u0D58-\u0D5E\u0D64\u0D65\u0D70-\u0D79\u0D80\u0D84\u0D97-\u0D99\u0DB2\u0DBC\u0DBE\u0DBF\u0DC7-\u0DC9\u0DCB-\u0DCE\u0DD5\u0DD7\u0DE0-\u0DE5\u0DF0\u0DF1\u0DF4-\u0E00\u0E3B-\u0E3F\u0E4F\u0E5A-\u0E80\u0E83\u0E85\u0E8B\u0EA4\u0EA6\u0EBE\u0EBF\u0EC5\u0EC7\u0ECE\u0ECF\u0EDA\u0EDB\u0EE0-\u0EFF\u0F01-\u0F17\u0F1A-\u0F1F\u0F2A-\u0F34\u0F36\u0F38\u0F3A-\u0F3D\u0F48\u0F6D-\u0F70\u0F85\u0F98\u0FBD-\u0FC5\u0FC7-\u0FFF\u104A-\u104F\u109E\u109F\u10C6\u10C8-\u10CC\u10CE\u10CF\u10FB\u1249\u124E\u124F\u1257\u1259\u125E\u125F\u1289\u128E\u128F\u12B1\u12B6\u12B7\u12BF\u12C1\u12C6\u12C7\u12D7\u1311\u1316\u1317\u135B\u135C\u1360-\u137F\u1390-\u139F\u13F6\u13F7\u13FE-\u1400\u166D\u166E\u1680\u169B-\u169F\u16EB-\u16ED\u16F9-\u16FF\u170D\u1715-\u171F\u1735-\u173F\u1754-\u175F\u176D\u1771\u1774-\u177F\u17D4-\u17D6\u17D8-\u17DB\u17DE\u17DF\u17EA-\u180A\u180E\u180F\u181A-\u181F\u1879-\u187F\u18AB-\u18AF\u18F6-\u18FF\u191F\u192C-\u192F\u193C-\u1945\u196E\u196F\u1975-\u197F\u19AC-\u19AF\u19CA-\u19CF\u19DA-\u19FF\u1A1C-\u1A1F\u1A5F\u1A7D\u1A7E\u1A8A-\u1A8F\u1A9A-\u1AA6\u1AA8-\u1AAF\u1AC1-\u1AFF\u1B4C-\u1B4F\u1B5A-\u1B6A\u1B74-\u1B7F\u1BF4-\u1BFF\u1C38-\u1C3F\u1C4A-\u1C4C\u1C7E\u1C7F\u1C89-\u1C8F\u1CBB\u1CBC\u1CC0-\u1CCF\u1CD3\u1CFB-\u1CFF\u1DFA\u1F16\u1F17\u1F1E\u1F1F\u1F46\u1F47\u1F4E\u1F4F\u1F58\u1F5A\u1F5C\u1F5E\u1F7E\u1F7F\u1FB5\u1FBD\u1FBF-\u1FC1\u1FC5\u1FCD-\u1FCF\u1FD4\u1FD5\u1FDC-\u1FDF\u1FED-\u1FF1\u1FF5\u1FFD-\u203E\u2041-\u2053\u2055-\u2070\u2072-\u207E\u2080-\u208F\u209D-\u20CF\u20F1-\u2101\u2103-\u2106\u2108\u2109\u2114\u2116-\u2118\u211E-\u2123\u2125\u2127\u2129\u212E\u213A\u213B\u2140-\u2144\u214A-\u214D\u214F-\u215F\u2189-\u24B5\u24EA-\u2BFF\u2C2F\u2C5F\u2CE5-\u2CEA\u2CF4-\u2CFF\u2D26\u2D28-\u2D2C\u2D2E\u2D2F\u2D68-\u2D6E\u2D70-\u2D7E\u2D97-\u2D9F\u2DA7\u2DAF\u2DB7\u2DBF\u2DC7\u2DCF\u2DD7\u2DDF\u2E00-\u2E2E\u2E30-\u3004\u3008-\u3020\u3030\u3036\u3037\u303D-\u3040\u3097\u3098\u309B\u309C\u30A0\u30FB\u3100-\u3104\u3130\u318F-\u319F\u31C0-\u31EF\u3200-\u33FF\u4DC0-\u4DFF\u9FFD-\u9FFF\uA48D-\uA4CF\uA4FE\uA4FF\uA60D-\uA60F\uA62C-\uA63F\uA673\uA67E\uA6F2-\uA716\uA720\uA721\uA789\uA78A\uA7C0\uA7C1\uA7CB-\uA7F4\uA828-\uA82B\uA82D-\uA83F\uA874-\uA87F\uA8C6-\uA8CF\uA8DA-\uA8DF\uA8F8-\uA8FA\uA8FC\uA92E\uA92F\uA954-\uA95F\uA97D-\uA97F\uA9C1-\uA9CE\uA9DA-\uA9DF\uA9FF\uAA37-\uAA3F\uAA4E\uAA4F\uAA5A-\uAA5F\uAA77-\uAA79\uAAC3-\uAADA\uAADE\uAADF\uAAF0\uAAF1\uAAF7-\uAB00\uAB07\uAB08\uAB0F\uAB10\uAB17-\uAB1F\uAB27\uAB2F\uAB5B\uAB6A-\uAB6F\uABEB\uABEE\uABEF\uABFA-\uABFF\uD7A4-\uD7AF\uD7C7-\uD7CA\uD7FC-\uD7FF\uE000-\uF8FF\uFA6E\uFA6F\uFADA-\uFAFF\uFB07-\uFB12\uFB18-\uFB1C\uFB29\uFB37\uFB3D\uFB3F\uFB42\uFB45\uFBB2-\uFBD2\uFD3E-\uFD4F\uFD90\uFD91\uFDC8-\uFDEF\uFDFC-\uFDFF\uFE10-\uFE1F\uFE30-\uFE32\uFE35-\uFE4C\uFE50-\uFE6F\uFE75\uFEFD-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF3E\uFF40\uFF5B-\uFF65\uFFBF-\uFFC1\uFFC8\uFFC9\uFFD0\uFFD1\uFFD8\uFFD9\uFFDD-\uFFFF]|\uD800[\uDC0C\uDC27\uDC3B\uDC3E\uDC4E\uDC4F\uDC5E-\uDC7F\uDCFB-\uDD3F\uDD75-\uDDFC\uDDFE-\uDE7F\uDE9D-\uDE9F\uDED1-\uDEDF\uDEE1-\uDEFF\uDF20-\uDF2C\uDF4B-\uDF4F\uDF7B-\uDF7F\uDF9E\uDF9F\uDFC4-\uDFC7\uDFD0\uDFD6-\uDFFF]|\uD801[\uDC9E\uDC9F\uDCAA-\uDCAF\uDCD4-\uDCD7\uDCFC-\uDCFF\uDD28-\uDD2F\uDD64-\uDDFF\uDF37-\uDF3F\uDF56-\uDF5F\uDF68-\uDFFF]|\uD802[\uDC06\uDC07\uDC09\uDC36\uDC39-\uDC3B\uDC3D\uDC3E\uDC56-\uDC5F\uDC77-\uDC7F\uDC9F-\uDCDF\uDCF3\uDCF6-\uDCFF\uDD16-\uDD1F\uDD3A-\uDD7F\uDDB8-\uDDBD\uDDC0-\uDDFF\uDE04\uDE07-\uDE0B\uDE14\uDE18\uDE36\uDE37\uDE3B-\uDE3E\uDE40-\uDE5F\uDE7D-\uDE7F\uDE9D-\uDEBF\uDEC8\uDEE7-\uDEFF\uDF36-\uDF3F\uDF56-\uDF5F\uDF73-\uDF7F\uDF92-\uDFFF]|\uD803[\uDC49-\uDC7F\uDCB3-\uDCBF\uDCF3-\uDCFF\uDD28-\uDD2F\uDD3A-\uDE7F\uDEAA\uDEAD-\uDEAF\uDEB2-\uDEFF\uDF1D-\uDF26\uDF28-\uDF2F\uDF51-\uDFAF\uDFC5-\uDFDF\uDFF7-\uDFFF]|\uD804[\uDC47-\uDC65\uDC70-\uDC7E\uDCBB-\uDCCF\uDCE9-\uDCEF\uDCFA-\uDCFF\uDD35\uDD40-\uDD43\uDD48-\uDD4F\uDD74\uDD75\uDD77-\uDD7F\uDDC5-\uDDC8\uDDCD\uDDDB\uDDDD-\uDDFF\uDE12\uDE38-\uDE3D\uDE3F-\uDE7F\uDE87\uDE89\uDE8E\uDE9E\uDEA9-\uDEAF\uDEEB-\uDEEF\uDEFA-\uDEFF\uDF04\uDF0D\uDF0E\uDF11\uDF12\uDF29\uDF31\uDF34\uDF3A\uDF45\uDF46\uDF49\uDF4A\uDF4E\uDF4F\uDF51-\uDF56\uDF58-\uDF5C\uDF64\uDF65\uDF6D-\uDF6F\uDF75-\uDFFF]|\uD805[\uDC4B-\uDC4F\uDC5A-\uDC5D\uDC62-\uDC7F\uDCC6\uDCC8-\uDCCF\uDCDA-\uDD7F\uDDB6\uDDB7\uDDC1-\uDDD7\uDDDE-\uDDFF\uDE41-\uDE43\uDE45-\uDE4F\uDE5A-\uDE7F\uDEB9-\uDEBF\uDECA-\uDEFF\uDF1B\uDF1C\uDF2C-\uDF2F\uDF3A-\uDFFF]|\uD806[\uDC3B-\uDC9F\uDCEA-\uDCFE\uDD07\uDD08\uDD0A\uDD0B\uDD14\uDD17\uDD36\uDD39\uDD3A\uDD44-\uDD4F\uDD5A-\uDD9F\uDDA8\uDDA9\uDDD8\uDDD9\uDDE2\uDDE5-\uDDFF\uDE3F-\uDE46\uDE48-\uDE4F\uDE9A-\uDE9C\uDE9E-\uDEBF\uDEF9-\uDFFF]|\uD807[\uDC09\uDC37\uDC41-\uDC4F\uDC5A-\uDC71\uDC90\uDC91\uDCA8\uDCB7-\uDCFF\uDD07\uDD0A\uDD37-\uDD39\uDD3B\uDD3E\uDD48-\uDD4F\uDD5A-\uDD5F\uDD66\uDD69\uDD8F\uDD92\uDD99-\uDD9F\uDDAA-\uDEDF\uDEF7-\uDFAF\uDFB1-\uDFFF]|\uD808[\uDF9A-\uDFFF]|\uD809[\uDC6F-\uDC7F\uDD44-\uDFFF]|[\uD80A\uD80B\uD80E-\uD810\uD812-\uD819\uD824-\uD82B\uD82D\uD82E\uD830-\uD833\uD837\uD839\uD83D\uD83F\uD87B-\uD87D\uD87F\uD885-\uDB3F\uDB41-\uDBFF][\uDC00-\uDFFF]|\uD80D[\uDC2F-\uDFFF]|\uD811[\uDE47-\uDFFF]|\uD81A[\uDE39-\uDE3F\uDE5F\uDE6A-\uDECF\uDEEE\uDEEF\uDEF5-\uDEFF\uDF37-\uDF3F\uDF44-\uDF4F\uDF5A-\uDF62\uDF78-\uDF7C\uDF90-\uDFFF]|\uD81B[\uDC00-\uDE3F\uDE80-\uDEFF\uDF4B-\uDF4E\uDF88-\uDF8E\uDFA0-\uDFDF\uDFE2\uDFE5-\uDFEF\uDFF2-\uDFFF]|\uD821[\uDFF8-\uDFFF]|\uD823[\uDCD6-\uDCFF\uDD09-\uDFFF]|\uD82C[\uDD1F-\uDD4F\uDD53-\uDD63\uDD68-\uDD6F\uDEFC-\uDFFF]|\uD82F[\uDC6B-\uDC6F\uDC7D-\uDC7F\uDC89-\uDC8F\uDC9A-\uDC9C\uDC9F-\uDFFF]|\uD834[\uDC00-\uDD64\uDD6A-\uDD6C\uDD73-\uDD7A\uDD83\uDD84\uDD8C-\uDDA9\uDDAE-\uDE41\uDE45-\uDFFF]|\uD835[\uDC55\uDC9D\uDCA0\uDCA1\uDCA3\uDCA4\uDCA7\uDCA8\uDCAD\uDCBA\uDCBC\uDCC4\uDD06\uDD0B\uDD0C\uDD15\uDD1D\uDD3A\uDD3F\uDD45\uDD47-\uDD49\uDD51\uDEA6\uDEA7\uDEC1\uDEDB\uDEFB\uDF15\uDF35\uDF4F\uDF6F\uDF89\uDFA9\uDFC3\uDFCC\uDFCD]|\uD836[\uDC00-\uDDFF\uDE37-\uDE3A\uDE6D-\uDE74\uDE76-\uDE83\uDE85-\uDE9A\uDEA0\uDEB0-\uDFFF]|\uD838[\uDC07\uDC19\uDC1A\uDC22\uDC25\uDC2B-\uDCFF\uDD2D-\uDD2F\uDD3E\uDD3F\uDD4A-\uDD4D\uDD4F-\uDEBF\uDEFA-\uDFFF]|\uD83A[\uDCC5-\uDCCF\uDCD7-\uDCFF\uDD4C-\uDD4F\uDD5A-\uDFFF]|\uD83B[\uDC00-\uDDFF\uDE04\uDE20\uDE23\uDE25\uDE26\uDE28\uDE33\uDE38\uDE3A\uDE3C-\uDE41\uDE43-\uDE46\uDE48\uDE4A\uDE4C\uDE50\uDE53\uDE55\uDE56\uDE58\uDE5A\uDE5C\uDE5E\uDE60\uDE63\uDE65\uDE66\uDE6B\uDE73\uDE78\uDE7D\uDE7F\uDE8A\uDE9C-\uDEA0\uDEA4\uDEAA\uDEBC-\uDFFF]|\uD83C[\uDC00-\uDD2F\uDD4A-\uDD4F\uDD6A-\uDD6F\uDD8A-\uDFFF]|\uD83E[\uDC00-\uDFEF\uDFFA-\uDFFF]|\uD869[\uDEDE-\uDEFF]|\uD86D[\uDF35-\uDF3F]|\uD86E[\uDC1E\uDC1F]|\uD873[\uDEA2-\uDEAF]|\uD87A[\uDFE1-\uDFFF]|\uD87E[\uDE1E-\uDFFF]|\uD884[\uDF4B-\uDFFF]|\uDB40[\uDC00-\uDCFF\uDDF0-\uDFFF]/g;
const slug = (h) => h.toLowerCase().replace(GITHUB_SLUGGER_REMOVAL, '').replace(/ /g, '-');
const h2 = (md) => [...md.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
const h3 = (md) => [...md.matchAll(/^### (.+)$/gm)].map((m) => m[1].trim());
// the line numbers of every ## and ### heading: the two language versions must agree on them
const hAt = (md) => md.split('\n').flatMap((l, i) => (/^#{2,3} /.test(l) ? [i] : []));
const section = (md, title) => {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => l === `## ${title}`);
  assert.ok(start !== -1, `section「${title}」exists`);
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end === -1) end = lines.length;
  return lines.slice(start, end).join('\n');
};
const numbered = (md) => h2(md).map((h) => /^(\d+)\. (.+)$/.exec(h)).filter(Boolean).map((m) => [Number(m[1]), m[2]]);

// the 23 commands, straight from the spec master
const spec = read('speccode/spec/git-workflow-lifecycle/spec.md');
const cmdLine = spec.split('\n').find((l) => /以下 23 个 slash 命令:/.test(l));
const COMMANDS = [...cmdLine.slice(cmdLine.indexOf('slash 命令:')).split('。')[0].matchAll(/`([a-z-]+)`/g)].map((m) => m[1]).sort();
assert.equal(COMMANDS.length, 23, 'the spec master lists 23 commands');
const commandsIn = (text) => [...new Set([...text.matchAll(/\/speccode:([a-z-]+)/g)].map((m) => m[1]))].sort();

test('README EN and CN have the same sections in the same order', () => {
  const en = h2(README.en), cn = h2(README.cn);
  // every section title, in order, in both languages
  assert.deepEqual(en, ['Install', 'Prerequisites', 'Quickstart (5-Minute Minimal Loop)', 'What Lands in Your Repo', 'Why speccode', 'The Basic Workflow', 'See It in Action', 'Commands at a Glance', 'Two-Layer Branch Topology', 'How We Compare', 'Philosophy', 'Documentation Map', '⚠ Before You Run `git clean`', 'Contributing', 'License'], 'README.md has these 15 sections in this order');
  assert.deepEqual(cn, ['安装', '前置依赖', 'Quickstart (5 分钟最小闭环)', '你的项目里会多出什么', '为什么用 speccode', '基础工作流', '看它干活', '命令速览', '双层分支拓扑', '和谁比', '理念', '文档地图', '⚠ 执行 `git clean` 前必读', '贡献', 'License'], 'README_CN.md has the same 15 sections in the same order');
  // corresponding sections and subsections start on the same line: the two versions stay diffable line by line
  assert.deepEqual(hAt(README.cn), hAt(README.en), 'corresponding README sections start on the same line');
  assert.equal(README.en.split('\n').length, README.cn.split('\n').length, 'line-identical length keeps the two versions easy to diff');
});

test('DESIGN EN and CN carry §1-§14 with a table of contents whose anchors resolve', () => {
  for (const [lang, md] of Object.entries(DESIGN)) {
    const nums = numbered(md).map(([n]) => n);
    assert.deepEqual(nums, Array.from({ length: 14 }, (_, i) => i + 1), `${lang}: sections are numbered 1..14`);
    const toc = section(md, lang === 'en' ? 'Table of Contents' : '目录');
    const anchors = [...toc.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]);
    assert.equal(anchors.length, 14, `${lang}: the table of contents lists 14 anchors`);
    const slugs = new Set([...h2(md), ...h3(md)].map(slug));
    for (const a of anchors) assert.ok(slugs.has(a), `${lang}: toc anchor #${a} resolves`);
    assert.ok(h3(md).some((h) => /Full Engine vs\. Lite Mode|完整引擎与 lite 模式/.test(h)), `${lang}: §11 has the per-command lite subsection`);
  }
  assert.deepEqual(hAt(DESIGN.cn), hAt(DESIGN.en), 'corresponding DESIGN sections start on the same line');
  // every deep link from a README into its design document resolves (github-slugger rules, ⚠ included); the link
  // target is matched with or without the leading ./
  for (const [readme, design, file] of [[README.en, DESIGN.en, 'DESIGN.md'], [README.cn, DESIGN.cn, 'DESIGN_CN.md']]) {
    const slugs = new Set([...h2(design), ...h3(design)].map(slug));
    const links = [...readme.matchAll(new RegExp(`\\]\\((?:\\./)?docs/${file.replace('.', '\\.')}(#[^)]+)\\)`, 'g'))].map((m) => m[1].slice(1));
    assert.ok(links.length >= 3, `${file}: the README deep-links into the design document`);
    for (const a of links) assert.ok(slugs.has(a), `${file}: README link #${a} resolves`);
  }
  assert.equal(DESIGN.en.split('\n').length, DESIGN.cn.split('\n').length, 'line-identical length');
});

test('the command tables in all four facade documents list exactly the 23 commands', () => {
  // the README table spells commands without the /speccode: prefix: take every backticked token of its table rows
  const bare = (text) => [...new Set([...text.split('\n').filter((l) => l.startsWith('|')).join('\n').matchAll(/`([a-z-]+)`/g)].map((m) => m[1]))].sort();
  assert.deepEqual(bare(section(README.en, 'Commands at a Glance')), COMMANDS, 'README.md: exactly the 23 commands');
  assert.deepEqual(bare(section(README.cn, '命令速览')), COMMANDS, 'README_CN.md: exactly the 23 commands');
  const tableEn = section(DESIGN.en, '2. Command Quick Reference'), tableCn = section(DESIGN.cn, '2. 命令快速参考表');
  assert.deepEqual(commandsIn(tableEn), COMMANDS, 'DESIGN.md §2 lists exactly the 23 commands');
  assert.deepEqual(commandsIn(tableCn), COMMANDS, 'DESIGN_CN.md §2 lists exactly the 23 commands');
  assert.deepEqual(commandsIn(tableEn), commandsIn(tableCn), 'both design tables list the same commands');
});

// words that describe retired machinery. They may appear on an explicit retirement note only, and a note counts only
// when its whole line is listed in RETIREMENT_NOTES: a negation word anywhere on the line used to let the line through,
// and a sentence advertising a retired verb behind "For legacy repositories," went unnoticed
const RETIRED = ['session memory', '会话记忆', '跨会话 memory', 'cross-session memory', 'reconcil', '对账', 'merge_target', 'pending_operation', 'pr_open',
  'read-memory', 'write-memory', 'list-memory', 'purge-memory', 'rename-memory', 'recording-knowledge', 'distilling-knowledge', 'knowledge/',
  'resolve-worktree-dir', 'resolve-speccode-dir', 'detect-remote', 'state/branches', '.speccode/state', '.speccode/memory', '父实体',
  '24 命令', '24 commands', '24 个命令', 'language: en', '.claude/worktrees'];
const NEGATIVE = ['退役', 'retired', 'Retired', 'leftover', 'no longer', '不再', 'inert', '失效', 'harmless'];
const RETIREMENT_NOTES = new Map([
  ['docs/DESIGN.md', [
    "speccode ships the complete SDD methodology (explore → document → plan → subagent execution → review → finish) plus lifecycle hooks. The branch topology is **two-layered** and the same for every requirement: a feature branch in its own worktree holding only a tracked checklist, and sub-change branches cut from it for the implementation (Section 3). There is **no side-car state, and session memory is retired**: a requirement's identity, landing target and progress are derived read-only from branch names, the checklists, `Speccode-Sub` commit trailers, and `git worktree list` (Section 8). The engine is deliberately small — PR tooling, hooks, atomic config writes and the MCP front end; everything else is plain git plus documents. The methodology is ported from superpowers (v6.2.0) and self-contained inside the plugin, so target projects have **zero external dependencies**.",
    "speccode keeps no state files; session memory is retired. Everything a command needs about a requirement's identity and progress is derived from git and from one tracked document per feature: the checklist `speccode/features/<slug>/feature.md`, created by `/speccode:creating-feature`, edited only on the feature branch (path-limited commits), archived by `/speccode:finishing-feature` to `speccode/archive/<date>-<slug>-feature/`.",
    "- **R9 — `pr_open` branches depend on reconciliation to advance** → *Retired with the state files.* A merged PR is detected by `finishing-feature --resume` (PR state by head branch); nothing needs advancing.",
    "- **R12 — concurrent memory writes are last-writer-wins** → *Retired with the state files.* There is no session memory to write.",
    "- `.speccode/state/` and `.speccode/memory/` are no longer read or written. Leftover directories are harmless; `/speccode:reset` offers to remove them, or delete them by hand.",
    "- The in-repo `speccode/knowledge/` set is inert; move any content you still want into your instruction files or an external memory component.",
  ]],
  ['docs/DESIGN_CN.md', [
    "speccode 内置完整的 SDD 方法论(探索 → 文档 → 计划 → 子代理执行 → 评审 → 收尾)与生命周期 hooks。分支拓扑为**双层**,且对所有需求同一形态:一条 feature 分支检出在自己的 worktree 里、只放一份 tracked 的清单;实现放在从它切出的子变更分支上(第 3 节)。**没有旁路状态文件,会话记忆也已退役**:需求的身份、落点与进度全部只读地派生自分支名、清单、`Speccode-Sub` 提交 trailer 与 `git worktree list`(第 8 节)。引擎刻意很小——PR 工具、hooks、config 原子写与 MCP 前端;其余一切都是普通 git 加文档。方法论部分移植自 superpowers(v6.2.0)并自包含在插件内,目标项目**零外部依赖**。",
    "speccode 不保存状态文件;会话记忆已退役。命令需要的关于需求身份与进度的一切,都派生自 git 和每个 feature 一份 tracked 文档:清单 `speccode/features/<slug>/feature.md`,由 `/speccode:creating-feature` 创建,只在 feature 分支上编辑(提交带路径限定),由 `/speccode:finishing-feature` 归档到 `speccode/archive/<日期>-<slug>-feature/`。",
    "- **R9 —— `pr_open` 分支靠对账推进** → *随状态文件退役。* 已合并的 PR 由 `finishing-feature --resume` 发现(按 head 分支查 PR 状态);没有任何东西需要推进。",
    "- **R12 —— 并发写记忆是后写覆盖先写** → *随状态文件退役。* 没有会话记忆可写。",
    "- `.speccode/state/` 与 `.speccode/memory/` 不再被读写。遗留目录无害;`/speccode:reset` 会询问是否删除,也可以手工删。",
    "- 仓内的 `speccode/knowledge/` 知识集已失效;还想保留的内容请搬进你的指令文件或外部记忆组件。",
  ]],
]);

test('the facade documents carry no retired vocabulary outside the listed retirement notes', () => {
  const files = [['README.md', README.en], ['README_CN.md', README.cn], ['docs/DESIGN.md', DESIGN.en], ['docs/DESIGN_CN.md', DESIGN.cn],
    ['CONTRIBUTING.md', read('CONTRIBUTING.md')], ['support/speccode-workflow/SKILL.md', read('support/speccode-workflow/SKILL.md')]];
  for (const [name, text] of files) {
    const notes = RETIREMENT_NOTES.get(name) ?? [];
    // every listed note is still a whole line of its file and still says that something is retired
    for (const note of notes) assert.ok(text.split('\n').includes(note) && RETIRED.some((t) => note.toLowerCase().includes(t.toLowerCase())) && NEGATIVE.some((n) => note.includes(n)), `${name}: a listed retirement note changed or is no longer one: ${note.slice(0, 80)}`);
    text.split('\n').forEach((line, i) => {
      for (const term of RETIRED) {
        if (!line.toLowerCase().includes(term.toLowerCase())) continue;
        assert.ok(notes.includes(line), `${name}:${i + 1} mentions「${term}」outside a listed retirement note: ${line.trim().slice(0, 100)}`);
      }
    });
  }
});

test('the facade documents hardcode no version and no test count', () => {
  // every x.y.z literal is a version of something: the only one allowed is the third-party methodology port
  const THIRD_PARTY = ['6.2.0'];
  const versions = new Set(['package.json', '.claude-plugin/plugin.json', '.zcode-plugin/plugin.json'].map((rel) => JSON.parse(read(rel)).version));
  // not `{ ...README, ...DESIGN }`: both maps have the keys en/cn and the spread would drop the READMEs
  for (const [name, text] of [['README.md', README.en], ['README_CN.md', README.cn], ['docs/DESIGN.md', DESIGN.en], ['docs/DESIGN_CN.md', DESIGN.cn], ['CONTRIBUTING.md', read('CONTRIBUTING.md')], ['support/speccode-workflow/SKILL.md', read('support/speccode-workflow/SKILL.md')]]) {
    for (const v of versions) assert.ok(!text.includes(v), `${name} does not hardcode the plugin version ${v}`);
    for (const m of text.matchAll(/(?<!\d)\d+\.\d+\.\d+(?![\d.])/g)) assert.ok(THIRD_PARTY.includes(m[0]), `${name} carries a version literal: ${m[0]}`);
    for (const m of text.matchAll(/\b\d{2,}\/\d{2,}\b/g)) assert.fail(`${name} looks like a test count: ${m[0]}`);
    for (const m of text.matchAll(/\b\d+\s*(passing\s+|failing\s+)?(tests?|test cases)\b|\d+\s*个\s*(测试(用例)?|用例)/g)) assert.fail(`${name} looks like a test count: ${m[0]}`);
  }
  // the one version statement the design document makes is derived, not typed: its contract-upgrade sentence must agree
  // with the unreleased CHANGELOG bumps, which must step by one onto the engine's contract version
  const unreleased = read('CHANGELOG.md').split('\n## ')[0];
  const bumps = [...unreleased.matchAll(/(?:契约版本|`CONTRACT_VERSION`) (\d+) → (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]).sort((a, b) => a[0] - b[0]);
  assert.ok(bumps.length >= 1, 'the unreleased CHANGELOG section records no contract bump: once a release is cut, the design document\'s upgrade sentence and this assertion are rewritten together');
  bumps.forEach(([, to], i) => assert.equal(to, bumps[0][0] + i + 1, `contract bump ${i + 1} steps by one`));
  assert.equal(bumps.at(-1)[1], CONTRACT_VERSION, 'the unreleased bumps end at the engine\'s contract version');
  const [first] = bumps[0], times = bumps.length;
  const ENGLISH = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], HANZI = ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'];
  assert.ok(times < ENGLISH.length, 'the count words cover the number of bumps');
  for (const [lang, md] of Object.entries(DESIGN)) {
    const sentence = md.split('\n').find((l) => /contract version was raised|MCP 契约版本/.test(l));
    assert.ok(sentence?.includes(`(${first} → ${CONTRACT_VERSION})`), `${lang}: the upgrade sentence spans ${first} → ${CONTRACT_VERSION} as the CHANGELOG records`);
    assert.ok(lang === 'en' ? sentence.includes(times === 1 ? 'raised once' : `raised ${ENGLISH[times]} times`) : sentence.includes(`升了${HANZI[times]}次`), `${lang}: the upgrade sentence counts the ${times} unreleased bumps`);
  }
});

test('README installs the lite boundary honestly: a summary table in Install and a deep link into DESIGN §11', () => {
  const installEn = section(README.en, 'Install'), installCn = section(README.cn, '安装');
  for (const [lang, install, design, prefix] of [['en', installEn, DESIGN.en, 'docs/DESIGN.md'], ['cn', installCn, DESIGN.cn, 'docs/DESIGN_CN.md']]) {
    const rows = install.split('\n').filter((l) => l.startsWith('|'));
    assert.ok(rows.length >= 5, `${lang}: Install carries a table`);
    const abortRow = rows.find((l) => ORCHESTRATION.every((c) => l.includes(`\`${c}\``)));
    assert.ok(abortRow, `${lang}: one table row names all four orchestration commands`);
    assert.ok(/aborts|中止/.test(abortRow), `${lang}: that row says they abort`);
    for (const c of ['status', 'testing', 'init', 'reset']) {
      const row = rows.find((l) => l.includes(`\`${c}\``));
      assert.ok(row && /runs|运行/.test(row), `${lang}: ${c} is listed as running in lite`);
    }
    const links = [...install.matchAll(new RegExp(`\\]\\((?:\\./)?${prefix.replace(/[.]/g, '\\.')}(#[^)]+)\\)`, 'g'))].map((m) => m[1].slice(1));
    assert.equal(links.length, 1, `${lang}: exactly one deep link into the design doc`);
    const liteHeading = h3(design).find((h) => /Full Engine vs\. Lite Mode|完整引擎与 lite 模式/.test(h));
    assert.equal(links[0], slug(liteHeading), `${lang}: the deep link targets the lite subsection of §11`);
  }
});

test('DESIGN documents the lite boundary per command, the anchor rows, risks R1-R15 and the checklist bookkeeping', () => {
  for (const [lang, md] of Object.entries(DESIGN)) {
    const s11 = section(md, lang === 'en' ? '11. Installation & Updates' : '11. 安装与更新');
    for (const c of ORCHESTRATION) assert.ok(s11.includes(`\`${c}\``), `${lang}: §11 names ${c}`);
    const aborts = s11.split('\n').filter((l) => /\*\*aborts\*\*|\*\*中止\*\*/.test(l));
    assert.ok(aborts.length >= 3 && ORCHESTRATION.every((c) => aborts.some((l) => l.includes(`\`${c}\``))), `${lang}: every orchestration command is marked as aborting`);
    // the lite fallback table (header「Verb | Lite fallback」): its first column lists exactly the anchor's verbs
    const s11Lines = s11.split('\n');
    const head = s11Lines.findIndex((l) => /^\| [Vv]erb \|/.test(l));
    assert.ok(head !== -1, `${lang}: §11 has the lite fallback table`);
    const rows = [];
    for (const l of s11Lines.slice(head + 2)) { if (!l.startsWith('|')) break; rows.push(l.split('|')[1]); }   // the table ends at its first non-row line
    const tableVerbs = [...new Set(rows.flatMap((c) => [...c.matchAll(/`([a-z-]+)`/g)].map((m) => m[1])))].sort();
    assert.deepEqual(tableVerbs, ['backup-config', 'default-branch', 'new-branch-id', 'parse-branch', 'plugin-root', 'query-pr', 'read-config', 'repo-merge-config', 'run-hook', 'write-config'], `${lang}: the lite table has exactly the ten anchor verbs, one row each`);
    assert.equal(rows.length, 7, `${lang}: seven rows (the four orchestration verbs share one)`);
    assert.ok(!s11.includes('`resolve-worktree-dir`'), `${lang}: no retired verb in the lite table`);
    assert.ok(h2(md).some((h) => /R1–R15/.test(h)), `${lang}: the risk table runs to R15`);
    for (const r of ['R14', 'R15', 'R3', 'R4', 'R5', 'R6', 'R8', 'R11', 'R13']) assert.ok(md.includes(`**${r} `), `${lang}: risk ${r} is present`);
    for (const r of ['R2', 'R9', 'R12']) assert.ok(new RegExp(`\\*\\*${r} [^\\n]*?→ \\*?(Retired with|随)`).test(md), `${lang}: risk ${r} is marked retired and keeps its number`);
    const s8Title = numbered(md).find(([n]) => n === 8)[1];
    assert.ok(!/memory|记忆/i.test(s8Title), `${lang}: §8 is no longer the memory section (${s8Title})`);
    const s8 = section(md, '8. ' + s8Title);
    for (const tok of ['speccode/features/<slug>/feature.md', 'Speccode-Sub', 'planned | in_progress | testing | done | cancelled', '- [ ]', '已驳回:']) assert.ok(s8.includes(tok), `${lang}: §8 covers ${tok}`);
    assert.ok(/16 个固定事件|16 fixed events/.test(md), `${lang}: hooks count is 16`);
  }
});

test('every link in the four facade documents resolves, and the Basic Workflow names real commands in the same order', () => {
  // in-page anchors, relative file targets and the anchors they carry (README lives at the root, DESIGN in docs/)
  for (const [name, md, dir] of [['README.md', README.en, ''], ['README_CN.md', README.cn, ''], ['docs/DESIGN.md', DESIGN.en, 'docs'], ['docs/DESIGN_CN.md', DESIGN.cn, 'docs']]) {
    const headingsOf = (text) => [...text.replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, '').matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1].trim()));
    for (const [, link] of md.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (!link || /^[a-z]+:/i.test(link)) continue;
      if (link.startsWith('#')) { assert.ok(headingsOf(md).includes(link.slice(1)), `${name}: in-page link ${link} resolves`); continue; }
      const [file, anchor] = link.split('#');
      const target = join(ROOT, dir, file);
      // existsSync folds case on macOS; GitHub does not — the name must match the tree exactly
      assert.ok(existsSync(dirname(target)) && readdirSync(dirname(target)).includes(basename(target)), `${name}: link target ${link} exists`);
      if (anchor && file.endsWith('.md')) assert.ok(headingsOf(readFileSync(target, 'utf8')).includes(anchor), `${name}: link ${link} resolves in ${file}`);
    }
  }
  // the Basic Workflow: the same commands, in the same order, in both languages, and no name that is not a command
  // a bold span is one step's command(s) — "**applying**", "**writing-plans + subagent-driven-development / executing-plans**",
  // "**syncing → archiving**": the connectors (+ / →) are dropped and every remaining word must be a command
  const flow = (md, title) => [...section(md, title).matchAll(/\*\*([^*\n]+)\*\*/g)]
    .flatMap((m) => m[1].split(/\s*[+/→]\s*|\s+/).filter(Boolean));
  const en = flow(README.en, 'The Basic Workflow'), cn = flow(README.cn, '基础工作流');
  assert.ok(en.length >= 14, 'the workflow names the commands of all nine steps');
  assert.deepEqual(cn, en, 'both workflow sections name the same commands in the same order');
  for (const c of en) assert.ok(COMMANDS.includes(c), `the basic workflow names a real command: ${c}`);
  // two statements a review found wrong once: git clean -fd spares the self-ignored sdd/, and lite cannot enter a change
  assert.ok(README.en.includes('even `-fd` without `-x` still deletes the config') && README.en.includes('only the self-ignored `sdd/` is spared'), 'README.md: git clean -fd spares sdd/ and deletes the rest');
  assert.ok(README.cn.includes('只有自忽略的 `sdd/` 幸免'), 'README_CN.md: git clean -fd spares sdd/');
  assert.ok(README.en.includes('Every change enters through `creating-feature`, one of the four') && README.cn.includes('`creating-feature`(四个中止命令之一)'), 'both READMEs say that the entry of every change needs the engine');
});

test('the hooks table of DESIGN lists the engine\'s events and, for each, exactly the commands whose prose fires it', () => {
  for (const [lang, md, title] of [['en', DESIGN.en, '7. Hooks'], ['cn', DESIGN.cn, '7. hooks']]) {
    const rows = section(md, title).split('\n').filter((l) => /^\| `on[A-Z]/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
    assert.deepEqual(rows.map(([e]) => e.replace(/`/g, '')).sort(), [...HOOK_EVENTS].sort(), `${lang}: the hooks table lists exactly the engine's events`);
    // who fires an event is read off the skills' own run-hook call sites
    for (const [event, cell] of rows) {
      const name = event.replace(/`/g, '');
      const derived = readdirSync(join(ROOT, 'skills')).filter((n) => new RegExp(`speccode run-hook[^\\n]*?--event ${name}\\b`).test(read(`skills/${n}/SKILL.md`))).sort();
      const mentioned = COMMANDS.filter((c) => new RegExp(`(?<![a-z-])${c}(?![a-z-])`).test(cell)).sort();
      assert.deepEqual(mentioned, derived, `${lang}: ${name} is fired by exactly the commands the table names`);
    }
  }
  // a review found the opposite claim carried over from the old document
  assert.ok(DESIGN.en.includes('an unknown event name is not run — it returns `ok: true` with a `warning`') && DESIGN.cn.includes('未知事件名不运行——返回 `ok: true` 并带 `warning`'), 'both DESIGNs say an unknown event is not run and answers with a warning');
});

test('the demo assets exist, both READMEs embed the same GIF, and the transcript matches the tape', () => {
  const gif = join(ROOT, 'docs/assets/demo.gif');
  assert.ok(existsSync(gif) && statSync(gif).size > 10000, 'docs/assets/demo.gif exists and is a real recording');
  assert.equal(readFileSync(gif).subarray(0, 6).toString(), 'GIF89a', 'the demo is a GIF');
  for (const [name, md] of Object.entries(README)) {
    assert.ok(md.includes('(./docs/assets/demo.gif)'), `${name} embeds docs/assets/demo.gif`);
    assert.ok(/Condensed replay|压缩重放/.test(section(md, name === 'en' ? 'See It in Action' : '看它干活')), `${name}: the caption marks the session as a condensed replay`);
  }
  // command order: the README transcript and the tape type the same commands in the same order
  const block = section(README.en, 'See It in Action').match(/```console\n([\s\S]*?)```/)[1];
  const transcript = block.split('\n').filter((l) => l.startsWith('$ ')).map((l) => /\/speccode:([a-z-]+)/.exec(l)[1]);
  const tape = [...TAPE.matchAll(/^Type@35ms "\/speccode:([a-z-]+)"/gm)].map((m) => m[1]);
  // the tape types each command the GIF shows; the transcript adds exactly one condensed line (applying, printed with proposing's output
  // in the GIF and never typed) — everything else must match the tape one for one, in order
  assert.deepEqual(transcript.filter((c) => c !== 'applying'), tape, 'the transcript runs the same commands as the GIF, in order');
  assert.ok(tape.length >= 6, 'the demo shows a whole session');
  // the Chinese transcript runs the same commands in the same order (its output lines are translated, so only the
  // command order is compared)
  const blockCn = section(README.cn, '看它干活').match(/```console\n([\s\S]*?)```/)[1];
  const transcriptCn = blockCn.split('\n').filter((l) => l.startsWith('$ ')).map((l) => /\/speccode:([a-z-]+)/.exec(l)[1]);
  assert.deepEqual(transcriptCn.filter((c) => c !== 'applying'), tape, 'the Chinese transcript runs the same commands as the GIF, in order');
  // every command the tape types is a function of the session script, defined in code rather than in a comment
  // (otherwise the GIF would show "command not found")
  const definitions = SESSION.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('function /speccode:'));
  for (const c of tape) assert.ok(definitions.some((l) => l.startsWith(`function /speccode:${c}() {`)), `the session script defines ${c}`);
  // the tape types nothing but the one-line setup and the real commands, each followed by Enter, and sends no editing keys
  const typed = [...TAPE.matchAll(/^Type@\S+ "([^"]*)" Enter$/gm)].map((m) => m[1]);
  assert.deepEqual(typed, ['. docs/assets/demo.sh', ...tape.map((c) => `/speccode:${c}`)], 'the tape types only the setup line and the real commands, in order');
  assert.equal([...TAPE.matchAll(/^Type\b/gm)].length, typed.length, 'every Type line of the tape ends with Enter');
  assert.ok(!/^(Ctrl|Alt|Backspace|Tab)\b/m.test(TAPE), 'the tape sends no editing keys');
  // every output line of the English transcript is printed by the session script's code (comments dropped, ANSI escapes
  // stripped) — including the output that sits behind a command on a prompt line
  const plain = SESSION.replace(/^#.*$/gm, '').replace(/\\033\[[0-9A-Z]*[A-Za-z]/g, '').replace(/\\n/g, '\n');
  const outputs = block.split('\n').filter((l) => l).map((l) => l.replace(/^\$ \/speccode:[a-z-]+/, '').replace(/\s+#.*$/, '').trim());
  for (const out of outputs) assert.ok(out.length === 0 || plain.includes(out), `transcript line is in the session script: ${out}`);
});

test('the lite anchor in every skill has the backup-config row and no resolve-worktree-dir row', () => {
  const skillsDir = join(ROOT, 'skills');
  const anchored = readdirSync(skillsDir).filter((n) => /^> - `read-config`/m.test(read(`skills/${n}/SKILL.md`)));
  assert.equal(anchored.length, 21, '21 skills carry the anchor');
  const anchorBlock = (md) => { const lines = md.replace(/^---[\s\S]*?---\n/, '').split('\n'); const out = []; for (const l of lines) { if (l.startsWith('>')) out.push(l); else if (out.length) break; } return out.join('\n'); };
  for (const n of anchored) {
    const anchor = anchorBlock(read(`skills/${n}/SKILL.md`));
    assert.ok(anchor.includes('`backup-config` →'), `${n}: anchor has the backup-config row`);
    assert.ok(!anchor.includes('resolve-worktree-dir'), `${n}: anchor has no resolve-worktree-dir row`);
    assert.equal(anchor.split('\n').length, 9, `${n}: anchor is nine lines`);
  }
});

test('the worktree_dir default is spelled the same way everywhere and no verb defines it any more', () => {
  // speccode/spec joins at syncing time (the stale code-intel requirement is replaced by a delta of this change)
  const roots = ['skills', 'README.md', 'README_CN.md', 'docs/DESIGN.md', 'docs/DESIGN_CN.md', 'AGENTS.md'];
  const walk = (rel) => {
    const p = join(ROOT, rel);
    if (!existsSync(p)) return [];
    if (statSync(p).isDirectory()) return readdirSync(p).flatMap((n) => walk(`${rel}/${n}`));
    return /\.(md|mjs|json)$/.test(rel) ? [rel] : [];
  };
  for (const rel of roots.flatMap(walk)) {
    const text = read(rel);
    assert.ok(!text.includes('.claude/worktrees'), `${rel} does not spell the old default`);
    // every "default/缺省/默认 (value|to) `<path>`" is the same path
    for (const m of text.matchAll(/(默认值?|缺省值?|[Dd]efault(?:s|ing)?(?: (?:to|value))?) `([^`]+)`/g)) {
      if (m[2].includes('/') || m[2].startsWith('.')) assert.equal(m[2], '.speccode/worktrees', `${rel}: the worktree_dir default is spelled .speccode/worktrees`);
    }
    // whichever phrasing introduces it, a backticked relative path ending in `worktrees` is the default
    for (const m of text.matchAll(/`(\.[^`\s]*worktrees)`/g)) assert.equal(m[1], '.speccode/worktrees', `${rel}: the worktree_dir default is spelled .speccode/worktrees`);
  }
  // the two commands that create worktrees spell the default out as an example of a repository-relative path
  for (const name of ['creating-feature', 'creating-worktree']) assert.ok(read(`skills/${name}/SKILL.md`).includes('(`.speccode/worktrees` 这类相对路径)'), `${name} gives .speccode/worktrees as the example of a repo-relative path`);
  assert.ok(!read('lib/detect.mjs').includes('DEFAULT_WORKTREE_DIR'), 'the engine no longer defines the default: commands read the config field');
  assert.ok(!read('lib/verbs.mjs').includes('resolve-worktree-dir'), 'the verb is gone');
});
`````


`````javascript
// lite-engine-docs.test.mjs — the engine's final verb set and the prose that replaced the retired convenience
// verbs: every command reads worktree_dir from the config itself, init and reset locate .speccode with git,
// the four orchestration commands refuse lite for their own true reason, the document-flow commands name <W>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { VERBS, STDIN_MODE } from '../lib/verbs.mjs';
import { TOOL_META, EXCLUDED_VERBS } from '../lib/mcp.mjs';
import { CONTRACT_VERSION } from '../lib/contract.mjs';
import { makeRepo } from './helpers/tmprepo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = join(ROOT, 'bin', 'speccode.mjs');
const skill = (name) => readFileSync(join(ROOT, 'skills', name, 'SKILL.md'), 'utf8');
const proseOf = (md) => md.replace(/^---[\s\S]*?---\n/, '').replace(/^>.*\n/gm, '');

const FINAL = ['backup-config', 'contract-version', 'default-branch', 'new-branch-id', 'parse-branch', 'plugin-root', 'query-pr', 'read-config', 'repo-merge-config', 'run-hook', 'write-config'];
const RETIRED = ['resolve-speccode-dir', 'resolve-worktree-dir', 'detect-remote'];

test('the engine keeps 11 verbs, 10 tools and reports contract 4', () => {
  assert.deepEqual(Object.keys(VERBS).sort(), FINAL, 'exactly the 11 verbs remain');
  assert.deepEqual(Object.keys(TOOL_META).sort(), FINAL.filter((v) => !EXCLUDED_VERBS.includes(v)), 'exactly the 10 tools remain');
  assert.deepEqual(STDIN_MODE, { 'write-config': 'payload', 'run-hook': 'fragment' }, 'the stdin modes are unchanged');
  assert.equal(CONTRACT_VERSION, 4, 'the contract was bumped for the retired verbs and tools');
});

test('the retired verbs answer unknown verb on the CLI and have no tool', (t) => {
  const repo = makeRepo();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  for (const verb of RETIRED) {
    const r = spawnSync('node', [BIN, verb, '--cwd', repo], { encoding: 'utf8' });
    assert.equal(r.status, 1, `${verb} exits 1`);
    assert.deepEqual(JSON.parse(r.stdout.trim()), { ok: false, error: `unknown verb: ${verb}` }, verb);
    assert.ok(!Object.hasOwn(TOOL_META, verb), `${verb} has no MCP tool`);
  }
  const cv = spawnSync('node', [BIN, 'contract-version', '--cwd', repo], { encoding: 'utf8' });
  assert.equal(JSON.parse(cv.stdout.trim()).contractVersion, 4);
});

test('the helpers that lost their last caller are gone', () => {
  const detect = readFileSync(join(ROOT, 'lib/detect.mjs'), 'utf8');
  const prtool = readFileSync(join(ROOT, 'lib/prtool.mjs'), 'utf8');
  const verbs = readFileSync(join(ROOT, 'lib/verbs.mjs'), 'utf8');
  for (const gone of ['resolveWorktreeDir', 'worktreeDirIgnoreState', 'isPathInside', 'DEFAULT_WORKTREE_DIR']) assert.ok(!detect.includes(gone), `detect.mjs no longer defines ${gone}`);
  for (const gone of ['detectPrToolFromUrl', 'isInstalled']) assert.ok(!prtool.includes(gone), `prtool.mjs no longer defines ${gone}`);
  assert.ok(detect.includes('export function resolveDefaultBranch'), 'the trunk-name resolver stays');
  assert.ok(!verbs.includes('worktreeDirIgnoreState') && !verbs.includes('detectPrToolFromUrl'), 'verbs.mjs imports neither');
});

test('no skill calls a retired verb; every command reads worktree_dir from the config itself', () => {
  const skillsDir = join(ROOT, 'skills');
  // a blank value is corrupt config, not the default (the retired verb folded one into the default)
  const BLANK = '键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值';
  const rule = '`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`(' + BLANK + ')';
  const rule2 = '`<worktree_dir>` = config 的 `worktree_dir` 字段(缺省 `.speccode/worktrees`;' + BLANK + ')';
  for (const name of readdirSync(skillsDir)) {
    for (const verb of RETIRED) assert.ok(!skill(name).includes(verb), `${name} no longer calls ${verb}`);
  }
  for (const name of ['creating-feature', 'creating-worktree']) assert.ok(proseOf(skill(name)).includes(rule2), `${name} reads worktree_dir from the config`);
  for (const name of ['finishing-worktree', 'status', 'testing']) assert.ok(proseOf(skill(name)).includes(rule), `${name} reads worktree_dir from the config`);
  assert.equal(proseOf(skill('reset')).split(BLANK).length, 3, 'reset scopes by worktree_dir from the config in both places, a blank value refused each time');
});

test('init and reset locate .speccode with git, and init detects the PR tool without an engine verb', () => {
  const init = proseOf(skill('init')), reset = proseOf(skill('reset'));
  const speccodeDir = '`<主仓根>` = `$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`;`speccodeDir` = `<主仓根>/.speccode`。';
  assert.ok(init.includes(speccodeDir) && reset.includes(speccodeDir), 'both commands derive speccodeDir from the main repo root');
  assert.ok(reset.includes('`speccode read-config --cwd .` 加载 config'), 'reset loads the config it reads worktree_dir from (lite: cat, per the anchor)');
  assert.ok(init.includes('写入(lite 模式:`mkdir -p <speccodeDir>` 后手写到 `<speccodeDir>/config.json`)'), 'init: the lite hand-written config has a stated target path');
  assert.ok(init.includes('写回(lite 模式:按锚点段手改 `<speccodeDir>/config.json` 的对应字段)'), 'init: the idempotent flow hand-edits the config in lite too');
  assert.ok(init.includes('旧值为空串或纯空白的 `worktree_dir` MUST NOT 选「保持」'), 'init: a blank old worktree_dir is never kept (it is corrupt config)');
  assert.ok(init.includes('`git remote get-url origin` 取远端 URL——含 `github.com` → 猜测 `gh`,含 `gitlab` → 猜测 `glab`'), 'init detects the PR tool from the remote URL');
  assert.ok(init.includes('`command -v <猜测的 CLI>` 判断它是否已安装(记作 `installed`)'), 'init checks installation with command -v');
  assert.ok(init.includes('`prToolGuess` 为 `none` 时 `installed` 直接记 `false`'), 'init: no CLI to look up when the guess is none');
  assert.ok(init.includes('自定义值 MUST NOT 为空或纯空白'), 'init refuses a blank worktree_dir (the retired verb fell back to the default for one)');
  const afterDetection = init.slice(init.indexOf('记作 `installed`')).split('\n').slice(1).join('\n');
  assert.ok(afterDetection.includes('prToolGuess') && afterDetection.includes('installed'), 'the later steps still use prToolGuess and installed');
  for (const [name, md] of [['init', init], ['creating-feature', proseOf(skill('creating-feature'))]]) {
    assert.ok(md.includes('位于仓库内且未被 `.gitignore` 忽略 → 建议用户把它加入 `.gitignore`'), `${name} suggests .gitignore for an in-repo worktree_dir`);
    assert.ok(md.includes('MUST NOT 代用户修改 `.gitignore`'), `${name} never edits .gitignore itself`);
    assert.ok(md.includes("`git -C <主仓根> check-ignore -q '<worktree_dir>/'`"), `${name} judges "ignored" with git -C <主仓根> and a trailing slash (directory semantics; plain git)`);
    assert.ok(md.includes('「仓库内」只比较路径——相对的 `<worktree_dir>` 先按 `<主仓根>` 解析,路径边界按分隔符判(`<主仓根>` 与 `<主仓根>-evil` 不算内);「已忽略」'), `${name} resolves a relative worktree_dir against the main repo root before comparing paths, the boundary on a separator`);
  }
  assert.ok(init.includes('或 `/speccode:creating-feature` 创建第一个 feature'), 'init points at creating-feature next');
  assert.ok(!init.includes('或直接 `/speccode:creating-worktree`'), 'init no longer points at creating-worktree before any feature exists');
  assert.ok(reset.includes('请先 /speccode:finishing-worktree 完成并清理子变更,或经 /speccode:finishing-feature 收尾 feature」'), 'reset names both finishing commands');
});

test('each orchestration command refuses lite for the reason that is true for it', () => {
  // the reason lists engine capabilities only: branch numbering (new-branch-id / parse-branch) and, for
  // finishing-feature alone, the PR steps; clean-up is plain git scoped by the config's worktree_dir path rule
  const reasons = { 'creating-feature': '分支编号', 'creating-worktree': '分支编号', 'finishing-worktree': '分支编号', 'finishing-feature': '分支编号 / PR' };
  for (const [name, reason] of Object.entries(reasons)) {
    const md = skill(name);
    assert.ok(md.includes(`本命令依赖编排引擎(${reason}),lite 模式不可用;已中止,未做任何改动`), `${name} refuses lite with「${reason}」`);
    assert.ok(!md.includes('/ 清理)'), `${name} does not present clean-up as an engine dependency`);
  }
  for (const name of ['creating-feature', 'creating-worktree', 'finishing-worktree']) assert.ok(!skill(name).includes('引擎(分支编号 / PR'), `${name} does not claim to need the PR`);
});

test('every command whose hook payload names <W> defines it (and <F>) where it binds the branch', () => {
  // the list comes from the payloads themselves: a command that starts naming <W> is held to the same rule
  const names = readdirSync(join(ROOT, 'skills')).filter((n) => /"worktree_branch"\s*:\s*"<W>"/.test(skill(n))).sort();
  assert.deepEqual(names, ['applying', 'archiving', 'brainstorming', 'executing-plans', 'proposing', 'receiving-code-review', 'requesting-code-review', 'subagent-driven-development', 'syncing', 'writing-plans'], 'the ten commands whose hook payload names <W>');
  for (const name of names) {
    const md = proseOf(skill(name));
    assert.ok(md.includes('取当前分支为 F'), `${name} defines <F>`);
    assert.ok(md.includes('下文 hook 载荷里的 `<W>` 即 F'), `${name} defines <W>`);
  }
});

test('AGENTS.md states the lite boundary, the final counts and the facade guard', () => {
  const agents = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');
  for (const kept of ['风险 R1-R15', 'tests/docs-alignment.test.mjs', '11 个 verb', '契约版本 4']) assert.ok(agents.includes(kept), `AGENTS.md must say: ${kept}`);
  assert.ok(!agents.includes('待 `lite-engine-docs` 重写'), 'the deferred-note is gone: the facade documents are rewritten');
  assert.ok(!agents.includes('风险 R1-R13'), 'the risk range follows the design document');
  // the host-mapping upgrade notes say where the tool list really is: the verb returns versions only
  for (const f of readdirSync(join(ROOT, 'references/host-mapping')).filter((n) => n.endsWith('.md') && n !== 'README.md')) {
    const md = readFileSync(join(ROOT, 'references/host-mapping', f), 'utf8');
    assert.ok(md.includes('现行 tool 清单见 MCP `tools/list`') && !md.includes('现行清单见 `node bin/speccode.mjs contract-version`'), `${f}: the upgrade note points at tools/list`);
  }
});

test('no skill degrades <worktree_dir> through the anchor; init skips the squash probe and reset hand-edits in lite', () => {
  for (const name of readdirSync(join(ROOT, 'skills'))) {
    assert.ok(!proseOf(skill(name)).includes('`<worktree_dir>` 按锚点段降级'), `${name}: <worktree_dir> is read from the config, never degraded through the anchor`);
  }
  assert.ok(proseOf(skill('status')).includes('`<default-branch>` 按锚点段降级;`<worktree_dir>` 直接读 config'), 'status step 0 sends only the trunk name through the anchor');
  assert.ok(proseOf(skill('testing')).includes('`<worktree_dir>` 直接取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根;两种模式同一规则,不经锚点段,见第 3 步)'), 'testing step 0 reads worktree_dir from the config, not through the anchor');
  const init = proseOf(skill('init'));
  assert.ok(init.includes('lite 模式跳过本步并说明——`repo-merge-config` 属锚点段「编排不可用」行,本命令不因此中止'), 'init: the squash probe is skipped in lite and init does not abort');
  assert.ok(init.includes('squash 探测(lite 模式同样跳过)'), 'init: the idempotent flow skips the probe in lite too');
  const anchor = (md) => { const lines = md.replace(/^---[\s\S]*?---\n/, '').split('\n'); const o = []; for (const l of lines) { if (l.startsWith('>')) o.push(l); else if (o.length) break; } return o.join('\n'); };
  const WRITE_ROW = '> - `write-config` → 仅 init / reset:手写或手改 config(JSON 数行,可 review);其余写类 verb 不可用';
  const anchored = readdirSync(join(ROOT, 'skills')).filter((n) => /^> - `read-config`/m.test(skill(n)));
  assert.equal(anchored.length, 21, '21 skills carry the anchor');
  for (const n of anchored) assert.ok(anchor(skill(n)).includes(WRITE_ROW), `${n}: the anchor's hand-written exception names reset too`);
  assert.ok(proseOf(skill('reset')).includes('lite 模式按锚点段降级为手改 `<speccodeDir>/config.json`——删去用户选择清理的字段、其余原样保留'), 'reset: step 4 hand-edits the config in lite');
  // creating-feature aborts in lite at step 0: its hint must not talk about lite
  assert.ok(!proseOf(skill('creating-feature')).includes('lite 下同样可用'), 'creating-feature: no dead lite note in the .gitignore hint');
  assert.ok(proseOf(skill('init')).includes('纯 git,lite 下同样可用'), 'init: the hint is usable in lite');
  assert.ok(proseOf(skill('init')).includes('lite 模式按锚点段降级为例外——手写最小 config'), 'init: the "never hand-write" constraint names its lite exception');
});
`````


- [x] **Step 2: 既有测试的删除与重切(一段脚本,先核对后写)**

把下面代码块落成 `/tmp/led-tests.py`,在 worktree 根运行 `python3 /tmp/led-tests.py .`。

`````python
# -*- coding: utf-8 -*-
"""led-tests.py — re-cut the existing tests for lite-engine-docs (three verbs and their helpers retire; the anchor
swaps a row; prose moves from verbs to plain git / config reads). Whole tests are removed by name; pins are re-cut
with exact anchors. Nothing is written unless every anchor matched. usage: led-tests.py <worktree-root>"""
import sys, os, re
root = sys.argv[1]
fails = []; out = {}
def rd(rel): return out.get(rel) or open(os.path.join(root, rel), encoding='utf-8').read()
def put(rel, s): out[rel] = s
def rep(rel, old, new, what, count=1):
    s = rd(rel); n = s.count(old)
    if n != count: fails.append(f'{what}: found {n} (expected {count})'); return
    put(rel, s.replace(old, new))
TOP = re.compile(r'^(test\(|const |let |function |async function |export |// -+|\/\/ -+)')
def drop_tests(rel, names, what):
    """delete top-level test(...) blocks by exact name; a block runs to the next top-level construct
    (next test, helper definition, section comment) — never past a helper that follows the test"""
    lines = rd(rel).split('\n'); out_lines = []; removed = []; i = 0
    while i < len(lines):
        m = re.match(r"test\('((?:[^'\\]|\\.)*)'", lines[i])
        if not m: out_lines.append(lines[i]); i += 1; continue
        j = i + 1
        while j < len(lines) and not TOP.match(lines[j]): j += 1
        if m.group(1) in names:
            removed.append(m.group(1))
            # drop the block and the blank line(s) that separated it from the next construct
            while out_lines and out_lines[-1].strip() == '': out_lines.pop()
            out_lines.append(''); i = j; continue
        out_lines.extend(lines[i:j]); i = j
    missing = [n for n in names if n not in removed]
    if missing: fails.append(f'{what}: not found {missing}'); return
    put(rel, '\n'.join(out_lines))

# ---------------------------------------------------------------- tests/cli.test.mjs
C = 'tests/cli.test.mjs'
drop_tests(C, [
    'resolve-speccode-dir returns <gitroot>/.speccode',
    'resolve-speccode-dir inside a linked worktree resolves to the main repo .speccode',
    'resolve-worktree-dir returns default when config lacks the key',
    'resolve-worktree-dir returns config value when present',
    'resolve-worktree-dir: 仓库外 worktree_dir → ignore.scope outside(无 fatal)',
    'resolve-worktree-dir: 仓库内未忽略 → ignore inside+ignored:false',
    'resolve-worktree-dir: 仓库内已忽略 → ignore inside+ignored:true',
    'detect-remote without origin: ok, empty url, guess none, not installed',
    'detect-remote with a github origin and gh on PATH: guess gh, installed true',
], 'cli: retired verbs')
# the repo-root invariant (main repo root even from a linked worktree) now rides on read-config
rep(C, "test('parseArgs handles --k v, --k=v, and bool flags', () => {\n", """test('read-config resolves the main repo root from inside a linked worktree', (t) => {
  const repo = realpathSync(makeRepo());
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const w = spawnSync('node', [BIN, 'write-config', '--cwd', repo, '--json-stdin'],
    { cwd: repo, input: JSON.stringify({ version: 3, initialized_at: '2026-01-01T00:00:00.000Z', worktree_dir: '.wt' }), encoding: 'utf8' });
  assert.equal(w.status, 0);
  const wtPath = join(repo, '.wt', 'probe');
  mkdirSync(join(repo, '.wt'), { recursive: true });
  const add = spawnSync('git', ['worktree', 'add', wtPath, '-b', 'worktree-probe', 'HEAD'], { cwd: repo, encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);
  const { code, json } = runCli(wtPath, 'read-config', '--cwd', wtPath);
  assert.equal(code, 0);
  assert.ok(json.config, 'the main repo config is found from a linked worktree (root = dirname of --git-common-dir)');
  assert.equal(json.config.worktree_dir, '.wt', 'the config of the main repository is found from a linked worktree (root = dirname of --git-common-dir)');
});

test('parseArgs handles --k v, --k=v, and bool flags', () => {
""", 'cli: repo-root invariant test')
rep(C, "'resolve-speccode-dir', '--cwd', repo]", "'read-config', '--cwd', repo]", 'cli: wrapper sample verb', count=3)
rep(C, "  const wt = runCli(repo, 'resolve-worktree-dir', '--cwd', repo);\n  assert.equal(wt.code, 0, 'resolve-worktree-dir 对遗留 host 字段 MUST NOT 报错');\n", '', 'cli: legacy-field probe via resolve-worktree-dir')
rep(C, "'speccode default-branch --cwd .', 'speccode resolve-worktree-dir --cwd .',\n", "'speccode default-branch --cwd .', '`<worktree_dir>` = config 的 `worktree_dir` 字段(缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)',\n", 'cli: creating-feature pin')
rep(C, "    'speccode resolve-worktree-dir --cwd .',\n    'speccode default-branch --cwd .', 'speccode read-config --cwd .',\n",
       "    '`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`',\n    'speccode default-branch --cwd .', 'speccode read-config --cwd .',\n", 'cli: testing pin')
rep(C, "assert.deepEqual(invoked, ['default-branch', 'read-config', 'resolve-worktree-dir'], 'status invokes only read verbs');",
       "assert.deepEqual(invoked, ['default-branch', 'read-config'], 'status invokes only read verbs');", 'cli: status invoked verbs')

rep('tests/cli.test.mjs', "'`<default-branch>` 与 `<worktree_dir>` 按锚点段降级'", "'`<default-branch>` 按锚点段降级;`<worktree_dir>` 直接读 config'", 'cli: status step-0 pin')
# ---------------------------------------------------------------- tests/verbs.test.mjs
V = 'tests/verbs.test.mjs'
rep(V, "const r = runVerb('resolve-speccode-dir', { cwd: '/nonexistent/dir/for/speccode/test' });", "const r = runVerb('read-config', { cwd: '/nonexistent/dir/for/speccode/test' });", 'verbs: throwing-handler sample')

# ---------------------------------------------------------------- tests/lite.test.mjs
rep('tests/lite.test.mjs', "'command -v speccode', 'read-config', 'resolve-worktree-dir', 'write-config', 'plugin-root', 'default-branch', 'run-hook', 'query-pr', 'new-branch-id', 'npm i -g speccode'",
    "'command -v speccode', 'read-config', 'backup-config', 'write-config', 'plugin-root', 'default-branch', 'run-hook', 'query-pr', 'new-branch-id', 'npm i -g speccode'", 'lite: anchor tokens')

# ---------------------------------------------------------------- tests/detect.test.mjs / tests/prtool.test.mjs
D = 'tests/detect.test.mjs'
drop_tests(D, ['resolveWorktreeDir three states', 'isPathInside: inside / outside / relative / sibling-prefix / root-self', 'worktreeDirIgnoreState: 仓库外目录返回 outside 且不碰 git', 'worktree_dir 缺省中性且单源'], 'detect: retired helpers')
rep(D, "import {\n  resolveWorktreeDir, isPathInside, worktreeDirIgnoreState, DEFAULT_WORKTREE_DIR, resolveDefaultBranch,\n} from '../lib/detect.mjs';\n", "import { resolveDefaultBranch } from '../lib/detect.mjs';\n", 'detect: import')
P = 'tests/prtool.test.mjs'
drop_tests(P, ['detectPrToolFromUrl maps hosts'], 'prtool: retired helper')
rep(P, "  detectPrToolFromUrl, createPrArgs, queryPrArgs, parsePrState, queryPrState,\n", "  createPrArgs, queryPrArgs, parsePrState, queryPrState,\n", 'prtool: import')

rep('tests/mcp.test.mjs', "  assert.equal(cv.contractVersion, 3);\n", "  assert.equal(cv.contractVersion, 4);\n", 'mcp: contract literal')
# ---------------------------------------------------------------- tests/remove-state-memory.test.mjs (terminal sets, anchor, gates, prose pins)
S = 'tests/remove-state-memory.test.mjs'
rep(S, "'purge-memory', 'rename-memory'];", "'purge-memory', 'rename-memory', 'resolve-speccode-dir', 'resolve-worktree-dir', 'detect-remote'];", 'rsm: retired verbs')
rep(S, "['backup-config', 'contract-version', 'default-branch', 'detect-remote', 'new-branch-id', 'parse-branch', 'plugin-root', 'query-pr', 'read-config', 'repo-merge-config', 'resolve-speccode-dir', 'resolve-worktree-dir', 'run-hook', 'write-config'].sort();",
       "['backup-config', 'contract-version', 'default-branch', 'new-branch-id', 'parse-branch', 'plugin-root', 'query-pr', 'read-config', 'repo-merge-config', 'run-hook', 'write-config'].sort();", 'rsm: final verbs')
rep(S, "const GATE = '本命令依赖编排引擎(分支编号 / PR / 清理),lite 模式不可用;已中止,未做任何改动';\n",
       "// the lite refusal names the engine capabilities the command needs (branch numbering; the PR only for finishing-feature):\n// clean-up is plain git scoped by the config's worktree_dir path rule\nconst GATE_REASON = { 'creating-feature': '分支编号', 'creating-worktree': '分支编号', 'finishing-worktree': '分支编号', 'finishing-feature': '分支编号 / PR' };\nconst gateOf = (name) => `本命令依赖编排引擎(${GATE_REASON[name]}),lite 模式不可用;已中止,未做任何改动`;\n", 'rsm: gate constant')
rep(S, "  \"> - `resolve-worktree-dir` → 取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根)\",\n", '', 'rsm: anchor row removed')
rep(S, "  '> - `write-config` → 仅 init:手写最小 config(JSON 数行,可 review);其余写类 verb 不可用',\n", "  '> - `write-config` → 仅 init / reset:手写或手改 config(JSON 数行,可 review);其余写类 verb 不可用',\n", 'rsm: write-config anchor row')
rep(S, "  '> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)',\n", "  '> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)',\n  '> - `backup-config` → `cp` 主仓根 `.speccode/config.json` 为同目录 `config.json.bak.<timestamp>`(时间戳同引擎:`date -u +%Y-%m-%dT%H-%M-%S.000Z`,文件名即时间序;只保留最新 5 份;config 不存在则跳过)',\n", 'rsm: anchor row added')
rep(S, "'exactly the 14 verbs remain'", "'exactly the 11 verbs remain'", 'rsm: verb count message')
rep(S, "'exactly the 13 tools remain'", "'exactly the 10 tools remain'", 'rsm: tool count message')
rep(S, "test('contract-version reports 3 through the CLI', (t) => {", "test('contract-version reports 4 through the CLI', (t) => {", 'rsm: contract test title')
rep(S, "  assert.equal(r.json.contractVersion, 3);\n", "  assert.equal(r.json.contractVersion, 4);\n", 'rsm: contract literal')
rep(S, "assert.equal(CONTRACT_VERSION, 3, 'the contract was bumped for the removed verbs and tools');", "assert.equal(CONTRACT_VERSION, 4, 'the contract was bumped for the removed verbs and tools (3 for state/memory, 4 for the convenience verbs)');", 'rsm: contract')
rep(S, "'`resolve-worktree-dir` → 取 config 的 `worktree_dir`', ", "'`backup-config` → `cp`', ", 'rsm: anchor token')
rep(S, "for (const gone of ['read-memory', 'write-memory', 'list-memory', 'reconcile', 'state 读写']) assert.ok(!anchor.includes(gone), `anchor no longer mentions ${gone}`);",
       "for (const gone of ['read-memory', 'write-memory', 'list-memory', 'reconcile', 'state 读写', 'resolve-worktree-dir']) assert.ok(!anchor.includes(gone), `anchor no longer mentions ${gone}`);", 'rsm: anchor gone tokens')
rep(S, "    assert.ok(md.includes(GATE), `${name} refuses lite with the new reason`);", "    assert.ok(md.includes(gateOf(name)), `${name} refuses lite with the reason that is true for it`);\n    assert.ok(!md.includes('/ 清理)'), `${name} does not present clean-up as an engine dependency`);\n    if (name !== 'finishing-feature') assert.ok(!md.includes('引擎(分支编号 / PR'), `${name} does not claim to need a PR`);", 'rsm: gate per command')
rep(S, "test('the four orchestration commands refuse lite with the new reason and no state wording', () => {", "test('the four orchestration commands refuse lite with their own true reason and no state wording', () => {", 'rsm: gate test title')
rep(S, "assert.deepEqual(invoked, ['default-branch', 'read-config', 'resolve-worktree-dir'], 'status needs three read verbs only');", "assert.deepEqual(invoked, ['default-branch', 'read-config'], 'status needs two read verbs only');", 'rsm: status invoked verbs')
rep(S, "    '扫描 `git worktree list --porcelain` 里路径位于 `resolve-worktree-dir` 解析结果之下、且不是 `<worktree_dir>/test/` 的 worktree(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径,`<主仓根>` = `$(dirname \"$(git rev-parse --path-format=absolute --git-common-dir)\")`;比较前两边取 realpath):存在 → 报错「检测到在飞 worktree(<分支名>),请先 /speccode:finishing-worktree 完成并清理」,退出;没有 → 允许。',\n",
       "    '扫描 `git worktree list --porcelain` 里路径位于 `<worktree_dir>`(= config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)之下、且不是 `<worktree_dir>/test/` 的 worktree(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径;比较前两边取 realpath):存在 → 报错「检测到在飞 worktree(<分支名>),请先 /speccode:finishing-worktree 完成并清理子变更,或经 /speccode:finishing-feature 收尾 feature」,退出;没有 → 允许。',\n    '1. `<主仓根>` = `$(dirname \"$(git rev-parse --path-format=absolute --git-common-dir)\")`;`speccodeDir` = `<主仓根>/.speccode`。',\n", 'rsm: reset pins')
rep(S, "    '仅处理路径位于 `resolve-worktree-dir` 解析目录之下的 worktree',\n", "    '仅处理路径位于 `<worktree_dir>`(= config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值)之下的 worktree',\n", 'rsm: reset cleanup pin')
rep(S, "const BIND = '`git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出)';\n",
       "// the whole sentence, <W> definition included (lite-engine-docs): F is bound with git rev-parse and nothing else\nconst BIND = '`git rev-parse --abbrev-ref HEAD` 取当前分支为 F(须为 `<type>/<slug>` 形态,否则报错退出;下文 hook 载荷里的 `<W>` 即 F)';\n", 'rsm: BIND pin')

if fails:
    print('NOT WRITTEN — anchor failures:'); [print('  !!', f) for f in fails]; sys.exit(1)
for rel, s in out.items(): open(os.path.join(root, rel), 'w', encoding='utf-8').write(s)
print('tests re-cut; touched:', ', '.join(sorted(out)))
`````


Run: `python3 /tmp/led-tests.py . && for f in tests/*.test.mjs; do node --check "$f" || exit 1; done`
Expected: 第一行 `tests re-cut; touched: tests/cli.test.mjs, tests/detect.test.mjs, tests/lite.test.mjs, tests/mcp.test.mjs, tests/prtool.test.mjs, tests/remove-state-memory.test.mjs, tests/verbs.test.mjs`(七个文件);`node --check` 对全部测试文件无输出。

Run: `T=$(mktemp -d /tmp/speccode-led-run.XXXXXX); TMPDIR="$T" node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '; rm -rf "$T"`
Expected: `tests 263`、`pass 231`、`fail 32`(引擎与正文尚未改动:两个新守卫 21 个用例里 19 个红——只有「README 两版段数相同」与「不硬编码版本」两条在旧文档上本就成立;`tests/lite.test.mjs` 1 个红;其余 12 个红是重切后的钉子在等 Task 2 / 3)。**TMPDIR 必须设在仓库之外**(见 Task 1 的提交步骤)。

- [x] **Step 3: 提交**

```bash
git add tests/docs-alignment.test.mjs tests/lite-engine-docs.test.mjs tests/cli.test.mjs tests/verbs.test.mjs tests/lite.test.mjs tests/detect.test.mjs tests/prtool.test.mjs tests/mcp.test.mjs tests/remove-state-memory.test.mjs
git commit -m "test: lite-engine-docs guards - facade documents aligned and current, 11 verbs / 10 tools / contract 4, prose replacements pinned; existing tests re-cut for the retiring verbs" -- tests/docs-alignment.test.mjs tests/lite-engine-docs.test.mjs tests/cli.test.mjs tests/verbs.test.mjs tests/lite.test.mjs tests/detect.test.mjs tests/prtool.test.mjs tests/mcp.test.mjs tests/remove-state-memory.test.mjs
```

---

### Task 2: 引擎——退役三个 verb / tool,契约 4

**Files:**
- Modify: `lib/verbs.mjs`、`lib/mcp.mjs`、`lib/contract.mjs`、`lib/detect.mjs`、`lib/prtool.mjs`

- [x] **Step 1: 运行引擎脚本**

把下面代码块落成 `/tmp/led-engine.py`,在 worktree 根运行 `python3 /tmp/led-engine.py .`。

`````python
# -*- coding: utf-8 -*-
"""led-engine.py — engine edits of lite-engine-docs: retire three convenience verbs and their MCP tools, bump the
contract, delete the helpers that lose their last caller. Every anchor must match exactly once; nothing is written
unless all of them do. usage: led-engine.py <worktree-root>"""
import sys, os
root = sys.argv[1]
def rd(rel): return open(os.path.join(root, rel), encoding='utf-8').read()
fails = []; out = {}
def rep(rel, old, new, what):
    s = out.get(rel, rd(rel)); n = s.count(old)
    if n != 1: fails.append(f'{what}: found {n}'); return
    out[rel] = s.replace(old, new)

V = 'lib/verbs.mjs'
rep(V, "import { detectPrToolFromUrl, isInstalled, queryPrState, repoMergeConfig, isSquashOnly } from './prtool.mjs';\n",
       "import { queryPrState, repoMergeConfig, isSquashOnly } from './prtool.mjs';\n", 'verbs: prtool import')
rep(V, "import { resolveWorktreeDir, resolveDefaultBranch, worktreeDirIgnoreState } from './detect.mjs';\n",
       "import { resolveDefaultBranch } from './detect.mjs';\n", 'verbs: detect import')
rep(V, "  'resolve-speccode-dir': ({ cwd }) => ({ ok: true, speccodeDir: speccodeDirOf(cwd) }),\n", '', 'verbs: resolve-speccode-dir')
rep(V, """  'detect-remote': ({ cwd }) => {
    const remote = 'origin';
    const r = git(['remote', 'get-url', remote], { cwd, allowFail: true });
    const url = r.code === 0 ? r.stdout.trim() : '';
    const guess = detectPrToolFromUrl(url);
    return { ok: true, remote, url, prToolGuess: guess, installed: isInstalled(guess) };
  },

""", '', 'verbs: detect-remote')
rep(V, """  'resolve-worktree-dir': ({ cwd }) => {
    const cfg = loadConfig(speccodeDirOf(cwd));
    const { dir, source } = resolveWorktreeDir(cfg);
    return { ok: true, dir, source, ignore: worktreeDirIgnoreState(repoRoot(cwd), dir) };
  },

""", '', 'verbs: resolve-worktree-dir')

M = 'lib/mcp.mjs'
rep(M, "  'resolve-speccode-dir': tool('Resolve the .speccode directory of the main repository (works from linked worktrees).'),\n", '', 'mcp: resolve-speccode-dir tool')
rep(M, "  'detect-remote': tool('Read the origin remote URL, guess the PR tool (gh/glab) and whether it is installed.'),\n", '', 'mcp: detect-remote tool')
rep(M, "  'resolve-worktree-dir': tool('Resolve the worktree base directory (config or default) and its gitignore state.'),\n", '', 'mcp: resolve-worktree-dir tool')

C = 'lib/contract.mjs'
rep(C, "export const CONTRACT_VERSION = 3;", "export const CONTRACT_VERSION = 4;", 'contract: version')
rep(C, "// or a tool is one); additive changes (a new optional field, a new verb) do not bump.\n",
       "// or a tool is one; 3 → 4 retired the three convenience verbs, whose logic is one\n// git command or a config read); additive changes (a new optional field, a new\n// verb) do not bump.\n", 'contract: comment')

# detect.mjs keeps resolveDefaultBranch only
D = 'lib/detect.mjs'
out[D] = """// 纯分支定位模块:运行时 trunk 名解析。
// Runtime trunk-name resolution — the single source for the default branch
// (config no longer carries it). Local git only: `git remote show` would hit
// the network. Chain: origin/HEAD → local main → local master → "main".
export function resolveDefaultBranch(runGit) {
  const head = runGit(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { allowFail: true });
  if (head.code === 0) {
    const name = head.stdout.trim().replace(/^origin\\//, '');
    if (name) return { branch: name, source: 'remote-head' };
  }
  for (const name of ['main', 'master']) {
    if (runGit(['rev-parse', '--verify', '--quiet', `refs/heads/${name}`], { allowFail: true }).code === 0) {
      return { branch: name, source: name === 'main' ? 'fallback-main' : 'fallback-master' };
    }
  }
  return { branch: 'main', source: 'last-resort' };
}
"""
if "export function resolveDefaultBranch(runGit) {" not in rd(D): fails.append('detect: resolveDefaultBranch not found')

P = 'lib/prtool.mjs'
rep(P, """export function detectPrToolFromUrl(url) {
  if (typeof url !== 'string') return 'none';
  if (url.includes('github.com')) return 'gh';
  if (url.includes('gitlab')) return 'glab';
  return 'none';
}

export function isInstalled(tool) {
  if (tool === 'none') return false;
  const r = spawnSync('sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' });
  return r.status === 0;
}

""", '', 'prtool: detection helpers')

if fails:
    print('NOT WRITTEN — anchor failures:'); [print('  !!', f) for f in fails]; sys.exit(1)
for rel, s in out.items(): open(os.path.join(root, rel), 'w', encoding='utf-8').write(s)
print('engine ok; touched:', ', '.join(sorted(out)))
`````


Run: `python3 /tmp/led-engine.py . && node --check lib/verbs.mjs && node --check lib/mcp.mjs && node --check lib/detect.mjs && node --check lib/prtool.mjs && node bin/speccode.mjs contract-version --cwd .`
Expected: `engine ok; touched: lib/contract.mjs, lib/detect.mjs, lib/mcp.mjs, lib/prtool.mjs, lib/verbs.mjs`;`node --check` 无输出;`contract-version` 输出含 `"contractVersion":4`。

Run: `for v in resolve-speccode-dir resolve-worktree-dir detect-remote; do node bin/speccode.mjs $v --cwd .; done`
Expected: 三行 `{"ok":false,"error":"unknown verb: <verb>"}`,退出码各为 1。

Run: `T=$(mktemp -d /tmp/speccode-led-run.XXXXXX); TMPDIR="$T" node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '; rm -rf "$T"`
Expected: `tests 263`、`pass 238`、`fail 25`。

- [x] **Step 2: 提交**

```bash
git add lib/verbs.mjs lib/mcp.mjs lib/contract.mjs lib/detect.mjs lib/prtool.mjs
git commit -m "refactor(engine): retire resolve-speccode-dir, resolve-worktree-dir and detect-remote with their tools - contract 4; the helpers that lost their last caller go with them" -- lib/verbs.mjs lib/mcp.mjs lib/contract.mjs lib/detect.mjs lib/prtool.mjs
```

---

### Task 3: skills——锚点段换行,prose 替代

**Files:**
- Modify: 21 个带锚点的 skill(`skills/*/SKILL.md`);正文:creating-feature、creating-worktree、finishing-worktree、finishing-feature、reset、status、testing、init、八个文档流命令与两个代码审查命令(requesting-code-review / receiving-code-review 的 hook 载荷同样带 `<W>` 与 `<F>` 而无定义)

- [x] **Step 1: 运行 prose 转换脚本(anchor、prose 两个阶段)**

把下面代码块落成 `/tmp/led-skills.py`,在 worktree 根依次运行 `python3 /tmp/led-skills.py . anchor`、`python3 /tmp/led-skills.py . prose`。

`````python
# -*- coding: utf-8 -*-
"""led-skills.py — the prose edits of lite-engine-docs, applied deterministically.
usage: led-skills.py <worktree-root> <phase>      phases: anchor | prose
Every anchor must match the stated number of times; nothing is written unless all anchors of the phase matched."""
import sys, os, glob
root, phase = sys.argv[1], sys.argv[2]
fails = []; touched = []; out = {}
def rd(rel): return out.get(rel) or open(os.path.join(root, rel), encoding='utf-8').read()
def rep1(rel, old, new, what):
    s = rd(rel); n = s.count(old)
    if n != 1: fails.append(f'{what}: found {n}'); return
    out[rel] = s.replace(old, new)
def repN(rel, old, new, what, count):
    s = rd(rel); n = s.count(old)
    if n != count: fails.append(f'{what}: found {n} (expected {count})'); return
    out[rel] = s.replace(old, new)
def skill(name): return f'skills/{name}/SKILL.md'
def mark(rel): touched.append(rel.split('/')[1])

OLD_ROW = "> - `resolve-worktree-dir` → 取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根)\n"
RUN_HOOK_ROW = "> - `run-hook` → 静默跳过(hook 本为 warn-only,lite 等价)\n"
NEW_ROW = "> - `backup-config` → `cp` 主仓根 `.speccode/config.json` 为同目录 `config.json.bak.<timestamp>`(时间戳同引擎:`date -u +%Y-%m-%dT%H-%M-%S.000Z`,文件名即时间序;只保留最新 5 份;config 不存在则跳过)\n"
WD_RULE = '`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`'
# reset rewrites the config too: the hand-written exception of the write-config row names it (lite has no verb)
WRITE_OLD = "> - `write-config` → 仅 init:手写最小 config(JSON 数行,可 review);其余写类 verb 不可用\n"
WRITE_NEW = "> - `write-config` → 仅 init / reset:手写或手改 config(JSON 数行,可 review);其余写类 verb 不可用\n"

if phase == 'anchor':
    anchored = [p for p in sorted(glob.glob(os.path.join(root, 'skills/*/SKILL.md'))) if OLD_ROW in open(p, encoding='utf-8').read()]
    if len(anchored) != 21: fails.append(f'anchor: expected 21 anchored skills, found {len(anchored)}')
    for p in anchored:
        rel = os.path.relpath(p, root)
        rep1(rel, OLD_ROW, '', f'{rel}: resolve-worktree-dir row')
        rep1(rel, WRITE_OLD, WRITE_NEW, f'{rel}: write-config row')
        rep1(rel, RUN_HOOK_ROW, RUN_HOOK_ROW + NEW_ROW, f'{rel}: backup-config row')
        mark(rel)

if phase == 'prose':
    # <worktree_dir>: read from the config, same rule with or without the engine
    # a blank value is corrupt config, not the default: init refuses to write one, every consumer refuses to use one
    BLANK = '键缺失按缺省;空串或纯空白 MUST 报错退出并提示修正:删掉该键用缺省,或填一个值'
    WD = '`<worktree_dir>` = config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`(' + BLANK + ')'
    WD2 = '`<worktree_dir>` = config 的 `worktree_dir` 字段(缺省 `.speccode/worktrees`;' + BLANK + ')'
    WDR = '`<worktree_dir>`(= config 的 `worktree_dir` 字段,缺省 `.speccode/worktrees`;' + BLANK + ')'
    for name in ['creating-feature', 'creating-worktree']:
        rep1(skill(name), "`speccode resolve-worktree-dir --cwd .` 取 `dir` 字段(下文记作 `<worktree_dir>`);`ok:false` → 报告 error 并退出。`<worktree_dir>` 约定相对**仓库根**",
               WD2 + "。`<worktree_dir>` 约定相对**仓库根**", f'{name}: worktree_dir rule'); mark(skill(name))
    rep1(skill('creating-feature'), "`<worktree_dir>` 是绝对路径时 `-C` 不影响结果。\n",
         "`<worktree_dir>` 是绝对路径时 `-C` 不影响结果。`<worktree_dir>` 位于仓库内且未被 `.gitignore` 忽略 → 建议用户把它加入 `.gitignore`(worktree 目录是运行时数据,不进版本库;「仓库内」只比较路径——相对的 `<worktree_dir>` 先按 `<主仓根>` 解析,路径边界按分隔符判(`<主仓根>` 与 `<主仓根>-evil` 不算内);「已忽略」用 `git -C <主仓根> check-ignore -q '<worktree_dir>/'` 判断,带尾斜杠按目录语义,退出码 0 即已忽略);MUST NOT 代用户修改 `.gitignore`。\n", 'creating-feature: gitignore hint')
    rep1(skill('finishing-worktree'), "取 worktree 根:`speccode resolve-worktree-dir --cwd .` 取 `dir` 字段(`<worktree_dir>`,约定相对**仓库根**;",
         "取 worktree 根:" + WD + "(`<worktree_dir>`,约定相对**仓库根**;", 'finishing-worktree: worktree_dir rule'); mark(skill('finishing-worktree'))
    rep1(skill('status'), "`speccode resolve-worktree-dir --cwd .` 取 `dir` 记作 `<worktree_dir>`;", WD + ";", 'status: worktree_dir rule'); mark(skill('status'))
    rep1(skill('testing'), "`speccode resolve-worktree-dir --cwd .` 取 `dir` 记作 `<worktree_dir>`(约定相对**仓库根**;",
         WD + "(约定相对**仓库根**;", 'testing: worktree_dir rule'); mark(skill('testing'))
    # reset: speccodeDir from the main repo root; worktree_dir from the config; refusal names both finishing commands
    R = skill('reset')
    rep1(R, "1. `resolve-speccode-dir` 得 speccodeDir。\n", "1. `<主仓根>` = `$(dirname \"$(git rev-parse --path-format=absolute --git-common-dir)\")`;`speccodeDir` = `<主仓根>/.speccode`。`speccode read-config --cwd .` 加载 config(lite 按锚点段 `cat`);文件缺失 → `<worktree_dir>` 取缺省,config 相关步骤按未初始化跳过。\n", 'reset: speccodeDir')
    rep1(R, "路径位于 `resolve-worktree-dir` 解析结果之下、且不是 `<worktree_dir>/test/` 的 worktree(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径,`<主仓根>` = `$(dirname \"$(git rev-parse --path-format=absolute --git-common-dir)\")`;比较前两边取 realpath)",
         "路径位于 " + WDR + "之下、且不是 `<worktree_dir>/test/` 的 worktree(`<worktree_dir>` 为相对路径时按 `<主仓根>` 解析成绝对路径;比较前两边取 realpath)", 'reset: in-flight check')
    rep1(R, "请先 /speccode:finishing-worktree 完成并清理」", "请先 /speccode:finishing-worktree 完成并清理子变更,或经 /speccode:finishing-feature 收尾 feature」", 'reset: refusal')
    rep1(R, "仅处理路径位于 `resolve-worktree-dir` 解析目录之下的 worktree", "仅处理路径位于 " + WDR + "之下的 worktree", 'reset: cleanup scope'); mark(R)
    # init: speccodeDir, PR tool detection by git + command -v, gitignore hint, next-step hint
    I = skill('init')
    rep1(I, "运行 `speccode resolve-speccode-dir --cwd .` 获取 `speccodeDir`。\n",
         "`<主仓根>` = `$(dirname \"$(git rev-parse --path-format=absolute --git-common-dir)\")`;`speccodeDir` = `<主仓根>/.speccode`。\n", 'init: speccodeDir')
    rep1(I, "1. **探测 pr_tool**:运行 `speccode detect-remote --cwd .`,得到 `prToolGuess` 与 `installed`。\n",
         "1. **探测 pr_tool**:`git remote get-url origin` 取远端 URL——含 `github.com` → 猜测 `gh`,含 `gitlab` → 猜测 `glab`,其他或没有 origin → 猜测 `none`(记作 `prToolGuess`);`prToolGuess` 为 `none` 时 `installed` 直接记 `false`,否则 `command -v <猜测的 CLI>` 判断它是否已安装(记作 `installed`)。\n", 'init: pr_tool detection')
    rep1(I, "2. **询问 worktree_dir**:worktree 存放的基础目录,默认 `.speccode/worktrees`,请用户确认或自定义(相对项目根的路径)。\n",
         "2. **询问 worktree_dir**:worktree 存放的基础目录,默认 `.speccode/worktrees`,请用户确认或自定义(相对项目根的路径;自定义值 MUST NOT 为空或纯空白)。目录位于仓库内且未被 `.gitignore` 忽略 → 建议用户把它加入 `.gitignore`(worktree 目录是运行时数据,不进版本库;「仓库内」只比较路径——相对的 `<worktree_dir>` 先按 `<主仓根>` 解析,路径边界按分隔符判(`<主仓根>` 与 `<主仓根>-evil` 不算内);「已忽略」用 `git -C <主仓根> check-ignore -q '<worktree_dir>/'` 判断,带尾斜杠按目录语义,退出码 0 即已忽略——纯 git,lite 下同样可用);位于仓库外时不提示;MUST NOT 代用户修改 `.gitignore`。\n", 'init: gitignore hint')
    rep1(I, "下一步指引(`/speccode:exploring` 探索需求,或直接 `/speccode:creating-worktree`)。", "下一步指引(`/speccode:exploring` 探索需求,或 `/speccode:creating-feature` 创建第一个 feature——所有变更都从它开始)。", 'init: next-step hint'); mark(I)
    # the lite refusal names the reason that is true for the command
    GATE = '本命令依赖编排引擎(分支编号 / PR / 清理),lite 模式不可用;已中止,未做任何改动'
    for name in ['creating-feature', 'creating-worktree']:
        rep1(skill(name), GATE, '本命令依赖编排引擎(分支编号),lite 模式不可用;已中止,未做任何改动', f'{name}: lite reason'); mark(skill(name))
    # the reason lists engine capabilities only (branch numbering; the PR for finishing-feature): clean-up is plain git
    rep1(skill('finishing-worktree'), GATE, '本命令依赖编排引擎(分支编号),lite 模式不可用;已中止,未做任何改动', 'finishing-worktree: lite reason'); mark(skill('finishing-worktree'))
    rep1(skill('finishing-feature'), GATE, '本命令依赖编排引擎(分支编号 / PR),lite 模式不可用;已中止,未做任何改动', 'finishing-feature: lite reason'); mark(skill('finishing-feature'))
    # document-flow and code-review commands: <W> is the current branch (the hook payload's worktree_branch)
    BIND = '(须为 `<type>/<slug>` 形态,否则报错退出)'
    BIND_W = '(须为 `<type>/<slug>` 形态,否则报错退出;下文 hook 载荷里的 `<W>` 即 F)'
    for name in ['applying', 'archiving', 'brainstorming', 'executing-plans', 'proposing', 'subagent-driven-development', 'syncing', 'writing-plans']:
        rep1(skill(name), BIND, BIND_W, f'{name}: <W> definition'); mark(skill(name))
    # the two code-review commands name <W> and <F> in their payload but have no BIND sentence: define both at the hook
    for name, lead in [('requesting-code-review', '派发时触发 onCodeReviewRequested 钩子:'), ('receiving-code-review', '全部反馈处理完成(逐项实施、单独测试、无回归)后,触发 onCodeReviewCompleted 钩子:')]:
        rep1(skill(name), lead, lead[:-1] + '(`git rev-parse --abbrev-ref HEAD` 取当前分支为 F;下文 hook 载荷里的 `<W>` 即 F):', f'{name}: <W> definition'); mark(skill(name))
    # <worktree_dir> is not in the anchor any more: status and testing step 0 must not send the reader there
    rep1(skill('status'), '`<default-branch>` 与 `<worktree_dir>` 按锚点段降级。', '`<default-branch>` 按锚点段降级;`<worktree_dir>` 直接读 config(两种模式同一规则,见第 2 步)。', 'status: step 0 reads worktree_dir from the config'); mark(skill('status'))
    rep1(skill('testing'), '`<worktree_dir>` 按锚点段降级(直接取 config 的 `worktree_dir`,缺省 `.speccode/worktrees`,相对仓库根)。', '`<worktree_dir>` 直接取 config 的 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根;两种模式同一规则,不经锚点段,见第 3 步)。', 'testing: step 0 reads worktree_dir from the config'); mark(skill('testing'))
    # lite has a path for the two commands that write: init skips the squash probe, reset hand-edits the config
    rep1(I, '5. **squash 探测**:init 完成 config 写入后运行 `speccode repo-merge-config --cwd .`;', '5. **squash 探测**(lite 模式跳过本步并说明——`repo-merge-config` 属锚点段「编排不可用」行,本命令不因此中止):init 完成 config 写入后运行 `speccode repo-merge-config --cwd .`;', 'init: squash probe skipped in lite')
    rep1(I, '5. 用 `write-config --json-stdin` 写回;随后同全新流程第 5 步跑 `repo-merge-config` squash 探测,打印摘要。', '5. 用 `write-config --json-stdin` 写回(lite 模式:按锚点段手改 `<speccodeDir>/config.json` 的对应字段);随后同全新流程第 5 步跑 `repo-merge-config` squash 探测(lite 模式同样跳过),打印摘要。', 'init: idempotent flow skips the probe in lite')
    rep1(R, '4. 用 `write-config --json-stdin` 写回 config(仅保留用户确认保留的字段)。', '4. 用 `write-config --json-stdin` 写回 config(仅保留用户确认保留的字段);lite 模式按锚点段降级为手改 `<speccodeDir>/config.json`——删去用户选择清理的字段、其余原样保留,写完回读一遍(JSON 数行,可 review)。', 'reset: step 4 hand-edits in lite')
    rep1(I, "并通过 `echo '<json>' | speccode write-config --cwd . --json-stdin` 写入:", "并通过 `echo '<json>' | speccode write-config --cwd . --json-stdin` 写入(lite 模式:`mkdir -p <speccodeDir>` 后手写到 `<speccodeDir>/config.json`):", 'init: lite hand-written path')
    rep1(I, '值变化 → 向用户提问展示(给出选项) `[旧值] → [新值]`,询问"保持 / 改用新值 / 清除"。', '值变化 → 向用户提问展示(给出选项) `[旧值] → [新值]`,询问"保持 / 改用新值 / 清除";旧值为空串或纯空白的 `worktree_dir` MUST NOT 选「保持」(那是 config 损坏,见全新流程第 2 步),提示改用新值或清除该键。', 'init: a blank old worktree_dir is never kept')
    rep1(I, '- 写 config 一律通过 `write-config --json-stdin` verb(内部原子写),不由 AI 手写文件。', '- 写 config 在引擎模式下一律通过 `write-config --json-stdin` verb(内部原子写),不由 AI 手写文件;lite 模式按锚点段降级为例外——手写最小 config(JSON 数行,可 review)。', 'init: constraint names the lite exception')

if fails:
    print('NOT WRITTEN — anchor failures:'); [print('  !!', f) for f in fails]; sys.exit(1)
for rel, s in out.items(): open(os.path.join(root, rel), 'w', encoding='utf-8').write(s)
print('phase', phase, 'ok; touched:', ', '.join(dict.fromkeys(touched)) or '(none)')
`````


Run: `python3 /tmp/led-skills.py . anchor && python3 /tmp/led-skills.py . prose`
Expected: 两行 `phase … ok`(anchor 触及 21 个 skill;prose 触及 creating-feature、creating-worktree、finishing-worktree、finishing-feature、status、testing、reset、init、八个文档流命令与 requesting-code-review、receiving-code-review),无 `NOT WRITTEN`。

Run: `grep -rl -E "resolve-worktree-dir|resolve-speccode-dir|detect-remote" skills lib bin hooks references .claude-plugin .codex-plugin .kimi-plugin .zcode-plugin .opencode .pi | wc -l`
Expected: `0`。

Run: `T=$(mktemp -d /tmp/speccode-led-run.XXXXXX); TMPDIR="$T" node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '; rm -rf "$T"`
Expected: `tests 263`、`pass 254`、`fail 9`(只剩门面文档的 9 个守卫:README / DESIGN 尚未重写;其中 CONTRIBUTING 与 support 的退役词汇也在等 Task 7)。

- [x] **Step 2: 提交**

```bash
git add skills
git commit -m "refactor(skills): lite anchor swaps a row (backup-config gets its fallback); every command reads worktree_dir from the config itself, init detects the PR tool with git and command -v, each orchestration command refuses lite for its own reason, document-flow commands define <W>" -- skills
```

---

### Task 4: README EN / CN(整文件替换,成对提交)

**Files:**
- Replace: `README.md`、`README_CN.md`

- [x] **Step 1: 落成两份 README**

把下面两个代码块分别落成 `README.md` 与 `README_CN.md`(整文件覆盖;代码块首尾的五个反引号行不是文件内容)。两版 MUST 在同一提交里成对落地。

`````markdown
# speccode

**An end-to-end SDD (Spec-Driven Development) and automated development system for coding-agent CLIs — a pure-prose plugin core with a mountable engine.** The document flow runs the moment the plugin is installed (no engine on PATH needed); parallel-requirement orchestration mounts on demand via PATH or MCP. speccode turns multi-requirement parallel development, in-repo spec hosting, and a standardized PR flow into a default path — the full `/speccode:*` command set. Claude Code is the primary, dogfooded host, with adapters for Codex, Kimi Code, ZCode, OpenCode, and Pi (per-host status in [references/host-mapping/README.md](./references/host-mapping/README.md)). This repo dogfoods all of it.

[English](README.md) | [简体中文](README_CN.md)

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![platform: macOS/Linux](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey)]() [![version](https://img.shields.io/badge/dynamic/json?url=https://raw.githubusercontent.com/vip-pan/speccode/main/.claude-plugin/plugin.json&query=$.version&label=version&color=blue)](https://github.com/vip-pan/speccode/releases) [![tests](https://github.com/vip-pan/speccode/actions/workflows/test.yml/badge.svg)](https://github.com/vip-pan/speccode/actions/workflows/test.yml) [![GitHub stars](https://img.shields.io/github/stars/vip-pan/speccode)]()

## Install

**1. Install the plugin** (the only step that is always required; the commands below are Claude Code's — other hosts start from [the host-mapping overview](./references/host-mapping/README.md)):

```bash
/plugin marketplace add vip-pan/speccode
/plugin install speccode@speccode
```

Requires [Node.js ≥ 24](#prerequisites) and `git`. Commands appear under the `/speccode:` prefix.

**2. Just start — most of speccode works now.** The whole document flow, plus `status`, `testing`, `init`, and `reset`, runs with no engine installed: the commands read the config with plain `cat`/`git`, write the minimal config by hand, and skip hooks. Only the four orchestration commands stop and ask for the engine, because branch numbering and the PR steps need it. Every change enters through `creating-feature`, one of the four — so in practice add the engine (step 3) before your first requirement; without it you can `init`, explore, check `status`, and `reset`, but the document flow needs a speccode-managed sub-change branch, and only the engine-backed commands create one.

| Capability | Full engine | Lite (no engine on PATH) |
|---|---|---|
| Exploring, the whole document flow, and every methodology command (exploring, proposing, brainstorming, planning, applying, SDD execution, review, syncing, archiving) | runs | runs — branch binding is plain `git`, hooks are skipped |
| `status`, `testing`, `init`, `reset` | runs | runs — config read with `cat` / written by hand, backups via `cp`, PR tool detected from the remote URL and `command -v` |
| `creating-feature`, `creating-worktree`, `finishing-worktree`, `finishing-feature` | runs | **aborts with install guidance** — branch numbering needs the engine (and, for `finishing-feature`, the PR steps too) |
| MCP front (verbs as tools) | available | not via PATH — the MCP channel is registered per host, and registering it alone does not take the skills out of lite |

Per-command detail: [design doc §11](./docs/DESIGN.md#full-engine-vs-lite-mode).

**3. Add the engine when you want orchestration** (numbered feature worktrees, sub-change branches, PR automation) — two coexisting channels: the **PATH channel** (`npm i -g speccode`, serving the bare `speccode` calls skills make — the npm package is pending its first publish; until then `bash scripts/install-shim.sh` from a checkout is the working route) and the **MCP channel** (per-host registration of `npx -y -p speccode speccode-mcp`, exposing the verbs as tools for the host's native agent; see [references/host-mapping/README.md](./references/host-mapping/README.md) for each host's install entry, tool mapping, MCP registration, and verification status). Maintainers: npm publishing is tag-triggered CI and requires the repo secret `NPM_TOKEN` (one-time setup).

## Prerequisites

- **Node.js ≥ 24** — the engine runs on Node (pure ESM, zero third-party deps)
- `git`
- `gh` CLI (GitHub) or `glab` CLI (GitLab) — optional; when absent, `init` offers to set `pr_tool` to `none` and commands print the equivalent command for you to run manually
- **Windows is not supported** — macOS / Linux only

## Quickstart (5-Minute Minimal Loop)

1. [Install](#install) the plugin.
2. Run `/speccode:init` in your project to initialize configuration. (No engine install needed for the document flow — orchestration commands guide you when they need one.)
3. Run `/speccode:creating-feature` to create the requirement: a numbered feature branch in its own worktree, holding a tracked checklist. (First orchestration command — needs the engine.)
4. Run `/speccode:creating-worktree` inside that worktree to cut the first sub-change branch and get baseline tests green.
5. Run `/speccode:status` to see the whole picture.

For the full path from requirement to PR, see [The Basic Workflow](#the-basic-workflow).

## What Lands in Your Repo

- `speccode/` — spec documents and checklists: the checklists at `features/<slug>/feature.md`, plus `changes/`, `spec/`, and `archive/`. **Git-tracked**: they live on every branch and ride the PR chain up to trunk. Progress lives here too — in checklist rows and `Speccode-Sub` commit trailers — not in any side-car state.
- `.speccode/` — runtime data: config, its backups, SDD and brainstorm artifacts — and, under the default `worktree_dir` (`.speccode/worktrees`), the feature and sub-change worktrees themselves. **Untracked by design** — never committed, and speccode never adds it to your `.gitignore` (when the worktree directory sits inside the repository and is not ignored, `init` and `creating-feature` suggest adding that directory yourself). That's why the `git clean` warning below matters.

## Why speccode

- ✅ **Parallel multi-requirement development** — a two-layer topology: every requirement gets a feature worktree that holds only its checklist; implementation happens on sub-change branches cut from it (`worktree/<id>-<title>`, several in parallel). No registry: worktree ownership is decided by path, so requirements never interfere with each other.
- ✅ **In-repo document hosting** — spec documents and feature checklists (under `speccode/features/`, `changes/`, `spec/`, `archive/`) are tracked on every branch and committed on save, riding the PR chain up to trunk. The checklist is the bookkeeping: change records, confirmation gates, and landing trailers are all plain git.
- ✅ **Standardized workflow** — the full `/speccode:*` command set + lifecycle hooks (16 fixed events) turn team conventions into executable primitives.
- ✅ **Works without the engine** — the SDD document flow plus `status`, `testing`, `init`, and `reset` run end-to-end with `speccode` off PATH; requirement consults prefer the session's visible code intelligence tools with a plain-reading fallback; only the four orchestration commands abort, with install guidance.
- ✅ **MCP front** — a stdio MCP server mirrors the CLI verbs 1:1 as tools and self-reports its contract version — same engine, two interchangeable fronts.
- ✅ **Self-hosting automated development** — this repo develops itself with speccode (dogfood): every change walks the full SDD chain, the spec master and archive live in-repo, and a dev-workflow skill automates the repo's own process. A working reference for an automated development system, not just a plugin to install.

## The Basic Workflow

1. **exploring** — clarify the requirement; the exit confirms its shape (single / several independent / large) and every shape leads to the next step.
2. **creating-feature** — the entry for every change: a numbered feature branch in its own worktree with a tracked checklist (sub-change rows prefilled).
3. **creating-worktree** — cut a sub-change branch from the feature branch into its own worktree; baseline tests green.
4. **proposing** — land proposal / design / specs / tasks documents; commits on save; the exit assigns a tier.
5. **applying** (tiny changes) or **writing-plans + subagent-driven-development / executing-plans** — implement.
6. **requesting-code-review** — dispatch a review subagent; process feedback technically.
7. **syncing → archiving** — merge the delta into the spec master, archive the change.
8. **finishing-worktree** — confirmation gate, test gate, then a local squash onto the feature branch with a `Speccode-Sub` trailer; the checklist row flips to `done`. (**testing** is an optional step before it: real-merge the sub-changes into a disposable test branch and run your tests there.)
9. **finishing-feature** — once every row is `done` or `cancelled` (and no change record is pending), archive the checklist and open the single PR → trunk.

## See It in Action

![speccode demo: init, creating-feature, creating-worktree, the document flow, status, finishing-worktree, finishing-feature — one session from init to PR](./docs/assets/demo.gif)

*Condensed replay — a real session includes Claude thinking between commands.*

```console
$ /speccode:init                      # write the minimal config marker
✓ config ready: pr_tool=gh, worktree_dir=.speccode/worktrees
$ /speccode:creating-feature          # numbered feature worktree + checklist
✓ feature/7c3e9b1a-checkout-api in its own worktree, checklist committed
$ /speccode:creating-worktree         # sub-change branch cut from the feature
✓ worktree/7c3e9b1a-checkout-api in its own worktree, baseline tests green
$ /speccode:proposing                 # the document flow (proposing, applying, review) is condensed into two lines here
✓ proposal/design/specs/tasks committed on save
$ /speccode:applying                  ✓ implemented, ticked, reviewed
$ /speccode:status                    # read-only, location-aware
  feature/7c3e9b1a-checkout-api   1 sub-change · in_progress · no pending confirmations
$ /speccode:finishing-worktree        # local squash onto the feature branch
✓ squashed with Speccode-Sub trailer, checklist row -> done
$ /speccode:finishing-feature         # the single PR to trunk
✓ checklist archived, PR opened -> main
```

## Commands at a Glance

| Group | Commands |
|---|---|
| Lifecycle | `init` `exploring` `creating-feature` `creating-worktree` `testing` `finishing-worktree` `finishing-feature` `status` `reset` |
| Document flow | `proposing` `brainstorming` `writing-plans` `applying` `syncing` `archiving` |
| Methodology | `subagent-driven-development` `executing-plans` `dispatching-parallel-agents` `test-driven-development` `systematic-debugging` `requesting-code-review` `receiving-code-review` `verification-before-completion` |

See [design doc §2 command table](./docs/DESIGN.md#2-command-quick-reference) for each command's purpose and prerequisites.

The flow is tiered by requirement size: tiny changes can take Tier 1 (after proposing, `/speccode:applying` implements tasks.md item-by-item by hand), small-to-medium ones go `writing-plans` + SDD/`executing-plans`, and complex ones brainstorm first.

## Two-Layer Branch Topology

```
every requirement (single sub-change or large — same shape):
origin/<trunk> ── feature/<id>-checkout ──┬── worktree/<id>-cart      (sub-change worktrees; parallel or serial)
   ▲        checklist only, in its        └── worktree/<id>-payment
   │        own worktree                       │  document flow + implementation happen on this layer
   │                                           └── /speccode:finishing-worktree: local squash + Speccode-Sub trailer → checklist row done
   │                                           (optional before it: /speccode:testing real-merges into a disposable test branch)
   └── /speccode:finishing-feature: gates → archive the checklist → single PR → trunk
     speccode/ spec documents and checklists are tracked on every branch and ride the PR up to trunk
```

See [design doc §3](./docs/DESIGN.md#3-two-layer-branch-topology) for the full topology and key points.

## How We Compare

| Capability | speccode | [superpowers](https://github.com/obra/superpowers) | [spec-kit](https://github.com/github/spec-kit) | [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD) | ad-hoc |
|---|---|---|---|---|---|
| Two-layer branch topology (feature worktrees + sub-change branches, parallel) | ✅ | — | — | — | — |
| In-repo spec document hosting (tracked on all branches) | ✅ | partial | partial | partial | — |
| Multi-host install (6 coding agents) | ✅ (Claude Code dogfooded; per-host status in host-mapping) | ✅ | ✅ (cross-agent CLI) | ✅ (installer + plugin marketplaces) | — |
| Works without its engine (lite document flow, status, testing) | ✅ | — | — | — | — |
| Engine as MCP server (1:1 tools + contract version) | ✅ | — | — | — | — |
| SDD methodology (explore / document / plan / execute / review) | ✅ (self-contained port) | ✅ (source) | ✅ (own toolkit) | ✅ (own system) | — |
| Lifecycle hooks (16 fixed events) | ✅ | — | partial (extension hooks) | — | — |
| Standardized PR/MR flow | ✅ | partial | — | — | — |

Where ad-hoc conventions leave "where do docs go / which branch to cut / who opens the PR" to human memory, speccode turns all three into a default path.

## Philosophy

Test-driven · systematic over improvisation · reduce complexity · evidence over assertions · don't be overconfident (ask first when unsure)

## Documentation Map

| Document | Contents |
|---|---|
| [Design Doc](./docs/DESIGN.md) | Full command reference, two-layer topology, checklist bookkeeping, full-engine vs lite mode, risks, installation & updates (plugin design document) |
| [CHANGELOG](./CHANGELOG.md) | Release history (Keep a Changelog, all in Chinese) |
| [Host mapping](./references/host-mapping/README.md) | Per-host install entries, tool mapping and verification status for the six supported coding agents |
| [AGENTS.md](./AGENTS.md) | Development documentation (source of truth; `CLAUDE.md` is a thin Claude Code shell): three-layer architecture, testing conventions, speccode workflow |
| `support/` | Dev-workflow skill (true source) and helper scripts — `speccode-workflow` installed to `.claude/skills/` via `support/install-skills.sh` for Claude Code lazy-loading |
| `speccode/spec/` · `speccode/archive/` | SDD spec master and archive of every change — the system's own living documentation |

## ⚠ Before You Run `git clean`

`.speccode/` is untracked by design and **not** added to `.gitignore` — `git clean -fdx` will delete your speccode config, its backups, and the SDD / brainstorm artifacts; even `-fd` without `-x` still deletes the config, its backups, and `brainstorm/` — only the self-ignored `sdd/` is spared. Nothing about a requirement's progress is lost: checklists and landing trailers are tracked in `speccode/`. Prefer a dry-run first (`git clean -n`) or exclude the path explicitly. See [design doc §14](./docs/DESIGN.md#14--important-warning) for the full details.

## Contributing

This repo is dogfooded by speccode itself — see [CONTRIBUTING.md](./CONTRIBUTING.md) for the full workflow. Spec changes go through the `speccode/changes/` workflow, so contributing means walking the same workflow (exploring → creating-feature → creating-worktree → proposing → implementation → review → syncing → archiving → finishing-worktree → finishing-feature). PRs to speccode, written with speccode, are welcome.

After cloning, run `bash support/install-skills.sh` to install this repo's development-workflow skill into `.claude/skills/` (keeps the `speccode-workflow` skill — the two-layer native chain, dogfood conventions, and release discipline — available to Claude Code sessions in this repo).

## License

MIT, see [LICENSE](./LICENSE).
`````


`````markdown
# speccode

**面向 coding-agent CLI 的整套 SDD(规格驱动开发)与自动化开发体系——纯 prose 插件核 + 可挂载引擎。** 装上插件文档流即可运行(无需引擎在 PATH);并行编排按需经 PATH 或 MCP 挂载。speccode 把多需求并行开发、spec 文档仓内托管、PR 流程标准化固化为默认路径——全套 `/speccode:*` 命令。Claude Code 为经过持续 dogfood 的主宿主,并为 Codex、Kimi Code、ZCode、OpenCode、Pi 提供适配(各宿主状态见 [references/host-mapping/README.md](./references/host-mapping/README.md))。本仓库 dogfood 全部成果。

[English](README.md) | [简体中文](README_CN.md)

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![platform: macOS/Linux](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey)]() [![version](https://img.shields.io/badge/dynamic/json?url=https://raw.githubusercontent.com/vip-pan/speccode/main/.claude-plugin/plugin.json&query=$.version&label=version&color=blue)](https://github.com/vip-pan/speccode/releases) [![tests](https://github.com/vip-pan/speccode/actions/workflows/test.yml/badge.svg)](https://github.com/vip-pan/speccode/actions/workflows/test.yml) [![GitHub stars](https://img.shields.io/github/stars/vip-pan/speccode)]()

## 安装

**1. 安装插件**(唯一必做的一步;下面是 Claude Code 的命令,其他宿主从[宿主映射总览](./references/host-mapping/README.md)开始):

```bash
/plugin marketplace add vip-pan/speccode
/plugin install speccode@speccode
```

依赖 [Node.js ≥ 24](#前置依赖) 与 `git`。安装后命令以 `/speccode:` 前缀出现。

**2. 直接开始——speccode 的大部分现在就能跑。** 整条文档流,加上 `status`、`testing`、`init`、`reset`,在未安装引擎时全部可用:命令用普通 `cat`/`git` 读配置、手工写最小 config、跳过 hooks。只有四个编排命令会停下并提示安装引擎——分支编号与 PR 步骤离不开它。每个变更都从 `creating-feature`(四个中止命令之一)进入——所以实际上请在开工第一个需求前先加上引擎(第 3 步);没有引擎时可以 `init`、exploring、看 `status`、`reset`,但文档流需要一条 speccode 托管的子变更分支,而只有引擎在场的命令建得出它。

| 能力 | 完整引擎 | lite(PATH 上没有引擎) |
|---|---|---|
| exploring、整条文档流与全部方法论命令(exploring、proposing、brainstorming、计划、applying、SDD 执行、评审、syncing、archiving) | 运行 | 运行——分支绑定是普通 `git`,hooks 跳过 |
| `status`、`testing`、`init`、`reset` | 运行 | 运行——config 用 `cat` 读 / 手写,备份用 `cp`,PR 工具由 remote URL 与 `command -v` 判定 |
| `creating-feature`、`creating-worktree`、`finishing-worktree`、`finishing-feature` | 运行 | **中止并提示安装**——分支编号需要引擎(`finishing-feature` 另需 PR 步骤) |
| MCP 前端(verb 以 tool 形态提供) | 可用 | 不经 PATH——MCP 通道按宿主单独注册,只注册它并不会让 skills 脱离 lite |

逐命令细节见[设计文档 §11](./docs/DESIGN_CN.md#完整引擎与-lite-模式)。

**3. 需要编排时再加引擎**(编号 feature worktree、子变更分支、PR 自动化)——双通道可并存:**PATH 通道**(`npm i -g speccode`,供 skills 裸调 `speccode`——npm 包待首次发布;发布前以检出内 `bash scripts/install-shim.sh` 为可用通路)与 **MCP 通道**(按各宿主注册 `npx -y -p speccode speccode-mcp`,把 verb 以 tool 形态提供给宿主原生 agent;各宿主的安装入口、工具映射、MCP 注册与验证状态见 [references/host-mapping/README.md](./references/host-mapping/README.md))。维护者:npm 发布由 tag 触发 CI,需一次性配置仓库 secret `NPM_TOKEN`。

## 前置依赖

- **Node.js ≥ 24** —— 引擎运行于 Node(纯 ESM、零第三方依赖)
- `git`
- `gh` CLI(GitHub)或 `glab` CLI(GitLab)—— 可选;未安装时 `init` 会询问是否把 `pr_tool` 设为 `none`,命令会打印等价命令供你手动执行
- **Windows 不支持** —— 仅 macOS / Linux

## Quickstart (5 分钟最小闭环)

1. 先[安装](#安装)插件。
2. 在你的项目里运行 `/speccode:init` 初始化配置。(文档流无需安装引擎——编排命令需要时会引导你。)
3. 运行 `/speccode:creating-feature` 创建需求:一条编号 feature 分支,检出在自己的 worktree 里,带一份 tracked 的清单。(第一个编排命令——需要引擎。)
4. 在该 worktree 里运行 `/speccode:creating-worktree` 切出第一个子变更分支,基线测试转绿。
5. 运行 `/speccode:status` 查看全貌。

从需求到 PR 的完整路径见[基础工作流](#基础工作流)。

## 你的项目里会多出什么

- `speccode/` —— spec 文档与清单:清单在 `features/<slug>/feature.md`,另有 `changes/`、`spec/`、`archive/`。**git tracked**:存在于所有分支,随 PR 链路上 trunk。进度也在这里——在清单行与 `Speccode-Sub` 提交 trailer 里,不在任何旁路状态文件里。
- `.speccode/` —— 运行时数据:配置及其备份、SDD 与 brainstorm 工件——默认的 `worktree_dir`(`.speccode/worktrees`)下还放着 feature 与子变更 worktree 本身。**按设计不跟踪**——永不提交,speccode 也不会替你写进 `.gitignore`(worktree 目录位于仓库内且未被忽略时,`init` 与 `creating-feature` 会建议你自己把该目录加进去)。这正是下方 `git clean` 警告存在的原因。

## 为什么用 speccode

- ✅ **多需求并行** —— 双层拓扑:每个需求一个 feature worktree,只放清单;实现在从它切出的子变更分支上(`worktree/<id>-<标题>`,可多个并行)。没有注册表:worktree 归属按路径判定,需求之间互不干扰。
- ✅ **文档仓内托管** —— spec 文档与 feature 清单(分布在 `speccode/features/`、`changes/`、`spec/`、`archive/`)所有分支 tracked、落盘即提交,随 PR 链路上 trunk。清单就是簿记:变更记录、确认门禁、落地 trailer 全是普通 git。
- ✅ **流程标准化** —— 全套 `/speccode:*` 命令 + 生命周期 hooks(16 个固定事件),团队约定变成可执行原语。
- ✅ **无引擎也能跑** —— `speccode` 不在 PATH 时,SDD 文档流加上 `status`、`testing`、`init`、`reset` 完整可用;需求咨询优先会话可见的代码智能工具、缺失则回退普通读码;只有四个编排命令中止并提示安装引擎。
- ✅ **MCP 前端** —— stdio MCP server 把 CLI verb 1:1 镜像为 tool 并自报契约版本——同一引擎,两个可互换前端。
- ✅ **自托管自动化开发** —— 本仓库用 speccode 开发自身(dogfood):每次变更走完整 SDD 链路,规格主档与归档仓内托管,一个开发工作流 skill 自动化仓库自身流程。一个可运行的自动化开发体系样板,而不只是一个待安装的插件。

## 基础工作流

1. **exploring** —— 把需求聊清楚,出口确认形态(单需求 / 多个独立 / 大需求),三种形态都通向下一步。
2. **creating-feature** —— 所有变更的入口:一条编号 feature 分支,检出在自己的 worktree 里,带一份 tracked 的清单(预填子变更行)。
3. **creating-worktree** —— 从 feature 分支切出子变更分支到独立 worktree,基线测试全绿。
4. **proposing** —— 落地 proposal / design / specs / tasks 四类文档,落盘即提交,出口定层。
5. **applying**(极小需求)或 **writing-plans + subagent-driven-development / executing-plans** —— 实现。
6. **requesting-code-review** —— 派发审查子代理,技术化处理反馈。
7. **syncing → archiving** —— delta 并入规格主档,归档本次变更。
8. **finishing-worktree** —— 确认门禁、测试门禁,然后本地 squash 到 feature 分支并带 `Speccode-Sub` trailer,清单行翻为 `done`。(它之前可选 **testing**:把子变更真实合并进一次性测试分支,在那里跑测试。)
9. **finishing-feature** —— 所有行都 `done` / `cancelled` 且无待确认记录后,归档清单,开唯一的 PR → trunk。

## 看它干活

![speccode 演示:init、creating-feature、creating-worktree、文档流、status、finishing-worktree、finishing-feature——一次会话从 init 到 PR](./docs/assets/demo.gif)

*压缩重放——真实会话中每条命令之间含模型思考。*

```console
$ /speccode:init                      # 写入最小 config 标记
✓ config 就绪: pr_tool=gh, worktree_dir=.speccode/worktrees
$ /speccode:creating-feature          # 编号 feature worktree + 清单
✓ feature/7c3e9b1a-checkout-api 已建在自己的 worktree,清单已提交
$ /speccode:creating-worktree         # 从 feature 切出子变更分支
✓ worktree/7c3e9b1a-checkout-api 已切出到独立 worktree,基线测试全通过
$ /speccode:proposing                 # 文档流(proposing、applying、评审)在此压缩为两行
✓ proposal/design/specs/tasks 落盘即提交
$ /speccode:applying                  ✓ 已实现、已勾选、已评审
$ /speccode:status                    # 只读、按位置自适应
  feature/7c3e9b1a-checkout-api   1 个子变更 · in_progress · 无待确认条目
$ /speccode:finishing-worktree        # 本地 squash 到 feature 分支
✓ 已带 Speccode-Sub trailer squash 落地,清单行 -> done
$ /speccode:finishing-feature         # 唯一的 PR 到 trunk
✓ 清单已归档,PR 已开 -> main
```

## 命令速览

| 组 | 命令 |
|---|---|
| 生命周期 | `init` `exploring` `creating-feature` `creating-worktree` `testing` `finishing-worktree` `finishing-feature` `status` `reset` |
| 文档流 | `proposing` `brainstorming` `writing-plans` `applying` `syncing` `archiving` |
| 方法论 | `subagent-driven-development` `executing-plans` `dispatching-parallel-agents` `test-driven-development` `systematic-debugging` `requesting-code-review` `receiving-code-review` `verification-before-completion` |

各命令作用与前置条件见 [设计文档 §2 命令表](./docs/DESIGN_CN.md#2-命令快速参考表)。

流程按需求体量分三层:极小需求可走 Tier 1(proposing 后由 `/speccode:applying` 按 tasks.md 逐条手动实现),中小型走 `writing-plans` + SDD/`executing-plans`,复杂需求先 brainstorming。

## 双层分支拓扑

```
每个需求(单子变更或大需求——同一形态):
origin/<trunk> ── feature/<id>-checkout ──┬── worktree/<id>-cart      (子变更 worktree;可并行或串行)
   ▲        只放清单,在自己的             └── worktree/<id>-payment
   │        worktree 里                          │  文档流 + 实现都在这一层
   │                                             └── /speccode:finishing-worktree:本地 squash + Speccode-Sub trailer → 清单行 done
   │                                             (它之前可选:/speccode:testing 真实合并进一次性测试分支)
   └── /speccode:finishing-feature:门禁 → 归档清单 → 单 PR → trunk
     speccode/ spec 文档与清单在所有分支 tracked,随 PR 上 trunk
```

完整拓扑与要点见[设计文档 §3](./docs/DESIGN_CN.md#3-双层分支拓扑图)。

## 和谁比

| 能力 | speccode | [superpowers](https://github.com/obra/superpowers) | [spec-kit](https://github.com/github/spec-kit) | [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD) | 手工约定 |
|---|---|---|---|---|---|
| 双层分支拓扑(feature worktree + 子变更分支,并行) | ✅ | — | — | — | — |
| spec 文档仓内托管(全分支 tracked) | ✅ | 部分 | 部分 | 部分 | — |
| 多宿主安装(6 个 coding agent) | ✅(Claude Code 持续 dogfood;各宿主状态见 host-mapping) | ✅ | ✅(跨 agent CLI) | ✅(安装器 + 插件市场) | — |
| 无引擎可用(lite 文档流、status、testing) | ✅ | — | — | — | — |
| 引擎即 MCP server(1:1 tools + 契约版本) | ✅ | — | — | — | — |
| SDD 方法论(探索/文档/计划/执行/评审) | ✅(自包含移植) | ✅(来源) | ✅(自有工具包) | ✅(自有体系) | — |
| 生命周期 hooks(16 个固定事件) | ✅ | — | 部分(扩展 hook) | — | — |
| PR/MR 流程标准化 | ✅ | 部分 | — | — | — |

手工约定把「文档放哪 / 从哪个分支切 / PR 谁开」留给人脑,speccode 把三者固化为默认路径。

## 理念

测试驱动 · 系统化优于临时发挥 · 降低复杂度 · 证据优于断言 · 不要过度自信(不确定先询问)

## 文档地图

| 文档 | 内容 |
|---|---|
| [设计文档](./docs/DESIGN_CN.md) | 全套命令详表、双层拓扑、清单簿记、完整引擎与 lite 模式、风险、安装与更新(插件设计文档) |
| [CHANGELOG](./CHANGELOG.md) | 版本发布记录(Keep a Changelog,全中文) |
| [宿主映射](./references/host-mapping/README.md) | 六个受支持 coding agent 的安装入口、工具映射与验证状态 |
| [AGENTS.md](./AGENTS.md) | 开发文档真源(`CLAUDE.md` 为 Claude Code 薄壳):三层架构、测试约定、speccode 工作流 |
| `support/` | 开发工作流 skill(真源)与辅助脚本——`speccode-workflow` 经 `support/install-skills.sh` 安装到 `.claude/skills/`,供 Claude Code 懒加载 |
| `speccode/spec/` · `speccode/archive/` | SDD 规格主档与变更归档——体系自身的活文档 |

## ⚠ 执行 `git clean` 前必读

`.speccode/` 目录按设计不被 git 跟踪、**不会**被加入 `.gitignore` —— `git clean -fdx` 会删除你的 speccode 配置、其备份以及 SDD / brainstorm 工件;即便不带 `-x` 的 `-fd`,也仍会删掉配置、其备份与 `brainstorm/`——只有自忽略的 `sdd/` 幸免。需求的进度不会丢:清单与落地 trailer 都 tracked 在 `speccode/` 里。建议先 dry-run(`git clean -n`)或显式排除该路径。详见[设计文档 §14](./docs/DESIGN_CN.md#14--重要警告)。

## 贡献

本仓库由 speccode 自托管开发——完整流程见 [CONTRIBUTING.md](./CONTRIBUTING.md)。spec 变更走 `speccode/changes/` 工作流,贡献即走同一条 workflow(exploring → creating-feature → creating-worktree → proposing → 实现 → 评审 → syncing → archiving → finishing-worktree → finishing-feature)。欢迎用 speccode 给 speccode 提 PR。

clone 后运行 `bash support/install-skills.sh`,把本仓库的开发工作流 skill 安装到 `.claude/skills/`(让 `speccode-workflow` skill——双层原生链路、dogfood 约定、发布纪律——对本仓库的 Claude Code 会话可用)。

## License

MIT,见 [LICENSE](./LICENSE)。
`````


Run: `wc -l README.md README_CN.md | head -2; grep -c '^## ' README.md README_CN.md`
Expected: 两版行数相同(各 169 行);两版 `## ` 各 15 个。

Run: `T=$(mktemp -d /tmp/speccode-led-run.XXXXXX); TMPDIR="$T" node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '; rm -rf "$T"`
Expected: `tests 263`、`pass 254`、`fail 9`(README 单独落地不会让门面守卫转绿——守卫要求四份文档一起对齐;与 Task 3 之后相同的 9 个)。

- [x] **Step 2: 提交**

```bash
git add README.md README_CN.md
git commit -m "docs: README EN/CN describe the state-less engine - creating-feature as the entry, two-layer topology with numbered names, checklist as the bookkeeping, an honest lite table in Install, 23 commands" -- README.md README_CN.md
```

---

### Task 5: DESIGN EN / CN(整文件替换,成对提交)

**Files:**
- Replace: `docs/DESIGN.md`、`docs/DESIGN_CN.md`

- [x] **Step 1: 落成两份 DESIGN**

把下面两个代码块分别落成 `docs/DESIGN.md` 与 `docs/DESIGN_CN.md`(整文件覆盖)。两版 MUST 在同一提交里成对落地。

`````markdown
# speccode

[English](DESIGN.md) | [简体中文](DESIGN_CN.md)

> User-facing docs (installation / Quickstart / comparison & positioning) live in the root [README.md](../README.md); this document is the plugin design document.

## 1. What is speccode

speccode is a workflow orchestration plugin for coding-agent CLIs — Claude Code as the primary, dogfooded host, with adapters for Codex, Kimi Code, ZCode, OpenCode, and Pi (per-host install status in Section 11's multi-host table) — that turns the practices previously held together by manual convention — parallel development of multiple requirements, spec document hosting, and a standardized PR/MR flow — into executable primitives exposed as `/speccode:*` slash commands.

**Who it's for**: small teams or solo developers running **multiple requirements in parallel inside the same repo** — when you need to run several requirements at once, split a large requirement into sub-changes that land as one release, and don't want to keep second-guessing "where do the docs go", "which branch do I branch from", "who opens the PR" — speccode offers an end-to-end default path.

speccode ships the complete SDD methodology (explore → document → plan → subagent execution → review → finish) plus lifecycle hooks. The branch topology is **two-layered** and the same for every requirement: a feature branch in its own worktree holding only a tracked checklist, and sub-change branches cut from it for the implementation (Section 3). There is **no side-car state, and session memory is retired**: a requirement's identity, landing target and progress are derived read-only from branch names, the checklists, `Speccode-Sub` commit trailers, and `git worktree list` (Section 8). The engine is deliberately small — PR tooling, hooks, atomic config writes and the MCP front end; everything else is plain git plus documents. The methodology is ported from superpowers (v6.2.0) and self-contained inside the plugin, so target projects have **zero external dependencies**.

## Dependencies & Prerequisites (applies to the whole document)

- `git` (the core: worktree / merge / rebase and every other operation is built on git)
- `gh` CLI (GitHub remote) or `glab` CLI (GitLab remote) — optional; used to create/query PRs/MRs; when not installed, `pr_tool` degrades to `none` (init tells you so), and commands print the equivalent command for you to run manually instead of failing
- Node.js **≥ 24** (the engine runs on Node; pure ESM, zero third-party dependencies)

## Table of Contents

1. [What is speccode](#1-what-is-speccode)
2. [Command Quick Reference](#2-command-quick-reference)
3. [Two-Layer Branch Topology](#3-two-layer-branch-topology)
4. [Development Workflow](#4-development-workflow)
5. [Documentation Layout](#5-documentation-layout)
6. [The `.speccode/` Directory Structure](#6-the-speccode-directory-structure)
7. [Hooks](#7-hooks)
8. [Checklist as the Bookkeeping](#8-checklist-as-the-bookkeeping)
9. [Code Intelligence Tools](#9-code-intelligence-tools)
10. [Risks & Mitigations (R1–R15)](#10-risks--mitigations-r1r15)
11. [Installation & Updates](#11-installation--updates)
12. [Philosophy](#12-philosophy)
13. [Open Issues](#13-open-issues)
14. [⚠ Important Warning](#14--important-warning)

## 2. Command Quick Reference

Lifecycle:

| Command | Purpose | Prerequisite (branch to run on) |
|---|---|---|
| `/speccode:init` | Initialize/update: detect the PR tool from the remote URL and confirm it with the user; ask for the worktree directory and optional hooks; write the minimal `.speccode/config.json` (config v3); back up an existing config first; probe the repository's squash-merge setting | Any branch (first run usually on trunk) |
| `/speccode:exploring` | Explore a requirement (produces no documents; conclusions live in the session context and become checklist material; code intelligence tools preferred; ends with the three-way requirement-shape confirmation, all of which lead to creating-feature) | trunk (warning only elsewhere) |
| `/speccode:creating-feature` | The entry for every change: a numbered feature branch (`feature|bugfix|refactor|chore/<8-hex id>-<title>`) in its own worktree, holding the tracked checklist with prefilled `planned` sub-change rows; never pushes | Any checkout (changes no existing HEAD) |
| `/speccode:creating-worktree` | Add a sub-change: cut `worktree/<id>-<title>` from the feature branch, flip the checklist row to `in_progress`, project setup and baseline tests | Inside the feature worktree |
| `/speccode:testing` | Optional: real-merge (never squash) the feature branch and the chosen in-flight sub-changes into the disposable `test/<default-branch>` checked out at `<worktree_dir>/test/`, run the recorded test sources; `--ask`, `--clean` | A sub-change worktree, the feature worktree, or pick a feature |
| `/speccode:finishing-worktree` | Confirmation gate and test gate, then a local squash onto the feature branch with a `Speccode-Sub` trailer, retest, checklist row → `done`, clean up; stateless `--resume`; discarding requires the literal word `discard` | Inside the sub-change worktree |
| `/speccode:finishing-feature` | The finale for every feature: gate (every row `done`/`cancelled`, each `done` row with its trailer; no pending change record) → archive the checklist → single PR to trunk (blocks until merged) → clean up; stateless `--resume` | Inside the feature worktree |
| `/speccode:status` | Read-only, location-aware report (inside a sub-change / inside a feature / trunk overview) derived from git and the checklists, with a config summary line; identical with or without the engine | Anywhere |
| `/speccode:reset` | Reset the environment: refuse while worktrees under `worktree_dir` exist (the test worktree excepted); ask field by field whether to clear config; back up; remove those worktrees; ask whether to wipe leftover and artifact directories | No in-flight worktrees |

Documentation flow (every step commits on save):

| Command | Purpose | Prerequisite (branch to run on) |
|---|---|---|
| `/speccode:proposing` | Land the four document types (proposal/design/specs/tasks) into `speccode/changes/<slug>/propose/`; the exit assigns a tier (Tier 1/2/3) into the proposal.md frontmatter `tier:` field; light mode (empty specs delta) may omit design.md/specs/ | a sub-change branch |
| `/speccode:brainstorming` | Socratic design refinement; designs land in `brainstorm/` and are written back into propose/ to keep them consistent | a sub-change branch |
| `/speccode:writing-plans` | Detailed implementation plan (brainstorm/ first, propose/ as fallback), lands in `plan/` | a sub-change branch |
| `/speccode:applying` | Manual executor for Tier-1 changes: implement tasks.md item-by-item (no plan), tick + bookkeeping commit, mandatory code review | a sub-change branch |
| `/speccode:syncing` | Merge the spec deltas into the `speccode/spec/` main spec (absorbs leftover brainstorm material; idempotent) | a sub-change branch |
| `/speccode:archiving` | Archive: move changes/<slug>/ into `speccode/archive/<YYYY-MM-DD>-<slug>/` | a sub-change branch |

Methodology:

| Command | Purpose | Prerequisite (branch to run on) |
|---|---|---|
| `/speccode:subagent-driven-development` | Dispatch a fresh subagent per task + double review + final review of the whole team; ledger recovery | a sub-change branch (uses the plan) |
| `/speccode:executing-plans` | Execute the plan in batches within this session, with human checkpoints | a sub-change branch (uses the plan) |
| `/speccode:dispatching-parallel-agents` | Concurrent subagent workflow (independent failure domains) | — |
| `/speccode:test-driven-development` | RED-GREEN-REFACTOR loop (with iron rules and an anti-pattern table) | — |
| `/speccode:systematic-debugging` | 4-stage root-cause process + defense in depth + conditional-wait techniques | — |
| `/speccode:requesting-code-review` | Dispatch a review subagent (spec compliance + code quality) | — |
| `/speccode:receiving-code-review` | Handle review feedback technically (no performative agreement) | — |
| `/speccode:verification-before-completion` | Evidence before assertion: verification must run before declaring anything done | — |

## 3. Two-Layer Branch Topology

```
origin/<trunk> (trunk; spec documents and archive tracked; name resolved at runtime, never stored)
   │
   │  /speccode:creating-feature (every requirement; one feature worktree each, several can run in parallel)
   ▼
feature/<id>-checkout        ← feature branch in its own worktree (<worktree_dir>/feature/<id>-checkout); holds ONLY the checklist
   │                           speccode/features/<id>-checkout/feature.md (summary · conventions · sub-change table · change records)
   │
   │  /speccode:creating-worktree (cut from the feature branch; parallel or serial sub-changes)
   ├──────────────────────────────┬──────────────────────────────┐
   ▼                              ▼                              ▼
worktree/<id>-cart          worktree/<id>-payment          worktree/<id>-search    ← sub-change branches, each in its own worktree
   │  The documentation flow (proposing → brainstorming → writing-plans → applying → … → syncing → archiving)
   │  and the implementation happen on this layer
   └── /speccode:finishing-worktree: confirmation gate + test gate → local squash + Speccode-Sub trailer → checklist row done
   │       (optional before it: /speccode:testing real-merges sub-changes into the disposable test/<default-branch>)
   ▼
feature/<id>-checkout        (the feature head advances; a row counts as landed only when its Speccode-Sub trailer is on this branch)
   │
   │  /speccode:finishing-feature (gate → archive the checklist → single PR → trunk)
   ▼
origin/<trunk>               (the whole requirement lands in one PR; the feature branch stays as history)
```

Key points:

- **trunk**: the trunk branch (name resolved at runtime via the `default-branch` verb: `origin/HEAD` → local `main` → local `master` → `"main"`), spec documents tracked.
- **Feature branches** `<type>/<8-hex id>-<title>` (`type` ∈ `feature`, `bugfix`, `refactor`, `chore`): created by `/speccode:creating-feature` as a worktree under `worktree_dir`, holding only the checklist document. A feature never holds implementation; the main checkout's HEAD is never taken over, which is what lets several requirements run in parallel.
- **Sub-change branches** `worktree/<id>-<title>`: cut from the feature branch by `/speccode:creating-worktree`; the parent is expressed by the id in the name. A single sub-change carries the feature's title.
- **No registry**: a feature's identity is the branch that carries the checklist; a sub-change's identity is its row in the checklist's sub-change table; "landed" means a `Speccode-Sub: <branch>` trailer on the feature branch. Worktree ownership is decided by path (under `worktree_dir`), never by branch-name prefixes. Unnumbered `<type>/<slug>` branches from before this design are still accepted as legacy integration branches until the in-flight ones finish.
- **`speccode/` documents are tracked on every branch** and ride the PR chain up to trunk.

## 4. Development Workflow

The default path from requirement to delivery — the same for every feature:

1. `/speccode:exploring` — explore the requirement on trunk; conclusions stay in the session context and are handed over as checklist material; the exit runs the **requirement-shape confirmation** with three outcomes: a single normal requirement / several independent normal requirements / a large requirement (one feature, several sub-changes). All three lead to the next step.
2. `/speccode:creating-feature` — create the feature worktree and its checklist (prefilled `planned` rows for the sub-changes).
3. `/speccode:creating-worktree` — inside the feature worktree, cut a sub-change branch; run baseline tests.
4. `/speccode:proposing` — land the four document types: proposal/design/specs/tasks; the exit assigns the change a tier (Tier 1 tiny / Tier 2 small-to-medium / Tier 3 complex, written to the proposal.md frontmatter `tier:` field) that routes the follow-up chain; light mode (empty specs delta) may omit design.md/specs/.
5. (Tier 3) `/speccode:brainstorming` — refine the design and write it back into propose/.
6. (Tier 2/3) `/speccode:writing-plans` — produce the detailed implementation plan.
7. `/speccode:applying` (Tier 1: implement tasks.md item-by-item by hand) or `/speccode:subagent-driven-development` / `/speccode:executing-plans` — execute (methodology commands such as `/speccode:dispatching-parallel-agents`, `/speccode:systematic-debugging`, `/speccode:verification-before-completion`, `/speccode:test-driven-development` are invoked as needed along the way).
8. `/speccode:requesting-code-review` — dispatch a review subagent; process feedback with `/speccode:receiving-code-review`.
9. `/speccode:syncing` — merge the deltas into the main spec.
10. `/speccode:archiving` — archive changes/<slug>/.
11. (Optional) `/speccode:testing` — real-merge the feature branch and the chosen in-flight sub-changes into the disposable test branch and run the recorded test sources there.
12. `/speccode:finishing-worktree` — confirmation gate (no pending change record tagged for this sub-change), test gate, local squash onto the feature branch with the `Speccode-Sub` trailer, retest, checklist row → `done`, clean up the sub-change worktree.
13. `/speccode:finishing-feature` — once every row is `done` or `cancelled` (each `done` row with its trailer) and no change record is pending: archive the checklist to `speccode/archive/<date>-<slug>-feature/`, open the single PR from the feature branch → trunk (blocks until merged), clean up the feature worktree. The main checkout stays on trunk throughout.

## 5. Documentation Layout

speccode's spec documents live in the repo's `speccode/` directory, **tracked on every branch**, and ride the PR chain up to trunk:

```
speccode/
├── features/<slug>/feature.md   # feature checklists (created by creating-feature; archived by finishing-feature)
├── changes/<slug>/          # in-progress requirement documents
│   ├── propose/             # proposal.md / design.md / specs/ / tasks.md (produced by proposing; in light mode design.md/specs/ may be omitted)
│   ├── brainstorm/          # design refinement documents (produced by brainstorming)
│   └── plan/                # implementation plan (produced by writing-plans)
├── spec/<capability>/       # main spec (where syncing merges deltas)
└── archive/<YYYY-MM-DD>-<slug>/   # archive (archiving moves the whole directory, never deletes)
```

Conventions:

- **Commit on save**: proposing / brainstorming / writing-plans / applying (per-item bookkeeping commits) / syncing / archiving each commit immediately after producing their documents, so document history and code history stay on the same branch, moving together.
- **Multi-round rebuilds of the same feature don't collide**: once changes/<slug>/ is archived the directory is freed, and the same slug can start a new round via proposing again; when rebuilding without archiving first, proposing asks "continue / archive first / cancel".
- **The checklist is the bookkeeping** (Section 8): sub-change rows, change records and confirmation gates are edited only on the feature branch, with path-limited commits.
- **Project knowledge is not stored by speccode**: the former in-repo knowledge set was retired; keep process knowledge in your instruction files (AGENTS.md / CLAUDE.md) or an external memory component. Business knowledge belongs to external RAG systems.

> Plugin-side helper resources: `references/` contains visual-companion (the visual companion for brainstorming, see `references/visual-companion.md`), review prompts, and debugging methodology; all tracked with the plugin source.

## 6. The `.speccode/` Directory Structure

```
.speccode/
├── config.json                          # the config (config v3), written by init / reset through the write-config verb
├── config.json.bak.<timestamp>          # explicit backup made before init / reset rewrite the config (backup-config verb; newest 5 kept)
├── sdd/                                 # SDD execution artifacts: task briefs / review packages / ledger (self-ignored via .gitignore)
└── brainstorm/                          # visual-companion artifacts for brainstorming
```

- **`config.json`**: the global static config — **config v3 is a marker, not an environment registry**: required fields are `version` (=3) and `initialized_at`; `init` additionally writes `pr_tool` (detected from the remote URL, confirmed with the user) and `worktree_dir` (default `.speccode/worktrees`, relative to the repository root); `hooks` exists only when the user configures it. `trunk` / `remote` / the code-intel tool registry / `language` are **retired** (historical deleted) fields: a leftover key from an older config generation is a plain unknown key — tolerated on read, never consumed — and vanishes the next time init rewrites the config wholesale. The trunk name is resolved at runtime via the `default-branch` verb, never stored in config. Commands read `worktree_dir` straight from the config and apply the same default with or without the engine; a relative `worktree_dir` is resolved against the repository root, which is why every command anchors paths with `git -C <main repo root>`.
- **`sdd/`**: SDD execution artifacts, belonging to the **current worktree root** (not the main repo root), cleaned up together with `git worktree remove`; self-ignored as well.
- **`brainstorm/`**: visual-companion artifacts; wiped by `reset` on request.
- **Legacy `state/` and `memory/`** directories from before the state-less design are read by nothing; `reset` offers to remove them.
- Every engine write to `config.json` uses the atomic "write a temp file + rename over" strategy to avoid half-written states when a process is interrupted. **Backups are not an automatic behavior of `write-config`**: `config.json.bak.<timestamp>` is produced by the init and reset flows explicitly calling `backup-config` before rewriting; backups rotate — each new backup keeps only the newest 5 `config.json.bak.*` siblings (prefix-scoped, nothing else is ever touched). Wholesale rewrites of the config happen only in `init` (fresh or idempotent) and `reset`; without the engine, the commands make the same backup with `cp` and write or edit the config by hand (the one exception to the atomic rule, see §11).

## 7. Hooks

The config's `hooks` field maps fixed lifecycle events to shell commands, triggered by commands via the `run-hook` verb at the corresponding node.

**16 fixed events** (closed enumeration; an unknown event name is not run — it returns `ok: true` with a `warning`):

| Event | Triggered by |
|---|---|
| `onExplored` | exploring |
| `onFeatureCreated` | creating-feature |
| `onWorktreeCreated` | creating-worktree |
| `onProposed` | proposing |
| `onBrainstormed` | brainstorming |
| `onPlanned` | writing-plans |
| `onTaskCompleted` | applying (per tasks.md item), subagent-driven-development / executing-plans (per task) |
| `onCodeReviewRequested` | requesting-code-review |
| `onCodeReviewCompleted` | receiving-code-review |
| `onTestMerged` | testing (after the real merges) |
| `onTested` | testing (per test-source result) |
| `onWorktreeFinished` | finishing-worktree |
| `onPrOpened` | finishing-feature |
| `onFeatureFinished` | finishing-feature |
| `onSynced` | syncing |
| `onArchived` | archiving |

**payload**: the hook command reads a single line of JSON from **stdin**, with fields `event`, `timestamp` (ISO 8601 UTC), `repo_root`, `cwd`, `command`, plus `feature_branch` / `worktree_branch` / `pr_number` / `task` / `worktree_branches` / `test_branch` / `source` / `result` when available (`pr_number` only with PRs — finishing-feature).

**Failure semantics: warn-only**. Each hook has a 30-second timeout; whether the hook is missing, times out, exits non-zero, or throws, `run-hook` always exits 0, with the error folded into the `hook` field of the returned JSON — **a hook can never interrupt the main command**. Without the engine, hooks are skipped silently.

**Usage example** (IM notification stub):

```json
"hooks": {
  "onPrOpened": "read -r p; curl -s -X POST https://im.example.com/notify -H 'Content-Type: application/json' -d \"$p\"",
  "onFeatureFinished": "read -r p; echo \"feature done: $p\" >> /tmp/speccode-hooks.log"
}
```

**Threat model**: hooks execute via `sh -c` with the full permissions of the current user; the security rationale is in R11.

**Bundled tool-input sanitizer**: the plugin ships a PreToolUse hook (`hooks/hooks.json`)
that strips stray carriage returns (U+000D) from `AskUserQuestion` tool input before the
dialog renders — some model backends inject CRs into `tool_use` arguments, garbling
question text. Sanitization logic lives in `lib/sanitize.mjs` (pure function, unit-tested);
the hook shell is fail-open: any error passes the original input through untouched.

## 8. Checklist as the Bookkeeping

speccode keeps no state files; session memory is retired. Everything a command needs about a requirement's identity and progress is derived from git and from one tracked document per feature: the checklist `speccode/features/<slug>/feature.md`, created by `/speccode:creating-feature`, edited only on the feature branch (path-limited commits), archived by `/speccode:finishing-feature` to `speccode/archive/<date>-<slug>-feature/`.

- **Sections**: summary (goal, motivation, scope, out of scope — the exploring hand-over), conventions (repo-specific agreements such as the test sources and test command), the **sub-change table**, notes left for proposing, and the **change records**.
- **Sub-change table**: one row per sub-change — title, branch, dependencies, status, note. Row states are `planned | in_progress | testing | done | cancelled`; `creating-worktree` flips a `planned` row to `in_progress` and fills in the branch name, `testing` flips it to `testing`, `finishing-worktree` flips it to `done` when the sub-change lands.
- **Change records and confirmation gates**: a change record is a dated list entry; a parenthesised tag `(<sub-change>)` attributes it to a sub-change, no tag means feature-level. An unchecked `- [ ]` entry is a pending ruling — confirmed entries become `- [x]`, rejected ones become `- [x]` starting with「已驳回:」and stay. `finishing-worktree` refuses to land a sub-change that has a pending record tagged for it; `finishing-feature` refuses while any record is pending. Commands never edit the checklist's records on the user's behalf.
- **Landing = a trailer**: `finishing-worktree` squashes the sub-change onto the feature branch with a commit trailer `Speccode-Sub: <sub-change branch>`; "landed" is detected only by that trailer (`git log --grep='^Speccode-Sub: <branch>$'`, anchored), never by ancestry (squash drops it). The checklist row is a derived view of it; a mismatch is reported, never auto-repaired.
- **`status` derives everything read-only**: inside a sub-change it reports that sub-change's stage; inside a feature it reports row progress, checklist-vs-trailer consistency, pending records, the sub-change worktrees and the test branch; on trunk it lists the in-flight features (branches carrying a checklist whose name is not listed in any checklist's branch column — a single sub-change carries its feature's title and therefore a copy of the checklist) and flags worktrees under `worktree_dir` that belong to no feature.
- **Stateless resume**: `finishing-worktree --resume` and `finishing-feature --resume` re-derive their progress from trailers, checklist rows and the PR state every run; no suspended-operation field exists.

## 9. Code Intelligence Tools

Code intelligence tools (code-graph / index-style MCP servers and CLIs) remain the **preferred consult-first helpers** for `/speccode:exploring`, `/speccode:proposing`, and `/speccode:brainstorming` — but the plugin does not manage them. The former init-time detection & registration flow — probing installed plugins, MCP configs, CLIs, and project directories, then registering the confirmed list into the config — was **retired in 2026-10** together with the config slimming. Consults are **session-visibility based**: commands use whatever code intelligence tools the current session actually exposes, and when a tool is missing or a call fails they fall back to plain code reading and never error out — code intelligence is an enhancement, not a dependency, and nothing about it is written to or read from the config.

The retired detection machinery left nothing behind: the worktree directory is read straight from the config (`worktree_dir`, default `.speccode/worktrees`) by every command that needs it — the same rule with or without the engine — and `init` / `creating-feature` suggest adding it to `.gitignore` when it sits inside the repository and is not ignored.

## 10. Risks & Mitigations (R1–R15)

> The numbering follows the historical risk table: R1 / R7 / R10 were retired together with the v0.1 four-layer topology (milestone branch layer + temporary wrap-up branches), see [CHANGELOG.md](../CHANGELOG.md); R2 / R9 / R12 were retired together with the state files. Retired entries keep their number so cross-references stay stable; the rest are kept and updated to the current commands.

- **R2 — ancestry checks can misjudge when cherry-picks cross features** → *Retired with the state files.* Worktree ownership is **path identification** (under `worktree_dir`) and "landed" is a commit trailer; no ancestry checks are performed.
- **R3 — during init's field-by-field idempotent flow, the user may accidentally change fields like `pr_tool`** → Mitigation: every changed field MUST show the `[old value] → [new value]` diff when confirming, and is only written after the user chooses "use the new value".
- **R4 — `.speccode/` is not in `.gitignore`, so `git clean -fdx` can wipe the config** → Mitigation: warned about in this document and the README; no forced protection at the command level (consistent with the principle that "the plugin doesn't modify `.gitignore` or override the user's git mechanisms"). What is lost is recoverable: the config by rerunning `init`; requirement progress never lived there (it is in tracked checklists and trailers). See Section 14's Important Warning.
- **R5 — the blocking wait for a PR merge times out after 30 minutes by default, which may not be enough for long PR reviews** → Mitigation: the timeout is a soft limit; on timeout the command prints the PR link and `--resume` continues later (it looks the PR up by head branch), and no suspended-state field is written, so the command never deadlocks permanently.
- **R6 — the worktree directory is configurable, defaulting to `.speccode/worktrees`** → Mitigation: a relative `worktree_dir` is resolved against the repository root by every command (`git -C <main repo root>` + absolute paths), and `.speccode/` is the untracked runtime-data domain; when the directory sits inside the repository and is not ignored, `init` and `creating-feature` suggest adding it to `.gitignore`.
- **R8 — cross-platform (Windows / macOS / Linux) path and command differences** → Mitigation: the implementation targets macOS / Linux first, and Windows support is out of scope; command implementations rely as much as possible on the cross-platform behavior of `git` / `gh` / `glab` itself rather than doing platform checks at the shell layer.
- **R9 — `pr_open` branches depend on reconciliation to advance** → *Retired with the state files.* A merged PR is detected by `finishing-feature --resume` (PR state by head branch); nothing needs advancing.
- **R11 — hooks execute via `sh -c` with the current user's full permissions** → Mitigation and threat model: ① failure semantics are warn-only (30s timeout, `run-hook` always exits 0), so a hook cannot break the main flow; ② `config.hooks` is safe because `.speccode/` is **untracked by convention** — a hook command can never enter someone else's repo via clone / PR / merge, and the only ways to write config are the local user's own `init` and `reset`; ③ hook payload values are structurally constrained by `slug.mjs` (type is a closed enum, the id is 8 lowercase hex characters, the title matches `[a-z0-9]+(-[a-z0-9]+)*`), and path-like fields are generated by the engine, containing no arbitrary user input.
- **R12 — concurrent memory writes are last-writer-wins** → *Retired with the state files.* There is no session memory to write.
- **R13 — trunk document churn** → spec documents are tracked on every branch, so multiple features landing in parallel keep changing `speccode/` on trunk and widen the merge-conflict surface. Mitigation: `syncing` only does **incremental, idempotent merges** (rerunning leaves no dirty changes); `archiving` **moves** whole directories rather than deleting, keeping review diffs clean and history traceable; documents ride the same PR as the code to trunk and are visible during review.
- **R14 — a single sub-change carries its feature's title, so its branch holds a copy of the feature checklist at its own path** → Mitigation: every "is this a feature?" test consults the checklists' **branch column first** and the checklist path second (`status`, `testing`, `finishing-worktree`), and in-flight features exclude branches listed in any checklist's branch column. Known corner: a half-created single sub-change whose checklist row was never flipped shows up as a second in-flight feature until the row is added — recoverable, and inherent to deriving everything from checklists without parsing branch names.
- **R15 — a sub-change worktree left behind after its feature's checklist was archived** (the branch still carries the old checklist copy) → it shows up in `status` as a feature instead of an unregistered worktree. Known corner, documented rather than patched: a namespace belt ("a `worktree/` name is always a sub-change") would contradict the rule that position is derived from checklists, not branch names.

## 11. Installation & Updates

The complete change log for every version lives in [CHANGELOG.md](../CHANGELOG.md) at the repo root.

### Upgrade actions

For users, a plugin upgrade is a set of Claude Code commands, not a fresh clone:

```text
/plugin marketplace update speccode   # refreshes the marketplace cache (git pull)
→ a plugin.json version change triggers the update check
→ /plugin install speccode@speccode   # update the installation when prompted
```

Note: GitHub Releases / tags are just release markers for humans and **trigger no automatic update**; the update check is driven entirely by the `plugin.json` version comparison after the marketplace git pull.

### Multi-host install entries

Claude Code is the primary host; five more hosts install from this same repository (thin per-host adapters pointing at the shared `skills/`). Entries marked unverified have not been verified on real machines — see `references/host-mapping/README.md` for the overview table and per-host mapping docs.

| Host | Entry | Mapping | Status |
|---|---|---|---|
| Claude Code | marketplace | native | primary, dogfooded |
| Codex | `.codex-plugin/plugin.json` | `references/host-mapping/codex.md` | install unverified |
| Kimi Code | `.kimi-plugin/plugin.json` | manifest `skillInstructions` + mapping doc | install unverified |
| ZCode | `.zcode-plugin/plugin.json` (official six-key shape) | `references/host-mapping/zcode.md` | manifest schema / install route / skill frontmatter verified (2026-09-17); tool names unverified |
| OpenCode | `.opencode/INSTALL.md` | `references/host-mapping/opencode.md` | unverified |
| Pi | `.pi/extensions/speccode.ts` | `references/host-mapping/pi.md` | unverified (extension API assumed) |

### Engine mount channels

The engine reaches the skills through either of two channels (they can coexist):

- **PATH channel** (skills invoke the bare `speccode` verb): `npm i -g speccode` — pending the first npm publish; until then, `bash scripts/install-shim.sh` from a checkout, or `node <repo>/bin/speccode.mjs` directly. One PATH channel per machine.
- **MCP channel** (the host's native agent consumes engine verbs as MCP tools): `npx -y -p speccode speccode-mcp` — likewise available after the first publish; per-host registration samples live in `references/host-mapping/`.

Publishing is tag-triggered CI (`v*` tags; needs the one-time repo secret `NPM_TOKEN`).

The engine is deliberately small — 11 verbs: PR tooling (`query-pr`, `repo-merge-config`), hooks (`run-hook`), atomic config writes (`read-config`, `write-config`, `backup-config`), the MCP front end's self-report (`contract-version`), branch naming (`new-branch-id`, `parse-branch`), the trunk name (`default-branch`), and `plugin-root` for locating bundled templates. Everything else — worktrees, the test branch, squash-landing, status, checklists — is plain git plus documents in the skills.

### Full Engine vs. Lite Mode

Every engine-calling command starts by probing `command -v speccode`. With the engine present, engine-calling skills call the verbs as written; without it (lite mode), the calls are replaced by a short degrade table that is byte-identical in every engine-calling skill:

| Verb | Lite fallback |
|---|---|
| `read-config` | `cat` the main-repo `.speccode/config.json` (missing = not initialized) |
| `write-config` | init and reset only: hand-write or hand-edit the config; no other write verb is available |
| `plugin-root` | two levels above the skill directory the host reports |
| `default-branch` | `git symbolic-ref --short refs/remotes/origin/HEAD`, then local `main`, then local `master`, else `main` |
| `run-hook` | skipped silently (hooks are warn-only anyway) |
| `backup-config` | `cp` the config to `config.json.bak.<timestamp>` (the engine's stamp format, newest 5 kept, skipped when there is no config) |
| `query-pr`, `repo-merge-config`, `new-branch-id`, `parse-branch` | **orchestration unavailable** — commands that depend on them abort and point at the install route (init alone skips its squash probe and continues) |

`worktree_dir` needs no row: commands read it straight from the config (default `.speccode/worktrees`) with or without the engine.

Per command:

| Command | Full engine | Lite (no engine) |
|---|---|---|
| `init` | writes config through the engine, backs up, probes the squash setting | runs: hand-written minimal config, `cp` backup, PR tool from `git remote get-url origin` + `command -v`; the squash probe is skipped |
| `reset` | reads, backs up and rewrites config through the engine | runs: `cp` backup, config edited by hand |
| `exploring` | fires the `onExplored` hook; resolves the trunk name | runs (hook skipped; trunk name per the anchor) |
| `creating-feature`, `creating-worktree` | numbered names, branch parsing | **aborts** — needs `new-branch-id` / `parse-branch` |
| `proposing`, `brainstorming`, `writing-plans`, `applying`, `executing-plans`, `subagent-driven-development`, `syncing`, `archiving`, `requesting-code-review`, `receiving-code-review` | branch binding, hooks (`brainstorming`, `executing-plans`, `subagent-driven-development` and `requesting-code-review` also read bundled templates via `plugin-root`) | runs: the branch is bound with plain `git rev-parse --abbrev-ref HEAD`; hooks skipped; `plugin-root` falls back to the skill directory |
| `dispatching-parallel-agents`, `test-driven-development`, `systematic-debugging`, `verification-before-completion` | bundled templates via `plugin-root` (`test-driven-development`, `systematic-debugging`), or no engine call at all (`dispatching-parallel-agents`, `verification-before-completion`) | runs: `plugin-root` falls back to the skill directory |
| `testing` | `default-branch`, hooks | runs: the core is plain git |
| `finishing-worktree` | branch parsing (the landing target comes from the branch name); squash and clean-up are plain git | **aborts** |
| `finishing-feature` | branch parsing, the PR; clean-up is plain git | **aborts** |
| `status` | `default-branch` and friends | runs, output identical to the full mode |

The four aborting commands print `本命令依赖编排引擎(<原因>),lite 模式不可用;已中止,未做任何改动` with the reason that is true for that command (branch numbering, plus the PR for finishing-feature), make no git change, and never offer a half-manual worktree or PR path — a half-built orchestration cannot be finished later.

### Upgrade notes for the state-less engine

The unreleased redesign is breaking; the CHANGELOG entries carry the details:

- `.speccode/state/` and `.speccode/memory/` are no longer read or written. Leftover directories are harmless; `/speccode:reset` offers to remove them, or delete them by hand.
- `creating-feature` is the entry for **every** change; `creating-worktree` cuts sub-change branches from the feature branch inside its worktree.
- `finishing-worktree` lands locally on the feature branch (no PR); `finishing-feature` opens the single PR to trunk for every feature.
- `config.language` is retired; `init` no longer asks.
- The in-repo `speccode/knowledge/` set is inert; move any content you still want into your instruction files or an external memory component.
- The MCP contract version was raised three times since the last release (1 → 4): the knowledge, state, memory, and convenience tools answer `unknown tool` now; see the CHANGELOG for the exact lists.

## 12. Philosophy

speccode's methodology commands inherit five working philosophies:

1. **Test-driven**
2. **Systematic over ad hoc**
3. **Reduce complexity**
4. **Evidence over assertion**
5. **Don't be overconfident (ask when unsure)**

## 13. Open Issues

- **Windows not supported**: the current implementation only covers macOS / Linux and does not handle Windows path separators, shell differences, etc. (see R8). Whether to repeat the "macOS / Linux only" note in every command file, or state it once — the current leaning is to state it centrally only in this document (this section + the dependencies block at the top) rather than repeating it in every command markdown file.

## 14. ⚠ Important Warning

The `.speccode/` directory is **not tracked by git and will not be added to `.gitignore`** in user projects — this is an explicit design decision of the plugin (speccode decouples from git's native mechanisms; all tracking management goes through explicit commands, and the plugin never edits `.gitignore` on the user's behalf).

**What this means**: if you run `git clean -fdx` in this repo, `.speccode/config.json`, its backups, `sdd/`, and `brainstorm/` are all treated as "untracked/ignored files" and deleted along with them — you lose the current speccode config and the SDD / brainstorm artifacts (corresponding to risk R4). You do **not** lose any requirement's progress: checklists and `Speccode-Sub` trailers are tracked in `speccode/`.

`git clean -fd` (without `-x`) is gentler: `sdd/` is judged ignored because of the plugin's self-written `.gitignore` (content `*`), so `-fd` spares it; but `config.json` and `config.json.bak.*` are still ordinary untracked files, and **`-fd` deletes them too**.

**Recommendations**:

- Before running any `git clean` variant, first confirm what `-x` and `-f` cover; if in doubt, dry-run with `git clean -n` first, or explicitly exclude the `.speccode/` path.
- If `config.json` really is lost, rerun `/speccode:init` to rebuild it. Nothing else needs rebuilding: a feature's progress is read from its checklist and trailers, both tracked.
`````


`````markdown
# speccode

[English](DESIGN.md) | [简体中文](DESIGN_CN.md)

> 用户门面(安装 / Quickstart / 对比定位)见根 [README_CN.md](../README_CN.md);本文档是插件设计文档。

## 1. speccode 是什么

speccode 是一个面向 coding-agent CLI 的流程编排插件——Claude Code 为经过持续 dogfood 的主宿主,并提供 Codex、Kimi Code、ZCode、OpenCode、Pi 适配(各宿主安装状态见 §11 的多宿主入口表)——用一组 `/speccode:*` slash 命令把「多需求并行开发 + spec 文档托管 + PR/MR 流程标准化」这些此前靠人工约定维系的做法,变成可执行原语。

**适用场景**:在同一仓库内**并行开发多个需求**的小团队或个人开发者——当你需要同时跑几个需求、把一个大需求拆成多个一起上线的子变更,又不想在「文档放哪」「该从哪个分支切」「PR 谁来开」这些问题上反复纠结时,speccode 提供了一条端到端的默认路径。

speccode 内置完整的 SDD 方法论(探索 → 文档 → 计划 → 子代理执行 → 评审 → 收尾)与生命周期 hooks。分支拓扑为**双层**,且对所有需求同一形态:一条 feature 分支检出在自己的 worktree 里、只放一份 tracked 的清单;实现放在从它切出的子变更分支上(第 3 节)。**没有旁路状态文件,会话记忆也已退役**:需求的身份、落点与进度全部只读地派生自分支名、清单、`Speccode-Sub` 提交 trailer 与 `git worktree list`(第 8 节)。引擎刻意很小——PR 工具、hooks、config 原子写与 MCP 前端;其余一切都是普通 git 加文档。方法论部分移植自 superpowers(v6.2.0)并自包含在插件内,目标项目**零外部依赖**。

## 依赖与前置要求(适用于全文档)

- `git`(核心:worktree / merge / rebase 等全部操作基于 git)
- `gh` CLI(GitHub remote)或 `glab` CLI(GitLab remote)——可选;用于创建/查询 PR/MR;未安装时 `pr_tool` 降级为 `none`(init 会告知),命令会打印等效命令供用户手动执行,不会因缺少 CLI 而失败
- Node.js **≥ 24**(引擎运行在 Node 之上;纯 ESM、零第三方依赖)

## 目录

1. [speccode 是什么](#1-speccode-是什么)
2. [命令快速参考表](#2-命令快速参考表)
3. [双层分支拓扑图](#3-双层分支拓扑图)
4. [开发流程](#4-开发流程)
5. [文档目录](#5-文档目录)
6. [`.speccode/` 目录结构](#6-speccode-目录结构)
7. [hooks](#7-hooks)
8. [清单即簿记](#8-清单即簿记)
9. [代码智能工具](#9-代码智能工具)
10. [风险与缓解(R1–R15)](#10-风险与缓解r1r15)
11. [安装与更新](#11-安装与更新)
12. [理念](#12-理念)
13. [未解决问题](#13-未解决问题)
14. [⚠ 重要警告](#14--重要警告)

## 2. 命令快速参考表

生命周期:

| 命令 | 作用 | 前置条件(在哪个分支上运行) |
|---|---|---|
| `/speccode:init` | 初始化/更新:由 remote URL 探测 PR 工具并经用户确认;询问 worktree 目录与可选 hooks;写入最小 `.speccode/config.json`(config v3);先备份已有 config;探测仓库的 squash 合并设置 | 任意分支(首次通常在 trunk) |
| `/speccode:exploring` | 探索需求(不产出文档;结论留在会话上下文、作为清单素材;优先用代码智能工具;出口做三岔需求形态确认,三种形态都通向 creating-feature) | trunk(其余位置仅警告) |
| `/speccode:creating-feature` | 所有变更的入口:一条编号 feature 分支(`feature|bugfix|refactor|chore/<8 位十六进制编号>-<标题>`)检出在自己的 worktree 里,带 tracked 的清单(预填 `planned` 子变更行);不推送 | 任意检出(不改变任何既有 HEAD) |
| `/speccode:creating-worktree` | 新增子变更:从 feature 分支切出 `worktree/<编号>-<标题>`,把清单行翻为 `in_progress`,项目 setup 与基线测试 | 在 feature worktree 内 |
| `/speccode:testing` | 可选:把 feature 分支与所选在飞子变更真实合并(绝不 squash)进检出在 `<worktree_dir>/test/` 的一次性 `test/<default-branch>`,运行记录下来的测试来源;`--ask`、`--clean` | 子变更 worktree、feature worktree,或选一个 feature |
| `/speccode:finishing-worktree` | 确认门禁与测试门禁,然后带 `Speccode-Sub` trailer 本地 squash 到 feature 分支,复测,清单行 → `done`,清理;无状态 `--resume`;丢弃需逐字输入 `discard` | 在子变更 worktree 内 |
| `/speccode:finishing-feature` | 每个 feature 的终局:门禁(每行 `done`/`cancelled`,每个 `done` 行各有 trailer;无待确认记录)→ 归档清单 → 单 PR 到 trunk(阻塞到合并)→ 清理;无状态 `--resume` | 在 feature worktree 内 |
| `/speccode:status` | 只读、按位置自适应的报告(子变更内 / feature 内 / trunk 总览),派生自 git 与清单,末尾一行 config 摘要;有无引擎输出相同 | 任意位置 |
| `/speccode:reset` | 重置环境:`worktree_dir` 下有 worktree 时拒绝(测试 worktree 除外);逐字段询问是否清空 config;备份;移除这些 worktree;询问是否清理遗留目录与工件目录 | 无在飞 worktree |

文档流(每步落盘即提交):

| 命令 | 作用 | 前置条件(在哪个分支上运行) |
|---|---|---|
| `/speccode:proposing` | 落地四类文档(proposal/design/specs/tasks)到 `speccode/changes/<slug>/propose/`;出口定层(Tier 1/2/3),写进 proposal.md frontmatter 的 `tier:` 字段;轻档(空 specs delta)可省略 design.md/specs/ | 子变更分支 |
| `/speccode:brainstorming` | 苏格拉底式设计打磨;设计落在 `brainstorm/`,并回写 propose/ 保持一致 | 子变更分支 |
| `/speccode:writing-plans` | 详细实现计划(先看 brainstorm/,propose/ 兜底),落在 `plan/` | 子变更分支 |
| `/speccode:applying` | Tier 1 变更的手动执行器:按 tasks.md 逐条实现(无计划),勾选 + 簿记提交,必经代码评审 | 子变更分支 |
| `/speccode:syncing` | 把 spec delta 并入 `speccode/spec/` 主规格(吸收 brainstorm 残余;幂等) | 子变更分支 |
| `/speccode:archiving` | 归档:把 changes/<slug>/ 移到 `speccode/archive/<YYYY-MM-DD>-<slug>/` | 子变更分支 |

方法论:

| 命令 | 作用 | 前置条件(在哪个分支上运行) |
|---|---|---|
| `/speccode:subagent-driven-development` | 每个任务派发一个全新子代理 + 双重审查 + 全队终审;账本恢复 | 子变更分支(使用计划) |
| `/speccode:executing-plans` | 在本会话内分批执行计划,带人工检查点 | 子变更分支(使用计划) |
| `/speccode:dispatching-parallel-agents` | 并发子代理工作流(独立失败域) | — |
| `/speccode:test-driven-development` | RED-GREEN-REFACTOR 循环(含铁律与反模式表) | — |
| `/speccode:systematic-debugging` | 四阶段根因流程 + 纵深防御 + 条件等待技巧 | — |
| `/speccode:requesting-code-review` | 派发审查子代理(规格符合性 + 代码质量) | — |
| `/speccode:receiving-code-review` | 技术化处理评审反馈(不做表演性认同) | — |
| `/speccode:verification-before-completion` | 证据先于断言:宣称完成前必须先运行验证 | — |

## 3. 双层分支拓扑图

```
origin/<trunk>(trunk;规格文档与归档 tracked;名称运行时解析、从不存储)
   │
   │  /speccode:creating-feature(每个需求;各一个 feature worktree,可多个并行)
   ▼
feature/<id>-checkout        ← 检出在自己 worktree 里的 feature 分支(<worktree_dir>/feature/<id>-checkout);只放清单
   │                           speccode/features/<id>-checkout/feature.md(概要 · 约定 · 子变更状态表 · 变更记录)
   │
   │  /speccode:creating-worktree(从 feature 分支切出;子变更可并行或串行)
   ├──────────────────────────────┬──────────────────────────────┐
   ▼                              ▼                              ▼
worktree/<id>-cart          worktree/<id>-payment          worktree/<id>-search    ← 子变更分支,各在自己的 worktree 里
   │  文档流(proposing → brainstorming → writing-plans → applying → … → syncing → archiving)
   │  与实现都在这一层
   └── /speccode:finishing-worktree:确认门禁 + 测试门禁 → 本地 squash + Speccode-Sub trailer → 清单行 done
   │       (它之前可选:/speccode:testing 把子变更真实合并进一次性 test/<default-branch>)
   ▼
feature/<id>-checkout        (feature 头前进;一行只在它的 Speccode-Sub trailer 落在这条分支上后才算已落地)
   │
   │  /speccode:finishing-feature(门禁 → 归档清单 → 单 PR → trunk)
   ▼
origin/<trunk>               (整个需求一次 PR 落地;feature 分支留作历史)
```

要点:

- **trunk**:主干分支(名称运行时经 `default-branch` verb 解析:`origin/HEAD` → 本地 `main` → 本地 `master` → `"main"`),规格文档 tracked。
- **feature 分支** `<type>/<8 位编号>-<标题>`(`type` ∈ `feature`、`bugfix`、`refactor`、`chore`):由 `/speccode:creating-feature` 创建为 `worktree_dir` 下的 worktree,只放清单文档。feature 永不放实现;主仓检出的 HEAD 永不被占用——这正是多个需求能并行的基础。
- **子变更分支** `worktree/<编号>-<标题>`:由 `/speccode:creating-worktree` 从 feature 分支切出;父 feature 由名字里的编号表达。单子变更沿用 feature 的标题。
- **没有注册表**:feature 的身份就是带清单的分支;子变更的身份就是清单「子变更状态表」里的那一行;「已落地」意味着 feature 分支上有 `Speccode-Sub: <分支>` trailer。worktree 归属按路径判定(在 `worktree_dir` 下),从不按分支名前缀。本设计之前的不带编号 `<type>/<slug>` 分支仍被当作旧式集成分支接受,直到在飞的那些收尾。
- **`speccode/` 文档在所有分支 tracked**,随 PR 链路上 trunk。

## 4. 开发流程

从需求到交付的默认路径——对每个 feature 都一样:

1. `/speccode:exploring` —— 在 trunk 上探索需求;结论留在会话上下文,作为清单素材交接;出口做**需求形态确认**,三种结果:单普通需求 / 多个独立普通需求 / 大需求(一个 feature、多个子变更)。三种都通向下一步。
2. `/speccode:creating-feature` —— 创建 feature worktree 与清单(预填子变更的 `planned` 行)。
3. `/speccode:creating-worktree` —— 在 feature worktree 内切出子变更分支;跑基线测试。
4. `/speccode:proposing` —— 落地四类文档:proposal/design/specs/tasks;出口给变更定层(Tier 1 极小 / Tier 2 中小 / Tier 3 复杂,写进 proposal.md frontmatter 的 `tier:` 字段)以路由后续链路;轻档(空 specs delta)可省略 design.md/specs/。
5. (Tier 3)`/speccode:brainstorming` —— 打磨设计并回写 propose/。
6. (Tier 2/3)`/speccode:writing-plans` —— 产出详细实现计划。
7. `/speccode:applying`(Tier 1:按 tasks.md 逐条手动实现)或 `/speccode:subagent-driven-development` / `/speccode:executing-plans` —— 执行(方法论命令如 `/speccode:dispatching-parallel-agents`、`/speccode:systematic-debugging`、`/speccode:verification-before-completion`、`/speccode:test-driven-development` 按需随时调用)。
8. `/speccode:requesting-code-review` —— 派发审查子代理;用 `/speccode:receiving-code-review` 处理反馈。
9. `/speccode:syncing` —— 把 delta 并入主规格。
10. `/speccode:archiving` —— 归档 changes/<slug>/。
11. (可选)`/speccode:testing` —— 把 feature 分支与所选在飞子变更真实合并进一次性测试分支,在那里运行记录下来的测试来源。
12. `/speccode:finishing-worktree` —— 确认门禁(没有带本子变更标签的待确认记录)、测试门禁、带 `Speccode-Sub` trailer 本地 squash 到 feature 分支、复测、清单行 → `done`、清理子变更 worktree。
13. `/speccode:finishing-feature` —— 所有行都 `done` 或 `cancelled`(每个 `done` 行各有 trailer)且无待确认记录后:把清单归档到 `speccode/archive/<日期>-<slug>-feature/`,从 feature 分支开唯一的 PR → trunk(阻塞到合并),清理 feature worktree。主仓检出全程停在 trunk。

## 5. 文档目录

speccode 的规格文档放在仓库的 `speccode/` 目录,**所有分支 tracked**,随 PR 链路上 trunk:

```
speccode/
├── features/<slug>/feature.md   # feature 清单(creating-feature 创建;finishing-feature 归档)
├── changes/<slug>/          # 进行中的需求文档
│   ├── propose/             # proposal.md / design.md / specs/ / tasks.md(proposing 产出;轻档可省略 design.md/specs/)
│   ├── brainstorm/          # 设计打磨文档(brainstorming 产出)
│   └── plan/                # 实现计划(writing-plans 产出)
├── spec/<capability>/       # 主规格(syncing 并入 delta 的地方)
└── archive/<YYYY-MM-DD>-<slug>/   # 归档(archiving 整目录移动,从不删除)
```

约定:

- **落盘即提交**:proposing / brainstorming / writing-plans / applying(逐条簿记提交)/ syncing / archiving 各自在产出文档后立即提交,文档历史与代码历史留在同一条分支上一起走。
- **同一 feature 多轮重建不冲突**:changes/<slug>/ 一旦归档,目录即释放,同一 slug 可以经 proposing 再开新一轮;未归档就重建时,proposing 会问「继续 / 先归档 / 取消」。
- **清单即簿记**(第 8 节):子变更行、变更记录与确认门禁只在 feature 分支上编辑,提交带路径限定。
- **speccode 不保存项目知识**:仓内知识库已退役;过程知识放进你的指令文件(AGENTS.md / CLAUDE.md)或外部记忆组件。业务知识交给外部 RAG 系统。

> 插件侧辅助资源:`references/` 含 visual companion(brainstorming 的可视化伙伴,见 `references/visual-companion.md`)、评审提示与调试方法论;全部随插件源码跟踪。

## 6. `.speccode/` 目录结构

```
.speccode/
├── config.json                          # 配置(config v3),由 init / reset 经 write-config verb 写入
├── config.json.bak.<timestamp>          # init / reset 改写 config 前的显式备份(backup-config verb;只保留最新 5 份)
├── sdd/                                 # SDD 执行工件:任务简报 / 审查包 / 账本(经 .gitignore 自忽略)
└── brainstorm/                          # brainstorming 的 visual companion 工件
```

- **`config.json`**:全局静态配置——**config v3 是一个标记,不是环境登记表**:必填字段为 `version`(=3)与 `initialized_at`;`init` 另写入 `pr_tool`(由 remote URL 探测、经用户确认)与 `worktree_dir`(缺省 `.speccode/worktrees`,相对仓库根);`hooks` 只在用户配置时存在。`trunk` / `remote` / 代码智能工具登记 / `language` 是**退役**(历史已删除)字段:旧配置残留的键就是普通未知键——读取时容忍、从不消费——下次 init 整体重写时自然消失。主干名运行时经 `default-branch` verb 解析,从不存进 config。命令直接从 config 读 `worktree_dir` 并套用同一缺省,有无引擎都一样;相对的 `worktree_dir` 按仓库根解析,所以每个命令传路径给 git 时都以 `git -C <主仓根>` 锚定。
- **`sdd/`**:SDD 执行工件,属于**当前 worktree 根**(不是主仓根),随 `git worktree remove` 一起清理;同样自忽略。
- **`brainstorm/`**:visual companion 工件;`reset` 时按询问清理。
- **改造前遗留的 `state/` 与 `memory/` 目录**无人读取;`reset` 会询问是否删除。
- 引擎每次写 `config.json` 都用「写临时文件 + rename 覆盖」的原子策略,避免进程被打断时出现半截状态。**备份不是 `write-config` 的自动行为**:`config.json.bak.<timestamp>` 由 init 与 reset 流程在改写前显式调用 `backup-config` 产生;备份会轮转——每次新备份只保留同前缀 `config.json.bak.*` 最新的 5 份(只按前缀匹配,绝不动其他文件)。config 的整体重写只发生在 `init`(全新或幂等)与 `reset`。没有引擎时,命令用 `cp` 做同样的备份,并手写或手改 config(原子策略的唯一例外,见 §11)。

## 7. hooks

config 的 `hooks` 字段把固定的生命周期事件映射到 shell 命令,在对应节点由命令经 `run-hook` verb 触发。

**16 个固定事件**(枚举封闭,未知事件名不运行——返回 `ok: true` 并带 `warning`):

| 事件 | 触发者 |
|---|---|
| `onExplored` | exploring |
| `onFeatureCreated` | creating-feature |
| `onWorktreeCreated` | creating-worktree |
| `onProposed` | proposing |
| `onBrainstormed` | brainstorming |
| `onPlanned` | writing-plans |
| `onTaskCompleted` | applying(每条 tasks.md 条目)、subagent-driven-development / executing-plans(每个任务) |
| `onCodeReviewRequested` | requesting-code-review |
| `onCodeReviewCompleted` | receiving-code-review |
| `onTestMerged` | testing(真实合并完成后) |
| `onTested` | testing(每个测试来源出结果) |
| `onWorktreeFinished` | finishing-worktree |
| `onPrOpened` | finishing-feature |
| `onFeatureFinished` | finishing-feature |
| `onSynced` | syncing |
| `onArchived` | archiving |

**payload**:hook 命令从 **stdin 读单行 JSON**,字段为 `event`、`timestamp`(ISO 8601 UTC)、`repo_root`、`cwd`、`command`,以及按可得性附加的 `feature_branch` / `worktree_branch` / `pr_number` / `task` / `worktree_branches` / `test_branch` / `source` / `result`(`pr_number` 只随 PR 出现——finishing-feature)。

**失败语义:只警告(warn-only)**。每个 hook 超时 30 秒;hook 缺失、超时、非零退出或抛错,`run-hook` 都恒为 exit 0,错误折叠进返回 JSON 的 `hook` 字段——**hook 永远不能打断主命令**。没有引擎时,hooks 静默跳过。

**用法示例**(IM 通知桩):

```json
"hooks": {
  "onPrOpened": "read -r p; curl -s -X POST https://im.example.com/notify -H 'Content-Type: application/json' -d \"$p\"",
  "onFeatureFinished": "read -r p; echo \"feature done: $p\" >> /tmp/speccode-hooks.log"
}
```

**威胁模型**:hook 经 `sh -c` 执行,拥有当前用户的全部权限;安全层面的理由见 R11。

**内置的工具输入清洗器**:插件自带一个 PreToolUse hook(`hooks/hooks.json`),
在对话框渲染前剥离 `AskUserQuestion` 工具输入里多余的回车(U+000D)——
某些模型后端会往 `tool_use` 参数里注入回车,把问题文本弄乱。
清洗逻辑在 `lib/sanitize.mjs`(纯函数,有单测);
hook shell 是 fail-open:任何错误都把原始输入原样放行。

## 8. 清单即簿记

speccode 不保存状态文件;会话记忆已退役。命令需要的关于需求身份与进度的一切,都派生自 git 和每个 feature 一份 tracked 文档:清单 `speccode/features/<slug>/feature.md`,由 `/speccode:creating-feature` 创建,只在 feature 分支上编辑(提交带路径限定),由 `/speccode:finishing-feature` 归档到 `speccode/archive/<日期>-<slug>-feature/`。

- **段落**:概要(目标、动机、范围、不做——exploring 的交接)、约定(仓库专属约定,如测试来源与测试命令)、**子变更状态表**、留给 proposing 的细节、**变更记录**。
- **子变更状态表**:每个子变更一行——标题、分支、依赖、状态、说明。行状态为 `planned | in_progress | testing | done | cancelled`;`creating-worktree` 把 `planned` 行翻为 `in_progress` 并填上分支名,`testing` 翻为 `testing`,`finishing-worktree` 在子变更落地时翻为 `done`。
- **变更记录与确认门禁**:变更记录是带日期的列表条目;括号标签 `(<子变更>)` 把它归属到子变更,无标签即 feature 级。未勾选的 `- [ ]` 条目是待确认裁决——确认后改 `- [x]`,驳回则改 `- [x]` 并以「已驳回:」开头、保留。`finishing-worktree` 对带有本子变更标签的待确认记录拒绝落地;`finishing-feature` 对任何待确认记录拒绝收尾。命令绝不代用户改清单里的记录。
- **落地 = 一个 trailer**:`finishing-worktree` 把子变更 squash 到 feature 分支,提交带 trailer `Speccode-Sub: <子变更分支>`;「已落地」只认这个 trailer(`git log --grep='^Speccode-Sub: <分支>$'`,行首行尾锚定),从不看祖先关系(squash 会丢掉它)。清单行是它的派生视图;不一致时报告,绝不自动修复。
- **`status` 只读派生一切**:在子变更内报告该子变更的阶段;在 feature 内报告行进度、清单与 trailer 的一致性、待确认记录、子变更 worktree 与测试分支;在 trunk 上列在飞的 feature(带清单、且名字不出现在任何清单分支列里的分支——单子变更沿用 feature 标题,因此带着一份清单副本),并单独标出不属于任何 feature 的 `worktree_dir` 下 worktree。
- **无状态续跑**:`finishing-worktree --resume` 与 `finishing-feature --resume` 每次都从 trailer、清单行与 PR 状态重新推导进度;不存在挂起操作字段。

## 9. 代码智能工具

代码智能工具(代码图 / 索引类 MCP server 与 CLI)仍是 `/speccode:exploring`、`/speccode:proposing`、`/speccode:brainstorming` **优先咨询的助手**——但插件不管理它们。此前的 init 期探测与登记流程——探测已装插件、MCP 配置、CLI 与项目目录,再把确认后的清单登记进 config——已于 2026-10 随 config 瘦身**退役**。咨询**以会话可见性为准**:命令使用当前会话实际暴露的代码智能工具,工具缺失或调用失败时回退普通读码、绝不报错——代码智能是增强,不是依赖,不向 config 写入也不从 config 读取任何相关内容。

退役的探测机制没有留下任何残余:每个需要 worktree 目录的命令都直接从 config 读(`worktree_dir`,缺省 `.speccode/worktrees`)——有无引擎同一规则——`init` / `creating-feature` 在它位于仓库内且未被忽略时建议把它加入 `.gitignore`。

## 10. 风险与缓解(R1–R15)

> 编号沿用历史风险表:R1 / R7 / R10 随 v0.1 的四层拓扑(里程碑分支层 + 临时收尾分支)一起退役,见 [CHANGELOG.md](../CHANGELOG.md);R2 / R9 / R12 随状态文件一起退役。退役条目保留编号,交叉引用保持稳定;其余条目按现行命令持续更新。

- **R2 —— cherry-pick 跨 feature 时祖先关系检查会误判** → *随状态文件退役。* worktree 归属是**路径识别**(在 `worktree_dir` 下),「已落地」是提交 trailer;不做任何祖先关系检查。
- **R3 —— init 逐字段幂等流程中,用户可能误改 `pr_tool` 等字段** → 缓解:每个值变化的字段确认时 MUST 展示 `[旧值] → [新值]` diff,只在用户选择「改用新值」后才写入。
- **R4 —— `.speccode/` 不在 `.gitignore` 里,`git clean -fdx` 会抹掉 config** → 缓解:在本文档与 README 中明确警告;命令层不做强制保护(与「插件不修改 `.gitignore`、不覆盖用户的 git 机制」的原则一致)。丢的东西可恢复:config 重跑 `init` 即可;需求进度从不在那里(在 tracked 的清单与 trailer 里)。见第 14 节的重要警告。
- **R5 —— 阻塞等 PR 合并默认 30 分钟超时,长评审可能不够** → 缓解:超时是软限制;超时后命令打印 PR 链接,`--resume` 稍后继续(按 head 分支查 PR),不写任何挂起状态字段,命令永远不会永久卡死。
- **R6 —— worktree 目录可配置,缺省 `.speccode/worktrees`** → 缓解:每个命令都把相对的 `worktree_dir` 按仓库根解析(`git -C <主仓根>` + 绝对路径),`.speccode/` 是 untracked 的运行时数据域;目录位于仓库内且未被忽略时,`init` 与 `creating-feature` 建议把它加入 `.gitignore`。
- **R8 —— 跨平台(Windows / macOS / Linux)路径与命令差异** → 缓解:实现优先覆盖 macOS / Linux,Windows 不在范围内;命令实现尽量依赖 `git` / `gh` / `glab` 自身的跨平台行为,而不在 shell 层做平台判断。
- **R9 —— `pr_open` 分支靠对账推进** → *随状态文件退役。* 已合并的 PR 由 `finishing-feature --resume` 发现(按 head 分支查 PR 状态);没有任何东西需要推进。
- **R11 —— hook 经 `sh -c` 执行,拥有当前用户全部权限** → 缓解与威胁模型:① 失败语义只警告(30 秒超时,`run-hook` 恒 exit 0),hook 破坏不了主流程;② `config.hooks` 是安全的,因为 `.speccode/` **按约定不跟踪**——hook 命令永远无法经 clone / PR / merge 进入别人的仓库,写 config 的只有本地用户自己的 `init` 与 `reset`;③ hook 载荷值在结构上受 `slug.mjs` 约束(type 是封闭枚举,编号是 8 位小写十六进制,标题匹配 `[a-z0-9]+(-[a-z0-9]+)*`),路径类字段由引擎生成,不含任意用户输入。
- **R12 —— 并发写记忆是后写覆盖先写** → *随状态文件退役。* 没有会话记忆可写。
- **R13 —— trunk 上的文档抖动** → 规格文档在所有分支 tracked,多个 feature 并行落地会不断改动 trunk 上的 `speccode/`,扩大合并冲突面。缓解:`syncing` 只做**增量、幂等合并**(重跑不留脏改动);`archiving` **移动**整个目录而非删除,审查 diff 干净、历史可追溯;文档与代码同一次 PR 上 trunk,评审时可见。
- **R14 —— 单子变更沿用 feature 标题,它的分支上因此带着一份 feature 清单副本** → 缓解:每一处「这是不是 feature」的判定都**先看清单的分支列**、再看清单路径(`status`、`testing`、`finishing-worktree`),在飞 feature 也排除出现在任何清单分支列里的分支。已知角落:清单行没来得及翻转的半截单子变更,在补上那一行之前会显示成第二个在飞 feature——可恢复,也是「一切从清单派生、不解析分支名」的固有代价。
- **R15 —— feature 清单归档后残留的子变更 worktree**(分支上仍带着旧清单副本)→ 它在 `status` 里显示为 feature,而不是不属于任何 feature 的 worktree。已知角落,如实记录而不打补丁:命名空间兜底(「`worktree/` 开头就是子变更」)会与「位置按清单派生、不看分支名」的规则冲突。

## 11. 安装与更新

每个版本的完整变更记录见仓库根的 [CHANGELOG.md](../CHANGELOG.md)。

### 升级操作

对用户而言,升级插件是一组 Claude Code 命令,而不是重新 clone:

```text
/plugin marketplace update speccode   # 刷新 marketplace 缓存(git pull)
→ plugin.json 的 version 变化触发更新检查
→ /plugin install speccode@speccode   # 按提示更新安装
```

注意:GitHub Releases / tags 只是给人看的发布标记,**不触发自动更新**;更新检查完全由 marketplace git pull 之后的 `plugin.json` 版本比较驱动。

### 多宿主安装入口表

Claude Code 是主宿主;另外五个宿主从同一个仓库安装(指向共享 `skills/` 的薄 adapter)。标注「未验证」的条目尚未在真机上验证——总览表与各宿主映射文档见 `references/host-mapping/README.md`。

| 宿主 | 入口 | 映射 | 状态 |
|---|---|---|---|
| Claude Code | marketplace | 原生 | 主宿主,持续 dogfood |
| Codex | `.codex-plugin/plugin.json` | `references/host-mapping/codex.md` | 安装未验证 |
| Kimi Code | `.kimi-plugin/plugin.json` | manifest `skillInstructions` + 映射文档 | 安装未验证 |
| ZCode | `.zcode-plugin/plugin.json`(官方六键形态) | `references/host-mapping/zcode.md` | manifest schema / 安装通路 / skill frontmatter 已验证(2026-09-17);工具名未验证 |
| OpenCode | `.opencode/INSTALL.md` | `references/host-mapping/opencode.md` | 未验证 |
| Pi | `.pi/extensions/speccode.ts` | `references/host-mapping/pi.md` | 未验证(扩展 API 为假设) |

### 引擎挂载通道

引擎经两条通道之一到达 skills(可并存):

- **PATH 通道**(skills 裸调 `speccode` verb):`npm i -g speccode`——待 npm 首次发布;发布前用检出内 `bash scripts/install-shim.sh`,或直接 `node <repo>/bin/speccode.mjs`。每台机器一条 PATH 通道。
- **MCP 通道**(宿主原生 agent 以 MCP tool 形态使用引擎 verb):`npx -y -p speccode speccode-mcp`——同样在首次发布后可用;各宿主注册样例见 `references/host-mapping/`。

发布由 tag 触发 CI(`v*` tag;需一次性配置仓库 secret `NPM_TOKEN`)。

引擎刻意很小——11 个 verb:PR 工具(`query-pr`、`repo-merge-config`)、hooks(`run-hook`)、config 原子写(`read-config`、`write-config`、`backup-config`)、MCP 前端自报(`contract-version`)、分支命名(`new-branch-id`、`parse-branch`)、主干名(`default-branch`),以及定位内置模板的 `plugin-root`。其余一切——worktree、测试分支、squash 落地、status、清单——都是 skill 里的普通 git 加文档。

### 完整引擎与 lite 模式

每个含引擎调用的命令开头运行 `command -v speccode` 探测。引擎在场时,含引擎调用的 skill 按正文调用 verb;不在场(lite 模式)时,这些调用按一张简短的降级表替换,该表在所有含引擎调用的 skill 里逐字一致:

| verb | lite 降级 |
|---|---|
| `read-config` | `cat` 主仓根的 `.speccode/config.json`(缺失 = 未初始化) |
| `write-config` | 仅 init / reset:手写或手改 config;没有其他可用的写 verb |
| `plugin-root` | 宿主报告的 skill 目录的上两级 |
| `default-branch` | `git symbolic-ref --short refs/remotes/origin/HEAD`,再本地 `main`,再本地 `master`,都没有则 `main` |
| `run-hook` | 静默跳过(hook 本就只警告) |
| `backup-config` | `cp` config 为 `config.json.bak.<timestamp>`(时间戳与引擎同格式,只保留最新 5 份,config 不存在则跳过) |
| `query-pr`、`repo-merge-config`、`new-branch-id`、`parse-branch` | **编排不可用**——依赖之的命令中止并指路安装(仅 init 跳过 squash 探测后继续) |

`worktree_dir` 不需要一行:命令直接从 config 读它(缺省 `.speccode/worktrees`),有无引擎都一样。

逐命令:

| 命令 | 完整引擎 | lite(无引擎) |
|---|---|---|
| `init` | 经引擎写 config、备份、探测 squash 设置 | 运行:手写最小 config、`cp` 备份、PR 工具由 `git remote get-url origin` + `command -v` 判定;跳过 squash 探测 |
| `reset` | 经引擎读取、备份并改写 config | 运行:`cp` 备份,config 手改 |
| `exploring` | 触发 `onExplored` hook;解析主干名 | 运行(hook 跳过;主干名按锚点段降级) |
| `creating-feature`、`creating-worktree` | 编号命名、分支解析 | **中止**——需要 `new-branch-id` / `parse-branch` |
| `proposing`、`brainstorming`、`writing-plans`、`applying`、`executing-plans`、`subagent-driven-development`、`syncing`、`archiving`、`requesting-code-review`、`receiving-code-review` | 分支绑定、hooks(`brainstorming`、`executing-plans`、`subagent-driven-development` 与 `requesting-code-review` 另经 `plugin-root` 取内置模板) | 运行:分支用普通 `git rev-parse --abbrev-ref HEAD` 绑定;hooks 跳过;`plugin-root` 降级为 skill 目录 |
| `dispatching-parallel-agents`、`test-driven-development`、`systematic-debugging`、`verification-before-completion` | 经 `plugin-root` 取内置模板(`test-driven-development`、`systematic-debugging`),或零引擎调用(`dispatching-parallel-agents`、`verification-before-completion`) | 运行:`plugin-root` 降级为 skill 目录 |
| `testing` | `default-branch`、hooks | 运行:核心是纯 git |
| `finishing-worktree` | 分支解析(落地目标取自分支名);squash 与清理是纯 git | **中止** |
| `finishing-feature` | 分支解析、PR;清理是纯 git | **中止** |
| `status` | `default-branch` 等 | 运行,输出与完整模式相同 |

四个中止命令打印 `本命令依赖编排引擎(<原因>),lite 模式不可用;已中止,未做任何改动`,原因对该命令如实(分支编号,finishing-feature 另需 PR),不做任何 git 改动,也不提供半手动的 worktree 或 PR 路径——半截的编排事后无法收尾。

### 无状态引擎的升级要点

未发布的这次重构是破坏性的;细节见 CHANGELOG 各条:

- `.speccode/state/` 与 `.speccode/memory/` 不再被读写。遗留目录无害;`/speccode:reset` 会询问是否删除,也可以手工删。
- `creating-feature` 是**所有**变更的入口;`creating-worktree` 在 feature worktree 内从 feature 分支切出子变更分支。
- `finishing-worktree` 本地落到 feature 分支(不发 PR);`finishing-feature` 为每个 feature 开唯一的 PR 到 trunk。
- `config.language` 已退役;`init` 不再询问。
- 仓内的 `speccode/knowledge/` 知识集已失效;还想保留的内容请搬进你的指令文件或外部记忆组件。
- MCP 契约版本自上个发布版起升了三次(1 → 4):知识集、state、memory 与便利类 tool 现在回应 `unknown tool`;确切清单见 CHANGELOG。

## 12. 理念

speccode 的方法论命令继承五条工作理念:

1. **测试驱动**
2. **系统化优于临时发挥**
3. **降低复杂度**
4. **证据优于断言**
5. **不要过度自信(不确定先询问)**

## 13. 未解决问题

- **Windows 未支持**:当前实现只覆盖 macOS / Linux,不处理 Windows 路径分隔符、shell 差异等问题(见 R8)。是否需要在每个命令文件里重复标注「仅 macOS / Linux」,还是只在一处统一说明——目前倾向于只在本文档(本节 + 文首依赖块)集中说明,不在每个命令 markdown 文件里重复。

## 14. ⚠ 重要警告

`.speccode/` 目录在用户项目中**不会被 git 跟踪,也不会被加入 `.gitignore`**——这是插件的显式设计决策(speccode 与 git 原生机制解耦,所有跟踪管理都走显式命令,不代用户修改 `.gitignore`)。

**这意味着**:如果你在该仓库执行 `git clean -fdx`,`.speccode/config.json`、其备份、`sdd/`、`brainstorm/` 全部会被当作「未跟踪/被忽略文件」一并删除,直接丢失当前的 speccode 配置与 SDD / brainstorm 工件(对应风险 R4)。任何需求的进度都**不会**丢:清单与 `Speccode-Sub` trailer 都 tracked 在 `speccode/` 里。

`git clean -fd`(不带 `-x`)稍微温和:`sdd/` 因插件自写的 `.gitignore`(内容 `*`)而被判定为 ignored,`-fd` 不伤它;但 `config.json` 与 `config.json.bak.*` 仍是普通 untracked 文件,**`-fd` 一样会删除**。

**建议**:

- 执行 `git clean` 系列命令前,先确认 `-x` 与 `-f` 的作用范围;必要时用 `git clean -n` 先 dry-run,或显式排除 `.speccode/` 路径。
- 如果确实丢失了 `config.json`,重新执行 `/speccode:init` 即可重建。别的都不需要重建:feature 的进度读自它的清单与 trailer,两者都是 tracked 的。
`````


Run: `wc -l docs/DESIGN.md docs/DESIGN_CN.md | head -2`
Expected: 两版行数相同(各 359 行)。

Run: `T=$(mktemp -d /tmp/speccode-led-run.XXXXXX); TMPDIR="$T" node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '; rm -rf "$T"`
Expected: `tests 263`、`pass 260`、`fail 3`(只剩 demo tape / GIF、CONTRIBUTING 与 support、AGENTS.md 三处)。

- [x] **Step 2: 提交**

```bash
git add docs/DESIGN.md docs/DESIGN_CN.md
git commit -m "docs: DESIGN EN/CN describe the state-less engine - 23 commands, two-layer topology, checklist as the bookkeeping (replaces the memory section), full engine vs lite mode per command, risks R1-R15" -- docs/DESIGN.md docs/DESIGN_CN.md
```

---

### Task 6: demo 重录

**Files:**
- Replace: `docs/assets/demo.tape`;Create: `docs/assets/demo.sh`(会话脚本);Regenerate: `docs/assets/demo.gif`

- [x] **Step 1: 落成会话脚本与 tape,并用 vhs 渲染**

把下面两个代码块分别落成 `docs/assets/demo.sh`(新建)与 `docs/assets/demo.tape`(整文件覆盖),在 worktree 根运行 `vhs docs/assets/demo.tape`(需要 vhs + ttyd + ffmpeg;本机已装)。除开头 source 会话脚本的一行外,录制期间不键入任何输出文本或辅助命令:每条「命令」是会话脚本里斜杠命名的 shell 函数。渲染不在 worktree 留下任何文件。

`````bash
# demo.sh — the scripted session behind docs/assets/demo.gif (sourced by docs/assets/demo.tape)
# Every "command" is a slash-named shell function: after Enter it rewrites its own line into the
# prompt shape, then prints the output. Nothing is typed into the recording except the real commands, plus the one-line setup.
# The outputs match the transcript of both READMEs; the applying line is a static hint line, never typed.
# No version and no test count appears in the picture; arrows are spelled -> (the font lacks U+2192).
export PS1='\$ '
function /speccode:init() { printf '\033[A\033[2K$ /speccode:init\n'; printf '\033[32m✓\033[0m config ready: pr_tool=gh, worktree_dir=.speccode/worktrees\n'; }
function /speccode:creating-feature() { printf '\033[A\033[2K$ /speccode:creating-feature\n'; printf '\033[32m✓\033[0m feature/7c3e9b1a-checkout-api in its own worktree, checklist committed\n'; }
function /speccode:creating-worktree() { printf '\033[A\033[2K$ /speccode:creating-worktree\n'; printf '\033[32m✓\033[0m worktree/7c3e9b1a-checkout-api in its own worktree, baseline tests green\n'; }
function /speccode:proposing() { printf '\033[A\033[2K$ /speccode:proposing\n'; printf '\033[32m✓\033[0m proposal/design/specs/tasks committed on save\n$ /speccode:applying  \033[32m✓\033[0m implemented, ticked, reviewed\n'; }
function /speccode:status() { printf '\033[A\033[2K$ /speccode:status\n'; printf '  feature/7c3e9b1a-checkout-api   1 sub-change · in_progress · no pending confirmations\n'; }
function /speccode:finishing-worktree() { printf '\033[A\033[2K$ /speccode:finishing-worktree\n'; printf '\033[32m✓\033[0m squashed with Speccode-Sub trailer, checklist row -> done\n'; }
function /speccode:finishing-feature() { printf '\033[A\033[2K$ /speccode:finishing-feature\n'; printf '\033[32m✓\033[0m checklist archived, PR opened -> main\n'; }
clear
`````


`````text
# demo.tape — speccode README「See It in Action」GIF 源文件
# 重生成:vhs docs/assets/demo.tape(仓库根执行;需 vhs + ttyd + ffmpeg)
# 诚实级别:脚本化会话重放,README 两版的 caption 明示 condensed;transcript 的每一行都能在末帧看到(applying 一行是 proposing 输出里的静态提示行,不键入)
# 约束:画面内容不含版本号与测试数量字面量;命令顺序与 README 的 console 块一致
# 实现注记:除 Setup source 会话脚本的一行外,录制期间不键入任何输出文本或辅助命令——
#   每条「命令」是会话脚本 docs/assets/demo.sh 里斜杠命名的 shell 函数,回车后把自己那一行重写成提示符形态再打印输出;
#   vhs 0.11 的字符串里不能内嵌双引号,Hide 也不隐藏键入;箭头字形(U+2192)字体缺字形,一律用 ->。
# 清理:渲染不在 CWD 留下任何文件
Output docs/assets/demo.gif

Set FontSize 18
Set Width 1150
Set Height 800
Set Padding 42
Set Margin 0
Set LineHeight 1.3
Set Framerate 24
Set Theme "TokyoNight"
Set TypingSpeed 35ms
Set CursorBlink false
Set Shell "bash"

# Setup:最小提示符 + 会话脚本里的 7 个「命令」函数(1ms 快速键入,脚本末尾 clear)
Type@1ms ". docs/assets/demo.sh" Enter
Sleep 400ms

# 1. init
Type@35ms "/speccode:init" Enter
Sleep 1400ms

# 2. creating-feature(编号 feature worktree + 清单)
Type@35ms "/speccode:creating-feature" Enter
Sleep 1500ms

# 3. creating-worktree(从 feature 切出子变更)
Type@35ms "/speccode:creating-worktree" Enter
Sleep 1500ms

# 4. proposing → applying → requesting-code-review(文档流,压缩为两行)
Type@35ms "/speccode:proposing" Enter
Sleep 1700ms

# 5. status(只读、按位置自适应)
Type@35ms "/speccode:status" Enter
Sleep 1700ms

# 6. finishing-worktree(本地 squash + trailer)
Type@35ms "/speccode:finishing-worktree" Enter
Sleep 1500ms

# 7. finishing-feature(单 PR → trunk;末帧是整段会话的总结,多停一会儿)
Type@35ms "/speccode:finishing-feature" Enter
Sleep 4s
`````


Run: `vhs docs/assets/demo.tape; echo "exit=$?"; file docs/assets/demo.gif; ls -la docs/assets/demo.gif | awk '{print $5}'; ls -d d d1 d2 d3 d4 d5 d6 d7 2>/dev/null | wc -l`
Expected: `exit=0`;`docs/assets/demo.gif: GIF image data, version 89a, 1150 x 800`;大小 > 100000 字节;最后一行 `0`(没有 fixture 残留)。若 vhs 不可用(渲染失败):MUST 停下报告,不要提交旧 GIF 冒充新 demo。

Run: `T=$(mktemp -d /tmp/speccode-led-run.XXXXXX); TMPDIR="$T" node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '; rm -rf "$T"`
Expected: `tests 263`、`pass 261`、`fail 2`(只剩 CONTRIBUTING / support 的退役词汇与 AGENTS.md)。

- [x] **Step 2: 提交**

```bash
git add docs/assets/demo.tape docs/assets/demo.sh docs/assets/demo.gif
git commit -m "docs: re-record the demo for the state-less flow - init, creating-feature, creating-worktree, the document flow, status, finishing-worktree, finishing-feature; the session script types nothing but the real commands" -- docs/assets/demo.tape docs/assets/demo.sh docs/assets/demo.gif
```

---

### Task 7: AGENTS.md、CONTRIBUTING、开发流程 skill、host-mapping、CHANGELOG

**Files:**
- Modify: `AGENTS.md`、`CONTRIBUTING.md`、`support/speccode-workflow/SKILL.md`、`references/host-mapping/README.md` / `codex.md` / `kimi-code.md` / `opencode.md` / `pi.md` / `zcode.md`、`CHANGELOG.md`

- [x] **Step 1: 运行开发文档脚本**

把下面代码块落成 `/tmp/led-devdocs.py`,在 worktree 根运行 `python3 /tmp/led-devdocs.py .`。

`````python
# -*- coding: utf-8 -*-
"""led-devdocs.py — the development and auxiliary documents of lite-engine-docs: AGENTS.md, CONTRIBUTING.md, the repo's
own dev-workflow skill, the host-mapping upgrade notes, CHANGELOG.md. Every anchor must match exactly once; nothing is
written unless all of them do. usage: led-devdocs.py <worktree-root>"""
import sys, os, glob
root = sys.argv[1]
fails = []; out = {}
def rd(rel): return out.get(rel) or open(os.path.join(root, rel), encoding='utf-8').read()
def rep(rel, old, new, what):
    s = rd(rel); n = s.count(old)
    if n != 1: fails.append(f'{what}: found {n}'); return
    out[rel] = s.replace(old, new)

A = 'AGENTS.md'
rep(A, "(定位、命令快速参考表、双层分支拓扑图、风险 R1-R13)。README / DESIGN 中 state、memory、对账的相关内容待 `lite-engine-docs` 重写,其间以本文与 `speccode/spec/` 为准。",
       "(定位、命令快速参考表、双层分支拓扑图、清单即簿记、完整引擎与 lite 模式、风险 R1-R15)。门面文档(README ×2、DESIGN ×2、CONTRIBUTING、`support/`)由 `tests/docs-alignment.test.mjs` 守卫:README / DESIGN 两版逐段对齐、四份命令表恰为 23 个命令、六处均不含退役词汇与版本号 / 测试数量字面量、四份门面文档每条链接可解析、hooks 表与各 skill 的调用点一致。", 'AGENTS: design pointer')
rep(A, "命令层通过 `write-config` verb 间接调用,**绝不手写 JSON 文件**。", "命令层通过 `write-config` verb 间接调用,**绝不手写 JSON 文件**(唯一例外:lite 模式下 init / reset 按锚点段手写或手改 config,见下方「lite 边界」)。", 'AGENTS: atomic write names the lite exception')
rep(A, "MCP 前端的等效形式是 tool 参数 `payload`;两前端对同一 payload 的落盘结果一致。\n",
       "MCP 前端的等效形式是 tool 参数 `payload`;两前端对同一 payload 的落盘结果一致。\n"
       "- **lite 边界**:只有 creating-feature / creating-worktree / finishing-worktree / finishing-feature 四个命令在无引擎时中止,拒绝语按命令如实,只列引擎能力(分支编号;finishing-feature 另需 PR——清理按 `worktree_dir` 的路径规则进行,是纯 git);其余命令可用:带锚点段的经降级表降级,零引擎调用的 skill 本就无锚点(status、testing、init、reset 在 lite 下完整运行:init 跳过 squash 探测,reset 手改 config)。锚点段 9 行(`write-config` 行的手写例外为「仅 init / reset」,`backup-config` → `cp` 降级行带与引擎同格式的时间戳)在 21 个 skill 逐字一致;`<worktree_dir>` 不在降级表里。引擎终集 11 个 verb(`backup-config` / `contract-version` / `default-branch` / `new-branch-id` / `parse-branch` / `plugin-root` / `query-pr` / `read-config` / `repo-merge-config` / `run-hook` / `write-config`)、10 个 MCP tool、契约版本 4;`<worktree_dir>` 由命令直接读 config(缺省 `.speccode/worktrees`),没有 verb——引擎模式与 lite 同一规则。\n", 'AGENTS: lite bullet')

K = 'CONTRIBUTING.md'
rep(K, "1. `/speccode:exploring` — think on trunk; conclusions land in session memory.\n2. `/speccode:creating-worktree` — cut a `<type>/<slug>` worktree branch from `main` (the single entry for normal requirements).\n3. `/speccode:proposing` — land the four proposal docs and set the tier (1/2/3).\n4. Tier 1:",
       "1. `/speccode:exploring` — think on trunk; conclusions stay in the session context and become checklist material.\n2. `/speccode:creating-feature` — the entry for every change: a numbered feature branch in its own worktree with a tracked checklist.\n3. `/speccode:creating-worktree` — inside the feature worktree, cut the sub-change branch (`worktree/<id>-<title>`).\n4. `/speccode:proposing` — land the four proposal docs and set the tier (1/2/3).\n5. Tier 1:", 'CONTRIBUTING: steps 1-4')
rep(K, "5. `/speccode:requesting-code-review` → `/speccode:receiving-code-review`.\n6. `/speccode:syncing` → `/speccode:archiving` → `/speccode:finishing-worktree` (single PR to `main`). Large requirements opt in via `/speccode:creating-feature` / `/speccode:finishing-feature` at both ends.\n",
       "6. `/speccode:requesting-code-review` → `/speccode:receiving-code-review`.\n7. `/speccode:syncing` → `/speccode:archiving` → (optional `/speccode:testing`) → `/speccode:finishing-worktree` (local squash onto the feature branch) → `/speccode:finishing-feature` (the single PR to `main`, for every feature).\n", 'CONTRIBUTING: steps 5-7')
rep(K, "Bumping `.claude-plugin/plugin.json` `version` MUST be in the same commit/PR as the matching `CHANGELOG.md` section.",
       "Bumping the version (`package.json`, `.claude-plugin/plugin.json` and `.zcode-plugin/plugin.json` stay in sync) MUST be in the same commit/PR as the matching `CHANGELOG.md` section.", 'CONTRIBUTING: bump')

W = 'support/speccode-workflow/SKILL.md'
rep(W, "→ /speccode:creating-worktree(普通需求唯一入口,<type>/<slug> 从 trunk 切出)\n",
       "→ /speccode:creating-feature(所有变更的入口:编号 feature worktree + 清单;单子变更沿用父标题,大需求预填多行)\n→ /speccode:creating-worktree(在 feature worktree 内切出 worktree/<编号>-<标题> 子变更分支)\n", 'workflow skill: chain head')
rep(W, "→ /speccode:finishing-worktree(按 merge_target 路由:trunk 目标 → 单 PR 直通 trunk;集成分支目标 → 本地 squash 汇入)\n",
       "→ [/speccode:testing 可选:真实合并进一次性测试分支]\n→ /speccode:finishing-worktree(确认门禁 + 测试门禁 → 带 Speccode-Sub trailer 本地 squash 到 feature 分支,清单行翻 done)\n→ /speccode:finishing-feature(门禁 → 归档清单 → feature 分支单 PR 直通 trunk;每个 feature 都经过)\n", 'workflow skill: chain tail')
rep(W, "- **大需求 opt-in**:两端加 `/speccode:creating-feature`(切集成分支 + 登记父实体 state)与 `/speccode:finishing-feature`(children 全 completed 门禁,集成分支 → trunk 终局单 PR);普通需求不经过这两个命令。\n- 「单 PR 直通 trunk」是 finishing-worktree 按 merge_target 路由的行为,不是 finishing-feature 的;finishing-feature 只服务大需求终局。\n",
       "- 所有需求同一形态:feature worktree 只放清单,子变更分支放实现;没有注册表,身份与进度从分支名、清单、`Speccode-Sub` trailer 与 `git worktree list` 推导。\n- 「单 PR 直通 trunk」是 finishing-feature 的行为(所有 feature);finishing-worktree 只做本地 squash,不发 PR。\n", 'workflow skill: bullets')
rep(W, "release bump 类 chore 走 proposing 轻档(空 delta,design.md/specs/ 可省;空 delta 轻档专属 Tier 1)→ `/speccode:applying` → syncing → archiving 链路,不再零文档直提。", "release bump 类 chore 与其它变更走同一链路(creating-feature → creating-worktree 入口,finishing-worktree → finishing-feature 收尾),其中文档侧走 proposing 轻档(空 delta,design.md/specs/ 可省;空 delta 轻档专属 Tier 1)→ `/speccode:applying` → syncing → archiving,不再零文档直提。", 'workflow skill: the release chore follows the same chain')
rep(W, "bump `.claude-plugin/plugin.json` `version` 的提交**必须同步更新** `CHANGELOG.md`",
       "bump 版本(`package.json`、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json` 三处同步)的提交**必须同步更新** `CHANGELOG.md`", 'workflow skill: bump')

NOTE = "升级提示:契约版本 4 起引擎只保留 11 个 verb(10 个 MCP tool),此前版本多出的 tool(契约 3 的三个便利类,以及更早的 state / memory 与知识集类)已退役——硬编码了旧 tool 名的宿主配置会收到 `-32602 unknown tool`;契约版本见 `node bin/speccode.mjs contract-version`,现行 tool 清单见 MCP `tools/list` 与设计文档 §11。\n"
for path in sorted(glob.glob(os.path.join(root, 'references/host-mapping/*.md'))):
    rel = os.path.relpath(path, root)
    if rel.endswith('README.md'): continue
    s = rd(rel)
    lines = s.split('\n'); idx = [i for i, l in enumerate(lines) if l.startswith('npm 包 `speccode` 当前**待首次发布**')]
    if len(idx) != 1: fails.append(f'{rel}: npm pending line found {len(idx)}'); continue
    lines[idx[0] + 1:idx[0] + 1] = ['', NOTE.rstrip('\n'), '']   # its own paragraph
    out[rel] = '\n'.join(lines)

rep('references/host-mapping/README.md', '宿主原生 agent 的 tools 使用;skills 裸调链路仍需 PATH;npm 形态待首次发布)。', '宿主原生 agent 的 tools 使用;skills 裸调链路仍需 PATH;npm 形态待首次发布;契约版本 4 起 10 个 tool,硬编码了旧 tool 名的配置会收到 `-32602 unknown tool`,见各文档「MCP 注册」节的升级提示)。', 'host-mapping README: upgrade pointer')

C = 'CHANGELOG.md'
rep(C, '## [Unreleased]\n\n', """## [Unreleased]

- Removed: **BREAKING** 三个便利 verb 与同名 MCP tool——`resolve-speccode-dir` / `resolve-worktree-dir` / `detect-remote` 删除(verb 14 → 11,tool 13 → 10,`CONTRACT_VERSION` 3 → 4):它们的逻辑是一条 git 命令或一次字段读取,回到命令正文——`speccodeDir` = `<主仓根>/.speccode`,`<worktree_dir>` 直接读 config 的 `worktree_dir`(缺省 `.speccode/worktrees`;空串或纯空白不再折叠成缺省,而是报错并提示修正),pr_tool 由 `git remote get-url origin` 与 `command -v` 判定;随之删除失去调用方的 `resolveWorktreeDir` / `worktreeDirIgnoreState` / `isPathInside` / `DEFAULT_WORKTREE_DIR` / `detectPrToolFromUrl` / `isInstalled`。升级路径:硬编码了这三个 tool 名的 MCP 配置改为读 config 或直接用 git;lite 锚点段换一行、改一行(`resolve-worktree-dir` 降级行删除;补上一直缺失的 `backup-config` → `cp` 降级行,时间戳与引擎同格式;`write-config` 的手写例外从「仅 init」扩到 reset),仍为 9 行。
- Changed: 门面文档四份按无 state 引擎重写——README EN/CN(15 段;Install 段新增「能力 × 完整引擎 / lite」速览表并深链设计文档 §11;Quickstart、工作流、命令速览、拓扑图、对比表、transcript 全部按现行流程)与 DESIGN EN/CN(§1–§14 节号不变;§8「memory」原位替换为「清单即簿记」;§11 新增「完整引擎与 lite 模式」按命令详表与升级要点;风险表 R2 / R9 / R12 标注退役、新增 R14 / R15;§7 更正为「未知事件名不运行,返回 `ok: true` 并带 `warning`」——旧文误写为拒绝);demo GIF 按新流程重录——tape 除开头 source 会话脚本的一行外只键入真命令,输出来自会话脚本 `docs/assets/demo.sh`(斜杠命名的 shell 函数),录制期间不再键入任何输出文本或辅助命令。
- Changed: 四个编排命令的 lite 拒绝语按命令如实,只列引擎能力(creating-feature / creating-worktree / finishing-worktree「分支编号」,finishing-feature「分支编号 / PR」;「清理」不再列为依赖——它只按 `worktree_dir` 的路径规则进行,是纯 git);十个载荷里带 `<W>` 的命令(八个文档流命令与 requesting-code-review / receiving-code-review——后两者的 `<F>` 同样一直没有定义)在绑定分支处定义 `<W>` = 当前分支;init 的下一步提示改指 `/speccode:creating-feature`;reset 的在飞检查拒绝语同时指明 finishing-feature;init 与 creating-feature 在 `worktree_dir` 位于仓库内且未被忽略时建议加入 `.gitignore`(判定法:`git -C <主仓根> check-ignore -q '<worktree_dir>/'`);init 在 lite 下跳过 squash 探测,reset 在 lite 下手改 config——此前这两条路径在正文里都没有写。CONTRIBUTING、开发流程 skill、host-mapping 的升级提示同步。
- Added: `tests/docs-alignment.test.mjs`——门面文档守卫(README / DESIGN 两版逐段对齐、命令表恰为 23 个命令、不含退役词汇与版本号 / 测试数量字面量、Install 段的 lite 速览表与深链、demo 三件套与 transcript 一致、四份文档的每条链接可解析、hooks 表的事件与触发命令对到引擎枚举与各 skill 的 `run-hook` 调用点、基础工作流的命令序列中英一致);`tests/lite-engine-docs.test.mjs`——引擎终集与 prose 替代的钉子。

""", 'CHANGELOG: entries')

if fails:
    print('NOT WRITTEN — anchor failures:'); [print('  !!', f) for f in fails]; sys.exit(1)
for rel, s in out.items(): open(os.path.join(root, rel), 'w', encoding='utf-8').write(s)
print('dev docs ok; touched:', ', '.join(sorted(out)))
`````


Run: `python3 /tmp/led-devdocs.py .`
Expected: `dev docs ok; touched: AGENTS.md, CHANGELOG.md, CONTRIBUTING.md, references/host-mapping/README.md, references/host-mapping/codex.md, references/host-mapping/kimi-code.md, references/host-mapping/opencode.md, references/host-mapping/pi.md, references/host-mapping/zcode.md, support/speccode-workflow/SKILL.md`。

Run: `T=$(mktemp -d /tmp/speccode-led-run.XXXXXX); TMPDIR="$T" node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '; rm -rf "$T"`
Expected: `tests 263`、`pass 263`、`fail 0`。

Run: `TMPDIR=$(mktemp -d /tmp/speccode-led-run.XXXXXX) node --test tests/lite.test.mjs tests/skill-frontmatter.test.mjs 2>&1 | grep -E '^ℹ (pass|fail) '`
Expected: `pass 9`、`fail 0`。

- [x] **Step 2: 提交**

```bash
git add AGENTS.md CONTRIBUTING.md support/speccode-workflow/SKILL.md references/host-mapping/README.md references/host-mapping/codex.md references/host-mapping/kimi-code.md references/host-mapping/opencode.md references/host-mapping/pi.md references/host-mapping/zcode.md CHANGELOG.md
git commit -m "docs: AGENTS.md, CONTRIBUTING, the dev-workflow skill and the host-mapping notes follow the state-less engine; CHANGELOG records the verb retirement, contract 4 and the facade rewrite" -- AGENTS.md CONTRIBUTING.md support/speccode-workflow/SKILL.md references/host-mapping/README.md references/host-mapping/codex.md references/host-mapping/kimi-code.md references/host-mapping/opencode.md references/host-mapping/pi.md references/host-mapping/zcode.md CHANGELOG.md
```

---

### Task 8: 提交树复核与清扫

- [x] **Step 1: 提交树复核**

Run: `GIT_OPTIONAL_LOCKS=0 git diff --stat ed0cd08..HEAD -- lib bin | tail -1; GIT_OPTIONAL_LOCKS=0 git diff --name-only ed0cd08..HEAD -- speccode/spec | wc -l; GIT_OPTIONAL_LOCKS=0 git diff --name-only ed0cd08..HEAD -- skills | wc -l`
Expected: lib 改动恰为 5 个文件、`bin/` 不动;`0`(`speccode/spec/` 由 syncing 改);`21`(锚点段所在的 21 个 skill,正文改动都在其中)。

Run: `node bin/speccode.mjs contract-version --cwd . && node bin/speccode.mjs resolve-worktree-dir --cwd .; echo "exit=$?"`
Expected: 输出含 `"contractVersion":4`;第二条输出 `{"ok":false,"error":"unknown verb: resolve-worktree-dir"}`、`exit=1`。

Run: `git status --porcelain | wc -l`
Expected: `0`(渲染 fixture 已清理、`/tmp` 脚本不在仓库内)。

- [x] **Step 2: 全量与清扫**

Run: `T=$(mktemp -d /tmp/speccode-led-run.XXXXXX); TMPDIR="$T" node --test ./tests/*.test.mjs 2>&1 | grep -E '^ℹ (pass|fail|tests) '; rm -rf "$T"`
Expected: `tests 263`、`pass 263`、`fail 0`。

Run: `rm -f /tmp/led-tests.py /tmp/led-engine.py /tmp/led-skills.py /tmp/led-devdocs.py; find "${TMPDIR:-/tmp}" -maxdepth 1 -name 'speccode-repo-*' -mmin +1 -exec rm -rf {} + 2>/dev/null; ls d d1 d2 d3 d4 d5 d6 d7 2>/dev/null | wc -l`
Expected: 无输出,最后一个数字为 `0`。

把 Step 1–2 的实际输出写入任务完成注记;任一项不符预期即停下报告,不自行扩大改动范围。
