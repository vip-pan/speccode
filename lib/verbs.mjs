// The engine's verb table — single source of truth shared by both fronts
// (bin/speccode.mjs CLI, bin/speccode-mcp.mjs MCP). Handlers take a flags
// object and return a JSON-serialisable result. Anything a front reads from
// stdin is injected here as `flags.payload` (write verbs) or `flags.fragment`
// (run-hook); handlers never touch fd 0 themselves.
import { readFileSync } from 'node:fs';
import { join, dirname, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git } from './git.mjs';
import { parseBranchName, generateBranchId, BRANCH_TYPES } from './slug.mjs';
import { detectPrToolFromUrl, isInstalled, queryPrState, repoMergeConfig, isSquashOnly } from './prtool.mjs';
import { reconcile } from './reconcile.mjs';
import { loadConfig, saveConfig, backupConfig, validateConfigShape } from './config.mjs';
import { readState, writeState, deleteState, listActiveFeatures, lintStateEntries, WORKTREE_STATUS } from './state.mjs';
import { resolveWorktreeDir, resolveDefaultBranch, worktreeDirIgnoreState } from './detect.mjs';
import { buildHookPayload, runHook } from './hooks.mjs';
import { listMemory, listMemoryKeys, listMemoryKeysIn, purgeMemory, readMemory, renameMemory, writeMemory, validateMemoryBranch } from './memory.mjs';
import { CONTRACT_VERSION, MCP_PROTOCOL_VERSIONS } from './contract.mjs';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

let engineVersionCache;
export function readEngineVersion() {
  if (engineVersionCache === undefined) {
    try {
      engineVersionCache = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8')).version ?? null;
    } catch {
      engineVersionCache = null;
    }
  }
  return engineVersionCache;
}

// Resolve the *main* repo root even when cwd is inside a linked worktree.
// `--show-toplevel` would return the worktree's own directory; `--git-common-dir`
// always points at the main repo's `.git` (shared across all linked worktrees).
export function repoRoot(cwd) {
  const commonDir = git(
    ['rev-parse', '--path-format=absolute', '--git-common-dir'],
    { cwd },
  ).stdout.trim();
  return dirname(commonDir);
}

export function speccodeDirOf(cwd) {
  return join(repoRoot(cwd), '.speccode');
}

const NUMBERED_REF_RE = new RegExp(`(?:^|/)((?:${BRANCH_TYPES.join('|')})/[^/]+)$`);

// Ids already taken by numbered branches, local and remote-tracking alike
// (refs/remotes/origin/feature/<id>-<title> is listed as origin/feature/...).
export function usedBranchIds(cwd) {
  const out = git(['for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes'], { cwd }).stdout;
  const ids = new Set();
  for (const name of out.split('\n')) {
    const m = name.match(NUMBERED_REF_RE);
    if (!m) continue;
    const parsed = parseBranchName(m[1]);
    if (parsed.ok && (parsed.kind === 'feature' || parsed.kind === 'sub')) {
      ids.add(parsed.kind === 'feature' ? parsed.id : parsed.parentId);
    }
  }
  return ids;
}

// Fresh id for a repository: skips every id a numbered branch already uses.
// randomBytes / listTaken are injection points for tests — the real crypto source
// gives a test no way to force a collision.
export function newBranchId(cwd, { randomBytes, listTaken = usedBranchIds } = {}) {
  const taken = listTaken(cwd);
  return generateBranchId({ randomBytes, isTaken: (id) => taken.has(id) });
}

// Branch-keyed memory home: reserved keys (`_knowledge`, `_exploring/*`) and
// unregistered branches resolve to the main repo (null state); a registered
// branch with a worktree owns its worktree's .speccode/memory/. The join
// lives here, not in memory.mjs — the lib stays state-free.
const memoryStateFor = (sd, branch) => (branch.startsWith('_') ? null : readState(sd, branch));

