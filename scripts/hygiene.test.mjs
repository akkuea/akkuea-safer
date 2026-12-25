import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSubject, hashTerm, parseDenylist, scanText } from './lib/hygiene-core.mjs';

const denied = new Set([hashTerm('blockedword'), hashTerm('two blocked words')]);

test('flags a blocked word without echoing it', () => {
  const f = scanText('hello blockedword here', denied);
  assert.equal(f.length, 1);
  assert.ok(!JSON.stringify(f).includes('blockedword'));
});
test('matches case and punctuation variants and multi-word terms', () => {
  assert.equal(scanText('BlockedWord!', denied).length, 1);
  assert.equal(scanText('a Two-Blocked words b', denied).length, 1);
});
test('does not flag clean text or partial words', () => {
  assert.equal(scanText('nothing to see; unblockedwords', denied).length, 0);
});
test('flags em dashes and secret-looking keys', () => {
  assert.equal(scanText('a \u2014 b', denied)[0].rule, 'em dash');
  const key = 'S' + 'A'.repeat(55);
  assert.ok(scanText(`key ${key}`, denied).some((x) => x.rule.startsWith('possible secret')));
});
test('merges the private lists and rejects malformed entries', () => {
  const a = hashTerm('one');
  const b = hashTerm('two');
  assert.deepEqual(parseDenylist(`${a}, ${b},`, JSON.stringify([a])), new Set([a, b]));
  assert.equal(parseDenylist(undefined, undefined).size, 0);
  assert.throws(() => parseDenylist('not-a-hash', undefined));
});
test('commit subjects', () => {
  assert.deepEqual(checkSubject('feat(core): add liquidation drop search'), []);
  assert.deepEqual(checkSubject('fix(core): round USDC amounts up'), []);
  assert.deepEqual(checkSubject('build(deps-dev): bump @types/node from 22.1.0 to 22.2.0'), []);
  assert.ok(checkSubject('Feat: Add thing.').length > 0);
  assert.ok(checkSubject('feat: Add thing').length > 0);
  assert.ok(checkSubject('added a thing').length > 0);
});
