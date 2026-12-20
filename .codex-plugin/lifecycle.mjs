import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { loadConfig } from '../lib/config.mjs';
import { resolveDefaultBranch } from '../lib/detect.mjs';
import { branchIdOf, buildBranchName, checkBranch, newBranchId, readCodexSettings, resolveWorktreeNames } from './worktree.mjs';

const MARKER = 'speccode-codex-worktree.json';
const TEST_SLUG = 'speccode-test';
const KINDS = ['feature', 'child', 'test'];
const FEATURE_TYPES = ['feature', 'bugfix', 'refactor', 'chore'];
const STATUSES = ['planned', 'in_progress', 'testing', 'done', 'cancelled'];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$(?![\s\S])/;
const BRANCH_ID = /^[0-9a-f]{8}$(?![\s\S])/;
const OID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const heads = (branch) => 'refs/heads/' + branch;
const cleanLine = (stdout) => stdout.replace(/\n$/, '');
const manifestFor = (slug) => 'speccode/features/' + slug + '/feature.md';
const demand = (condition, message) => { if (!condition) throw new Error(message); };

function git(cwd, args, { allowFail = false } = {}) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.error) throw r.error;
  const result = { code: r.status ?? 1, stdout: r.stdout, stderr: r.stderr };
  if (!allowFail) demand(result.code === 0, 'git ' + args[0] + ' failed: ' + result.stderr.trim());
  return result;
}

function localTip(cwd, branch) {
  const { code, stdout } = git(cwd, ['show-ref', '--verify', '--hash', heads(branch)], { allowFail: true });
  return code === 0 ? cleanLine(stdout) : null;
}

function worktreeList(cwd) {
  return git(cwd, ['worktree', 'list', '--porcelain', '-z']).stdout.split('\0\0').filter(Boolean).map((record) => {
    const [path, ...fields] = record.split('\0');
    const branch = fields.find((line) => line.startsWith('branch refs/heads/'));
    return {
      path: path.slice('worktree '.length),
      branch: branch?.slice('branch refs/heads/'.length) ?? null,
      tip: fields.find((line) => line.startsWith('HEAD '))?.slice(5) ?? null,
      locked: fields.some((line) => /^locked(?: |$)/.test(line)),
      unusable: fields.some((line) => /^(?:prunable|bare)(?: |$)/.test(line)),
    };
  });
}

function identity(cwd) {
  const field = (...args) => realpathSync.native(cleanLine(git(cwd, ['rev-parse', ...args]).stdout));
  return {
    common: field('--path-format=absolute', '--git-common-dir'),
    admin: field('--absolute-git-dir'),
    top: field('--show-toplevel'),
  };
}

const repoScope = (common) => createHash('sha256').update(common).digest('hex').slice(0, 24);
const managedNamespace = (common) => join('speccode-worktrees', repoScope(common));

function readOwner(common, entry) {
  if (entry.unusable || !entry.branch || !OID.test(entry.tip)) return null;
  try {
    const id = identity(entry.path);
    if (id.common !== common || id.top !== entry.path || dirname(id.admin) !== join(common, 'worktrees')) return null;
    const file = join(id.admin, MARKER);
    if (!lstatSync(file).isFile()) return null;
    const owner = JSON.parse(readFileSync(file, 'utf8'));
    if (owner.version !== 1 || owner.common !== common || owner.path !== id.top || owner.branch !== entry.branch ||
      !KINDS.includes(owner.kind) || !SLUG.test(owner.slug) || !OID.test(owner.base) ||
      (owner.kind === 'child' ? typeof owner.parentBranch !== 'string' : owner.parentBranch !== undefined) ||
      !isAbsolute(owner.root) || !id.top.startsWith(join(owner.root, managedNamespace(common)) + sep)) return null;
    return { ...owner, tip: entry.tip, locked: entry.locked };
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    // A malformed or inaccessible marker proves nothing about ownership.
    return null;
  }
}

