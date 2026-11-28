import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openMatchDetailsCache} from '../src/backend/match-details-cache.mjs';
import {classifyMatch} from '../src/backend/verified-matches.mjs';

test('match compositions survive restart and remain isolated by account', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dota-details-'));
  try {
    const cache = await openMatchDetailsCache(dir, 191359009);
    const first = {match_id:'18446744073709551615', players:[{account_id:191359009}, {account_id:123576584}]};
    const second = {match_id:'42', players:[{account_id:191359009}, {account_id:456}]};
    await Promise.all([cache.put(first), cache.put(second)]);
    const reopened = await openMatchDetailsCache(dir, 191359009);
    assert.deepEqual(reopened.get(first.match_id), first);
    assert.deepEqual(reopened.get(second.match_id), second);
    assert.equal(classifyMatch(reopened.get(first.match_id), 191359009), true);
    assert.equal(classifyMatch(reopened.get(second.match_id), 191359009), false);
    assert.equal(classifyMatch({players:[{account_id:191359009}, {}]}, 191359009), null);
    assert.equal((await openMatchDetailsCache(dir, 123576584)).get(first.match_id), undefined);
  } finally { await rm(dir, {recursive:true, force:true}); }
});
