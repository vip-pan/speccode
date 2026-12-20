// docs-alignment.test.mjs — the facade documents (README EN/CN, DESIGN EN/CN) describe the current architecture,
// the two language versions stay structurally aligned, and nothing hardcodes versions or test counts.
// Before lite-engine-docs these documents were guarded by nothing and had drifted behind every unreleased change.
// The file also pins the CHANGELOG itself — its link references, its newest released section against the manifests,
// and its released sections against their tags (the three CHANGELOG guards further down).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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

// The version the three manifests carry, and the CHANGELOG as one entry per version heading, newest first
// ([Unreleased] included while it has a heading of its own) — read the same way by the no-version guard below and
// by the CHANGELOG guards further down
const MANIFESTS = ['package.json', '.claude-plugin/plugin.json', '.zcode-plugin/plugin.json'];
const manifestVersions = () => new Set(MANIFESTS.map((rel) => JSON.parse(read(rel)).version));
const changelogSections = (md = read('CHANGELOG.md')) => md.split(/^## /m).slice(1).filter((s) => s.startsWith('['));

test('the facade documents hardcode no version and no test count', () => {
  // every x.y.z literal is a version of something: the only one allowed is the third-party methodology port
  const THIRD_PARTY = ['6.2.0'];
  const versions = manifestVersions();
  // not `{ ...README, ...DESIGN }`: both maps have the keys en/cn and the spread would drop the READMEs
  for (const [name, text] of [['README.md', README.en], ['README_CN.md', README.cn], ['docs/DESIGN.md', DESIGN.en], ['docs/DESIGN_CN.md', DESIGN.cn], ['CONTRIBUTING.md', read('CONTRIBUTING.md')], ['support/speccode-workflow/SKILL.md', read('support/speccode-workflow/SKILL.md')]]) {
    for (const v of versions) assert.ok(!text.includes(v), `${name} does not hardcode the plugin version ${v}`);
    for (const m of text.matchAll(/(?<!\d)\d+\.\d+\.\d+(?![\d.])/g)) assert.ok(THIRD_PARTY.includes(m[0]), `${name} carries a version literal: ${m[0]}`);
    for (const m of text.matchAll(/\b\d{2,}\/\d{2,}\b/g)) assert.fail(`${name} looks like a test count: ${m[0]}`);
    for (const m of text.matchAll(/\b\d+\s*(passing\s+|failing\s+)?(tests?|test cases)\b|\d+\s*个\s*(测试(用例)?|用例)/g)) assert.fail(`${name} looks like a test count: ${m[0]}`);
  }
  const sections = changelogSections();
  // the release discipline the spec states: a version bump never lands without its CHANGELOG section
  for (const v of versions) assert.ok(sections.some((s) => s.startsWith(`[${v}]`)), `the CHANGELOG carries the section of version ${v}`);
  // the one version statement the design document makes is derived, not typed (contractUpgradeProblems below)
  assert.deepEqual(contractUpgradeProblems({ sections, design: DESIGN, contractVersion: CONTRACT_VERSION }), []);
});

// The one version statement the design document makes is derived, not typed: its contract-upgrade sentence must
// agree with the CHANGELOG. One entry per version heading, newest first; the bumps counted are those under
// [Unreleased] while it records any, otherwise those of the newest release — the same entries once they are
// finalized under a version heading. Pure: the real-file test above and the state table below both call it.
const bumpsIn = (text) => [...text.matchAll(/(?:契约版本|`CONTRACT_VERSION`) (\d+) → (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]).sort((a, b) => a[0] - b[0]);
const upgradeSentence = (md) => md.split('\n').find((l) => /contract version was (?:raised|not raised)\b|MCP 契约版本相对/.test(l)) ?? '';
const COUNT_WORDS = { en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], cn: ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'] };

function contractUpgradeProblems({ sections, design, contractVersion }) {
  const problems = [];
  const [newest = ''] = sections;
  const unreleased = newest.startsWith('[Unreleased]');
  const underUnreleased = unreleased ? bumpsIn(newest) : [];
  const bumps = underUnreleased.length >= 1 ? underUnreleased : bumpsIn(sections[unreleased ? 1 : 0] ?? '');
  if (bumps.length < 1) {
    // a release that did not touch the contract: the sentence must say so, not repeat the previous count
    const saysNotRaised = { en: /was not raised since the previous release/.test(upgradeSentence(design.en)), cn: /未升/.test(upgradeSentence(design.cn)) };
    for (const [lang, ok] of Object.entries(saysNotRaised)) {
      if (!ok) problems.push(`${lang}: the CHANGELOG records no contract bump, so the upgrade sentence must say the contract version was not raised since the previous release`);
    }
    // … and the last bump the CHANGELOG records must still end at the engine's contract version: an engine bump
    // that never reached the CHANGELOG would otherwise pass unnoticed behind a "not raised" sentence
    const onRecord = sections.flatMap(bumpsIn).sort((a, b) => a[0] - b[0]).at(-1)?.[1];
    if (onRecord !== undefined && onRecord !== contractVersion) {
      problems.push(`the newest contract bump on record ends at ${onRecord}, not at the engine's contract version ${contractVersion}`);
    }
    return problems;
  }
  if (bumps === underUnreleased) {
    // the first unreleased bump continues where the newest release stopped (nothing to continue from after a
    // release without bumps)
    const previousEnd = bumpsIn(sections[1] ?? '').at(-1)?.[1];
    if (previousEnd !== undefined && bumps[0][0] !== previousEnd) {
      problems.push(`the first unreleased contract bump starts at ${bumps[0][0]} but the newest release ends at ${previousEnd}`);
    }
  }
  bumps.forEach(([, to], i) => { if (to !== bumps[0][0] + i + 1) problems.push(`contract bump ${i + 1} steps by one`); });
  if (bumps.at(-1)[1] !== contractVersion) problems.push('the bumps end at the engine\'s contract version');
  const [first] = bumps[0], times = bumps.length;
  if (times >= COUNT_WORDS.en.length) { problems.push('the count words cover the number of bumps'); return problems; }
  for (const [lang, md] of Object.entries(design)) {
    const sentence = upgradeSentence(md);
    if (!sentence.includes(`(${first} → ${contractVersion})`)) problems.push(`${lang}: the upgrade sentence spans ${first} → ${contractVersion} as the CHANGELOG records`);
    const counted = lang === 'en' ? sentence.includes(times === 1 ? 'raised once' : `raised ${COUNT_WORDS.en[times]} times`) : sentence.includes(`升了${COUNT_WORDS.cn[times]}次`);
    if (!counted) problems.push(`${lang}: the upgrade sentence counts the ${times} bumps`);
  }
  return problems;
}

test('the contract-upgrade guard decides every CHANGELOG state it can meet', () => {
  // one synthetic section per version heading; the bump line copies the real CHANGELOG's wording
  const changelogSection = (name, bumps = []) => [name, ...bumps.map(([from, to]) => `- Removed: 便利类 tool 删除(契约版本 ${from} → ${to})。`)].join('\n');
  const said = (en, cn) => ({ en: `- ${en}`, cn: `- ${cn}` });
  const raised3 = said('The MCP contract version was raised three times since the previous release (1 → 4): …', 'MCP 契约版本相对上一个发布版升了三次(1 → 4):…');
  const raised2 = said('The MCP contract version was raised two times since the previous release (1 → 4): …', 'MCP 契约版本相对上一个发布版升了两次(1 → 4):…');
  const notRaised = said('The MCP contract version was not raised since the previous release: …', 'MCP 契约版本相对上一个发布版未升:…');
  const saidOnce = (from, to) => said(`The MCP contract version was raised once since the previous release (${from} → ${to}): …`, `MCP 契约版本相对上一个发布版升了一次(${from} → ${to}):…`);
  const run = (sections, design, contractVersion) => contractUpgradeProblems({ sections, design, contractVersion });
  const three = changelogSection('[9.9.9] - 2026-12-03', [[1, 2], [2, 3], [3, 4]]);
  const none = changelogSection('[9.9.8] - 2027-01-05');
  const unreleased = (bumps) => changelogSection('[Unreleased]', bumps);
  const NOT_RAISED = 'the CHANGELOG records no contract bump, so the upgrade sentence must say the contract version was not raised since the previous release';
  // just released: [Unreleased] records no bump, the newest release records three
  assert.deepEqual(run([unreleased(), three, none], raised3, 4), []);
  assert.deepEqual(run([unreleased(), three, none], raised2, 4), [`en: the upgrade sentence counts the 3 bumps`, `cn: the upgrade sentence counts the 3 bumps`]);
  // a release that did not touch the contract: the old count is stale, the sentence must say the version was not raised
  assert.deepEqual(run([unreleased(), none, three], notRaised, 4), []);
  assert.deepEqual(run([unreleased(), none, three], raised3, 4), [`en: ${NOT_RAISED}`, `cn: ${NOT_RAISED}`]);
  // the wording is pinned, not just the idea: "not raised" without "since the previous release" is not enough
  assert.deepEqual(run([unreleased(), none, three], { en: '- The MCP contract version was not raised: …', cn: notRaised.cn }, 4), [`en: ${NOT_RAISED}`]);
  // no bump in sight: the last bump on record must still end at the engine's contract version
  assert.deepEqual(run([unreleased(), none, three], notRaised, 99), ['the newest contract bump on record ends at 4, not at the engine\'s contract version 99']);
  // the first unreleased bump continues where the newest release stopped
  assert.deepEqual(run([unreleased([[4, 5]]), three], saidOnce(4, 5), 5), []);
  assert.deepEqual(run([unreleased([[5, 6]]), three], saidOnce(5, 6), 6), ['the first unreleased contract bump starts at 5 but the newest release ends at 4']);
  // after a release without bumps there is nothing to continue from — the older section's end does not count
  assert.deepEqual(run([unreleased([[9, 10]]), none, three], saidOnce(9, 10), 10), []);
  // steps of one, ending at the engine's contract version
  assert.deepEqual(run([unreleased([[4, 6]]), three], saidOnce(4, 6), 6), ['contract bump 1 steps by one']);
  assert.deepEqual(run([unreleased([[4, 5]]), three], saidOnce(4, 5), 6),
    ['the bumps end at the engine\'s contract version', 'en: the upgrade sentence spans 4 → 6 as the CHANGELOG records', 'cn: the upgrade sentence spans 4 → 6 as the CHANGELOG records']);
  // more bumps than the count words cover
  assert.deepEqual(run([unreleased(Array.from({ length: 11 }, (_, i) => [4 + i, 5 + i])), three], saidOnce(4, 15), 15), ['the count words cover the number of bumps']);
});

// CHANGELOG link references — what no guard read before. The "carries the section" assertion above is satisfied by a
// section of the manifests' version wherever it sits; which comparison each version links, whether [Unreleased]
// still starts at the newest release, and whether a heading carries its date suffix were checked by reading the file
// at every release (the 0.9.1 and 0.9.2 release chores both recorded a wrong or stale link as a probe that stayed
// green). One reference per version heading, comparing it with the version before it. The first release has no tag
// before it: it links the commit it was published from, and the release above it compares from that commit.
// [Unreleased] is referenced with no heading of its own right after a release — allowed — but it must compare the
// newest release with HEAD. Pure: the real-file test and the state table below both call it.
const REPO_URL = JSON.parse(read('package.json')).repository.url.replace(/^git\+/, '').replace(/\.git$/, '');
const RELEASED_HEADING = /^## \[(\d+\.\d+\.\d+)\] - \d{4}-\d{2}-\d{2}$/;
const LINK_REFERENCE = /^\[([^\]\n]+)\]: (\S+)$/;
// a reference definition names a CHANGELOG section only as a version or [Unreleased]; under any other name (a pull
// request cited in an entry) it is prose of the entry, and the guard does not read it
const VERSION_NAME = /^\d+\.\d+\.\d+$/;
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function changelogLinkProblems(md, repo) {
  const problems = [];
  const lines = md.split('\n');
  for (const h of lines.filter((l) => l.startsWith('## [') && l !== '## [Unreleased]' && !RELEASED_HEADING.test(l))) {
    problems.push(`not a release heading (## [x.y.z] - YYYY-MM-DD): ${h}`);
  }
  const released = lines.flatMap((l) => RELEASED_HEADING.exec(l)?.slice(1) ?? []);
  const refs = new Map();
  for (const line of lines) {
    const m = LINK_REFERENCE.exec(line);
    if (!m || (!VERSION_NAME.test(m[1]) && m[1] !== 'Unreleased')) continue;
    if (refs.has(m[1])) problems.push(`[${m[1]}] has two link references`);
    refs.set(m[1], m[2]);
  }
  const linkOf = (name) => {
    const url = refs.get(name);
    if (url === undefined) return null;
    const c = new RegExp(`^${escapeRegExp(repo)}/compare/(\\S+)\\.\\.\\.(\\S+)$`).exec(url);
    if (c) return { from: c[1], to: c[2] };
    const k = new RegExp(`^${escapeRegExp(repo)}/commit/([0-9a-f]{7,40})$`).exec(url);
    return k ? { commit: k[1] } : {};
  };
  const [newest] = released;
  const first = released.at(-1);
  const firstLink = first === undefined ? null : linkOf(first);
  released.forEach((v, i) => {
    const link = linkOf(v);
    if (link === null) { problems.push(`[${v}] has no link reference`); return; }
    if (v === first) {
      // the first release: no tag before it — it links the commit it was published from (or compares up to itself
      // when an earlier tag exists)
      if (link.commit === undefined && link.to !== `v${v}`) problems.push(`[${v}] is the first release: link the commit it was published from, or compare up to v${v}`);
      return;
    }
    const older = released[i + 1];
    if (link.to === undefined) { problems.push(`[${v}] does not link a comparison: ${refs.get(v)}`); return; }
    const from = older === first && firstLink?.commit !== undefined ? firstLink.commit : `v${older}`;
    if (link.to !== `v${v}`) problems.push(`[${v}] compares up to ${link.to}, not v${v}`);
    if (link.from !== from) problems.push(`[${v}] compares from ${link.from}, not ${from}`);
  });
  const unreleased = linkOf('Unreleased');
  const unreleasedHeading = lines.includes('## [Unreleased]');
  if (unreleased === null && unreleasedHeading) problems.push('[Unreleased] has no link reference');
  if (unreleased !== null && newest !== undefined && (unreleased.from !== `v${newest}` || unreleased.to !== 'HEAD')) {
    problems.push(`[Unreleased] compares v${newest}...HEAD, not ${refs.get('Unreleased')}`);
  }
  for (const name of refs.keys()) if (name !== 'Unreleased' && !released.includes(name)) problems.push(`[${name}] is referenced but has no heading`);
  return problems;
}

test('every CHANGELOG version heading has one link reference comparing it with the version before it', () => {
  assert.deepEqual(changelogLinkProblems(read('CHANGELOG.md'), REPO_URL), []);
});

test('the link-reference guard decides every CHANGELOG state it can meet', () => {
  const R = 'https://github.com/o/r';
  // one synthetic section per heading, then the link references at the end of the file
  const log = (headings, ...refs) => [...headings.map((h) => (h === 'Unreleased' ? `## [Unreleased]` : `## [${h}] - 2026-12-05`) + '\n\nbody\n'), ...refs].join('\n');
  const compare = (name, from, to) => `[${name}]: ${R}/compare/${from}...${to}`;
  const run = (md) => changelogLinkProblems(md, R);
  const first = `[0.1.0]: ${R}/commit/abc1234`;
  const headings = ['Unreleased', '2.0.0', '1.0.0', '0.1.0'];
  // today's shape: the first release links its commit, the release above it compares from that commit
  assert.deepEqual(run(log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first)), []);
  // the first release compared from an earlier tag: the release above it compares from v of the first release
  assert.deepEqual(run(log(['2.0.0', '1.0.0', '0.1.0'], compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'v0.1.0', 'v1.0.0'), compare('0.1.0', 'v0.0.9', 'v0.1.0'))), []);
  // the chain: a baseline that is not the version below, an endpoint that is not the section's own version, and the
  // release above the first one no longer comparing from the commit the first release links
  const rest = [compare('Unreleased', 'v2.0.0', 'HEAD'), compare('1.0.0', 'abc1234', 'v1.0.0'), first];
  assert.deepEqual(run(log(headings, compare('2.0.0', 'v0.1.0', 'v2.0.0'), ...rest)), ['[2.0.0] compares from v0.1.0, not v1.0.0']);
  assert.deepEqual(run(log(headings, compare('2.0.0', 'v1.0.0', 'v2.0.1'), ...rest)), ['[2.0.0] compares up to v2.0.1, not v2.0.0']);
  assert.deepEqual(run(log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), compare('0.1.0', 'v0.0.9', 'v0.1.0'))), ['[1.0.0] compares from abc1234, not v0.1.0']);
  // [Unreleased] follows the newest heading
  assert.deepEqual(run(log(headings, compare('Unreleased', 'v1.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first)),
    ['[Unreleased] compares v2.0.0...HEAD, not https://github.com/o/r/compare/v1.0.0...HEAD']);
  // a heading without its reference, and a reference without its heading
  assert.deepEqual(run(log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), first)), ['[1.0.0] has no link reference']);
  assert.deepEqual(run(log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first, compare('9.9.9', 'v2.0.0', 'v9.9.9'))),
    ['[9.9.9] is referenced but has no heading']);
  // a reference into another repository, and two references for one version
  assert.deepEqual(run(log(['2.0.0', '1.0.0', '0.1.0'], '[2.0.0]: https://github.com/other/other/compare/v1.0.0...v2.0.0', compare('1.0.0', 'abc1234', 'v1.0.0'), first)),
    ['[2.0.0] does not link a comparison: https://github.com/other/other/compare/v1.0.0...v2.0.0']);
  assert.deepEqual(run(log(['2.0.0'], compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('2.0.0', 'v1.0.0', 'v2.0.0'))), ['[2.0.0] has two link references']);
  // the first release's reference points into another repository: neither of its two accepted shapes. (The release
  // above it compares from v of the first release, as it does whenever the first release links no commit.)
  assert.deepEqual(run(log(['2.0.0', '1.0.0', '0.1.0'], compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'v0.1.0', 'v1.0.0'), '[0.1.0]: https://github.com/other/other/commit/abc1234')),
    ['[0.1.0] is the first release: link the commit it was published from, or compare up to v0.1.0']);
  // a reference definition under a name that is not a version (a pull request cited in an entry) is not read at all;
  // a version-shaped orphan next to it still is
  const today = [compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first];
  assert.deepEqual(run(log(headings, ...today, '[PR #88]: https://github.com/o/r/pull/88')), []);
  assert.deepEqual(run(log(headings, ...today, '[PR #88]: https://github.com/o/r/pull/88', compare('9.9.9', 'v2.0.0', 'v9.9.9'))),
    ['[9.9.9] is referenced but has no heading']);
  // a heading without its date suffix leaves the chain: its reference is an orphan and [Unreleased] has nothing to
  // compare from
  const dated = log(headings, compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first);
  assert.deepEqual(run(dated.replace('## [2.0.0] - 2026-12-05', '## [2.0.0]')),
    ['not a release heading (## [x.y.z] - YYYY-MM-DD): ## [2.0.0]', '[Unreleased] compares v1.0.0...HEAD, not https://github.com/o/r/compare/v2.0.0...HEAD', '[2.0.0] is referenced but has no heading']);
  // a [Unreleased] heading needs its reference; the reference alone is the state right after a release
  assert.deepEqual(run(log(headings, compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first)), ['[Unreleased] has no link reference']);
  assert.deepEqual(run(log(['2.0.0', '1.0.0', '0.1.0'], compare('Unreleased', 'v2.0.0', 'HEAD'), compare('2.0.0', 'v1.0.0', 'v2.0.0'), compare('1.0.0', 'abc1234', 'v1.0.0'), first)), []);
});