function sections(text) {
  const lines = text.split(/\r?\n/);
  const rows = [], pending = [];
  const tableHeading = '子变更状态表', logHeading = '变更记录';
  const header = ['子变更', '分支', '依赖', '状态', '说明'];
  let section, tableLines = 0;
  const seenSections = new Set(), seenSlugs = new Set(), seenBranches = new Set();
  for (const [index, line] of lines.entries()) {
    const heading = /^ {0,3}#{1,2}\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      section = heading[1];
      if (section === tableHeading || section === logHeading) {
        demand(!seenSections.has(section), 'duplicate checklist section: ' + section);
        seenSections.add(section);
      }
      continue;
    }
    if (section === tableHeading && line.trim() && !/^状态取值[:：]/.test(line.trim())) {
      const cols = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/)
        .map((part) => part.trim().replaceAll('\\|', '|'));
      demand(cols.length === 5, 'malformed checklist table line: ' + (index + 1));
      if (tableLines++ === 0) {
        demand(cols.every((col, i) => col === header[i]), 'checklist has an invalid table header');
        continue;
      }
      if (tableLines === 2) {
        demand(cols.every((col) => /^:?-+:?$/.test(col)), 'checklist has no valid table separator');
        continue;
      }
      const [slug, rawBranch, dependency, status, description] = cols;
      demand(SLUG.test(slug) && rawBranch.length > 0 && STATUSES.includes(status), 'malformed checklist row: ' + slug);
      const branch = rawBranch === '—' ? null : rawBranch;
      demand(!seenSlugs.has(slug) && (!branch || !seenBranches.has(branch)), 'duplicate checklist slug or branch: ' + slug);
      seenSlugs.add(slug);
      if (branch) seenBranches.add(branch);
      rows.push({ slug, branch, dependency, status, description, index });
    }
    if (section === logHeading) {
      const record = /^\s*(?:[-+*]|\d+[.)])\s+\[ \](?:\s+(?:\(([^)]*)\)\s*)?(.*))?$/.exec(line);
      if (record) pending.push({ slug: record[1]?.trim() || null, text: record[2] ?? '' });
    }
  }
  demand(tableLines >= 2 && seenSections.has(logHeading), 'checklist is missing its status table or change log');
  return { text, lines, rows, pending };
}

function trackedBlob(cwd, tip, path) {
  const check = git(cwd, ['ls-tree', tip, '--', path]).stdout;
  if (!check) return null;
  demand(/^100(?:644|755) blob /.test(check), 'expected a regular committed checklist: ' + path);
  return git(cwd, ['show', tip + ':' + path]).stdout;
}

function readFeature(cwd, feature) {
  const intended = manifestFor(feature.slug);
  const live = trackedBlob(cwd, feature.tip, intended);
  const archiveMatcher = new RegExp('^speccode/archive/\\d{4}-\\d{2}-\\d{2}-' + feature.slug + '-feature/feature\\.md$');
  const old = live === null ? git(cwd, ['ls-tree', '-r', '--name-only', '-z', feature.tip, '--', 'speccode/archive/']).stdout
    .split('\0').filter((path) => archiveMatcher.test(path) && trackedBlob(cwd, feature.base, path) === null) : [];
  demand(old.length <= 1, 'multiple matching feature archives: ' + feature.branch);
  const archivePath = old[0] ?? null;
  const text = live ?? (archivePath && trackedBlob(cwd, feature.tip, archivePath));
  const parsed = text === null ? null : sections(text);
  const history = git(cwd, ['rev-list', '--first-parent', feature.base + '..' + feature.tip]).stdout.trim().split('\n').filter(Boolean);
  demand(feature.tip === feature.base || (history.length > 0 &&
    cleanLine(git(cwd, ['rev-parse', history.at(-1) + '^1']).stdout) === feature.base),
  'feature first-parent history no longer descends from its creation tip');
  // Git parses trailer blocks; separate entries and commits without relying on ref regexes.
  const records = git(cwd, ['log', '--first-parent', '-z', '--format=%H%x1f%(trailers:key=Speccode-Sub,valueonly,separator=%x1e)%x1f%(trailers:key=Speccode-Codex-Tip,valueonly,separator=%x1e)', feature.base + '..' + feature.tip])
    .stdout.split('\0').filter(Boolean).flatMap((record) => {
      const [commit, branches, tip] = record.split('\x1f');
      return branches.split('\x1e').filter(Boolean).map((branch) => ({ branch, commit, tip }));
    });
  return {
    manifestPath: live !== null ? intended : null, archivePath,
    rows: parsed?.rows.map(({ index, ...row }) => row) ?? [], pending: parsed?.pending ?? [],
    trailers: records.map(({ branch }) => branch), records, parsed,
  };
}

function view({ records, parsed, ...result }) { return result; }

function repository() {
  const currentId = identity(process.cwd());
  const entries = worktreeList(currentId.top);
  demand(entries[0] && !entries[0].unusable, 'a non-bare main checkout is required');
  const repoRoot = realpathSync.native(entries[0].path);
  const worktrees = [], unmanaged = [];
  for (const entry of entries.slice(1)) {
    const owner = readOwner(currentId.common, entry);
    if (owner) worktrees.push(owner);
    else unmanaged.push(entry);
  }
  const tests = worktrees.filter((entry) => entry.kind === 'test');
  demand(tests.length <= 1, 'more than one owned Codex test worktree');
  const current = worktrees.find(({ path }) => path === currentId.top) ?? null;
  const currentBranch = entries.find(({ path }) => path === currentId.top)?.branch ?? null;
  return { common: currentId.common, repoRoot, current, currentBranch, worktrees, unmanaged, test: tests[0] ?? null };
}

