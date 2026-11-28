import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preloadMatches} from '../src/backend/verification-preloader.mjs';

test('preloads unopened matches, skips delays for cached data and reports progress', async () => {
  const loaded = [];
  const progress = [];
  let waits = 0;
  await preloadMatches({
    matches:[{match_id:'1'}, {match_id:'2'}],
    load: async id => { loaded.push(id); },
    isCached: id => id === '1',
    isCurrent: () => true,
    onProgress: value => progress.push({...value}),
    pause: async () => { waits++; }
  });
  assert.deepEqual(loaded, ['1', '2']);
  assert.equal(waits, 1);
  assert.deepEqual(progress.at(-1), {checked:2, total:2, running:false});
});

test('preloading stops after repeated failures and respects cancellation', async () => {
  const progress = [];
  let calls = 0;
  await preloadMatches({
    matches:Array.from({length:10}, (_, i) => ({match_id:String(i + 1)})),
    load: async () => { calls++; throw new Error('unavailable'); },
    isCached: () => false,
    isCurrent: () => true,
    onProgress: value => progress.push({...value}),
    pause: async () => {}
  });
  assert.equal(calls, 3);
  assert.deepEqual(progress.at(-1), {checked:3, total:10, running:false});
  let active = true;
  calls = 0;
  await preloadMatches({
    matches:[{match_id:'1'}, {match_id:'2'}],
    load: async () => { calls++; active = false; },
    isCached: () => false,
    isCurrent: () => active,
    onProgress: () => {},
    pause: async () => {}
  });
  assert.equal(calls, 1);
});

test('unavailable individual matches do not prevent checking later matches', async () => {
  const seen = [];
  await preloadMatches({
    matches:[{match_id:'1'}, {match_id:'2'}, {match_id:'3'}, {match_id:'4'}],
    load: async id => {
      seen.push(id);
      if (id !== '4') throw Object.assign(new Error('unavailable'), {code:'MATCH_UNAVAILABLE'});
    },
    isCached: () => false,
    isCurrent: () => true,
    onProgress: () => {},
    pause: async () => {}
  });
  assert.deepEqual(seen, ['1', '2', '3', '4']);
});
