import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadSteamProfile} from '../src/backend/steam-profile.mjs';

test('profile exposes the account ID immediately and adds Steam persona data', () => {
  const profiles = [];
  const client = {
    steamID: {accountid: 191359009, getSteamID64: () => '76561198151624737'},
    accountInfo: {name: 'Initial'},
    getPersonas(ids, callback) {
      assert.deepEqual(ids, ['76561198151624737']);
      callback(null, {'76561198151624737': {player_name:'Player', avatar_url_medium:'https://example.test/avatar.jpg'}});
    }
  };
  loadSteamProfile(client, profile => profiles.push(profile));
  assert.deepEqual(profiles[0], {accountId:191359009, steamId:'76561198151624737', name:'Initial', avatarUrl:null});
  assert.equal(profiles[1].name, 'Player');
  assert.equal(profiles[1].avatarUrl, 'https://example.test/avatar.jpg');
});

test('a persona lookup error does not block a connected account', () => {
  let profile;
  loadSteamProfile({steamID:{accountid:1, getSteamID64:() => '76561197960265729'}, getPersonas() { throw new Error('offline'); }}, value => { profile = value; });
  assert.equal(profile.accountId, 1);
  assert.equal(profile.avatarUrl, null);
});
