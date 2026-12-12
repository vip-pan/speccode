import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { watch } from 'node:fs/promises';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { GIT_ENV } from './helpers/tmprepo.mjs';
import { buildBranchName, newBranchId } from '../.codex-plugin/worktree.mjs';

const cli = fileURLToPath(new URL('../.codex-plugin/worktree.mjs', import.meta.url));
const privateText = 'PRIVATE-NATIVE-PROCESS-DATA';

function fixture(t, desktop = {}, mode = 'normal') {
  const dir = mkdtempSync(join(tmpdir(), 'speccode-codex-test-'));
  const pidFile = join(dir, 'server.pid');
  const workerFile = join(dir, 'worker.pid');
  t.after(() => {
    for (const file of [workerFile, pidFile]) {
      if (!existsSync(file)) continue;
      try { process.kill(Number(readFileSync(file, 'utf8')), 'SIGKILL'); }
      catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
    rmSync(dir, { recursive: true, force: true });
  });
  const codexHome = join(dir, 'effective home');
  const env = {
    ...GIT_ENV,
    PATH: [dir, process.env.PATH].join(delimiter),
    HOME: dir,
    CODEX_HOME: join(dir, 'env home'),
  };
  const stub = async function (args, pidFile, codexHome, desktop, mode, privateText, workerFile) {
    const assert = (await import('node:assert/strict')).default;
    const { writeFileSync } = await import('node:fs');
    const { createInterface } = await import('node:readline');
    assert.deepEqual(args, ['app-server', '--listen', 'stdio://']);
    writeFileSync(pidFile, String(process.pid));
    process.stderr.write(privateText);
    if (mode === 'wrapper-timeout') {
      const { spawn } = await import('node:child_process');
      const worker = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' });
      writeFileSync(workerFile, String(worker.pid));
      return;
    }
    const responses = createInterface({ input: process.stdin });
    const reply = (body) => console.log(JSON.stringify({ jsonrpc: '2.0', ...body }));
    let step = 0;
    for await (const line of responses) {
      const message = JSON.parse(line);
      assert.equal(message.jsonrpc, '2.0');
      switch (step++) {
        case 0:
          assert.equal(message.method, 'initialize');
          assert.equal(message.id, 1);
          assert.ok(message.params.clientInfo.name && message.params.clientInfo.version);
          if (mode === 'exit') process.exit(7);
          if (mode === 'malformed') { console.log(privateText); break; }
          if (mode === 'timeout') {
            process.on('SIGTERM', () => {});
            setInterval(() => {}, 1000);
            break;
          }
          reply({ id: 1, result: { codexHome, userAgent: privateText } });
          break;
        case 1:
          assert.equal(message.method, 'initialized');
          assert.equal(message.id, undefined);
          break;
        case 2:
          assert.equal(message.method, 'config/read');
          assert.equal(message.id, 2);
          assert.deepEqual(message.params, { includeLayers: false });
          reply({ method: 'test/notification', params: { data: privateText } });
          if (mode === 'rpc-error') {
            reply({ id: 2, error: { code: -32603, message: privateText } });
          } else if (mode === 'missing-config') {
            reply({ id: 2, result: { origins: {}, layers: null } });
          } else {
            reply({ id: 2, result: { config: { desktop, unrelated: privateText }, origins: {}, layers: null } });
          }
          break;
        default:
          assert.fail('unexpected app-server request');
      }
    }
  };
  writeFileSync(join(dir, 'codex'), '#!' + process.execPath + '\n(' + stub.toString() + ')'
    + '(process.argv.slice(2), ...' + JSON.stringify([pidFile, codexHome, desktop, mode, privateText, workerFile]) + ');\n',
  { mode: 0o700 });

  return {
    codexHome,
    pidFile,
    workerFile,
    dir,
    launch() {
      return spawn(process.execPath, [cli, 'dev', 'payment-api'], { cwd: dir, env, detached: true, stdio: 'ignore' });
    },
    run(args = ['bugfix', 'payment-api']) {
      const result = spawnSync(process.execPath, [cli, ...args], { cwd: dir, env, encoding: 'utf8', timeout: 9000 });
      assert.ifError(result.error);
      assert.equal(result.stderr, '');
      assert.match(result.stdout, /^[^\r\n]+\n$/);
      assert.ok(!result.stdout.includes(privateText));
      return { status: result.status, answer: JSON.parse(result.stdout) };
    },
  };
}

function assertFailure(result, pattern) {
  assert.equal(result.status, 1);
  assert.deepEqual(Object.keys(result.answer).sort(), ['error', 'ok']);
  assert.equal(result.answer.ok, false);
  assert.match(result.answer.error, pattern);
}

function assertStopped(pidFile) {
  const pid = Number(readFileSync(pidFile, 'utf8'));
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
}

test('CLI uses the initialized Codex home and defaults, and stops app-server', (t) => {
  const { run, codexHome, pidFile } = fixture(t);
  const result = run();
  assert.equal(result.status, 0);
  const { answer } = result;
  assert.deepEqual(Object.keys(answer).sort(), ['branch', 'branchPrefix', 'id', 'ok', 'worktreeRoot']);
  assert.equal(answer.ok, true);
  assert.match(answer.id, /^[0-9a-f]{8}$/);
  assert.equal(answer.worktreeRoot, join(codexHome, 'worktrees'));
  assert.equal(answer.branchPrefix, 'codex/');
  assert.equal(answer.branch, 'codex/' + answer.id + '-payment-api-bugfix');
  assertStopped(pidFile);
});

test('CLI uses an absolute root and nested native prefix from config/read', (t) => {
  const root = join(tmpdir(), 'team worktrees');
  const { run } = fixture(t, { 'git-worktree-root': root, 'git-branch-prefix': 'team/codex/' });
  const answer = run(['dev', 'payment-api']).answer;
  assert.match(answer.id, /^[0-9a-f]{8}$/);
  assert.deepEqual({ ...answer, id: '<id>' }, {
    ok: true, id: '<id>', worktreeRoot: root, branchPrefix: 'team/codex/', branch: 'team/codex/' + answer.id + '-payment-api-dev',
  });
});

test('blank and null roots use the initialized Codex home', (t) => {
  for (const root of [null, ' \t ']) {
    const { run, codexHome } = fixture(t, { 'git-worktree-root': root });
    assert.equal(run().answer.worktreeRoot, join(codexHome, 'worktrees'));
  }
});

test('relative and tilde roots fail instead of resolving against the current directory or home', (t) => {
  for (const root of ['relative', '~/personal', 42]) {
    assertFailure(fixture(t, { 'git-worktree-root': root }).run(), /worktree root/i);
  }
});

test('invalid Git branch names and leading option prefixes fail without echoing settings', (t) => {
  for (const prefix of ['team//codex/', 'team/private name/', ' team/', '-prefix/', '@{-1}']) {
    assertFailure(fixture(t, { 'git-branch-prefix': prefix }).run(), /branch name/i);
  }
});

test('invalid CLI arguments fail before starting Codex', (t) => {
  const { run, pidFile } = fixture(t);
  for (const args of [['invalid', 'payment-api'], ['bugfix'], ['dev', '']]) {
    assertFailure(run(args), /usage/i);
  }
  assert.ok(!existsSync(pidFile));
});

for (const [mode, error] of [
  ['exit', /exit/i], ['malformed', /invalid/i], ['rpc-error', /config\/read/i], ['missing-config', /config\/read/i],
  ['timeout', /timed out/i],
]) {
  test('CLI returns a redacted failure and stops app-server: ' + mode, (t) => {
    const { run, pidFile } = fixture(t, {}, mode);
    assertFailure(run(), error);
    assertStopped(pidFile);
  });
}

test('timeout stops a wrapped native server that inherited stdio', { skip: process.platform === 'win32' }, (t) => {
  const { run, pidFile, workerFile } = fixture(t, {}, 'wrapper-timeout');
  assertFailure(run(), /timed out/i);
  assertStopped(pidFile);
  assertWorkerStopped(workerFile);
});

function assertWorkerStopped(workerFile) {
  const worker = readFileSync(workerFile, 'utf8');
  const status = spawnSync('ps', ['-o', 'stat=', '-p', worker], { encoding: 'utf8' });
  assert.ifError(status.error);
  assert.match(status.stdout.trim(), /^(?:Z.*)?$/, 'native server must not be running');
}

test('interrupting the resolver stops its detached app-server', { skip: process.platform === 'win32' }, async (t) => {
  const { dir, launch, pidFile, workerFile } = fixture(t, {}, 'wrapper-timeout');
  const signal = AbortSignal.timeout(4000);
  const events = watch(dir, { signal });
  const next = events.next(); // Subscribe before starting the server.
  const child = launch();
  t.after(() => child.kill('SIGKILL'));
  const exited = once(child, 'exit');
  try {
    await next;
    while (!existsSync(workerFile)) await events.next();
    process.kill(-child.pid, 'SIGINT');
    assert.deepEqual(await exited, [null, 'SIGINT']);
    assertStopped(pidFile);
    assertWorkerStopped(workerFile);
  } finally {
    await events.return();
  }
});

test('branch id helpers are deterministic on injected bytes and validated', () => {
  assert.equal(newBranchId(Buffer.from('c3d4e5f6', 'hex')), 'c3d4e5f6');
  assert.match(newBranchId(), /^[0-9a-f]{8}$/);
  assert.equal(buildBranchName('team/', 'c3d4e5f6', 'payment-api', 'bugfix'), 'team/c3d4e5f6-payment-api-bugfix');
  assert.equal(buildBranchName('', 'feedface', 'speccode-test', 'dev'), 'feedface-speccode-test-dev');
  for (const id of ['C3D4E5F6', 'c3d4e5f', 'c3d4e5f66', '', null, undefined]) {
    assert.throws(() => buildBranchName('team/', id, 'payment-api', 'bugfix'), /branch id/i);
  }
  assert.throws(() => newBranchId(Buffer.alloc(8)), /branch id source/i);
  assert.throws(() => buildBranchName('team/', 'c3d4e5f6', 'Bad Slug', 'bugfix'), /usage/i);
});