function featureBranchId(entry) {
  for (const type of [...FEATURE_TYPES, 'dev']) {
    const suffix = `-${entry.slug}-${type}`;
    if (!entry.branch.endsWith(suffix)) continue;
    const id = entry.branch.slice(0, -suffix.length).slice(-8);
    return /^[0-9a-f]{8}$/.test(id) ? id : null;
  }
  return null;
}

function inspect(repo) {
  const features = repo.worktrees.filter(({ kind }) => kind === 'feature').map((entry) => {
    const item = { ...entry, branchId: featureBranchId(entry) };
    try { return { ...item, ...view(readFeature(repo.repoRoot, entry)) }; }
    catch (error) { return { ...item, error: error.message }; }
  });
  return { ...repo, features };
}

function stable(repo, entry) {
  const now = worktreeList(repo.repoRoot).filter(({ branch }) => branch === entry.branch);
  const owner = now.length === 1 ? readOwner(repo.common, now[0]) : null;
  demand(owner && !owner.locked && ['common', 'root', 'path', 'branch', 'kind', 'slug', 'base', 'parentBranch', 'tip'].every((key) => owner[key] === entry[key]) &&
    localTip(repo.repoRoot, entry.branch) === entry.tip,
  'worktree is locked or its identity/tip changed: ' + entry.branch);
}

function clean(entry) {
  demand(!git(entry.path, ['status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none']).stdout,
    'worktree is not clean: ' + entry.path);
  for (const inProgress of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply', 'sequencer', 'BISECT_START']) {
    const path = cleanLine(git(entry.path, ['rev-parse', '--path-format=absolute', '--git-path', inProgress]).stdout);
    let exists = false;
    try { lstatSync(path); exists = true; } catch (error) { if (error.code !== 'ENOENT') throw error; }
    demand(!exists, 'Git operation in progress: ' + entry.path);
  }
}

function featureInfo(repo, entry) {
  demand(entry?.kind === 'feature', 'not an owned Codex feature worktree');
  stable(repo, entry);
  return { ...entry, ...readFeature(repo.repoRoot, entry) };
}

function registration(repo, branch, fromChild = false) {
  const worktree = repo.worktrees.find((entry) => entry.branch === branch && entry.kind === 'child');
  demand(worktree && (!fromChild || repo.current?.path === worktree.path), 'not the current owned Codex child worktree');
  stable(repo, worktree);
  const feature = featureInfo(repo, repo.worktrees.find((entry) => entry.branch === worktree.parentBranch));
  demand(feature.manifestPath, 'parent has no active committed checklist');
  const row = feature.rows.find((candidate) => candidate.branch === worktree.branch && candidate.slug === worktree.slug);
  demand(row, 'child worktree has no exact committed row in the parent checklist');
  return { worktree, feature, row, repoRoot: repo.repoRoot };
}

function publish(result) { return { ...result, feature: view(result.feature) }; }