// The "carries the section" assertion above lets two states through: three manifests left behind by a release while
// the heading above already names the next version (recorded as a surviving probe by the 0.9.1 and the 0.9.2
// release chores), and a CHANGELOG finalized ahead of the manifests. The first section that is not [Unreleased]
// is exactly the manifests' version — while [Unreleased] collects entries between releases, that is still the
// version the manifests carry
test('the newest released CHANGELOG section is the manifests\' version', () => {
  const newestReleased = changelogSections().find((s) => !s.startsWith('[Unreleased]')) ?? '';
  assert.deepEqual([...manifestVersions()], [/^\[([^\]]+)\]/.exec(newestReleased)?.[1]], 'the first section that is not [Unreleased] is the version the three manifests carry');
});

// A released section is history: once its tag exists nothing may edit or drop its entries — the 0.9.1 release chore
// recorded a deleted entry as a probe that stayed green, the 0.9.2 one a deleted summary line. The reference is the
// tag itself (git show v<version>:CHANGELOG.md), so no table is kept by hand. What is compared is the body of the
// section: not the heading (its date is a convention of the release chore, not part of the entries) and not the link
// references that trail the last section of the file (the parser hands them to that section, and they change at
// every release) — both bodies trimmed, so whitespace at either end of a body does not count. Three releases gained
// their English summary line after their tag (7b72560, first shipped in v0.2.6): for them the entries are compared
// without it. That list does not grow — the summary line is written by the release chore that finalizes the section,
// before the tag.
//
// Fails closed on a missing tag: the default CI checkout fetches one commit and no tags, an archive copy has none,
// and an empty comparison would read exactly like "unchanged". Two releases legitimately have no tag — the newest
// one (merged, tag not pushed yet) and the first one: the CHANGELOG says so itself by linking the commit it was
// published from instead of a comparison. Every other missing tag is reported. One missing section is not a loss
// either: a tag newer than the newest release this checkout carries. Tags are shared repository-wide, and a branch
// cut from an earlier trunk simply predates that release — its section is not here yet and arrives with the merge;
// reporting it as gone would turn every in-flight branch red at each release, on this repository's own landing gate.
// (A checkout that dropped its own newest section reads the same way to this guard; the two guards above report
// that one — the manifests' version is no longer the first released section, and its link reference is an orphan;
// only an un-release — the manifests stepped back with it — reads as stale to every guard.)
// The remedy for missing tags is to fetch them: `fetch-tags: true` (or `fetch-depth: 0`) on actions/checkout in CI,
// `git fetch <source> '+refs/tags/*:refs/tags/*'` in a copy — a copy exported with `git archive` has no .git at all,
// so it takes a `git init` and a staging of its files (or being made with `git clone` / `git worktree`) first.
// The first release's exemption — no tag, so nothing to compare — is read off its commit link. This expression takes
// any version that carries one; that only the first release may carry a commit link is the link-reference guard's
// ruling (changelogLinkProblems reports it for every other release). The two reading rules differ on purpose: one
// opens the exemption, the other bounds it.
const COMMIT_LINKED = /^\[(\d+\.\d+\.\d+)\]: \S+\/commit\/[0-9a-f]{7,40}$/gm;
// the body of a section: everything but its heading line, without the link references trailing the last section
const sectionBody = (section) => section.replace(/^[^\n]*\n/, '').replace(/(?:\n\[[^\]\n]+\]: \S+)+\s*$/, '').trim();
const SUMMARY_BACKFILLED = new Set(['0.2.3', '0.2.4', '0.2.5']);
const withoutSummary = (body) => body.replace(/^> EN:[^\n]*\n+/, '');
// x.y.z by its three numbers — not as strings ("0.10.0" sorts before "0.9.2"), and not by ancestry: in the shallow
// CI checkout only a tag on the checked-out commit itself is an ancestor of HEAD, every other tag is not
const isNewer = (a, b) => {
  const [a1, a2, a3] = a.split('.').map(Number), [b1, b2, b3] = b.split('.').map(Number);
  return a1 !== b1 ? a1 > b1 : a2 !== b2 ? a2 > b2 : a3 > b3;
};

