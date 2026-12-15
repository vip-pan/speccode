import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TYPES, validateSlug,
  FEATURE_TYPES, SUB_TYPE, BRANCH_TYPES, BRANCH_ID_RE, TITLE_RE, parseBranchName, randomBranchId, generateBranchId,
} from '../lib/slug.mjs';

test('TYPES has the four branch types', () => {
  assert.deepEqual(TYPES, ['feature', 'bugfix', 'refactor', 'chore']);
});

test('validateSlug accepts lowercase alnum and hyphen', () => {
  assert.ok(validateSlug('payment'));
  assert.ok(validateSlug('pay-ment-api'));
  assert.ok(validateSlug('v2'));
});

test('validateSlug rejects illegal chars', () => {
  assert.ok(!validateSlug('Payment'));   // uppercase
  assert.ok(!validateSlug('pay_ment'));  // underscore
  assert.ok(!validateSlug('pay ment'));  // space
  assert.ok(!validateSlug('pay/ment'));  // slash
  assert.ok(!validateSlug(''));          // empty
});

test('numbered naming constants', () => {
  assert.deepEqual(FEATURE_TYPES, ['feature', 'bugfix', 'refactor', 'chore']);
  assert.equal(FEATURE_TYPES, TYPES);
  assert.equal(SUB_TYPE, 'worktree');
  assert.deepEqual(BRANCH_TYPES, ['feature', 'bugfix', 'refactor', 'chore', 'worktree']);
  assert.match('a1b2c3d4', BRANCH_ID_RE);
  assert.doesNotMatch('A1B2C3D4', BRANCH_ID_RE);
  assert.doesNotMatch('a1b2c3d', BRANCH_ID_RE);
  for (const good of ['pay-ment-api', 'v2', 'a1b2c3d4']) assert.match(good, TITLE_RE);
  for (const bad of ['-pay', 'pay-', 'pay--ment', 'Pay', '', 'pay_ment']) assert.doesNotMatch(bad, TITLE_RE);
});

test('parseBranchName parses a numbered feature branch', () => {
  assert.deepEqual(parseBranchName('feature/a1b2c3d4-checkout-flow'), {
    ok: true, kind: 'feature', type: 'feature', id: 'a1b2c3d4', title: 'checkout-flow', slug: 'a1b2c3d4-checkout-flow',
  });
  assert.equal(parseBranchName('bugfix/e5f6a7b8-login-crash').kind, 'feature');
});

test('parseBranchName parses a numbered sub-change branch', () => {
  assert.deepEqual(parseBranchName('worktree/a1b2c3d4-cart'), {
    ok: true, kind: 'sub', type: 'worktree', parentId: 'a1b2c3d4', title: 'cart', slug: 'a1b2c3d4-cart',
  });
});

test('parseBranchName splits id and title at the first hyphen', () => {
  const r = parseBranchName('feature/a1b2c3d4-pay-ment-api');
  assert.equal(r.id, 'a1b2c3d4');
  assert.equal(r.title, 'pay-ment-api');
});

test('parseBranchName recognises legacy names', () => {
  assert.deepEqual(parseBranchName('feature/payment-api'), { ok: true, kind: 'legacy', type: 'feature', slug: 'payment-api' });
  assert.equal(parseBranchName('chore/knowledge-distill').kind, 'legacy');
  assert.equal(parseBranchName('feature/checkout').kind, 'legacy');
  // 9 characters before the first "-": not a numbered id, so a legacy slug.
  assert.equal(parseBranchName('refactor/a1b2c3d4x-checkout').kind, 'legacy');
  // Fits the numbered shape everywhere, so it is a numbered name.
  assert.equal(parseBranchName('feature/deadbeef-pay').kind, 'feature');
});

test('parseBranchName rejects what is neither numbered nor legacy', () => {
  const bad = [
    'feature/A1B2C3D-checkout',   // uppercase id is not a legal legacy slug either
    'feature/a1b2c3d4_checkOut',   // underscore and uppercase
    'wip/a1b2c3d4-checkout',       // unknown type
    'feature/a1b2c3d4-check/out',  // two slashes
    'feature',                     // no slash
    '',                            // empty
    'worktree/a1b2c3d4',           // sub-change without a title
    'feature/a1b2c3d4-',           // numbered shape, empty title
    'feature/a1b2c3d4--x',         // numbered shape, title starts with "-"
    'feature/a1b2c3d4-Pay',        // numbered shape, uppercase title
  ];
  for (const name of bad) {
    const r = parseBranchName(name);
    assert.equal(r.ok, false, name);
    assert.equal(typeof r.error, 'string');
  }
  assert.match(parseBranchName('feature/A1B2C3D-checkout').error, /8-char lowercase hex id/);
  assert.match(parseBranchName('wip/a1b2c3d4-checkout').error, /unknown branch type/);
  assert.match(parseBranchName('feature/a1b2c3d4-check/out').error, /exactly one "\/"/);
  assert.match(parseBranchName('feature/a1b2c3d4-').error, /invalid title/);
});

