import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { exportHistory } from '../server-dist/export.js';

test('date boundary includes the selected day and scans past ordinary matches', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dota-date-'));
  try {
    const calls = [];
    const pages = { first: [{match_id:'10', lobby_type:7, start_time:300}, {match_id:'9', lobby_type:1, start_time:200}], '9': [{match_id:'8', lobby_type:1, start_time:199}] };
    const request = async cursor => { calls.push(cursor); return {matches: pages[cursor ?? 'first']}; };
    const result = await exportHistory({accountId:1, dir, fromTime:200, request});
    assert.equal(result.status, 'complete');
    assert.equal(result.practice_matches, 1);
    assert.deepEqual(calls, [null, '9']);
    assert.match(await readFile(path.join(dir, 'matches.csv'), 'utf8'), /\n9,/);
    await exportHistory({accountId:1, dir, fromTime:200, request});
    assert.deepEqual(calls, [null, '9', null, '9']);
  } finally { await rm(dir, {recursive:true, force:true}); }
});
