import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openMatchStore} from '../src/match-store.mjs';

const storage = new Map();
globalThis.localStorage = {getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value))};

test('browser storage merges matches and verified results without mixing accounts', async () => {
  const db = await openMatchStore('test-matches-' + Date.now());
  try {
    await db.merge('100', [{match_id:'18446744073709551615', hero_id:109}], {'18446744073709551615':true});
    await db.merge('100', [{match_id:'18446744073709551615', start_time:100}, {match_id:'2', hero_id:77}], {'2':false});
    await db.merge('200', [{match_id:'2', hero_id:1}], {'2':true});
    const first = await db.read('100');
    const big = first.find(record => record.match_id === '18446744073709551615');
    assert.equal(big.match.hero_id, 109);
    assert.equal(big.match.start_time, 100);
    assert.equal(big.verified, true);
    assert.equal(first.find(record => record.match_id === '2').verified, false);
    assert.equal((await db.read('200'))[0].match.hero_id, 1);
    await db.saveDetails('100', '2', {match_id:'2', players:[{account_id:123}]});
    assert.equal((await db.read('100')).find(record => record.match_id === '2').details.players[0].account_id, 123);
    await db.clear('100');
    assert.deepEqual(await db.read('100'), []);
    assert.equal((await db.read('200')).length, 1);
  } finally { db.close(); }
});
