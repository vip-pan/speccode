import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { GIT_ENV, makeRepo, commitFile } from './helpers/tmprepo.mjs';

const skill = name => readFileSync(new URL('../skills/' + name + '/SKILL.md', import.meta.url), 'utf8');

test('routing: optional target and manual handoff', () => {
  const init = skill('init');
  assert.match(init, /test_branch.*首次留空.*省略/);
  assert.match(init, /test_branch.*移除.*确认/);
  assert.ok(init.includes('git check-ref-format "refs/heads/$target"'));
  assert.ok(init.includes('git ls-remote --exit-code --heads origin "refs/heads/$target"'));
  assert.match(init, /默认主干.*停止/);
  const handoff = skill('archiving').split('## 下一步引导')[1];
  assert.match(handoff, /缺省.*finishing-worktree/);
  assert.match(handoff, /test_branch.*优先引导.*speccode:testing.*不得自动/);
});

test('routing: detached remote HEAD uses the resolved default branch', () => {
  const init = skill('init');
  assert.match(init, /远端默认引用查询失败或返回多个符号引用时停止/);
  assert.match(init, /查询成功但没有符号引用.*沿用.*default-branch.*精确目标检查/);
});

const runGit = (cwd, args, env) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
const git = (cwd, ...args) => runGit(cwd, args, GIT_ENV);

function fixture(t) {
  const seed = makeRepo();
  const root = mkdtempSync(join(tmpdir(), 'sc-shared-'));
  t.after(() => { for (const dir of [root, seed]) rmSync(dir, { recursive: true, force: true }); });
  const [remote, a, b, wt] = ['origin.git', 'a', 'b', 'test'].map(n => join(root, n));
  git(seed, 'branch', 'staging');
  git(root, 'clone', '--bare', seed, remote);
  for (const repo of [a, b]) {
    git(root, 'clone', remote, repo);
    git(repo, 'config', 'user.name', 'Tester');
    git(repo, 'config', 'user.email', 'test@local');
  }
  git(b, 'switch', 'staging');
  return { a, b, remote, wt };
}

function action(cwd, key, values) {
  const line = skill('testing').split('\n').find(s => s.startsWith(key + ' | git '));
  assert.ok(line, key);
  const args = line.split(' | git ')[1].split(' ').map(arg =>
    arg.replace(/\{(\w+)\}/g, (_, k) => { assert.ok(values[k]); return values[k]; }));
  if (key === 'create-local') {
    const marker = skill('testing').match(/`GIT_REFLOG_ACTION=([^`]+)`/);
    assert.ok(marker, 'creation records the shared target in the worktree HEAD reflog');
    const label = marker[1].replace('{target}', values.target);
    return runGit(cwd, args, { ...GIT_ENV, GIT_REFLOG_ACTION: label });
  }
  return git(cwd, ...args);
}

test('baseline: fresh shared base, no fallback, conflict abort', t => {
  const { a, b, wt } = fixture(t);
  commitFile(b, 'item', 'team', 'team');
  git(b, 'push', 'origin', 'staging');
  assert.throws(() => action(a, 'fetch-target', { target: 'missing' }));
  action(a, 'fetch-target', { target: 'staging' });
  const base = git(a, 'rev-parse', 'FETCH_HEAD');
  assert.equal(base, git(b, 'rev-parse', 'HEAD'));
  action(a, 'create-local', { wt, local: 'test/master', base, target: 'staging' });
  commitFile(a, 'item', 'mine', 'mine');
  assert.throws(() => action(wt, 'merge-source', { sha: git(a, 'rev-parse', 'HEAD') }));
  git(wt, 'merge', '--abort');
  assert.equal(git(wt, 'rev-parse', 'HEAD'), base);
  const testing = skill('testing');
  const shared = testing.split('## 共享提测\n')[1].split('## 菜单')[0];
  assert.match(shared, /独有提交.*停止/);
  assert.match(shared, /键存在即走此路径.*不得进入临时重建/);
  assert.match(testing, /菜单仅用于缺省的临时模式/);
});

test('reuse: HEAD reflog distinguishes a shared checkout from an equivalent manual checkout', t => {
  const { a, wt } = fixture(t);
  const target = 'staging';
  const local = 'test/master';
  action(a, 'fetch-target', { target });
  const base = git(a, 'rev-parse', 'FETCH_HEAD');
  const shared = skill('testing').split('## 共享提测\n')[1].split('## 菜单')[0];
  const origin = shared.match(/`([^`]+\{target\}: updating HEAD)`/);
  assert.ok(origin, 'reuse verifies the creation event');
  assert.match(shared, /找不到记录、目标不符或祖先校验失败时停止/);
  const evidence = () => git(wt, 'reflog', 'show', '--format=%H %gs', 'HEAD')
    .split('\n').reverse().find(line => line.slice(base.length + 1).trim());
  const expected = base + ' ' + origin[1].replace('{target}', target);

  git(a, 'worktree', 'add', '-b', local, wt, base);
  assert.notEqual(evidence(), expected);
  git(a, 'worktree', 'remove', wt);
  git(a, 'branch', '-D', local);

  action(a, 'create-local', { wt, local, base, target });
  assert.equal(evidence(), expected);
});

