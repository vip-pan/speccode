import { copyFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { readJson, writeJsonAtomic } from './atomic.mjs';
import { git } from './git.mjs';
import { nowIso } from './timestamp.mjs';

// Backup retention window (newest N `config.json.bak.*` survive rotation).
// A fixed constant, deliberately not a config field — an ops detail that
// doesn't earn a place in the config schema.
export const BACKUP_KEEP = 5;

export function configPath(speccodeDir) {
  return join(speccodeDir, 'config.json');
}

export function loadConfig(speccodeDir) {
  return readJson(configPath(speccodeDir));
}

function isTestBranchShortName(name) {
  return typeof name === 'string' && name.length > 0 && !/[\s\0]/u.test(name)
    && !name.startsWith('-') && !name.startsWith('origin/') && !name.startsWith('refs/')
    && name !== 'HEAD' && name !== '@';
}

export function saveConfig(speccodeDir, config) {
  if (config && Object.hasOwn(config, 'test_branch')) {
    const name = config.test_branch;
    // Check the literal ref without expanding checkout shorthand such as @{-1}.
    if (!isTestBranchShortName(name)
        || git(['check-ref-format', `refs/heads/${name}`], { allowFail: true }).code !== 0) {
      throw new Error('test_branch must be a valid short branch name (e.g. staging or qa/integration)');
    }
  }
  writeJsonAtomic(configPath(speccodeDir), config);
}

export function backupConfig(speccodeDir) {
  const p = configPath(speccodeDir);
  if (!existsSync(p)) return null;
  const stamp = nowIso().replace(/:/g, '-');
  const dest = `${p}.bak.${stamp}`;
  copyFileSync(p, dest);
  // Rotation: only siblings sharing the `config.json.bak.` prefix are ever
  // considered; filename timestamps sort identically to creation order.
  const dir = dirname(p);
  const prefix = `${basename(p)}.bak.`;
  const baks = readdirSync(dir).filter((f) => f.startsWith(prefix)).sort();
  for (const old of baks.slice(0, Math.max(0, baks.length - BACKUP_KEEP))) {
    rmSync(join(dir, old), { force: true });
  }
  return dest;
}

// Read-side shape lint for config. Warning strings only, never throws.
// Fields outside the v3 set (including anything deleted from earlier config
// generations) are plain unknown keys: tolerated on read, never warned about,
// never consumed — no retired-field mechanism exists.
export function validateConfigShape(config) {
  if (!config || typeof config !== 'object') return [];
  const warnings = [];
  if (Object.hasOwn(config, 'test_branch') && !isTestBranchShortName(config.test_branch)) {
    warnings.push('test_branch must be a short branch name');
  }
  if (config.pr_tool !== undefined && !['gh', 'glab', 'none'].includes(config.pr_tool)) {
    warnings.push(`invalid pr_tool: ${config.pr_tool} (allowed: gh, glab, none)`);
  }
  for (const f of ['worktree_dir']) {
    if (config[f] !== undefined && typeof config[f] !== 'string') warnings.push(`${f} must be a string`);
  }
  if (config.hooks !== undefined) {
    const badHooks = typeof config.hooks !== 'object' || config.hooks === null || Array.isArray(config.hooks)
      || Object.values(config.hooks).some((v) => typeof v !== 'string');
    if (badHooks) warnings.push('hooks must be a map of event name → shell command string');
  }
  return warnings;
}

export function diffFields(oldCfg, newCfg) {
  const keys = new Set([...Object.keys(oldCfg || {}), ...Object.keys(newCfg || {})]);
  const out = [];
  for (const key of keys) {
    const o = (oldCfg || {})[key];
    const n = (newCfg || {})[key];
    if (JSON.stringify(o) !== JSON.stringify(n)) {
      out.push({ key, old: o, new: n });
    }
  }
  return out;
}
