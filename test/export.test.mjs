import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { exportHistory } from '../server-dist/export.js';
import { Response, decodeHistory } from '../server-dist/protocol.js';

const match = (id, lobby, winner) => ({ match_id: String(id), lobby_type: lobby, start_time: 1700000000, hero_id: 77, duration: 4476, ...(winner === undefined ? {} : { winner }) });
test('protobuf distinguishes absent winner from explicit false and preserves uint64', () => {
  const bytes = Response.encode(Response.fromObject({ matches: [match('18446744073709551615', 1), match('2', 1, false), match('3', 1, true)] })).finish();
  const rows = decodeHistory(bytes).matches;
  assert.equal(rows[0].match_id, '18446744073709551615');
  assert.equal(Object.hasOwn(rows[0], 'winner'), false);
  assert.equal(rows[1].winner, false);
  assert.equal(rows[2].winner, true);
});
test('exports across ordinary pages, deduplicates, and resumes after interruption', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dota-export-'));
  try {
    const pages = { first: [match(100, 1, true), match(90, 7)], '90': [match(90, 7), match(80, 7)], '80': [match(80, 7), match(70, 1, false), match(60, 1)], '60': [] };
    const calls = [];
    const request = async cursor => { calls.push(cursor); if (cursor === '80' && calls.filter(c => c === '80').length === 1) throw new Error('offline'); return { matches: pages[cursor ?? 'first'] }; };
    const first = await exportHistory({ accountId: 123, dir, request, retries: 0 });
    assert.equal(first.status, 'partial'); assert.equal(first.practice_matches, 1);
    const final = await exportHistory({ accountId: 123, dir, request, retries: 0 });
    assert.deepEqual(final, { account_id: '123', status: 'complete', practice_matches: 3, wins: 1, losses: 1, unknown: 1, winrate_percent: 50 });
    assert.equal((await readFile(path.join(dir, 'matches.csv'), 'utf8')).trim().split('\n').length, 4);
    assert.deepEqual(calls, [null, '90', '80', '80', '60']);
    const continuous = path.join(dir, 'continuous');
    await exportHistory({accountId: 123, dir: continuous, request: async cursor => ({matches: pages[cursor ?? 'first']})});
    for (const file of ['matches.csv', 'summary.json', 'checkpoint.json']) {
      assert.equal(await readFile(path.join(dir, file), 'utf8'), await readFile(path.join(continuous, file), 'utf8'));
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test('repeated boundary page becomes partial after bounded retries', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dota-export-'));
  try {
    let n = 0;
    const result = await exportHistory({ accountId: 1, dir, request: async () => { n++; return { matches: [match(5, 1)] }; }, retries: 2, delay: async () => {} });
    assert.equal(n, 4); assert.equal(result.status, 'partial'); assert.equal(result.winrate_percent, null); assert.match(result.reason, /курсора/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});



test('a history ending after 100 matches is reported as incomplete and stays incomplete on resume', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dota-history-limit-'));
  try {
    const pages = Array.from({length: 5}, (_, page) => Array.from({length: 20}, (_, i) => match(1000 - page * 20 - i, 0)));
    const request = async cursor => ({matches: cursor === null ? pages[0] : pages.find(page => Number(page[0].match_id) === Number(cursor) - 1) ?? []});
    const first = await exportHistory({accountId: 1, dir, request});
    assert.equal(first.status, 'partial');
    assert.match(first.reason, /100/);
    const resumed = await exportHistory({accountId: 1, dir, request});
    assert.equal(resumed.status, 'partial');
    assert.match(resumed.reason, /100/);
  } finally { await rm(dir, {recursive:true, force:true}); }
});

test('automatically scans hero histories, merges older matches and resumes after interruption', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dota-heroes-'));
  try {
    const pages = Array.from({length: 5}, (_, page) => Array.from({length: 20}, (_, i) => match(1000 - page * 20 - i, 0)));
    const heroes = [];
    let interrupted = false;
    const request = async (cursor, heroId) => {
      if (heroId !== undefined) {
        if (cursor === null) heroes.push(heroId);
        if (heroId === 145 && !interrupted) { interrupted = true; throw new Error('offline'); }
        return {matches: heroId === 155 && cursor === null ? [{...match(800, 1, true), hero_id:155}] : []};
      }
      return {matches: cursor === null ? pages[0] : pages.find(page => Number(page[0].match_id) === Number(cursor) - 1) ?? []};
    };
    const options = {accountId: 1, dir, request, tryHeroHistory: true, retries: 0, delay: async () => {}};
    const first = await exportHistory(options);
    assert.equal(first.status, 'partial');
    assert.equal(first.practice_matches, 1);
    const saved = JSON.parse(await readFile(path.join(dir, 'checkpoint.json'), 'utf8'));
    assert.equal(saved.hero_index, 1);
    assert.equal(saved.matches[0].match_id, '800');
    const resumed = await exportHistory(options);
    assert.equal(resumed.status, 'partial');
    assert.equal(resumed.practice_matches, 1);
    assert.ok(heroes.length > 100);
    assert.equal(heroes.filter(id => id === 155).length, 1);
    assert.equal(heroes.filter(id => id === 145).length, 2);
  } finally { await rm(dir, {recursive:true, force:true}); }
});

test('a new sweep after an exhausted hero queue keeps previously found matches', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dota-rescan-'));
  try {
    const {writeFile} = await import('node:fs/promises');
    await writeFile(path.join(dir, 'checkpoint.json'), JSON.stringify({
      account_id: '1', status: 'partial', cursor: null, matches: [match(42, 1, true)],
      hero_queue: [1], hero_index: 1
    }));
    const calls = [];
    const result = await exportHistory({accountId: 1, dir, request: async cursor => {
      calls.push(cursor);
      return {matches: []};
    }});
    assert.deepEqual(calls, [null]);
    assert.equal(result.practice_matches, 1);
    assert.equal(result.wins, 1);
  } finally { await rm(dir, {recursive: true, force: true}); }
});