test('concurrency: push only verified tip, preserve teammate commits', t => {
  const { a, b, remote, wt } = fixture(t);
  const target = 'staging';
  const base = git(a, 'rev-parse', 'origin/staging');
  action(a, 'create-local', { wt, local: 'test/master', base, target });
  commitFile(a, 'mine', 'mine', 'mine');
  const sha = git(a, 'rev-parse', 'HEAD');
  action(wt, 'merge-source', { sha });
  const first = git(wt, 'rev-parse', 'HEAD');
  commitFile(b, 'theirs', 'theirs', 'team');
  git(b, 'push', 'origin', target);
  const next = git(b, 'rev-parse', 'HEAD');
  assert.throws(() => action(a, 'publish-verified', { verified: first, target }), { status: 1 });
  assert.equal(git(remote, 'rev-parse', target), next);
  action(a, 'fetch-target', { target });
  assert.equal(git(a, 'rev-parse', 'FETCH_HEAD'), next);
  action(wt, 'retry-base', { next });
  action(wt, 'merge-source', { sha });
  const verified = git(wt, 'rev-parse', 'HEAD');
  for (const parent of [sha, next]) git(wt, 'merge-base', '--is-ancestor', parent, verified);
  assert.equal(git(wt, 'show', verified + ':mine'), 'mine');
  assert.equal(git(wt, 'show', verified + ':theirs'), 'theirs');
  action(a, 'publish-verified', { verified, target });
  assert.equal(git(remote, 'rev-parse', target), verified);
  assert.equal(git(remote, 'rev-parse', 'master'), base);
  const testing = skill('testing');
  const shared = testing.split('## 共享提测\n')[1].split('## 菜单')[0];
  assert.match(shared, /最多自动重试一次/);
  assert.match(shared, /只重跑测试.*禁止推送/);
  assert.match(shared, /用户.*确认.*verified/);
  assert.doesNotMatch(shared, /--force|--delete/);
  assert.match(testing, /推送后 CI\*\*:共享模式.*临时模式.*--force-with-lease/);
});

test('cleanup: protect shared targets even with a local-looking name', t => {
  for (const name of ['testing', 'reset']) {
    assert.match(skill(name), /共享清理保护.*禁止删除远端/);
    assert.match(skill(name), /手工检出.*保留/);
    assert.match(skill(name), /配置已移除.*speccode-shared-test:.*保留/);
    assert.match(skill(name), /speccode-temp-test:.*停止/);
  }
  const { a, remote, wt } = fixture(t);
  const base = git(a, 'rev-parse', 'HEAD');
  git(remote, 'branch', 'test/master', base);
  action(a, 'create-local', { wt, local: 'test/master', base, target: 'test/master' });
  assert.match(git(wt, 'reflog', 'show', '--format=%gs', 'HEAD'), /speccode-shared-test:origin\/refs\/heads\/test\/master: updating HEAD/);
  git(a, 'worktree', 'remove', wt);
  git(a, 'branch', '-d', 'test/master');
  assert.equal(git(remote, 'rev-parse', 'test/master'), base);
  const testing = skill('testing');
  assert.ok(testing.includes('重建后合入并测试'));
  assert.match(testing, /临时推送.*远端归属.*同名.*停止/);
  assert.match(testing, /临时远端清理.*远端归属.*停止/);
  assert.match(skill('reset'), /原始配置.*test_branch.*worktree_dir/);
});

test('cleanup: temporary push and deletion reject stale consent even after background fetch', t => {
  const { a, b, remote } = fixture(t);
  const ref = 'refs/heads/test/master';
  const base = git(a, 'rev-parse', 'HEAD');
  const testing = skill('testing');
  function publish(source, expected) {
    const suffix = source ? '<已测 SHA>' : '';
    const command = 'push --force-with-lease=refs/heads/<测试分支>:<已确认 SHA> origin ' + suffix + ':refs/heads/<测试分支>';
    assert.ok(testing.includes('`git -C <主仓根> ' + command + '`'), command);
    return git(a, ...command.replaceAll('refs/heads/<测试分支>', ref)
      .replace('<已确认 SHA>', expected).replace('<已测 SHA>', source).split(' '));
  }
  publish(base, '');
  commitFile(b, 'teammate', 'new', 'teammate');
  git(b, 'push', 'origin', 'HEAD:' + ref);
  const changed = git(b, 'rev-parse', 'HEAD');
  git(a, 'fetch', 'origin');
  assert.equal(git(a, 'rev-parse', 'refs/remotes/origin/test/master'), changed);
  commitFile(a, 'mine', 'new', 'mine');
  const mine = git(a, 'rev-parse', 'HEAD');
  for (const [source, expected] of [[mine, ''], [mine, base], ['', base]]) {
    assert.throws(() => publish(source, expected), /stale info/);
    assert.equal(git(remote, 'rev-parse', ref), changed);
  }
  publish('', changed);
  assert.equal(git(remote, 'branch', '--list', 'test/master'), '');
});