// the CHANGELOG as it was at tag v<version>, for every release tag the checkout has (the tags of this repository:
// a copy or a shallow clone without them makes the guard fail closed). A checkout whose tags cannot be listed at all
// — a copy exported with git archive is not a git repository — fails the same way, in a message that names both
// remedies instead of git's raw "not a git repository"
const taggedChangelogs = (root = ROOT) => {
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const listed = git('tag', '--list', 'v*');
  if (listed.status !== 0) {
    throw new Error([
      'this guard reads every released CHANGELOG section from its tag, and the tags of this checkout cannot be listed.',
      `git tag --list v* failed here: ${listed.error || listed.stderr.trim()}.`,
      "(in CI: fetch-tags: true or fetch-depth: 0 on actions/checkout; in a copy: git fetch <source> '+refs/tags/*:refs/tags/*' —",
      "a directory exported with git archive has no .git: git init and stage its files first, or make the copy with git clone / git worktree)",
    ].join(' '));
  }
  const out = {};
  for (const name of listed.stdout.split('\n').filter((n) => /^v\d+\.\d+\.\d+$/.test(n))) {
    const shown = git('show', `${name}:CHANGELOG.md`);
    if (shown.status !== 0) throw new Error(`git show ${name}:CHANGELOG.md: ${shown.error || shown.stderr.trim()}`);
    out[name.slice(1)] = shown.stdout;
  }
  return out;
};

