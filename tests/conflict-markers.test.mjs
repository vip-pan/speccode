// conflict-markers.test.mjs — a merge conflict resolved carelessly leaves its markers behind, and in Markdown
// nothing else notices: the code still runs, the facade guards read headings and pinned sentences only, and a
// CHANGELOG carrying a marker line inside [Unreleased] passes the whole suite (seen while merging the #77 branch
// into the #78 branch). Every tracked Markdown file is therefore kept free of the two-sided markers. A document
// that has to show them keeps them off column 0 — inside a line, or indented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commitFile, makeRepo, GIT_ENV } from './helpers/tmprepo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// The two-sided markers only: exactly seven characters at the start of a line, followed by whitespace or the end
// of the line (CRLF included). A lone `=======` line is left alone — it is a valid setext heading underline — and
// so are eight or more: that is a nested block quote in Markdown. Seven is what git writes unless a repository
// sets conflict-marker-size in .gitattributes; this one does not.
const MARKER_LINE = /^(?:<<<<<<<|>>>>>>>)(?=[ \t]|\r?$)/;
// the 1-based line numbers of the marker lines
const conflictMarkers = (text) => text.split('\n').flatMap((line, i) => (MARKER_LINE.test(line) ? [i + 1] : []));

// The git processes below that read the repository, its index or a merge run with the system and the global git config
// switched off (GIT_ENV from the helpers): a developer's own merge or hook settings must not decide what this guard reports.
//
// What a commit would carry for a tracked file: the working-tree copy or, when that was deleted without staging
// the deletion, the copy in the index. A working-tree copy that merely differs from the index is read as the
// working tree has it, like every other test in this suite. The index copy is read for a path the index listed,
// so it is there — anything else (an unmerged path with no stage 0 entry, a blob beyond the buffer, git itself
// failing) is thrown: a file that cannot be read is never reported as clean.
const trackedText = (root, rel) => {
  const file = join(root, rel);
  if (existsSync(file)) return readFileSync(file, 'utf8');
  const shown = spawnSync('git', ['show', `:${rel}`], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: GIT_ENV });
  if (shown.status !== 0) throw new Error(`cannot read the index copy of ${rel}: ${shown.error || shown.stderr.trim()}`);
  return shown.stdout;
};

// The top level of the repository root sits in, normalised like ROOT is, or null outside every repository.
const checkoutTop = (root) => {
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8', env: GIT_ENV });
  return top.status === 0 ? realpathSync(top.stdout.trim()) : null;
};

// What the scan needs of its root: the top level of a repository whose index holds Markdown files. Anything else
// throws instead of yielding an empty list — an archive or a tarball has no index to read, a directory nested in
// some other repository would be scanned against that repository's index, a copy that was only `git init`-ed has
// an empty index — each would report nothing, and "nothing" reads exactly like "clean". (To run this file in a
// copy without .git: `git init && git add -A`.)
const requireCheckout = (root) => {
  const top = checkoutTop(root);
  if (top === null) throw new Error('this guard needs a git checkout: the directory is not inside a repository');
  if (top !== realpathSync(root)) throw new Error('this guard needs a git checkout: the directory is not the top level of a repository');
  if (execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8', env: GIT_ENV }).length === 0) {
    throw new Error('this guard needs a git checkout with its files staged (git init, then git add -A): the index holds no Markdown file');
  }
};