for (const name of ['testing', 'reset']) {
  test(name + ': invalid config stops full and lite before routing or cleanup', () => {
    const firstStep = skill(name).split('## 前置\n')[1].split('\n2.')[0];
    assert.match(firstStep, /完整引擎.*lite.*读取失败.*JSON 对象.*数组.*字符串.*null.*退出/);
    assert.match(firstStep, /只有确认文件缺失.*未初始化/);
    assert.match(firstStep, /禁止.*临时模式.*清理/);
  });
}

test('first publish: exact first-parent chain, including unchanged sources and concurrent merges', t => {
  const { a, b, remote, wt } = fixture(t);
  const target = 'staging';
  const base = git(a, 'rev-parse', 'origin/staging');
  action(a, 'create-local', { wt, local: 'test/master', base, target });
  const head = () => git(wt, 'rev-parse', 'HEAD');
  const chain = () => action(wt, 'verify-chain', { base, verified: head() });
  action(wt, 'merge-source', { sha: base });
  assert.equal(head(), base);
  assert.equal(chain(), '');

  commitFile(a, 'feature', 'feature', 'feature');
  const feature = git(a, 'rev-parse', 'HEAD');
  action(wt, 'merge-source', { sha: feature });
  const first = head();
  action(wt, 'merge-source', { sha: feature });
  assert.equal(head(), first);
  commitFile(a, 'child', 'child', 'child');
  const child = git(a, 'rev-parse', 'HEAD');
  action(wt, 'merge-source', { sha: child });
  const expected = [first + ' ' + base + ' ' + feature, head() + ' ' + first + ' ' + child];
  assert.deepEqual(chain().split('\n'), expected);

  // Another process in this same checkout finishes before we read verified.
  commitFile(b, 'unselected', 'unselected', 'unselected');
  git(a, 'fetch', b, 'HEAD');
  action(wt, 'merge-source', { sha: git(a, 'rev-parse', 'FETCH_HEAD') });
  for (const sha of [base, feature, child]) git(wt, 'merge-base', '--is-ancestor', sha, head());
  assert.notDeepEqual(chain().split('\n'), expected);
  assert.equal(git(remote, 'rev-parse', target), base);
  const shared = skill('testing').split('## 共享提测\n')[1].split('## 菜单')[0];
  assert.match(shared, /Already up to date.*HEAD.*不变.*不追加/);
  assert.match(shared, /首次推送.*重试.*verify-chain.*第一父链.*双亲.*停止/);
});

test('cleanup: published merge outside trunk can be removed and recreated with a verified upstream', t => {
  const { a, remote, wt } = fixture(t);
  const target = 'staging';
  const local = 'test/master';
  const tracking = 'refs/remotes/origin/' + target;
  const base = git(a, 'rev-parse', tracking);
  action(a, 'create-local', { wt, local, base, target });
  commitFile(a, 'feature', 'feature', 'feature');
  action(wt, 'merge-source', { sha: git(a, 'rev-parse', 'HEAD') });
  const verified = git(wt, 'rev-parse', 'HEAD');
  action(a, 'publish-verified', { verified, target });
  assert.throws(() => git(a, 'merge-base', '--is-ancestor', verified, 'HEAD'), { status: 1 });
  assert.throws(() => git(a, 'rev-parse', '--verify', local + '@{upstream}'));
  action(a, 'fetch-target', { target });
  assert.equal(git(a, 'rev-parse', 'FETCH_HEAD'), verified);
  assert.equal(action(a, 'tracking-tip', { target }), verified);
  action(a, 'set-upstream', { target, local });
  assert.equal(action(a, 'check-upstream', { local }), tracking);
  action(a, 'remove-shared', { wt });
  action(a, 'delete-local', { local });
  assert.equal(git(remote, 'rev-parse', target), verified);
  action(a, 'create-local', { wt, local, base: verified, target });
  assert.equal(git(wt, 'rev-parse', 'HEAD'), verified);
  for (const name of ['testing', 'reset']) {
    assert.match(skill(name), /共享清理预检.*上游.*失败.*保留完整检出/);
  }
});
