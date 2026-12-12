import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const TYPES = ['feature', 'bugfix', 'refactor', 'chore', 'dev'];
const USAGE = 'usage: worktree.mjs <feature|bugfix|refactor|chore|dev> <slug>';
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function checkArgs(type, slug) {
  if (!TYPES.includes(type) || typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$(?![\s\S])/.test(slug)) {
    throw new Error(USAGE);
  }
}

const BRANCH_ID = /^[0-9a-f]{8}$(?![\s\S])/;

export function newBranchId(bytes = randomBytes(4)) {
  const id = bytes.toString('hex');
  if (!BRANCH_ID.test(id)) throw new Error('invalid branch id source');
  return id;
}

export function buildBranchName(branchPrefix, id, slug, type) {
  if (!BRANCH_ID.test(id)) throw new Error('invalid branch id');
  const branch = branchPrefix + id + '-' + slug + '-' + type;
  checkArgs(type, slug);
  checkBranch(branch);
  return branch;
}

export function branchIdOf(branch, branchPrefix) {
  if (typeof branch !== 'string' || !branch.startsWith(branchPrefix)) return null;
  const segment = branch.slice(branchPrefix.length, branchPrefix.length + 8);
  return BRANCH_ID.test(segment) ? segment : null; // Legacy id-less layout has no segment to inherit.
}

export function resolveWorktreeNames({ codexHome, desktop, slug, type, id }) {
  checkArgs(type, slug);
  if (typeof codexHome !== 'string' || !isAbsolute(codexHome) || codexHome.includes('\0')) {
    throw new Error('invalid Codex home');
  }
  if (desktop != null && !isObject(desktop)) throw new Error('invalid Codex desktop settings');
  const root = desktop?.['git-worktree-root'];
  if (root != null && (typeof root !== 'string' || root.includes('\0') || (root.trim() && !isAbsolute(root.trim())))) {
    throw new Error('invalid Codex worktree root');
  }
  const configuredPrefix = desktop?.['git-branch-prefix'];
  if (configuredPrefix !== undefined && (typeof configuredPrefix !== 'string' || configuredPrefix.includes('\0'))) {
    throw new Error('invalid Codex branch name prefix');
  }
  const worktreeRoot = root?.trim() || join(codexHome, 'worktrees');
  const branchPrefix = configuredPrefix ?? 'codex/';
  const branch = buildBranchName(branchPrefix, id, slug, type);
  return { worktreeRoot, branchPrefix, branch };
}

export function checkBranch(branch) {
  // --branch checks stricter rules than a generic ref check and can expand @{-N}.
  const git = spawnSync('git', ['check-ref-format', '--branch', branch], { encoding: 'utf8', timeout: 5000 });
  if (git.error) throw new Error('cannot validate Codex branch name with Git');
  if (git.status !== 0 || git.stdout !== branch + '\n') throw new Error('invalid Codex branch name');
}

export function readCodexSettings() {
  return new Promise((resolve, reject) => {
    // The npm launcher spawns a native child sharing these pipes. Own the group
    // on Unix so a timed-out launcher cannot leave its server alive.
    const processGroup = process.platform !== 'win32';
    const child = spawn('codex', ['app-server', '--listen', 'stdio://'], {
      stdio: ['pipe', 'pipe', 'ignore'],
      detached: processGroup,
    });
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    let expected = 1;
    let codexHome;
    let settings;
    let error;
    let done = false;
    let stopTimer;
    let interrupted;
    const signals = processGroup ? ['SIGINT', 'SIGTERM', 'SIGHUP'] : [];
    const onInterrupt = (signal) => {
      interrupted ??= signal;
      done = true;
      clearTimeout(deadline);
      clearTimeout(stopTimer);
      stop();
    };
    const deadline = setTimeout(() => finish('Codex app-server timed out'), 5000);
    for (const signal of signals) process.on(signal, onInterrupt);

    function stop() {
      if (child.pid && processGroup) {
        try { process.kill(-child.pid, 'SIGKILL'); }
        catch { child.kill('SIGKILL'); }
      } else {
        child.kill('SIGKILL');
      }
      child.stdin.destroy();
      child.stdout.destroy();
    }

    function finish(message) {
      if (done) return;
      done = true;
      error = message;
      clearTimeout(deadline);
      child.stdin.end();
      // EOF is the normal shutdown path. Bound the wait for unresponsive servers.
      stopTimer = setTimeout(stop, 250);
    }

    function send(method, params, id) {
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    }

    child.on('error', () => finish('could not start Codex app-server; verify codex is on PATH'));
    child.stdin.on('error', () => finish('Codex app-server exited before returning settings'));
    lines.on('error', () => finish('could not read Codex app-server response'));
    child.on('close', () => {
      clearTimeout(deadline);
      clearTimeout(stopTimer);
      lines.close();
      for (const signal of signals) process.off(signal, onInterrupt);
      if (interrupted) {
        process.kill(process.pid, interrupted);
        return;
      }
      if (settings) resolve(settings);
      else reject(new Error(error ?? 'Codex app-server exited before returning settings'));
    });
    lines.on('line', (line) => {
      if (done || !line.trim()) return;
      let message;
      try { message = JSON.parse(line); } catch { finish('invalid Codex app-server response'); return; }
      if (!isObject(message)) { finish('invalid Codex app-server response'); return; }
      if (message.id !== expected) return; // Notifications and unrelated responses.
      const result = message.result;
      if (expected === 1) {
        if (typeof result?.codexHome !== 'string' || !isAbsolute(result.codexHome)) {
          finish('invalid Codex app-server initialize response');
          return;
        }
        codexHome = result.codexHome;
        expected = 2;
        send('initialized');
        // Omitting cwd keeps repository config out of the host worktree scope.
        send('config/read', { includeLayers: false }, 2);
      } else {
        if (!isObject(result?.config)) { finish('invalid Codex config/read response'); return; }
        settings = { codexHome, desktop: result.config.desktop };
        finish();
      }
    });
    send('initialize', { clientInfo: { name: 'speccode', version: '0.0.0' } }, 1);
  });
}

async function main([type, slug, ...extra]) {
  try {
    if (extra.length) throw new Error(USAGE);
    checkArgs(type, slug);
    const settings = await readCodexSettings();
    const id = newBranchId();
    console.log(JSON.stringify({ ok: true, id, ...resolveWorktreeNames({ ...settings, slug, type, id }) }));
  } catch (error) {
    console.log(JSON.stringify({ ok: false, error: error.message }));
    process.exitCode = 1;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
