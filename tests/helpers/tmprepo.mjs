import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';

// Every git process the helpers start runs with the system and the global git config switched off (the rule #85 gave its
// octopus rehearsal, now the suite's): what a test is about must not depend on the developer's own pull.twohead,
// merge.autostash, commit.gpgsign, core.hooksPath or init.defaultBranch — simulated on this suite, a global
// pull.twohead=octopus turned three real-repository tests red. Tests that start git themselves pass this object as env
// (tests/git-env.test.mjs guards it).
// GIT_ENV is a snapshot taken when this module loads: a test that changes process.env while it runs (PATH in front of a
// fake git, GIT_AUTHOR_NAME, one of the two switches) does not reach the processes the helpers start. Two channels pass
// through it untouched — config handed in on the command line, GIT_CONFIG_COUNT / GIT_CONFIG_KEY_n / GIT_CONFIG_VALUE_n
// and GIT_CONFIG_PARAMETERS: the two switches govern config files only.
export const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };

function run(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout;
}

export function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'speccode-repo-'));
  try {
    run(dir, 'init', '-b', 'master');
    run(dir, 'config', 'user.email', 'test@local');
    run(dir, 'config', 'user.name', 'test');
    writeFileSync(join(dir, 'README.md'), '# test\n');
    run(dir, 'add', '.');
    run(dir, 'commit', '-m', 'init');
  } catch (err) {
    // a repository that could not be built is not left behind
    rmSync(dir, { recursive: true, force: true });
    throw err;
  }
  return dir;
}

export function commitFile(repo, relpath, content, msg) {
  const full = join(repo, relpath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
  run(repo, 'add', '.');
  run(repo, 'commit', '-m', msg);
}
