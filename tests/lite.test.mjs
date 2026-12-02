import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills');
const ANCHOR_HEAD = '> **引擎可用性(lite 探测)**';
// 含引擎调用的判定(/speccode: 命令名引用不计),两种形态都算:
// ① 反引号内联形态——`` `speccode <verb> …` ``,含 `` `$(speccode <verb> …) `` 命令替换
//    (如 test-driven-development 的 `$(speccode plugin-root --cwd .)/references/...` 兜底);
// ② 命令行形态——行首(可带缩进)或管道之后紧跟 `speccode <verb> --cwd`(典型出现在围栏代码块里,但判定不区分围栏内外)
//    (如 `echo '…' | speccode run-hook --cwd . --event …`);只认带 `--cwd` 的命令行,
//    避免把「speccode worktree」这类散文命中。
const ENGINE_CALL = /`(?:\$\()?speccode [a-z][a-z-]+|(?:^\s*|\|\s*)speccode [a-z][a-z-]+ --cwd/m;

function anchorBlock(md) {
  const i = md.indexOf(ANCHOR_HEAD);
  if (i === -1) return null;
  const lines = md.slice(i).split('\n');
  const block = [];
  for (const line of lines) {
    if (line.startsWith('>') || line.trim() === '') { block.push(line); if (line.trim() === '' ) break; }
    else break;
  }
  return block.join('\n').replace(/\n$/, '');
}

test('every engine-calling skill carries the lite anchor; zero-call skills do not', () => {
  const callers = [];
  const anchors = new Set();
  for (const name of readdirSync(skillsDir).sort()) {
    const md = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    const body = md.replace(/^---[\s\S]*?---\n/, '');
    const calls = ENGINE_CALL.test(body.replace(/\/speccode:[a-z-]+/g, ''));
    const anchor = anchorBlock(md);
    if (calls) {
      callers.push(name);
      assert.ok(anchor, `${name} calls the engine but lacks the lite anchor`);
      anchors.add(anchor);
      assert.equal(md.split(ANCHOR_HEAD).length, 2, `${name}: anchor head must appear exactly once`);
    }
    else assert.equal(anchor, null, `${name} has no engine calls but carries the anchor`);
  }
  assert.ok(callers.length >= 20, `expected ≥20 engine-calling skills, found ${callers.length}`);
  assert.equal(anchors.size, 1, `anchor blocks must be byte-identical across skills, found ${anchors.size} variants`);
});

test('anchor contains probe, degrade rows, and install guidance', () => {
  const anchor = anchorBlock(readFileSync(join(skillsDir, 'proposing', 'SKILL.md'), 'utf8'));
  for (const tok of ['command -v speccode', 'read-config', 'resolve-worktree-dir', 'write-config', 'plugin-root', 'default-branch', 'run-hook', 'query-pr', 'new-branch-id', 'npm i -g speccode']) {
    assert.ok(anchor.includes(tok), `anchor missing: ${tok}`);
  }
  for (const banned of ['speccode.mjs <', 'CLAUDE_PLUGIN_ROOT', 'node plugins/']) {
    assert.ok(!anchor.includes(banned), `anchor contains banned form: ${banned}`);
  }
});

test('skills carry no retired knowledge-set or language-guard prose (semantic variants included)', () => {
  const RETIRED = /知识库|知识集|蒸馏|[Dd]istill|read-knowledge|write-knowledge|speccode\/knowledge|distilling-knowledge|recording-knowledge|语言守护|语言核对|工作语言|config\.language|工件语言|BCP-47/;
  for (const name of readdirSync(skillsDir).sort()) {
    const md = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    const hit = md.match(RETIRED);
    assert.equal(hit, null, `skills/${name}/SKILL.md still mentions retired content: ${hit && hit[0]}`);
  }
  for (const gone of ['distilling-knowledge', 'recording-knowledge']) {
    assert.ok(!existsSync(join(skillsDir, gone)), `skills/${gone}/ must be deleted`);
  }
});

test('ENGINE_CALL counts inline and command-line forms, and skips prose and command-name references', () => {
  const counts = (body) => ENGINE_CALL.test(body.replace(/\/speccode:[a-z-]+/g, ''));
  for (const yes of [
    '先跑 `speccode read-config --cwd .`',
    '根目录是 `$(speccode plugin-root --cwd .)/references/x.md`',
    'echo \'{"command":"x"}\' | speccode run-hook --cwd . --event onX',
    'echo x |speccode run-hook --cwd .',
    '  speccode write-memory --cwd . --branch <F> --json-stdin <<\'EOF\'',
    '\t\tspeccode write-memory --cwd .',
  ]) {
    assert.ok(counts(yes), `must count as an engine call: ${yes}`);
  }
  for (const no of [
    '你应当已经在 speccode worktree 中(由 /speccode:creating-worktree 创建)',
    '接下来执行 /speccode:proposing',
    'npm i -g speccode',
    'command -v speccode',
    'speccode worktree 里继续',
  ]) {
    assert.ok(!counts(no), `must NOT count as an engine call: ${no}`);
  }
});
