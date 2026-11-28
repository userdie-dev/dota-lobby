import {app, BrowserWindow, dialog, shell, safeStorage} from 'electron';
import path from 'node:path';
import {startWebServer} from '../src/backend/web-server.mjs';
import {createTokenStore} from '../src/backend/steam-token-store.mjs';

let window;
let localServer;
const smokeTest = process.argv.includes('--smoke-test');

function isAppUrl(url) {
  try { return new URL(url).origin === localServer?.origin; }
  catch { return false; }
}

async function createWindow() {
  localServer = await startWebServer({port: smokeTest ? 0 : 31420, dataDir: app.getPath('userData'), tokenStore: createTokenStore(app.getPath('userData'), safeStorage), autoAuthenticate: !smokeTest});
  window = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 720,
    minHeight: 560,
    show: false,
    backgroundColor: '#111827',
    title: 'История лобби',
    webPreferences: {nodeIntegration: false, contextIsolation: true, sandbox: true}
  });
  if (!smokeTest) window.once('ready-to-show', () => window.show());
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });
  window.webContents.setWindowOpenHandler(({url}) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return {action: 'deny'};
  });
  window.webContents.session.on('will-download', (event, item) => {
    if (!isAppUrl(item.getURL())) return item.cancel();
    const savePath = dialog.showSaveDialogSync(window, {defaultPath: item.getFilename()});
    if (savePath) item.setSavePath(savePath);
    else item.cancel();
  });
  window.on('closed', () => { window = undefined; });
  await window.loadURL(localServer.origin);
  if (smokeTest) {
    const mounted = await window.webContents.executeJavaScript("Boolean(document.querySelector('#app main'))");
    if (!mounted) throw new Error('Application interface did not mount');
    await localServer.close();
    localServer = undefined;
    app.quit();
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.whenReady().then(createWindow).catch(error => {
    if (smokeTest) {
      console.error(error);
      app.exit(1);
    } else {
      dialog.showErrorBox('Dota Lobby', 'Failed to start the application: ' + error.message);
      app.quit();
    }
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { void localServer?.close(); });
}
