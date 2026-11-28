import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {clientToken} from '../src/backend/steam-auth.mjs';
import {gcSession} from '../src/backend/gc-session.mjs';
import {Request, Response} from '../server-dist/protocol.js';

test('QR authentication returns the token for the confirmed Steam session', async () => {
  const session = new EventEmitter();
  session.startWithQR = async () => ({qrChallengeUrl: 'https://example.com/qr'});
  session.cancelLoginAttempt = () => { session.cancelled = true; };
  let shown = false;
  const token = await clientToken(qr => {
    assert.match(qr, /^data:image\/png;base64,/);
    shown = true;
    session.refreshToken = 'confirmed-token';
    session.emit('authenticated');
  }, () => session);
  assert.equal(shown, true);
  assert.equal(token, 'confirmed-token');
  assert.equal(session.cancelled, true);
});

test('GC handshake, pagination fields and request correlation', async () => {
  const client = new EventEmitter();
  const requests = [];
  client.sendToGC = (app, type, header, body, reply) => {
    assert.equal(app, 570);
    if (type === 4006) return client.emit('receivedFromGC', app, 4004, Buffer.alloc(0));
    assert.equal(type, 7408);
    const req = Request.toObject(Request.decode(body), {longs:String});
    requests.push(req);
    client.emit('receivedFromGC', app, 7409, Response.encode({request_id: req.request_id + 1}).finish());
    reply(app, 7409, Response.encode({matches:[{hero_id:77}]}).finish());
  };
  const request = gcSession(client);
  for (const cursor of [null, '18446744073709551615']) assert.equal((await request(123, cursor, 109)).matches.length, 1);
  assert.equal(requests[0].account_id, 123);
  assert.equal(requests[0].hero_id, 109);
  assert.equal(requests[0].matches_requested, 20);
  assert.equal(requests[0].include_practice_matches, true);
  assert.equal(Object.hasOwn(requests[0],'start_at_match_id'), false);
  assert.equal(requests[1].start_at_match_id,'18446744073709551615');
});

test('pending match detail requests can be cancelled promptly', async () => {
  const client = new EventEmitter();
  client.sendToGC = (app, type) => {
    if (type === 4006) client.emit('receivedFromGC', app, 4004, Buffer.alloc(0));
  };
  const request = gcSession(client);
  const pending = request.details('123');
  await new Promise(resolve => setImmediate(resolve));
  request.cancelPending();
  await assert.rejects(pending, /cancelled/);
});
