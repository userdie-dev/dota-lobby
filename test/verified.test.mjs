import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {EventEmitter} from 'node:events';
import {isVerifiedMatch} from '../src/backend/verified-matches.mjs';
import {exportHistory, HistoryError} from '../server-dist/export.js';
import {MatchDetailsRequest, MatchDetailsResponse} from '../server-dist/protocol.js';
import {gcSession} from '../src/backend/gc-session.mjs';

test('verified matches require at least one listed player and treat hidden players as unknown', async () => {
  const details = players => async () => ({match:{match_id:'10', players}});
  assert.equal(await isVerifiedMatch('10', details([{account_id:123576584}, {}]), 191359009), true);
  assert.equal(await isVerifiedMatch('10', details([{account_id:42}, {account_id:43}]), 191359009), false);
  assert.equal(await isVerifiedMatch('10', details([{account_id:191359009}, {account_id:42}]), 191359009), false);
  assert.equal(await isVerifiedMatch('10', details([{account_id:191359009}, {account_id:123576584}]), 191359009), true);
  await assert.rejects(isVerifiedMatch('10', details([{account_id:191359009}, {}]), 191359009), HistoryError);
  await assert.rejects(isVerifiedMatch('10', details([{account_id:42}, {}]), 191359009), HistoryError);
  await assert.rejects(isVerifiedMatch('10', async () => ({}), 191359009), HistoryError);
});

test('details reconnects to GC, encodes full match id and ignores another match', async () => {
  const client = new EventEmitter();
  let handshakes = 0;
  client.sendToGC = (app, type, header, body, reply) => {
    if (type === 4006) { handshakes++; return client.emit('receivedFromGC', app, 4004, Buffer.alloc(0)); }
    if (type === 7408) return reply(app, 7409, Buffer.alloc(0));
    assert.equal(type, 7095);
    assert.equal(MatchDetailsRequest.toObject(MatchDetailsRequest.decode(body), {longs:String}).match_id, '18446744073709551615');
    client.emit('receivedFromGC', app, 7096, MatchDetailsResponse.encode({match:{match_id:'2'}}).finish());
    reply(app, 7096, MatchDetailsResponse.encode(MatchDetailsResponse.fromObject({match:{match_id:'18446744073709551615', players:[{account_id:191359009}]}})).finish());
  };
  const request = gcSession(client);
  await request(1, null);
  client.emit('disconnected');
  assert.equal((await request.details('18446744073709551615')).match.players[0].account_id, 191359009);
  assert.equal(handshakes, 2);
});

test('unknown player details keep the page resumable and never add the unchecked match', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'verified-'));
  try {
    const calls = [];
    const request = async cursor => { calls.push(cursor); return {matches:cursor ? [] : [{match_id:'10', lobby_type:1}, {match_id:'9', lobby_type:1}]}; };
    const partial = await exportHistory({accountId:1, dir, request, retries:0, verifyMatch:async m => {
      if (m.match_id === '9') throw new HistoryError('unavailable');
      return true;
    }});
    assert.equal(partial.status, 'partial');
    assert.equal(partial.practice_matches, 1);
    const complete = await exportHistory({accountId:1, dir, request, retries:0, verifyMatch:async m => m.match_id === '10'});
    assert.equal(complete.status, 'complete');
    assert.equal(complete.practice_matches, 1);
    assert.deepEqual(calls, [null, null, '9']);
  } finally { await rm(dir, {recursive:true, force:true}); }
});

test('only matches with exactly ten players qualify', async () => {
  const {hasTenPlayers} = await import('../src/backend/verified-matches.mjs');
  for (const count of [0, 2, 4, 9, 11]) assert.equal(hasTenPlayers({players: Array(count).fill({})}), false);
  assert.equal(hasTenPlayers({players: Array(10).fill({})}), true);
  assert.equal(hasTenPlayers(undefined), false);
});