// Every marker line of every tracked Markdown file under root, as <path>:<line>. The paths come from the index,
// one per path — an unresolved merge lists a conflicted path once per stage. A staged new file counts, an
// untracked one does not: only what is tracked can reach trunk. -z hands the paths back unquoted (without it a
// name outside ASCII, a quote or a backslash comes back escaped).
const markersUnder = (root) => {
  requireCheckout(root);
  return [...new Set(execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8', env: GIT_ENV }).split('\0').filter(Boolean))]
    .flatMap((rel) => conflictMarkers(trackedText(root, rel)).map((line) => `${rel}:${line}`));
};

test('conflictMarkers reports the lines that open or close a conflict block, and nothing else', () => {
  const text = [
    '# title',
    '<<<<<<< HEAD',
    'ours',
    '=======',
    'theirs',
    '>>>>>>> main',
    'plain',
    '<<<<<<<',
    'x',
    '>>>>>>>',
    'prose that quotes `<<<<<<< HEAD` and `>>>>>>> main` inside a line',
    'Setext heading',
    '=======',
    '    <<<<<<< an indented example inside a code block',
    '<<<<<<<< eight is a block quote, not a marker',
    '<<<<<< six are not a marker either',
    '>>>>>>>> eight is a block quote on the closing side too',
    '>>>>>> six are not a marker on this side either',
    'end',
  ].join('\n');
  assert.deepEqual(conflictMarkers(text), [2, 6, 8, 10]);
  // CRLF line endings: a marker at the end of a line is still a marker
  assert.deepEqual(conflictMarkers('a\r\n<<<<<<< HEAD\r\nb\r\n>>>>>>> x\r\n'), [2, 4]);
  assert.deepEqual(conflictMarkers('a\r\n<<<<<<<\r\nb\r\n>>>>>>>\r\n'), [2, 4]);
  assert.deepEqual(conflictMarkers('no markers here\n=======\n<<<<<<<x\n'), []);
});

test('markersUnder scans the tracked Markdown files of a repository and names file and line', (t) => {
  const repo = makeRepo();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  commitFile(repo, 'docs/a.md', '# a\n\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> main\n', 'conflicted');
  commitFile(repo, 'docs/b.md', '# b\n\nSetext heading\n=======\n', 'clean');
  // only Markdown is scanned: a marker in a tracked file of another type is not this guard's business
  commitFile(repo, 'docs/e.txt', '<<<<<<< HEAD\n', 'not markdown');
  // the path comes back as it is — no quoting of a name outside ASCII
  commitFile(repo, 'docs/中文.md', '# 中文\n\n<<<<<<< HEAD\n', 'non-ascii name');
  commitFile(repo, 'docs/a"b.md', '# quoted\n\n<<<<<<< HEAD\n', 'quoted name');
  // a staged new file is already what the next commit would carry; an untracked file is not
  writeFileSync(join(repo, 'staged-new.md'), '# staged\n\n<<<<<<< HEAD\n');
  assert.equal(spawnSync('git', ['add', 'staged-new.md'], { cwd: repo }).status, 0);
  mkdirSync(join(repo, 'docs', 'c'));
  writeFileSync(join(repo, 'docs/c/d.md'), '# untracked\n\n<<<<<<< HEAD\n');
  const expected = ['docs/a"b.md:3', 'docs/a.md:3', 'docs/a.md:7', 'docs/中文.md:3', 'staged-new.md:3'];
  assert.deepEqual(markersUnder(repo), expected);
  // a tracked file deleted from the working tree but not from the index is still what a commit would carry
  rmSync(join(repo, 'docs/a.md'));
  assert.deepEqual(markersUnder(repo), expected);
  // what the next commit would carry is the index, not the last commit: markers staged over a clean file, the
  // working-tree copy deleted — the index copy has them, HEAD's does not
  writeFileSync(join(repo, 'docs/b.md'), '# b\n\n<<<<<<< HEAD\n');
  assert.equal(spawnSync('git', ['add', 'docs/b.md'], { cwd: repo }).status, 0);
  rmSync(join(repo, 'docs/b.md'));
  assert.deepEqual(markersUnder(repo), [...expected.slice(0, 3), 'docs/b.md:3', ...expected.slice(3)]);
});

test('markersUnder refuses a directory that is not the top level of a repository with its files staged', (t) => {
  const repo = makeRepo();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  commitFile(repo, 'docs/a.md', '# a\n', 'file');
  assert.equal(checkoutTop(repo), realpathSync(repo));
  // below the top level the index belongs to the repository, not to this directory: a copy nested in some other
  // checkout would be scanned against that checkout's index and report nothing
  assert.equal(checkoutTop(join(repo, 'docs')), realpathSync(repo));
  assert.throws(() => markersUnder(join(repo, 'docs')), /this guard needs a git checkout: the directory is not the top level of a repository/);
  // outside every repository — the system temporary directory is, and the suite already relies on that
  assert.equal(checkoutTop(tmpdir()), null);
  assert.throws(() => markersUnder(tmpdir()), /this guard needs a git checkout: the directory is not inside a repository/);
  // a repository that was only initialised: an empty index would scan nothing and pass for that reason alone
  const initialised = mkdtempSync(join(tmpdir(), 'speccode-initonly-'));
  t.after(() => rmSync(initialised, { recursive: true, force: true }));
  assert.equal(spawnSync('git', ['init', '-q', initialised]).status, 0);
  assert.throws(() => markersUnder(initialised), /this guard needs a git checkout with its files staged \(git init, then git add -A\): the index holds no Markdown file/);
});

test('markersUnder names a path caught in an unresolved merge once, not once per stage', (t) => {
  const repo = makeRepo();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  commitFile(repo, 'CHANGELOG.md', '# log\n\n- base\n', 'base');
  const git = (...args) => assert.equal(spawnSync('git', args, { cwd: repo, env: GIT_ENV }).status, 0, `git ${args.join(' ')}`);
  git('checkout', '-b', 'side');
  commitFile(repo, 'CHANGELOG.md', '# log\n\n- base\n- side\n', 'side');
  git('checkout', 'master');
  commitFile(repo, 'CHANGELOG.md', '# log\n\n- base\n- main\n', 'main');
  assert.notEqual(spawnSync('git', ['merge', 'side'], { cwd: repo, env: GIT_ENV }).status, 0, 'the merge must conflict');
  // the conflicted path is in the index three times (one stage per side and the base); it is reported once
  const lines = conflictMarkers(readFileSync(join(repo, 'CHANGELOG.md'), 'utf8'));
  assert.equal(lines.length, 2, 'both sides of the conflict are in the file');
  assert.deepEqual(markersUnder(repo), lines.map((line) => `CHANGELOG.md:${line}`));
  // an unmerged path has no stage 0 entry: with the working-tree copy gone too, its index copy cannot be read —
  // that is thrown, never reported as clean
  rmSync(join(repo, 'CHANGELOG.md'));
  assert.throws(() => markersUnder(repo), /cannot read the index copy of CHANGELOG\.md/);
});

test('no tracked Markdown file of this repository carries merge conflict markers', () => {
  // The scan reads the index, so it fails closed when this directory is not a checkout with its files staged
  // (requireCheckout, exercised on every run by its own test above) rather than skipping: a skip, or an empty
  // scan, could hide a guard that no longer runs anywhere.
  assert.deepEqual(markersUnder(ROOT), []);
});