function releasedSectionProblems({ sections, tags, commitLinked = [], summaryBackfilled = SUMMARY_BACKFILLED }) {
  const problems = [];
  const inTree = sections.flatMap((s) => /^\[(\d+\.\d+\.\d+)\]/.exec(s)?.slice(1) ?? []);
  const [newest] = inTree;
  for (const v of [...new Set([...inTree, ...Object.keys(tags)])]) {
    if (commitLinked.includes(v)) continue;
    const now = sections.find((s) => s.startsWith(`[${v}]`));
    const atTag = tags[v];
    if (atTag === undefined) {
      // the newest release may not be tagged yet (merged, tag not pushed); every other missing tag fails closed
      if (v !== newest) problems.push(`tag v${v} is missing: this guard reads every released section from its tag (in CI: fetch-tags: true or fetch-depth: 0; in a copy: git fetch <source> '+refs/tags/*:refs/tags/*')`);
      continue;
    }
    const then = changelogSections(atTag).find((s) => s.startsWith(`[${v}]`));
    if (then === undefined) { problems.push(`tag v${v} carries no [${v}] section`); continue; }
    if (now === undefined) {
      // missing from this checkout. A tag newer than the newest release the checkout carries says the checkout was
      // cut before that release — not a loss, the section is simply not here yet. Anything else is a section
      // deleted after its release
      if (newest !== undefined && isNewer(v, newest)) continue;
      problems.push(`the [${v}] section is gone: tag v${v} carries it`); continue;
    }
    const [nowBody, thenBody] = [sectionBody(now), sectionBody(then)];
    const same = summaryBackfilled.has(v) ? withoutSummary(nowBody) === thenBody : nowBody === thenBody;
    if (!same) problems.push(`the [${v}] section differs from tag v${v}: its entries were edited or removed after the release`);
  }
  return problems;
}

