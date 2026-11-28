import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {startWebServer} from '../src/backend/web-server.mjs';

test('local server binds to an available loopback port and serves the configured app', async () => {
  const staticDir = await mkdtemp(path.join(os.tmpdir(), 'dota-static-'));
  await writeFile(path.join(staticDir, 'index.html'), '<div id="app"></div>');
  const server = await startWebServer({port: 0, staticDir, autoAuthenticate: false});
  try {
    const response = await fetch(server.origin + '/api/state');
    assert.equal(response.status, 200);
    assert.equal((await response.json()).status, 'idle');
    const blocked = await fetch(server.origin + '/api/search', {method:'POST'});
    assert.equal(blocked.status, 403);
    const page = await fetch(server.origin + '/');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<div id="app"><\/div>/);
  } finally {
    await server.close();
    await rm(staticDir, {recursive:true, force:true});
  }
});
