import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MatchDetailsResponse, decodeMatchDetails} from '../server-dist/protocol.js';

test('match details retain player heroes, stats and zero values', () => {
  const body = MatchDetailsResponse.encode(MatchDetailsResponse.fromObject({match:{match_id:'18446744073709551615', good_guys_win:false, players:[{account_id:191359009, hero_id:109, player_slot:128, kills:0, deaths:3, assists:4, last_hits:30, gold_per_min:250, xp_per_min:300, hero_damage:1234, player_name:'Player'}]}})).finish();
  const details = decodeMatchDetails(body);
  assert.equal(details.match.match_id, '18446744073709551615');
  assert.equal(details.match.good_guys_win, false);
  assert.deepEqual(details.match.players[0], {account_id:191359009, player_slot:128, hero_id:109, kills:0, deaths:3, assists:4, last_hits:30, gold_per_min:250, xp_per_min:300, hero_damage:1234, player_name:'Player'});
});
