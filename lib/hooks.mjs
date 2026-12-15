import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractFeatureId, validateBranchId } from './slug.mjs';
import { nowIso } from './timestamp.mjs';

// best effort by design: a cleanup failure must never replace the hook's own verdict
const removeQuietly = (dir) => {
  if (!dir) return;
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* nothing more to do */ }
};

// Config-driven lifecycle hooks. Failure semantics are warn-only: a hook must
// never break the invoking command. runHook never throws; the CLI's run-hook
// verb folds every outcome into the hook field and always exits 0.
export const HOOK_EVENTS = [
  'onExplored', 'onFeatureCreated', 'onWorktreeCreated', 'onProposed',
  'onBrainstormed', 'onPlanned', 'onTaskCompleted', 'onCodeReviewRequested',
  'onCodeReviewCompleted', 'onWorktreeFinished', 'onFeatureFinished',
  'onPrOpened', 'onSynced', 'onArchived',
  // testing: one notification when the real merges are done, one per test-source result
  'onTestMerged', 'onTested',
];

// ctx carries what only the caller can know: repoRoot (lib/verbs.mjs resolves it via
// --git-common-dir) and cwd. Event context fields (command, feature_branch,
// worktree_branch, pr_number, task, worktree_branches, test_branch, source,
// result) come from the caller via `fields`. The engine's four envelope
// fields spread last: they are authoritative and a caller fragment can never
// override them.
export function buildHookPayload(event, fields, ctx) {
  const { feature_id, ...rest } = fields ?? {};
  const id = validateBranchId(feature_id) ? feature_id
    : extractFeatureId(rest.feature_branch) ?? extractFeatureId(rest.worktree_branch);
  return {
    ...rest, ...(id ? { feature_id: id } : {}),
    event,
    timestamp: nowIso(),
    repo_root: ctx.repoRoot,
    cwd: ctx.cwd,
  };
}

export function runHook(config, event, payload, opts = {}) {
  try {
    if (!HOOK_EVENTS.includes(event)) {
      return { ran: false, ok: true, warning: `unknown hook event: ${event}` };
    }
    const cmd = config?.hooks?.[event];
    if (!cmd) return { ran: false, ok: true };
    const timeoutMs = opts.timeoutMs ?? 30000;
    // opts.spawnCwd (the verb layer passes the main repo root) wins; payload.cwd is an
    // informational envelope field, not an exec directive.
    const spawnCwd = opts.spawnCwd ?? payload?.cwd ?? undefined;
    const spawn = opts.spawn ?? ((command, input) => {
      const run = (options) => {
        const r = spawnSync('sh', ['-c', command], { encoding: 'utf8', timeout: timeoutMs, cwd: spawnCwd, ...options });
        return { code: r.status, signal: r.signal, error: r.error, stderr: r.stderr };
      };
      // Through a pipe the parent writes the payload while the hook may already be exiting: a hook that
      // never reads its stdin makes that write fail with EPIPE and a successful hook is reported as
      // failed. The payload therefore goes through a file in a private (0700) directory, removed after
      // the hook; only when that directory cannot be written does the payload fall back to the pipe,
      // and the result then carries a warning so the environment problem stays visible.
      let dir = null;
      try {
        dir = mkdtempSync(join(tmpdir(), `speccode-hook-${process.pid}-`));
        // 'wx' is defence in depth: inside a fresh private directory nothing exists under that name
        writeFileSync(join(dir, 'payload.json'), input, { mode: 0o600, flag: 'wx' });
      } catch (err) {
        removeQuietly(dir);
        const reason = String(err?.code ?? err?.message ?? err);
        return { ...run({ input }), warning: `payload not staged (${reason}); piped to the hook` };
      }
      try {
        const fd = openSync(join(dir, 'payload.json'), 'r');
        try {
          return run({ stdio: [fd, 'pipe', 'pipe'] });
        } finally {
          closeSync(fd);
        }
      } finally {
        removeQuietly(dir);
      }
    });
    const r = spawn(cmd, JSON.stringify(payload) + '\n');
    // a spawn implementation may attach a non-fatal warning to its result (the default one does when
    // the payload could not be staged); it rides along on whichever verdict the hook earns
    const warning = r.warning ? { warning: r.warning } : {};
    if (r.error || r.code === null || r.code === undefined) {
      return { ran: true, ok: false, error: String(r.error?.message || `terminated by ${r.signal}`), ...warning };
    }
    if (r.code !== 0) {
      const detail = String(r.stderr || '').slice(0, 500) || `exit code ${r.code}`;
      return { ran: true, ok: false, exitCode: r.code, error: detail, ...warning };
    }
    return { ran: true, ok: true, ...warning };
  } catch (err) {
    return { ran: true, ok: false, error: String(err?.message || err) };
  }
}
