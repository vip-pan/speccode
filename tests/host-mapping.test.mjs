import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'references', 'host-mapping');
const HOSTS = ['codex', 'kimi-code', 'zcode', 'opencode', 'pi'];

// the text of a `## ` section: from its heading up to the next `## ` heading
const sectionOf = (md, heading) => {
  // from the heading at a line start (a `## ` heading never opens the document), not from a mention of it inside a
  // line or from a deeper heading of the same name; no such heading — no section
  const at = md.indexOf(`\n${heading}`);
  if (at === -1) return '';
  const rest = md.slice(at + 1);
  const end = rest.indexOf('\n## ');
  return end === -1 ? rest : rest.slice(0, end);
};

test('each host doc has an MCP registration section with the standard shape', () => {
  for (const h of HOSTS) {
    const md = readFileSync(join(dir, `${h}.md`), 'utf8');
    assert.ok(md.includes('## MCP 注册'), `${h}.md lacks the MCP section`);
    // the tokens are looked for in the MCP section itself, not anywhere in the document: `cwd` also occurs in the install
    // step's `--cwd .`, and mcpServers in zcode.md's manifest note
    const mcp = sectionOf(md, '## MCP 注册');
    for (const tok of ['npx -y -p speccode speccode-mcp', 'speccode-mcp', 'cwd', '正交', 'mcpServers']) {
      assert.ok(mcp.includes(tok), `${h}.md MCP section missing: ${tok}`);
    }
    assert.ok(md.includes('## 安装') && md.includes('## 工具映射') && md.includes('## 宿主注意'), `${h}.md four-section shape`);
  }
});

test('unverified forms are marked and open items listed', () => {
  for (const h of HOSTS) {
    const md = readFileSync(join(dir, `${h}.md`), 'utf8');
    assert.ok(/\*\*待验证\*\*/.test(md), `${h}.md lacks 待验证 marking`);
    assert.ok(md.includes('MCP 已知开放项'), `${h}.md lacks open-items list`);
    for (const item of ['-32002', 'origin/HEAD', '工具名']) assert.ok(md.includes(item), `${h}.md open item missing: ${item}`);
  }
});

test('README carries the MCP column, CC sample, and dual-channel step', () => {
  const md = readFileSync(join(dir, 'README.md'), 'utf8');
  assert.ok(md.includes('| MCP 注册 |'), 'overview table lacks MCP column');
  assert.ok(md.includes('claude mcp add speccode'), 'CC sample missing');
  assert.ok(/PATH 通道.*MCP 通道|MCP 通道.*PATH 通道/s.test(md), 'dual-channel step missing');
});

test('tool-mapping tables gain the MCP row', () => {
  for (const h of HOSTS) {
    const md = readFileSync(join(dir, `${h}.md`), 'utf8');
    assert.ok(md.includes('tools/call <verb>'), `${h}.md tool mapping lacks MCP row`);
  }
});

test('skills still never reference host-mapping', () => {
  const skillsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills');
  for (const name of readdirSync(skillsDir)) {
    const md = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    assert.ok(!md.includes('host-mapping'), `skills/${name} references host-mapping`);
  }
});

test('the section helper finds a heading at a line start, not a mention of it inside a line', () => {
  const quoted = ['# doc', '', 'the overview quotes `## MCP 注册` before the section itself', '', '## MCP 注册', '', 'body', '', '## 安装', '', 'x', ''].join('\n');
  assert.equal(sectionOf(quoted, '## MCP 注册'), '## MCP 注册\n\nbody\n', 'the section starts at its own heading and ends before the next one');
  const deeper = ['# doc', '', '### MCP 注册', '', 'not it', '', '## MCP 注册', '', 'body', ''].join('\n');
  assert.equal(sectionOf(deeper, '## MCP 注册'), '## MCP 注册\n\nbody\n', 'a deeper heading of the same name is not the section either');
  assert.equal(sectionOf('# doc\n\nthe overview quotes `## MCP 注册` and nothing more\n', '## MCP 注册'), '', 'no heading of that name — no section');
});
