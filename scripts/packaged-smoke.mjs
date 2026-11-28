import {pathToFileURL} from 'node:url';
import path from 'node:path';

const file = path.resolve('release/win-unpacked/resources/app.asar/src/backend/web-server.mjs');
const {startWebServer} = await import(pathToFileURL(file).href);
const server = await startWebServer({port: 0, autoAuthenticate: false});
try {
  const page = await fetch(server.origin + '/');
  const state = await fetch(server.origin + '/api/state');
  if (!page.ok || !state.ok || (await state.json()).status !== 'idle' || !(await page.text()).includes('id="app"')) {
    throw new Error('Packaged server smoke test failed');
  }
  console.log('Packaged server and interface are available');
} finally {
  await server.close();
}