test('no released CHANGELOG section lost entries after its tag', () => {
  const md = read('CHANGELOG.md');
  const commitLinked = [...md.matchAll(COMMIT_LINKED)].map((m) => m[1]);
  assert.deepEqual(releasedSectionProblems({ sections: changelogSections(md), tags: taggedChangelogs(), commitLinked }), [], 'no released CHANGELOG section lost entries after its tag');
});

test('the released-section guard decides every CHANGELOG state it can meet', () => {
  const R = 'https://github.com/o/r';
  // one released section: a dated heading, its summary line, one entry
  const body = (v, text) => `## [${v}] - 2026-12-04\n\n> EN: ${v}\n\n- Fixed: ${text}\n`;
  const refs = (top) => `[Unreleased]: ${R}/compare/v${top}...HEAD\n[${top}]: ${R}/compare/v1.0.0...v${top}\n`;
  // newest first: 2.0.0 is not tagged yet, 1.0.0 is, 0.1.0 is the first release — it links its commit and has no tag
  const now = `${body('2.0.0', 'two')}\n${body('1.0.0', 'one')}\n${body('0.1.0', 'first')}\n${refs('2.0.0')}[0.1.0]: ${R}/commit/abc1234\n`;
  const at = { '1.0.0': `${body('1.0.0', 'one')}\n${body('0.1.0', 'first')}\n${refs('1.0.0')}[0.1.0]: ${R}/commit/abc1234\n` };
  const run = (sections, tags, summaryBackfilled) => releasedSectionProblems({ sections, tags, commitLinked: ['0.1.0'], summaryBackfilled });
  const MISSING = 'tag v1.0.0 is missing: this guard reads every released section from its tag (in CI: fetch-tags: true or fetch-depth: 0; in a copy: git fetch <source> \'+refs/tags/*:refs/tags/*\')';
  const EDITED = 'the [1.0.0] section differs from tag v1.0.0: its entries were edited or removed after the release';
  // unchanged: the newest release has no tag yet, the first release never has one
  assert.deepEqual(run(changelogSections(now), at), []);
  // an entry removed after the release, the summary line removed, the whole section gone
  assert.deepEqual(run(changelogSections(now.replace('- Fixed: one\n', '')), at), [EDITED]);
  assert.deepEqual(run(changelogSections(now.replace('> EN: 1.0.0\n\n', '')), at), [EDITED]);
  assert.deepEqual(run(changelogSections(now).filter((s) => !s.startsWith('[1.0.0]')), at), ['the [1.0.0] section is gone: tag v1.0.0 carries it']);
  // a tag newer than the newest release of the checkout (the checkout's newest is 2.0.0, the tags carry 9.9.9): the
  // checkout was cut before that release, so a section the tag carries and the checkout does not have is not a loss
  assert.deepEqual(run(changelogSections(now), { ...at, '9.9.9': `${body('9.9.9', 'nine')}\n${body('2.0.0', 'two')}\n${body('1.0.0', 'one')}\n${body('0.1.0', 'first')}\n` }), []);
  // newer by the three numbers, not as a string: 0.10.0 is newer than 0.9.2
  assert.deepEqual(run(changelogSections(now.replaceAll('2.0.0', '0.9.2')), { ...at, '0.10.0': `${body('0.10.0', 'ten')}\n${body('0.9.2', 'two')}\n` }), []);
  // a missing tag fails closed for every release but the newest — every one of them, not only the first
  assert.deepEqual(run(changelogSections(now), {}), [MISSING]);
  assert.deepEqual(releasedSectionProblems({ sections: changelogSections(now), tags: {} }), [MISSING, MISSING.replace('v1.0.0', 'v0.1.0')]);
  // the newest release is compared as soon as its tag exists
  const allTagged = { ...at, '2.0.0': `${body('2.0.0', 'two')}\n${body('1.0.0', 'one')}\n${body('0.1.0', 'first')}\n` };
  // a newer tag whose snapshot carries no section of its own (the tag went onto the wrong commit) is still reported:
  // the snapshot is checked before the stale-checkout exemption
  assert.deepEqual(run(changelogSections(now), { ...at, '9.9.9': `${body('0.1.0', 'first')}\n` }), ['tag v9.9.9 carries no [9.9.9] section']);
  // the checkout's own newest section dropped while its tag exists: exempt by the rule above — the two guards above
  // this one report it (pinned as intended; an un-release is not told apart, see the comment at releasedSectionProblems)
  assert.deepEqual(run(changelogSections(now).filter((s) => !s.startsWith('[2.0.0]')), allTagged), []);
  assert.deepEqual(run(changelogSections(now), allTagged), []);
  assert.deepEqual(run(changelogSections(now.replace('- Fixed: two\n', '')), allTagged), ['the [2.0.0] section differs from tag v2.0.0: its entries were edited or removed after the release']);
  // a tag whose snapshot does not carry the section of its own version
  assert.deepEqual(run(changelogSections(now), { '1.0.0': `${body('0.1.0', 'first')}\n` }), ['tag v1.0.0 carries no [1.0.0] section']);
  // another date in the heading is not a change of the entries
  assert.deepEqual(run(changelogSections(now.replace('[1.0.0] - 2026-12-04', '[1.0.0] - 2027-01-01')), at), []);
  // the link references that trail the last section of the file are not part of its entries
  const lastNow = `${body('2.0.0', 'two')}\n${body('1.0.0', 'one')}\n${refs('2.0.0')}`;
  const lastAt = { '1.0.0': `${body('1.0.0', 'one')}\n${refs('1.0.0')}` };
  assert.deepEqual(releasedSectionProblems({ sections: changelogSections(lastNow), tags: lastAt }), []);
  assert.deepEqual(releasedSectionProblems({ sections: changelogSections(lastNow.replace('- Fixed: one\n', '')), tags: lastAt }),
    ['the [1.0.0] section differs from tag v1.0.0: its entries were edited or removed after the release']);
  // a release whose summary line was backfilled after its tag: the entries are compared without it
  const backfilledNow = `${body('2.0.0', 'two')}\n${body('1.0.0', 'one')}\n${refs('2.0.0')}`;
  const backfilledAt = { '1.0.0': `## [1.0.0] - 2026-12-04\n\n- Fixed: one\n` };
  assert.deepEqual(run(changelogSections(backfilledNow), backfilledAt, new Set(['1.0.0'])), []);
  assert.deepEqual(run(changelogSections(backfilledNow.replace('- Fixed: one\n', '')), backfilledAt, new Set(['1.0.0'])), [EDITED]);
  assert.deepEqual(run(changelogSections(backfilledNow), backfilledAt, new Set()), [EDITED]);
  // the default list names the three releases that really gained their line after the tag
  assert.deepEqual(run(changelogSections(backfilledNow.replaceAll('1.0.0', '0.2.4')), { '0.2.4': `## [0.2.4] - 2026-12-04\n\n- Fixed: one\n` }), []);
  assert.deepEqual(run(changelogSections(backfilledNow.replaceAll('1.0.0', '0.2.6')), { '0.2.6': `## [0.2.6] - 2026-12-04\n\n- Fixed: one\n` }), [EDITED.replaceAll('1.0.0', '0.2.6')]);
});