// Which verbs take data from stdin under the CLI, and how the shell must read
// it: 'payload' = JSON object required behind --json-stdin; 'fragment' =
// optional JSON merged under the hook envelope, read only when stdin is a pipe.
export const STDIN_MODE = Object.freeze({
  'write-config': 'payload',
  'write-state': 'payload',
  'write-memory': 'payload',
  'rename-memory': 'payload',
  'run-hook': 'fragment',
});

export const VERBS = {
  'resolve-speccode-dir': ({ cwd }) => ({ ok: true, speccodeDir: speccodeDirOf(cwd) }),
  // Self-locating plugin root: anchored on this file's own location, so it is
  // independent of how the plugin is installed and of the invoking cwd. Skills
  // use it to reference in-plugin files without host-specific variables.
  'plugin-root': () => ({ ok: true, root: PACKAGE_ROOT }),

  'contract-version': () => ({
    ok: true,
    contractVersion: CONTRACT_VERSION,
    engineVersion: readEngineVersion(),
    protocolVersions: [...MCP_PROTOCOL_VERSIONS],
  }),

  'detect-remote': ({ cwd }) => {
    const remote = 'origin';
    const r = git(['remote', 'get-url', remote], { cwd, allowFail: true });
    const url = r.code === 0 ? r.stdout.trim() : '';
    const guess = detectPrToolFromUrl(url);
    return { ok: true, remote, url, prToolGuess: guess, installed: isInstalled(guess) };
  },

  reconcile: ({ cwd, 'advance-pr': advancePr }) => {
    const sc = speccodeDirOf(cwd);
    const cfg = loadConfig(sc);
    let queryPr;
    if (advancePr) {
      const tool = cfg && cfg.pr_tool;
      if (tool && tool !== 'none') {
        queryPr = (prNumber) => queryPrState(tool, String(prNumber), { cwd });
      }
    }
    // A relative config worktree_dir must resolve against the repo root (where
    // .speccode lives), never the process cwd — isPathInside would otherwise
    // anchor it wherever the CLI happened to be launched from.
    const res = reconcile(sc, {
      cwd,
      worktreeDir: cfg?.worktree_dir
        ? isAbsolute(cfg.worktree_dir) ? cfg.worktree_dir : resolve(dirname(sc), cfg.worktree_dir)
        : undefined,
      queryPr,
    });
    return { ok: true, orphans: res.orphans, conflicts: res.conflicts, advanced: res.advanced,
      features: res.features };
  },

  'read-config': ({ cwd }) => ({ ok: true, config: loadConfig(speccodeDirOf(cwd)) }),

  'write-config': ({ cwd, 'json-stdin': jsonStdin, payload }) => {
    if (!jsonStdin) return { ok: false, error: 'write-config requires --json-stdin (pipe JSON via stdin)' };
    const cfg = payload;
    saveConfig(speccodeDirOf(cwd), cfg);
    return { ok: true };
  },

  'backup-config': ({ cwd }) => ({ ok: true, path: backupConfig(speccodeDirOf(cwd)) }),

  'write-state': ({ cwd, branch, 'json-stdin': jsonStdin, payload }) => {
    if (!jsonStdin) return { ok: false, error: 'write-state requires --json-stdin (pipe JSON via stdin)' };
    writeState(speccodeDirOf(cwd), branch, payload);
    return { ok: true };
  },

  'delete-state': ({ cwd, branch }) => {
    deleteState(speccodeDirOf(cwd), branch);
    return { ok: true };
  },

  // Read-only shape lint over config + every state entry (both dirs). Reports
  // drift; fixing stays with the user-confirmed flows (idempotent init diff,
  // reset) — lint never mutates anything. lintStateEntries is deliberately
  // tolerant: a hand-mangled file is described, never a crash.
  'lint-state': ({ cwd }) => {
    const sd = speccodeDirOf(cwd);
    return { ok: true, config: { warnings: validateConfigShape(loadConfig(sd)) }, states: lintStateEntries(sd) };
  },

  'feature-progress': ({ cwd, branch }) => {
    const st = readState(speccodeDirOf(cwd), branch);
    if (!st) return { ok: false, error: `no state for ${branch}` };
    // v3: one branch IS one unit (branch ↔ worktree 1:1, design D3).
    return { ok: true, total: 1,
      completed: st.status === WORKTREE_STATUS.COMPLETED ? 1 : 0,
      worktree: st.worktree ?? null };
  },

  'resolve-worktree-dir': ({ cwd }) => {
    const cfg = loadConfig(speccodeDirOf(cwd));
    const { dir, source } = resolveWorktreeDir(cfg);
    return { ok: true, dir, source, ignore: worktreeDirIgnoreState(repoRoot(cwd), dir) };
  },

  'default-branch': ({ cwd }) => ({
    ok: true, ...resolveDefaultBranch((args, opts) => git(args, { cwd, ...opts })),
  }),

  'parse-branch': ({ branch }) => {
    if (!branch || branch === true) return { ok: false, error: 'parse-branch requires --branch <name>' };
    return parseBranchName(branch);
  },

  'new-branch-id': ({ cwd }) => newBranchId(cwd),

  'query-pr': ({ cwd, number }) => {
    if (!number) return { ok: false, error: 'query-pr requires --number <N>' };
    const cfg = loadConfig(speccodeDirOf(cwd));
    if (!cfg) return { ok: false, error: 'no .speccode/config.json; run /speccode:init first' };
    const tool = cfg.pr_tool;
    if (!tool || tool === 'none') return { ok: false, error: 'pr_tool is none; cannot query PR state' };
    return { ok: true, state: queryPrState(tool, String(number), { cwd }) };
  },

  // The only verb that always exits 0: hook failures are warn-only and must
  // never break the invoking command. All errors collapse into the hook field.
  'run-hook': ({ cwd, event, fragment, fragmentWarning }) => {
    try {
      if (!event || event === true) {
        return { ok: true, hook: { ran: false, ok: true, warning: 'run-hook called without --event' } };
      }
      const cfg = loadConfig(speccodeDirOf(cwd));
      // The caller fragment arrives pre-parsed from the front (CLI: stdin when
      // piped; MCP: the `fragment` argument). Anything that is not a plain
      // object degrades to {} — the envelope fields stay authoritative.
      const frag = fragment && typeof fragment === 'object' && !Array.isArray(fragment) ? fragment : {};
      const root = repoRoot(cwd);
      const payload = buildHookPayload(event, frag, { repoRoot: root, cwd: resolve(cwd) });
      const hook = runHook(cfg, event, payload, { spawnCwd: root });
      if (fragmentWarning) {
        hook.warning = hook.warning ? `${hook.warning}; ${fragmentWarning}` : fragmentWarning;
      }
      return { ok: true, hook };
    } catch (err) {
      return { ok: true, hook: { ran: false, ok: false, error: String(err?.message || err) } };
    }
  },

  'repo-merge-config': ({ cwd }) => {
    const cfg = loadConfig(speccodeDirOf(cwd));
    const tool = cfg?.pr_tool ?? 'none';
    const config = repoMergeConfig(tool, { cwd });
    return { ok: true, config, squashOnly: isSquashOnly(config) };
  },

  'read-memory': ({ cwd, branch }) => {
    if (!branch || branch === true) return { ok: false, error: 'read-memory requires --branch <F>' };
    if (!validateMemoryBranch(branch)) {
      return { ok: false, error: `invalid branch name: ${branch}` };
    }
    const sd = speccodeDirOf(cwd);
    return { ok: true, memory: readMemory(sd, memoryStateFor(sd, branch), branch) };
  },

  'write-memory': ({ cwd, branch, 'json-stdin': jsonStdin, payload }) => {
    if (!jsonStdin) return { ok: false, error: 'write-memory requires --json-stdin (pipe JSON via stdin)' };
    if (!branch || branch === true) return { ok: false, error: 'write-memory requires --branch <F>' };
    if (!validateMemoryBranch(branch)) {
      return { ok: false, error: `invalid branch name: ${branch}` };
    }
    const { mode, content } = payload;
    if (mode !== 'replace' && mode !== 'append') {
      return { ok: false, error: 'write-memory mode must be "replace" or "append"' };
    }
    if (typeof content !== 'string') return { ok: false, error: 'write-memory content must be a string' };
    const sd = speccodeDirOf(cwd);
    const path = writeMemory(sd, memoryStateFor(sd, branch), branch, content, mode);
    return { ok: true, path };
  },

  'list-memory': ({ cwd }) => {
    // files + completed annotation: visibility for stale branch memories
    // (join lives here, not in memory.mjs — the lib stays state-free).
    // Aggregated over two homes: the main repo dir plus every registered
    // branch's worktree dir. A branch present in BOTH homes (EXDEV double,
    // stale main copy) resolves to its worktree entry — for a registered
    // branch the worktree copy is the live one; Map.set keeps the main-scan
    // position but overwrites the value (worktree wins). `topics` stays
    // main-dir derived (shape unchanged).
    const sd = speccodeDirOf(cwd);
    const features = listActiveFeatures(sd);
    const statusByBranch = new Map();
    for (const f of features) {
      if (typeof f?.branch === 'string') {
        statusByBranch.set(f.branch, f.status === WORKTREE_STATUS.COMPLETED);
      }
    }
    const byBranch = new Map();
    for (const branch of listMemoryKeys(sd)) {
      byBranch.set(branch, {
        branch,
        completed: statusByBranch.has(branch) ? statusByBranch.get(branch) : null,
        home: 'main',
      });
    }
    for (const f of features) {
      if (typeof f?.worktree !== 'string' || !f.worktree) continue;
      for (const branch of listMemoryKeysIn(join(f.worktree, '.speccode', 'memory'))) {
        byBranch.set(branch, {
          branch,
          completed: f.status === WORKTREE_STATUS.COMPLETED,
          home: 'worktree',
        });
      }
    }
    return { ok: true, topics: listMemory(sd), files: [...byBranch.values()] };
  },

  'purge-memory': ({ cwd, branch }) => {
    // Flag form (no payload → no --json-stdin), mirroring delete-state.
    if (!branch || branch === true) return { ok: false, error: 'purge-memory requires --branch <F>' };
    if (!validateMemoryBranch(branch)) return { ok: false, error: `invalid branch name: ${branch}` };
    const sd = speccodeDirOf(cwd);
    const { purged, path } = purgeMemory(sd, memoryStateFor(sd, branch), branch);
    return { ok: true, purged, path };
  },

  'rename-memory': ({ cwd, branch, to, 'json-stdin': jsonStdin }) => {
    if (!jsonStdin) return { ok: false, error: 'rename-memory requires --json-stdin (pipe JSON via stdin)' };
    if (!branch || branch === true) return { ok: false, error: 'rename-memory requires --branch <from>' };
    if (!to || to === true) return { ok: false, error: 'rename-memory requires --to <to>' };
    try {
      const sd = speccodeDirOf(cwd);
      const path = renameMemory(sd, memoryStateFor(sd, branch), memoryStateFor(sd, to), branch, to);
      return { ok: true, from: branch, to, path };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  },
};

export function runVerb(verb, flags = {}) {
  const handler = VERBS[verb];
  if (!handler) return { ok: false, error: `unknown verb: ${verb}` };
  if (STDIN_MODE[verb] === 'payload' && flags['json-stdin']
      && (flags.payload === null || typeof flags.payload !== 'object')) {
    return { ok: false, error: `${verb} requires a JSON object payload` };
  }
  try {
    return handler(flags);
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}
