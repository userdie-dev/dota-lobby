import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {watchSteamConnection} from '../src/backend/steam-connection.mjs';

test('a temporary disconnect reconnects without requesting a new login', () => {
  const client = new EventEmitter();
  const events = [];
  watchSteamConnection(client, {
    onDisconnect: () => events.push('disconnected'),
    onReconnect: () => events.push('reconnected'),
    onFatal: () => events.push('fatal')
  });
  client.emit('disconnected');
  client.emit('disconnected');
  client.emit('loggedOn');
  client.emit('loggedOn');
  assert.deepEqual(events, ['disconnected', 'reconnected']);
  client.emit('error', new Error('fatal'));
  assert.deepEqual(events, ['disconnected', 'reconnected', 'fatal']);
});