// the release discipline prose is where a release chore starts from. The pin reads the checklist subsection only:
// the rules paragraph above it has always mentioned the tag and the GitHub Release, so a whole-section search
// stayed green when either step was deleted
test('the workflow skill hands a release chore its checklist: tag, GitHub Release and the npm verification', () => {
  const discipline = section(read('support/speccode-workflow/SKILL.md'), '发布纪律');
  const at = discipline.indexOf('### 发版 chore 的任务清单');
  assert.ok(at >= 0, '发布纪律 carries the「发版 chore 的任务清单」subsection a release chore starts from');
  const steps = discipline.slice(at).split('\n').filter((l) => /^\d+\. \*\*/.test(l));
  assert.equal(steps.length, 4, 'the checklist has four steps');
  assert.match(steps[0], /package\.json.*\.claude-plugin\/plugin\.json.*\.zcode-plugin\/plugin\.json.*CHANGELOG\.md.*YYYY-MM-DD.*同一个提交/, 'step 1 finalizes the three versions and the dated CHANGELOG section in one commit');
  assert.match(steps[1], /v<version>.*tag/, 'step 2 tags the merge commit');
  assert.match(steps[2], /GitHub Release.*CHANGELOG/, 'step 3 opens the GitHub Release from the CHANGELOG section');
  assert.match(steps[3], /npm view speccode@<version>.*latest/, 'step 4 verifies the version on npm and the latest tag');
  // The shape of the list and the date of the heading, pinned after two release chores recorded both by hand: only
  // step 1 is checked inside the change (applying reads every `- [ ]` as to-do; the tag, the GitHub Release and the
  // npm verification can only follow the merge), and the heading carries the day the section was finalized — a merge
  // or a tag on the next day does not rewrite it
  // The intro is the whole block between the subsection heading and step 1, read wherever its text starts and
  // however it is indented or wrapped: located by position, so a reworded or re-indented opening is not reported as
  // a missing statement, a deleted one is reported as what it is, and text that follows step 4 is not read as an
  // intro. The statement itself is pinned by the two phrases applying depends on — steps 2–4 can only run after the
  // merge, and they are recorded without checkboxes
  const afterHeading = discipline.slice(at).split('\n').slice(1);
  const toStep = afterHeading.findIndex((l) => /^\d+\. \*\*/.test(l));
  const intro = afterHeading.slice(0, toStep === -1 ? undefined : toStep).join('\n').trim();
  assert.ok(intro, 'the checklist has an intro line');
  assert.match(intro, /第 1 步在变更内可勾选[\s\S]*第 2–4 步只能合并后执行[\s\S]*不设勾选[\s\S]*合并后动作/, 'the checklist says that only step 1 is checked inside the change and steps 2–4 are post-merge actions');
  assert.ok(!discipline.includes('每步都在变更内可勾选'), 'the checklist no longer claims that every step can be checked inside the change');
  assert.match(steps[0], /YYYY-MM-DD.*定稿当天/, 'step 1 dates the section with the day it is finalized');
  assert.match(steps[0], /跨到次日,不回改/, 'step 1 keeps that date when the merge or the tag falls on the next day');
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

// the npm package is published: a sentence that still calls its publish pending tells readers the PATH and MCP
// channels are unusable. A phrase list, not a judgement — the guard's job is to make the next editor look.
// support/ stays out on purpose: the release checklist there may legitimately talk about a first publish
const PENDING_PUBLISH = ['首次发布', '待发布', '尚未发布', '发布后可用', 'first publish', 'not yet published', 'after publish', 'once published'];

test('the README and DESIGN documents and the host-mapping docs no longer call the npm publish pending', () => {
  const hostMapping = readdirSync(join(ROOT, 'references', 'host-mapping')).filter((f) => f.endsWith('.md')).sort();
  const files = [['README.md', README.en], ['README_CN.md', README.cn], ['docs/DESIGN.md', DESIGN.en], ['docs/DESIGN_CN.md', DESIGN.cn],
    ...hostMapping.map((f) => [`references/host-mapping/${f}`, read(`references/host-mapping/${f}`)])];
  assert.ok(hostMapping.length >= 6, 'the host-mapping overview and the five host docs are covered');
  for (const [name, text] of files) {
    text.split('\n').forEach((line, i) => {
      for (const phrase of PENDING_PUBLISH) {
        assert.ok(!line.toLowerCase().includes(phrase.toLowerCase()),
          `${name}:${i + 1} still calls the npm publish pending (${phrase}): ${line.trim().slice(0, 100)}`);
      }
    });
  }
});

// the comparison table is where a reader scans what speccode is; the facade spec asks it to carry the lite and
// the MCP capability rows. Located by its header row, so a renamed header fails loudly here
test('the README comparison table carries the lite and the MCP capability rows in both languages', () => {
  for (const [lang, md] of Object.entries(README)) {
    const lines = md.split('\n');
    const headerAt = lines.findIndex((l) => /^\| (Capability|能力) \| speccode \|/.test(l));
    assert.ok(headerAt >= 0, `${lang}: the comparison table is located by its header row (| Capability | speccode |)`);
    const rows = [];
    for (const l of lines.slice(headerAt + 2)) {
      if (!l.startsWith('|')) break;
      rows.push(l);
    }
    const capabilities = rows.map((r) => r.split('|')[1]);
    assert.ok(capabilities.length >= 5, `${lang}: the comparison table has capability rows`);
    assert.ok(capabilities.some((c) => /lite/i.test(c) && /engine|引擎|文档|document/i.test(c)),
      `${lang}: a capability row names lite (the row about running without the engine)`);
    assert.ok(capabilities.some((c) => /MCP server/i.test(c)), `${lang}: a capability row names the MCP server`);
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

test('multi-repo entry points in both languages', () => {
  for (const file of ['README.md','README_CN.md','docs/DESIGN.md','docs/DESIGN_CN.md']) {
    const text = read(file);
    for (const term of ['--repos','--id','feature_id','Feature-ID']) assert.ok(text.includes(term), file + ': ' + term);
  }
});

test('test flow guide distinguishes local gates, temporary integration and shared CI', () => {
  for (const doc of [README.en, README.cn, DESIGN.en, DESIGN.cn]) {
    const scenario = label => doc.split('\n').find(line => line.startsWith('- ' + label + '.')) ?? '';
    for (const label of ['A', 'B']) {
      assert.match(scenario(label), /test_branch` unset|不配置 `test_branch`/);
    }
    assert.match(scenario('A'), /test_branch.*finishing-worktree.*(without CI|无需 CI)/);
    assert.match(scenario('B'), /test_branch.*testing.*test\/<default-branch>.*Codex.*speccode-test/);
    assert.match(scenario('C'), /feature first, then selected sub-changes|先合入 feature，再合入所选子变更/);
    assert.match(scenario('C'), /normal push|普通推送/);
    assert.match(doc, /Never force-push, delete or rebuild the shared branch|禁止强推、删除或重建共享分支/);
    assert.match(scenario('C'), /init.*test_branch.*staging.*testing.*feature.*(confirm|确认).*SHA/);
  }
});

test('test flow guide covers forced temporary cleanup and remote recreation', () => {
  for (const doc of [DESIGN.en, DESIGN.cn]) {
    assert.match(doc, /files and commits.*--clean|文件和提交.*--clean/);
    assert.match(doc, /worktree remove --force.*branch -D/);
    assert.match(doc, /restrict branch creation.*normal push.*recreate|限制分支创建.*普通推送.*重建/);
  }
});

test('Codex testing guide points to the source checkout for unpackaged design docs', () => {
  const mapping = read('references/host-mapping/codex.md');
  assert.match(mapping, /源码检出.*`docs\/DESIGN_CN\.md`/);
  assert.doesNotMatch(mapping, /\]\(\.\.\/\.\.\/docs\/DESIGN_CN\.md/);
});
