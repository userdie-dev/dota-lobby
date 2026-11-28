import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createTokenStore} from '../src/backend/steam-token-store.mjs';

test('stores encrypted credentials and removes them on request', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dota-token-'));
  const encryption = {isEncryptionAvailable: () => true, encryptString: s => Buffer.from(s.split('').reverse().join('')), decryptString: b => b.toString().split('').reverse().join('')};
  const store = createTokenStore(dir, encryption);
  try {
    assert.equal(await store.load(), null);
    await store.save('secret-token');
    assert.notEqual((await readFile(path.join(dir, 'steam-token.enc'))).toString(), 'secret-token');
    assert.equal(await store.load(), 'secret-token');
    await store.clear();
    assert.equal(await store.load(), null);
    assert.equal(await createTokenStore(dir, {...encryption, isEncryptionAvailable: () => false}).load(), null);
  } finally { await rm(dir, {recursive: true, force: true}); }
});
