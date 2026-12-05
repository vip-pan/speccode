// git-env.test.mjs — the suite's shared helpers start every git process with the system and the global git config switched
// off (GIT_ENV in helpers/tmprepo.mjs; the rule #85 gave its octopus rehearsal). Without it a developer's own
// pull.twohead=octopus turns real-repository tests red (seen in #85's review), and so would a core.hooksPath or a
// commit.gpgsign in the global file. This file pins the object and proves, against a hostile global file, that the helpers'
// own git processes never read it — with the hostile file handed to this very process, the way a developer's ~/.gitconfig is.
// It also scans the source of the top-level .mjs files under tests/helpers/ and of the three test files it names: a git
// process without GIT_ENV is allowed only where a listed exception says why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { GIT_ENV, makeRepo, commitFile } from './helpers/tmprepo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('the shared helpers start git with the system and the global git config switched off (GIT_ENV)', (t) => {
  // the object: the two switches, exactly; the rest of the environment is kept (git must still be found)
  assert.equal(GIT_ENV.GIT_CONFIG_NOSYSTEM, '1', 'GIT_ENV switches the system config off');
  assert.equal(GIT_ENV.GIT_CONFIG_GLOBAL, '/dev/null', 'GIT_ENV replaces the global config with an empty file');
  assert.equal(GIT_ENV.PATH, process.env.PATH, 'GIT_ENV keeps the rest of the environment');
  // a hostile global file: it names the initial branch, and points core.hooksPath at a directory whose pre-commit hook
  // refuses every commit
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'speccode-gitenv-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const hooks = join(dir, 'hooks');
  mkdirSync(hooks);
  const hook = join(hooks, 'pre-commit');
  writeFileSync(hook, '#!/bin/sh\necho "refused by the hostile global config" >&2\nexit 1\n');
  chmodSync(hook, 0o755);
  const hostile = join(dir, 'gitconfig');
  writeFileSync(hostile, `[init]\n\tdefaultBranch = gitenv-probe\n[core]\n\thooksPath = ${JSON.stringify(hooks)}\n`);
  // handed to this process the way a developer's ~/.gitconfig is, for the length of the test
  const saved = { nosystem: process.env.GIT_CONFIG_NOSYSTEM, global: process.env.GIT_CONFIG_GLOBAL };
  process.env.GIT_CONFIG_NOSYSTEM = '1';
  process.env.GIT_CONFIG_GLOBAL = hostile;
  let repo;
  t.after(() => { if (repo) rmSync(repo, { recursive: true, force: true }); });
  try {
    // control: an ordinary process of this test process does read the hostile file — so the checks below are not vacuous
    const plain = spawnSync('git', ['config', '--get', 'init.defaultBranch'], { cwd: dir, encoding: 'utf8' });
    assert.equal(plain.stdout, 'gitenv-probe\n', 'control: a git process started without GIT_ENV reads the hostile global file');
    // through GIT_ENV the same command does not
    const isolated = spawnSync('git', ['config', '--get', 'init.defaultBranch'], { cwd: dir, encoding: 'utf8', env: GIT_ENV });
    assert.equal(isolated.status, 1, 'through GIT_ENV the hostile global file is not read');
    // the helpers themselves: makeRepo and commitFile commit, and the hostile hook would refuse both
    repo = realpathSync(makeRepo());
    commitFile(repo, 'probe.txt', 'probe\n', 'probe commit');
    const last = spawnSync('git', ['log', '-1', '--format=%s'], { cwd: repo, encoding: 'utf8', env: GIT_ENV });
    assert.equal(last.stdout, 'probe commit\n', "the helpers' git processes never see the hostile global file");
  } finally {
    if (saved.nosystem === undefined) delete process.env.GIT_CONFIG_NOSYSTEM; else process.env.GIT_CONFIG_NOSYSTEM = saved.nosystem;
    if (saved.global === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = saved.global;
  }

  // ---- the source scan: every git process the scanned files start is pinned to GIT_ENV, the local wrappers included ----
  // Why a scan on top of the behaviour above: the test-branch loop of tests/cli.test.mjs (its merge / abort / reset all go
  // through its own local run()) and the conflict-marker guard of tests/conflict-markers.test.mjs (its own git wrapper)
  // start git through wrappers. No hostile global config of this file drives them into a real merge, so with their env
  // deleted the suite stays green on a machine that has no pull.twohead=octopus, and turns red again only on a machine
  // that has it. What decides that is the source, so the source is what is checked: a line of the scanned files that starts
  // a git process carries GIT_ENV, or is one of the exceptions listed below, each with its reason.
  const scanned = [...readdirSync(join(ROOT, 'tests', 'helpers')).filter((n) => n.endsWith('.mjs')).map((n) => `tests/helpers/${n}`),
    'tests/cli.test.mjs', 'tests/conflict-markers.test.mjs', 'tests/git-env.test.mjs'];
  const source = new Map(scanned.map((rel) => [rel, readFileSync(join(ROOT, rel), 'utf8')]));
  const linesOf = (rel) => source.get(rel).split('\n');
  // a line that starts a git process: directly (a child_process function with 'git'), or through a shell that runs a
  // command line (sh -c) — the way the rehearsal of the PR-stage fix path starts its git; the functions and the forms
  // read are listed under the expression
  const gitProcess = /\b(?:(?:spawnSync|execFileSync|execFile|spawn)\(\s*[`'"](?:[\w.\/-]+\/)?git(?:\.exe)?(?=[\s`'"])|(?:execSync|exec)\(\s*[`'"](?=[^\n`]*\bgit\b)|\b(?:spawnSync|execFileSync|execSync|execFile|spawn|exec)\(\s*[`'"](?:sh|bash|zsh|dash|\/bin\/sh|\/bin\/bash)[`'"]\s*,\s*\[\s*[`'"]-[a-z]*c)/;
  // the code of a line: a trailing line comment is prose, not an env handed to a process
  const code = (text) => text.replace(/\s\/\/.*$/, '');
  // the line hands GIT_ENV to the process it starts: the env option of that call — the object, or spread into it (a
  // comment, a string, or another call's env on the same line does not count)
  const carriesGitEnv = (text) => /[{,]\s*env:\s*(?:\{\s*\.{3}\s*)?GIT_ENV\b/.test(code(text));
  // Recognised ways of starting git: spawnSync / execFileSync / execFile / spawn called with a quoted `git` (a path and
  // .exe allowed); execSync / exec with a command line that mentions the word git; a shell (sh, bash, zsh, dash and the
  // two absolute paths) taking a -c-class argument. Single, double and template quotes read alike. Not read, on purpose:
  // a command held in a variable, an import under another name, a shell with other options before -c, a script started
  // through a shell, a call wrapped between the function name and its parenthesis, a helper in a subdirectory, outside
  // tests/helpers/ or not .mjs — and a line where another call's env carries GIT_ENV for the git process.
  const processesIn = (rel) => linesOf(rel).map((text, i) => ({ no: i + 1, text })).filter(({ text }) => gitProcess.test(text));
  const shown = (rel, { no, text }) => `${rel}:${no}: ${text.trim()}`;
  // the scan judges a line as a whole, so its premise is pinned too: a git process is started on one line, one to a line.
  // A call split across lines — the opening parenthesis ending one, the command starting the next — is seen by no line;
  // on a line that starts two, the one without GIT_ENV hides behind the other
  const count = (text) => (text.match(new RegExp(gitProcess.source, 'g')) ?? []).length;
  for (const rel of scanned) {
    const lines = processesIn(rel);
    const total = count(source.get(rel));
    assert.equal(lines.reduce((n, { text }) => n + count(text), 0), total, `a git process of ${rel} is started across more than one line: the scan goes line by line and would not see it`);
    assert.equal(lines.length, total, `two git processes are started on one line of ${rel}: the scan judges a line as a whole, and the one without GIT_ENV would hide behind the other`);
  }
  // Self-reference: this file is one of the scanned files, and its exception entries quote git calls. The entries are regex
  // literals written spawnSync\('git' — the backslash keeps an entry line from reading as a git process itself. An entry
  // written as a plain string that quotes the call would read as one: it carries no GIT_ENV, and the only exception naming
  // a line of this file is the control. Pinned: the control is the one line of this file that reads as a git process
  // without GIT_ENV — a real call of this file that loses its env is named here as well.
  const own = processesIn('tests/git-env.test.mjs').filter(({ text }) => !carriesGitEnv(text));
  assert.equal(own.length, 1, `only the control of this file reads as a git process without GIT_ENV: the exception entries are regex literals (spawnSync\\('git), not strings quoting the call, and every real call carries GIT_ENV\n${own.map((call) => shown('tests/git-env.test.mjs', call)).join('\n')}`);
  // The exceptions: one line of one file each, with its reason. An entry has to match exactly one line of its file, and
  // that line has to be a git process without GIT_ENV — an entry whose line is gone or changed, that matches twice, or
  // whose line has gained GIT_ENV since fails the test — so the list cannot rot silently.
  const exceptions = [
    // the controls of the two guards: a git process that has to follow the hostile file, or a guard proves nothing
    { file: 'tests/git-env.test.mjs', line: /const plain = spawnSync\('git', \['config', '--get', 'init\.defaultBranch'\]/, why: 'the control of this test' },
    { file: 'tests/cli.test.mjs', line: /const init = spawnSync\('git', \['init', '-q', plain\]/, why: 'a control of the sh() guard' },
    { file: 'tests/cli.test.mjs', line: /const branch = spawnSync\('git', \['symbolic-ref', '--short', 'HEAD'\]/, why: 'a control of the sh() guard' },
    // legacy sites outside the three incident tests, out of scope by design; they still follow the developer's global file
    { file: 'tests/cli.test.mjs', line: /const add = spawnSync\('git', \['worktree', 'add', wtPath/, why: 'legacy site out of scope by design: git worktree add' },
    { file: 'tests/cli.test.mjs', line: /const r = spawnSync\('git', \['checkout', feature\]/, why: 'legacy site out of scope by design: a git checkout that git is expected to refuse' },
    { file: 'tests/conflict-markers.test.mjs', line: /spawnSync\('git', \['add', 'staged-new\.md'\]/, why: 'legacy site out of scope by design: git add' },
    { file: 'tests/conflict-markers.test.mjs', line: /spawnSync\('git', \['add', 'docs\/b\.md'\]/, why: 'legacy site out of scope by design: git add' },
    { file: 'tests/conflict-markers.test.mjs', line: /spawnSync\('git', \['init', '-q', initialised\]\)/, why: 'legacy site out of scope by design: git init' },
  ];
  for (const x of exceptions) {
    const found = linesOf(x.file).map((text, i) => ({ no: i + 1, text })).filter(({ text }) => x.line.test(text));
    assert.equal(found.length, 1, `an exception matches exactly one line of its file — ${x.file}, ${x.why}: found ${found.length}` +
      (found.length === 0 ? ' — no line matches any more, the entry is stale: drop it or re-pin it' : ` — at ${found.map((c) => c.no).join(', ')}`));
    assert.ok(!carriesGitEnv(found[0].text), `an exception names a git process without GIT_ENV — this line carries it now, the entry is no longer needed, drop it: ${shown(x.file, found[0])}`);
  }
  const offenders = [];
  for (const rel of scanned) {
    for (const call of processesIn(rel)) {
      if (carriesGitEnv(call.text) || exceptions.some((x) => x.file === rel && x.line.test(call.text))) continue;
      offenders.push(shown(rel, call));
    }
  }
  assert.equal(offenders.length, 0, `every git process the scanned files start carries GIT_ENV (the listed exceptions aside)\n${offenders.join('\n')}`);
});