test('worktree/ only accepts the numbered sub-change form', () => {
  assert.equal(parseBranchName('worktree/payment').ok, false);
  assert.match(parseBranchName('worktree/payment').error, /worktree\/<parent id>-<title>/);
});

test('randomBranchId yields 8 lowercase hex chars from 4 bytes', () => {
  assert.equal(randomBranchId(() => Buffer.from([0xa1, 0xb2, 0xc3, 0xd4])), 'a1b2c3d4');
  assert.match(randomBranchId(), BRANCH_ID_RE);
});

test('generateBranchId retries until the id is free', () => {
  const source = [Buffer.from([0, 0, 0, 0]), Buffer.from([0, 0, 0, 1]), Buffer.from([0, 0, 0, 2])];
  const r = generateBranchId({ randomBytes: () => source.shift(), isTaken: (id) => id !== '00000002' });
  assert.deepEqual(r, { ok: true, id: '00000002' });
});

test('generateBranchId gives up after 20 collisions', () => {
  let calls = 0;
  const r = generateBranchId({ randomBytes: () => { calls += 1; return Buffer.from([0, 0, 0, 7]); }, isTaken: () => true });
  assert.equal(r.ok, false);
  assert.match(r.error, /20 attempts/);
  assert.equal(calls, 20);
});

test('parseBranchName guards its input (a non-string or empty name never throws)', () => {
  for (const v of [null, undefined, 0, 42, {}, []]) {
    assert.deepEqual(parseBranchName(v), { ok: false, error: 'branch name must be a non-empty string' });
  }
  assert.deepEqual(parseBranchName(''), { ok: false, error: 'branch name must be a non-empty string' });
});

test('a numbered head with a bad title is an error that names the charset, never a legacy fallback', () => {
  for (const name of [
    'feature/a1b2c3d4-pay-',       // trailing "-"
    'feature/a1b2c3d4-pay--ment',  // double "-"
    'worktree/a1b2c3d4-pay-',
    'feature/a1b2c3d4-pay_ment',   // underscore
    'feature/a1b2c3d4-pay ment',   // space
    'feature/a1b2c3d4-p\u00e4y',   // non-ASCII
  ]) {
    const r = parseBranchName(name);
    assert.equal(r.ok, false, name);
    assert.match(r.error, /invalid title/, name);
    assert.match(r.error, /\[a-z0-9\]\+\(-\[a-z0-9\]\+\)\*/, name);
  }
});

test('the id must be exactly 8 LOWERCASE hex, at the very start of the slug', () => {
  // uppercase id: neither numbered nor a legal legacy slug
  for (const name of ['feature/A1B2C3D4-checkout', 'worktree/A1B2C3D4-cart', 'feature/DeadBeef-pay']) {
    const r = parseBranchName(name);
    assert.equal(r.ok, false, name);
    assert.match(r.error, /8-char lowercase hex id/, name);
  }
  // bare 8-hex slug (no "-") and "<8hex>-" later in the slug are legacy names
  assert.equal(parseBranchName('bugfix/20261130').kind, 'legacy');
  assert.deepEqual(parseBranchName('feature/migrate-a1b2c3d4-runner'), { ok: true, kind: 'legacy', type: 'feature', slug: 'migrate-a1b2c3d4-runner' });
  // the unknown-type error lists every allowed type
  assert.match(parseBranchName('wip/payment').error, /allowed: feature, bugfix, refactor, chore, worktree/);
});

test('generateBranchId with all defaults returns a fresh well-formed id', () => {
  const r = generateBranchId();
  assert.deepEqual(Object.keys(r).sort(), ['id', 'ok']);
  assert.equal(r.ok, true);
  assert.match(r.id, BRANCH_ID_RE);
});

import { extractFeatureId } from '../lib/slug.mjs';
test('feature id across hosts', () => {
  for (const b of ['feature/abcdef12-api', 'worktree/abcdef12-db', 'codex/abcdef12-order-api-feature', 'abcdef12-ui-chore', 'team/codex/abcdef12-db-dev']) assert.equal(extractFeatureId(b), 'abcdef12');
  for (const b of [null, 42, 'test/main', 'feature/x', 'my-abcdef12-app-dev', 'codex/ABCDEF12-db-dev', 'codex/abcdef12-x-other']) assert.equal(extractFeatureId(b), undefined);
});