function exactDir(path) {
  try { mkdirSync(path); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  demand(lstatSync(path).isDirectory() && realpathSync.native(path) === path, 'unsafe allocation directory: ' + path);
  return path;
}

function branchFree(cwd, branch) {
  demand(!localTip(cwd, branch), 'branch already exists: ' + branch);
  const remotes = git(cwd, ['for-each-ref', '--format=%(refname:strip=3)', 'refs/remotes/']).stdout.split('\n');
  demand(!remotes.includes(branch), 'remote-tracking branch already exists: ' + branch);
}

const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function demandShapeFree(repo, branchPrefix, tail) {
  const shape = new RegExp('^' + escapeRe(branchPrefix) + '(?:[0-9a-f]{8}-)?' + escapeRe(tail) + '$');
  const names = git(repo.repoRoot, ['for-each-ref', '--format=%(refname:short)', 'refs/heads/']).stdout.split('\n')
    .concat(git(repo.repoRoot, ['for-each-ref', '--format=%(refname:strip=3)', 'refs/remotes/']).stdout.split('\n'))
    .filter((name) => shape.test(name));
  demand(!names.length, 'same-shape branch already exists: ' + names[0]);
}

function demandIdFree(repo, branchPrefix, id) {
  const head = branchPrefix + id + '-';
  const names = git(repo.repoRoot, ['for-each-ref', '--format=%(refname:short)', 'refs/heads/']).stdout.split('\n')
    .concat(git(repo.repoRoot, ['for-each-ref', '--format=%(refname:strip=3)', 'refs/remotes/']).stdout.split('\n'));
  const clash = names.find((name) => name.startsWith(head));
  demand(!clash, 'branch id already in use in this repository: ' + id + ' (' + clash + ')');
}

function defaultBranch(repo) {
  const result = resolveDefaultBranch((args, opts) => git(repo.repoRoot, args, opts));
  return result.branch;
}

async function createWithId(repo, kind, slug, type, base, parent, { explicitId, sharedName } = {}) {
  demand(typeof slug === 'string' && SLUG.test(slug), 'invalid worktree slug');
  if (explicitId !== undefined) {
    demand(kind === 'feature', 'explicit branch id is only supported for feature creation');
    demand(typeof explicitId === 'string' && BRANCH_ID.test(explicitId), 'invalid branch id: expected 8-char lowercase hex ([0-9a-f]{8})');
  }
  const settings = await readCodexSettings();
  const names = resolveWorktreeNames({ ...settings, slug, type, id: explicitId ?? newBranchId() });
  demandShapeFree(repo, names.branchPrefix, kind === 'test' ? TEST_SLUG : slug + '-' + type);
  const inherited = parent ? branchIdOf(parent.branch, names.branchPrefix) : null;
  const fixedId = explicitId ?? inherited;
  if (explicitId !== undefined) demandIdFree(repo, names.branchPrefix, explicitId);
  let branch;
  let branchId;
  for (let attempt = 0; ; attempt++) {
    const id = fixedId ?? newBranchId();
    branch = kind === 'test' ? names.branchPrefix + id + '-' + TEST_SLUG : buildBranchName(names.branchPrefix, id, slug, type);
    try {
      checkBranch(branch);
      branchFree(repo.repoRoot, branch);
      branchId = id;
      break;
    } catch (error) {
      if (fixedId != null || attempt >= 4) throw error; // Explicit or inherited ids cannot be regenerated.
    }
  }
  if (parent) { stable(repo, parent); clean(parent); }
  mkdirSync(resolve(names.worktreeRoot), { recursive: true });
  const root = realpathSync.native(resolve(names.worktreeRoot));
  const namespace = exactDir(join(root, 'speccode-worktrees'));
  const scope = exactDir(join(namespace, repoScope(repo.common)));
  const slot = mkdtempSync(join(scope, 'wt-'));
  const path = join(slot, 'checkout');
  try {
    git(repo.repoRoot, ['worktree', 'add', '-b', branch, '--', path, base]);
    const id = identity(path);
    demand(id.common === repo.common && id.top === path && dirname(id.admin) === join(repo.common, 'worktrees'),
      'Git created a checkout with unexpected identity');
    const owner = { version: 1, common: repo.common, root, path, branch, slug, kind, base };
    if (parent) owner.parentBranch = parent.branch;
    if (sharedName) {
      const dir = bindingDir(id.admin);
      mkdirSync(dir);
      const binding = JSON.stringify({ name: sharedName, base });
      writeFileSync(join(dir, 'target.json'), binding, { flag: 'wx' });
      writeFileSync(sharedMarker(id.admin), binding, { flag: 'wx' });
    }
    if (kind === 'test') demand(testTarget(repo) === (sharedName ?? null), 'test_branch changed');
    writeFileSync(join(id.admin, MARKER), JSON.stringify(owner) + '\n', { flag: 'wx' });
    const worktree = { ...owner, tip: base };
    stable(repo, worktree);
    return { worktree, branchId };
  } catch (error) {
    try { rmdirSync(slot); } catch { /* Do not remove a partial Git checkout. */ }
    throw new Error(error.message + '; creation target was ' + branch + ' at ' + path);
  }
}

async function create(repo, kind, slug, type, base, parent) {
  return (await createWithId(repo, kind, slug, type, base, parent)).worktree;
}

function writeRow(repo, feature, row, branch, status) {
  stable(repo, feature);
  clean(feature);
  const { parsed, manifestPath } = feature;
  const path = join(feature.path, manifestPath);
  demand(lstatSync(path).isFile() && realpathSync.native(path) === path, 'checkout checklist is not a regular file');
  const checkout = readFileSync(path, 'utf8');
  const normalized = (text) => text.replaceAll('\r\n', '\n');
  demand(normalized(checkout) === normalized(parsed.text), 'checkout checklist differs from the committed regular file');
  const newline = checkout.includes('\r\n') ? '\r\n' : '\n';
  const original = parsed.rows.find(({ slug }) => slug === row.slug);
  const escape = (cell) => cell.replaceAll('|', '\\|');
  const cols = [row.slug, branch ?? '—', row.dependency, status, row.description];
  const lines = parsed.lines.with(original.index, '| ' + cols.map(escape).join(' | ') + ' |');
  // Exclusive temporary directory keeps other processes' files out of the rename.
  const temp = mkdtempSync(join(dirname(path), '.speccode-row-'));
  const replacement = join(temp, 'feature.md');
  try {
    writeFileSync(replacement, lines.join(newline), { flag: 'wx', mode: lstatSync(path).mode });
    renameSync(replacement, path);
  } finally {
    try { rmdirSync(temp); } catch { /* Leave failed replacement for diagnosis. */ }
  }
  // The file was already tracked. Path-limited commit leaves unrelated files alone.
  git(feature.path, ['commit', '-m', 'docs(speccode): checklist ' + feature.slug + ' - ' + status + ' ' + row.slug, '--', manifestPath]);
}

function featureGate(feature) {
  demand(feature.manifestPath || feature.archivePath, 'feature has no committed checklist or archive');
  demand(feature.pending.length === 0, 'feature has pending checklist confirmations');
  for (const row of feature.rows) {
    const matching = feature.records.filter(({ branch }) => branch === row.branch);
    demand((row.status === 'done' && matching.length === 1 && OID.test(matching[0].tip)) ||
      (row.status === 'cancelled' && matching.length === 0),
      'checklist and landing trailers are not ready: ' + row.slug);
  }
  for (const branch of feature.trailers) demand(feature.rows.some((row) => row.branch === branch && row.status === 'done'),
    'landing trailer has no exact done row: ' + branch);
}

function landing(result) {
  const records = result.feature.records.filter(({ branch }) => branch === result.worktree.branch);
  demand(records.length <= 1, 'duplicate landing trailer for this child');
  if (!records.length) return null;
  demand(records[0].tip === result.worktree.tip, 'child tip differs from the recorded landing tip');
  return records[0].commit;
}

function childGate(result) {
  demand(!result.feature.pending.some(({ slug }) => slug === result.row.slug), 'child has pending checklist confirmations');
  demand(['in_progress', 'testing', 'done'].includes(result.row.status), 'child checklist status does not allow landing');
}

function land(repo, branch) {
  const result = registration(repo, branch, true);
  const { worktree, feature, row } = result;
  childGate(result);
  clean(worktree);
  clean(feature);
  const found = landing(result);
  if (found) return { ...publish(result), landingCommit: found, alreadyLanded: true };
  demand(row.status !== 'done', 'done row has no landing commit');
  const parentChecklist = dirname(feature.manifestPath);
  const bases = git(repo.repoRoot, ['merge-base', '--all', feature.tip, worktree.tip]).stdout.trim().split('\n');
  demand(bases.length === 1 && OID.test(bases[0]), 'cannot identify a single common base for landing');
  demand(!git(repo.repoRoot, ['diff', '--name-only', bases[0], worktree.tip, '--', parentChecklist]).stdout,
    'child changes the parent checklist; modify it in the parent instead');
  stable(repo, worktree);
  stable(repo, feature);
  git(feature.path, ['merge', '-s', 'ort', '--no-autostash', '--no-overwrite-ignore', '--squash', '--no-commit', worktree.tip]);
  git(feature.path, ['commit', '--allow-empty', '-m', 'feat: land ' + row.slug,
    '-m', 'Speccode-Sub: ' + branch + '\nSpeccode-Codex-Tip: ' + worktree.tip]);
  const updated = registration(repository(), branch, true);
  const landingCommit = landing(updated);
  demand(landingCommit, 'squash commit did not preserve required trailers');
  return { ...publish(updated), landingCommit, alreadyLanded: false };
}

function markDone(repo, branch, testedTip) {
  const result = registration(repo, branch, true);
  const { worktree, feature, row } = result;
  demand(OID.test(testedTip) && testedTip === feature.tip, 'parent tip changed since testing; rerun the parent tests');
  childGate(result);
  const landingCommit = landing(result);
  demand(landingCommit, 'no matching landing commit; do not mark done');
  clean(worktree);
  clean(feature);
  if (row.status !== 'done') writeRow(repo, feature, row, worktree.branch, 'done');
  return { ...publish(registration(repository(), branch, true)), landingCommit };
}

function projectFromRemote(remote, tool) {
  let url;
  try {
    // Normalize common SCP-style SSH urls without exposing usernames or passwords.
    const scp = /^(?:[^@/:]+@)?([a-zA-Z0-9.-]+):([^/].*)$/.exec(remote);
    url = new URL(scp ? 'ssh://' + scp[1] + '/' + scp[2] : remote);
  } catch { throw new Error('origin has no supported GitHub/GitLab project URL'); }
  const parts = url.pathname.replace(/^\//, '').replace(/\/$/, '').replace(/\.git$/, '').split('/');
  demand(['https:', 'http:', 'ssh:', 'git:'].includes(url.protocol) && /^[a-zA-Z0-9.-]+$/.test(url.hostname) &&
    !url.search && !url.hash && parts.length >= 2 && parts.every((part) => /^[a-zA-Z0-9_.-]+$/.test(part) && !['.', '..'].includes(part)),
    'origin has no supported GitHub/GitLab project URL');
  demand(tool !== 'gh' || parts.length === 2, 'origin is not a GitHub owner/repository URL');
  // SSH's port is not the forge's HTTP port. Explicit HTTP ports are retained for glab.
  const host = ['http:', 'https:'].includes(url.protocol) ? url.host : url.hostname;
  demand(tool !== 'gh' || !host.includes(':'), 'GitHub CLI repository with a custom HTTP port is unsupported');
  return { host, path: parts.join('/'), protocol: url.protocol };
}

function deliveryTarget(repo) {
  const tool = loadConfig(join(repo.repoRoot, '.speccode'))?.pr_tool ?? 'none';
  const base = defaultBranch(repo);
  if (tool === 'none') return { tool, repo: null, base };
  demand(['gh', 'glab'].includes(tool), 'unsupported PR tool');
  function origin(...options) {
    const result = git(repo.repoRoot, ['remote', 'get-url', ...options, '--all', 'origin'], { allowFail: true });
    const lines = cleanLine(result.stdout).split('\n');
    demand(result.code === 0 && lines.length === 1 && lines[0], 'delivery needs one exact origin fetch URL and one push URL');
    return projectFromRemote(lines[0], tool);
  }
  const fetch = origin();
  const push = origin('--push');
  demand(fetch.host === push.host && fetch.path === push.path, 'origin fetch and push identify different projects');
  const prefix = tool === 'gh' ? '' : (fetch.protocol === 'http:' ? 'http://' : 'https://');
  return { tool, repo: prefix + fetch.host + '/' + fetch.path, base };
}

function checkDelivered(repo, feature) {
  const target = deliveryTarget(repo);
  const { tool, base: trunk } = target;
  demand(tool !== 'none', 'configure gh/glab to verify the merged feature before cleanup');
  const args = tool === 'gh'
    ? ['pr', 'view', feature.branch, '--json', 'state,headRefName,headRefOid,baseRefName,isCrossRepository']
    : ['mr', 'view', feature.branch, '--output', 'json'];
  args.push('--repo', target.repo);
  const result = spawnSync(tool, args, { cwd: repo.repoRoot, encoding: 'utf8', timeout: 15000 });
  let proof;
  if (result.status === 0) {
    try { proof = JSON.parse(result.stdout); } catch { /* Missing proof is not delivery. */ }
  }
  const verified = tool === 'gh'
    ? proof?.state === 'MERGED' && proof.headRefName === feature.branch && proof.headRefOid === feature.tip &&
      proof.baseRefName === trunk && proof.isCrossRepository === false
    : proof?.state === 'merged' && proof.source_branch === feature.branch && proof.sha === feature.tip &&
      proof.target_branch === trunk && Number.isInteger(proof.source_project_id) && proof.source_project_id === proof.target_project_id;
  demand(verified, 'no exact same-repository merged PR/MR for this feature branch, tip and default branch; retain the checkout');
}

function protectLocalFiles(entry) {
  demand(!git(entry.path, ['ls-files', '--others', '--ignored', '--exclude-standard', '-z']).stdout,
    'worktree contains ignored files; move or explicitly remove them before cleanup: ' + entry.path);
  const files = git(entry.path, ['ls-files', '-v', '-z']).stdout.split('\0');
  demand(!files.some((file) => /^[a-zS] /.test(file)),
    'index hides local paths (assume-unchanged or skip-worktree); retain the checkout: ' + entry.path);
}

function configuredTarget(repo) {
  const dir = join(repo.repoRoot, '.speccode');
  if (!lstatSync(join(dir, 'config.json'), { throwIfNoEntry: false })) return null;
  const config = loadConfig(dir);
  demand(config && typeof config === 'object' && !Array.isArray(config), 'invalid speccode config');
  if (!Object.hasOwn(config, 'test_branch')) return null;
  const name = config.test_branch;
  demand(typeof name === 'string' && name && !/[\s\0]/u.test(name) && !/^(?:-|origin\/|refs\/)/.test(name) &&
    name !== 'HEAD' && name !== '@', 'invalid test_branch short name');
  git(repo.repoRoot, ['check-ref-format', heads(name)]);
  demand(name !== defaultBranch(repo), 'test_branch cannot be the default branch');
  return name;
}

// Publish the binding before the owner marker. A partial binding must never look temporary.
const bindingDir = admin => join(admin, 'speccode-shared-test');
const sharedMarker = admin => join(admin, 'speccode-shared-test.json');

function testTarget(repo) {
  const name = configuredTarget(repo);
  if (!repo.test) return name;
  const { admin } = identity(repo.test.path);
  const dir = bindingDir(admin);
  const marker = sharedMarker(admin);
  const stat = lstatSync(dir, { throwIfNoEntry: false });
  const markerStat = lstatSync(marker, { throwIfNoEntry: false });
  if (!stat && !markerStat) {
    demand(!name, 'cannot adopt a temporary test worktree as shared');
    return null;
  }
  const file = join(dir, 'target.json');
  demand(stat?.isDirectory() && markerStat?.isFile() && lstatSync(file).isFile(), 'invalid shared test binding');
  const expected = JSON.stringify({ name, base: repo.test.base });
  demand(name && readFileSync(file, 'utf8') === expected && readFileSync(marker, 'utf8') === expected,
    'shared test binding changed');
  return name;
}

function sharedBase(repo, name) {
  const root = repo.repoRoot;
  const ref = heads(name);
  const symrefs = git(root, ['ls-remote', '--symref', 'origin', 'HEAD']).stdout.split('\n')
    .filter(line => line.startsWith('ref:'));
  demand(!symrefs.length || (symrefs.length === 1 && /^ref: refs\/heads\/\S+\tHEAD$/.test(symrefs[0]) &&
    symrefs[0] !== 'ref: ' + ref + '\tHEAD'), 'invalid or conflicting origin HEAD');
  git(root, ['fetch', '--no-tags', '--refmap=', 'origin', ref]);
  const sha = cleanLine(git(root, ['rev-parse', '--verify', 'FETCH_HEAD^{commit}']).stdout);
  const remote = cleanLine(git(root, ['ls-remote', '--exit-code', '--heads', 'origin', ref]).stdout);
  demand(OID.test(sha) && remote === sha + '\t' + ref, 'shared test target changed');
  demand(testTarget(repo) === name, 'test_branch changed');
  return sha;
}

function requireIncluded(entry, base) {
  for (const sha of new Set([entry.base, entry.tip])) {
    demand(git(entry.path, ['--no-replace-objects', 'merge-base', '--is-ancestor', sha, base],
      { allowFail: true }).code === 0, 'unpublished local test history or rewritten target');
  }
}

async function createTest(repo) {
  const name = testTarget(repo);
  const entry = repo.test;
  if (!name) {
    if (entry) stable(repo, entry);
    return { worktree: entry ?? await create(repo, 'test', TEST_SLUG, 'dev', testBase(repo)) };
  }
  const base = sharedBase(repo, name);
  let worktree;
  if (entry) {
    requireIncluded(entry, base);
    clean(entry);
    protectLocalFiles(entry);
    stable(repo, entry);
    if (entry.tip !== base) git(entry.path, ['--no-replace-objects', 'merge', '--ff-only', '--no-edit', '--no-squash', base]);
    worktree = { ...entry, tip: base };
    stable(repo, worktree);
  } else {
    ({ worktree } = await createWithId(repo, 'test', TEST_SLUG, 'dev', base, undefined, { sharedName: name }));
  }
  return { worktree, testTarget: name, testBase: base };
}

function testBase(repo) {
  const trunk = defaultBranch(repo);
  const remote = git(repo.repoRoot, ['show-ref', '--verify', '--hash', 'refs/remotes/origin/' + trunk], { allowFail: true });
  const base = remote.code === 0 ? cleanLine(remote.stdout) : localTip(repo.repoRoot, trunk);
  demand(base, 'cannot find default branch for testing');
  return base;
}

function rebuildTest(repo, expectedTip) {
  demand(!testTarget(repo), 'shared test worktrees cannot be rebuilt');
  const test = repo.test;
  demand(test && OID.test(expectedTip) && test.tip === expectedTip, 'owned test worktree or its expected tip changed');
  clean(test);
  protectLocalFiles(test);
  stable(repo, test);
  const tip = testBase(repo);
  git(test.path, ['reset', '--keep', tip]);
  const worktree = { ...test, tip };
  stable(repo, worktree);
  return { worktree };
}

function remove(repo, branch, purpose, tip) {
  demand(identity(process.cwd()).top === repo.repoRoot, 'worktree removal must run from the main checkout');
  const worktree = repo.worktrees.find((entry) => entry.branch === branch);
  demand(worktree && OID.test(tip) && worktree.tip === tip, 'worktree is not owned or its expected tip changed');
  demand(repo.current?.path !== worktree.path, 'leave the worktree before removing it');
  if (worktree.kind === 'child') {
    const result = registration(repo, branch);
    if (purpose === 'landed') demand(result.row.status === 'done' && landing(result), 'child is not fully landed');
    else demand(purpose === 'discard' && result.row.status !== 'done' && !landing(result), 'child cannot be discarded');
  } else if (worktree.kind === 'feature') {
    const feature = featureInfo(repo, worktree);
    demand(purpose === 'delivered' && feature.archivePath, 'feature is not archived for delivery');
    featureGate(feature);
    demand(!repo.worktrees.some((entry) => entry.parentBranch === branch), 'feature still has owned child worktrees');
    checkDelivered(repo, feature);
  } else {
    demand(purpose === 'test', 'invalid test worktree cleanup purpose');
    const name = testTarget(repo);
    if (name) requireIncluded(worktree, sharedBase(repo, name));
  }
  clean(worktree);
  protectLocalFiles(worktree);
  stable(repo, worktree);
  git(repo.repoRoot, ['worktree', 'remove', '--', worktree.path]);
  try { rmdirSync(dirname(worktree.path)); } catch { /* Do not remove unrelated contents. */ }
  demand(!worktreeList(repo.repoRoot).some((entry) => entry.branch === branch),
    'worktree removed; branch is checked out elsewhere and was retained: ' + branch);
  const deletion = git(repo.repoRoot, ['update-ref', '-d', heads(branch), tip], { allowFail: true });
  demand(deletion.code === 0, 'worktree removed; branch changed or could not be deleted: ' + branch);
  return { removed: worktree };
}

async function run([command, ...args]) {
  const counts = { inspect: 0, context: 0, 'create-feature': [2, 3], 'create-child': 1, 'create-test': 0,
    'rebuild-test': 1, land: 1, 'mark-done': 2, 'feature-gate': 1, 'delivery-target': 0, remove: 3 };
  const allowed = counts[command];
  demand(Object.hasOwn(counts, command) && (Array.isArray(allowed) ? allowed.includes(args.length) : args.length === allowed),
    'invalid Codex lifecycle command or arguments');
  if (command === 'create-test') {
    const lock = join(identity(process.cwd()).common, 'speccode-create-test.lock');
    try {
      mkdirSync(lock);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      throw new Error('create-test lock exists: ' + lock + '; retry after the active operation finishes');
    }
    try {
      // Read ownership under the lock and hold it through asynchronous creation.
      return await createTest(repository());
    } finally {
      rmdirSync(lock);
    }
  }
  const repo = repository();
  const [arg, slugOrPurpose, tip] = args;
  if (command === 'inspect') return inspect(repo);
  if (command === 'delivery-target') return deliveryTarget(repo);
  if (command === 'context') return publish(registration(repo, repo.currentBranch, true));
  if (command === 'create-feature') {
    const explicitId = args.length === 3 ? tip : undefined;
    demand(FEATURE_TYPES.includes(arg), 'invalid feature type');
    demand(!repo.worktrees.some((entry) => entry.kind === 'feature' && entry.slug === slugOrPurpose),
      'feature checklist slug already in use: ' + slugOrPurpose);
    const base = localTip(repo.repoRoot, defaultBranch(repo));
    demand(base, 'cannot find local default branch');
    const { worktree, branchId } = await createWithId(repo, 'feature', slugOrPurpose, arg, base, undefined, { explicitId });
    return { worktree, manifestPath: manifestFor(worktree.slug), branchId };
  }
  if (command === 'create-child') {
    const feature = featureInfo(repo, repo.current);
    demand(feature.manifestPath, 'feature has no active committed checklist');
    clean(feature);
    const row = feature.rows.find(({ slug }) => slug === arg);
    demand(row && ['planned', 'in_progress', 'testing'].includes(row.status), 'child needs an active committed checklist row');
    demand(!row.branch || (!localTip(repo.repoRoot, row.branch) && !feature.trailers.includes(row.branch)),
      'child branch or landing already exists: ' + row.branch);
    const worktree = await create(repo, 'child', arg, 'dev', feature.tip, feature);
    try {
      writeRow(repo, feature, row, worktree.branch, 'in_progress');
    } catch (error) {
      throw new Error(error.message + '; child checkout retained for recovery: ' + worktree.branch + ' at ' + worktree.path);
    }
    return publish(registration(repository(), worktree.branch));
  }
  if (command === 'rebuild-test') return rebuildTest(repo, arg);
  if (command === 'land') return land(repo, arg);
  if (command === 'mark-done') return markDone(repo, arg, slugOrPurpose);
  if (command === 'feature-gate') {
    demand(repo.current?.branch === arg, 'feature gate must run from its owned worktree');
    const feature = featureInfo(repo, repo.current);
    clean(feature);
    featureGate(feature);
    demand(!repo.worktrees.some((entry) => entry.parentBranch === feature.branch), 'finish or clean all owned child worktrees before feature delivery');
    return { feature: view(feature) };
  }
  return remove(repo, arg, slugOrPurpose, tip);
}

try {
  console.log(JSON.stringify({ ok: true, ...await run(process.argv.slice(2)) }));
} catch (error) {
  console.log(JSON.stringify({ ok: false, error: error.message }));
  process.exitCode = 1;
}
