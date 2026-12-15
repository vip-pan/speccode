// The engine's verb table — single source of truth shared by both fronts
// (bin/speccode.mjs CLI, bin/speccode-mcp.mjs MCP). Handlers take a flags
// object and return a JSON-serialisable result. Anything a front reads from
// stdin is injected here as `flags.payload` (write verbs) or `flags.fragment`
// (run-hook); handlers never touch fd 0 themselves.
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git } from './git.mjs';
import { parseBranchName, generateBranchId, validateBranchId, BRANCH_TYPES } from './slug.mjs';
import { queryPrState, repoMergeConfig, isSquashOnly } from './prtool.mjs';
import { loadConfig, saveConfig, backupConfig } from './config.mjs';
import { resolveDefaultBranch } from './detect.mjs';
import { buildHookPayload, runHook } from './hooks.mjs';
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
export function newBranchId(cwd, { id, randomBytes, listTaken = usedBranchIds } = {}) {
  if (id !== undefined) {
    if (!validateBranchId(id)) {
      return { ok: false, error: 'invalid branch id: expected an 8-char lowercase hex string ([0-9a-f]{8})' };
    }
    const taken = listTaken(cwd);
    if (taken.has(id)) {
      return { ok: false, error: `branch id already in use in this repository: ${id}` };
    }
    return { ok: true, id };
  }
  const taken = listTaken(cwd);
  return generateBranchId({ randomBytes, isTaken: (candidate) => taken.has(candidate) });
}

// Which verbs take data from stdin under the CLI, and how the shell must read
// it: 'payload' = JSON object required behind --json-stdin; 'fragment' =
// optional JSON merged under the hook envelope, read only when stdin is a pipe.
export const STDIN_MODE = Object.freeze({
  'write-config': 'payload',
  'run-hook': 'fragment',
});

export const VERBS = {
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

  'read-config': ({ cwd }) => ({ ok: true, config: loadConfig(speccodeDirOf(cwd)) }),

  'write-config': ({ cwd, 'json-stdin': jsonStdin, payload }) => {
    if (!jsonStdin) return { ok: false, error: 'write-config requires --json-stdin (pipe JSON via stdin)' };
    const cfg = payload;
    saveConfig(speccodeDirOf(cwd), cfg);
    return { ok: true };
  },

  'backup-config': ({ cwd }) => ({ ok: true, path: backupConfig(speccodeDirOf(cwd)) }),

  'default-branch': ({ cwd }) => ({
    ok: true, ...resolveDefaultBranch((args, opts) => git(args, { cwd, ...opts })),
  }),

  'parse-branch': ({ branch }) => {
    if (!branch || branch === true) return { ok: false, error: 'parse-branch requires --branch <name>' };
    return parseBranchName(branch);
  },

  'new-branch-id': ({ cwd, id }) => newBranchId(cwd, { id }),

  'query-pr': ({ cwd, number }) => {
    if (!number || number === true) return { ok: false, error: 'query-pr requires --number <N>' };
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
};

// The verb as the unknown-verb error names it. A verb that is not a string is no verb either, whatever coercion would do
// with it: an array or an object whose toString names a real verb is not dispatched, and a Symbol or an object without a
// toString does not throw. Objects and arrays take their JSON form (String() throws on an object whose toString is not
// callable), every other type keeps the text String() gives it when it has one, and a value that cannot be shown — one
// JSON cannot represent, or a callable whose toString throws — gets a fixed wording. The same rule as callTool in
// lib/mcp.mjs.
function verbShown(verb) {
  if (typeof verb === 'string') return verb;
  if (verb !== null && typeof verb === 'object') {
    try { return JSON.stringify(verb) ?? String(verb); } catch { return '[unserializable verb]'; }
  }
  try { return String(verb); } catch { return '[unserializable verb]'; }
}

export function runVerb(verb, flags = {}) {
  // own keys only: a bare lookup resolves 'toString' and its siblings from Object.prototype; a verb that is not a string
  // is unknown
  if (typeof verb !== 'string' || !Object.hasOwn(VERBS, verb)) return { ok: false, error: `unknown verb: ${verbShown(verb)}` };
  const handler = VERBS[verb];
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
