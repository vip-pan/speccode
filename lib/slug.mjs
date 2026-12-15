import { randomBytes as cryptoRandomBytes } from 'node:crypto';

export const TYPES = ['feature', 'bugfix', 'refactor', 'chore'];

const SLUG_RE = /^[a-z0-9-]+$/;
export const FEATURE_TYPES = TYPES;
export const SUB_TYPE = 'worktree';
export const BRANCH_TYPES = [...TYPES, SUB_TYPE];
export const BRANCH_ID_RE = /^[0-9a-f]{8}$/;
export const TITLE_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NUMBERED_HEAD_RE = /^[0-9a-f]{8}-/;

export function validateSlug(slug) {
  return typeof slug === 'string' && SLUG_RE.test(slug);
}

export function validateBranchId(id) {
  return typeof id === 'string' && BRANCH_ID_RE.test(id);
}

// Numbered branch names — a pure function of the name, no git. Returns
// {ok:true, kind:'feature', type, id, title, slug} for <type>/<id>-<title>,
// {ok:true, kind:'sub', type:'worktree', parentId, title, slug} for
// worktree/<parentId>-<title>, {ok:true, kind:'legacy', type, slug} for a
// pre-numbering <type>/<slug>, and {ok:false, error} for anything else.
export function parseBranchName(branch) {
  if (typeof branch !== 'string' || branch.length === 0) return { ok: false, error: 'branch name must be a non-empty string' };
  const parts = branch.split('/');
  if (parts.length !== 2) return { ok: false, error: `branch name must contain exactly one "/": ${branch}` };
  const [type, slug] = parts;
  if (!BRANCH_TYPES.includes(type)) return { ok: false, error: `unknown branch type "${type}" (allowed: ${BRANCH_TYPES.join(', ')})` };
  const cut = slug.indexOf('-');
  const id = cut === -1 ? '' : slug.slice(0, cut);
  const title = cut === -1 ? '' : slug.slice(cut + 1);
  // Anything shaped "<8 lowercase hex>-" is a numbered name; a bad title is
  // an error, never a fallback to legacy (legacy slugs may end with "-").
  if (NUMBERED_HEAD_RE.test(slug)) {
    if (!TITLE_RE.test(title)) return { ok: false, error: `invalid title "${title}" in branch name ${branch}: the title after the 8-char id must match [a-z0-9]+(-[a-z0-9]+)*` };
    return type === SUB_TYPE
      ? { ok: true, kind: 'sub', type, parentId: id, title, slug }
      : { ok: true, kind: 'feature', type, id, title, slug };
  }
  if (type === SUB_TYPE) return { ok: false, error: `sub-change branch name must be worktree/<parent id>-<title> (8-char lowercase hex id, ASCII title [a-z0-9-]): ${branch}` };
  if (validateSlug(slug)) return { ok: true, kind: 'legacy', type, slug };
  return { ok: false, error: `invalid branch name: ${branch} (numbered names are <type>/<8-char lowercase hex id>-<title>; legacy names are <type>/<slug> with slug [a-z0-9-] only)` };
}

// Codex may prefix the final <id>-<title>-<type> segment with a namespace.
export function extractFeatureId(branch) {
  if (typeof branch !== 'string') return undefined;
  const parsed = parseBranchName(branch);
  if (parsed.kind === 'feature') return parsed.id;
  if (parsed.kind === 'sub') return parsed.parentId;
  return /(?:^|\/)([0-9a-f]{8})-[a-z0-9]+(?:-[a-z0-9]+)*-(?:feature|bugfix|refactor|chore|dev)$/.exec(branch)?.[1];
}

// One fresh 8-char lowercase hex id from the injected byte source (4 bytes).
export function randomBranchId(randomBytes = cryptoRandomBytes) {
  return randomBytes(4).toString('hex');
}

// Draws ids until isTaken says the id is free; gives up after maxAttempts
// draws instead of ever returning a taken id.
export function generateBranchId({ randomBytes = cryptoRandomBytes, isTaken = () => false, maxAttempts = 20 } = {}) {
  for (let i = 0; i < maxAttempts; i += 1) {
    const id = randomBranchId(randomBytes);
    if (!isTaken(id)) return { ok: true, id };
  }
  return { ok: false, error: `no free branch id after ${maxAttempts} attempts` };
}
