import express from 'express';
import {once} from 'node:events';
import {randomInt} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {writeFile, rm} from 'node:fs/promises';
import SteamUser from 'steam-user';
import open from 'open';
import {gcSession} from './gc-session.mjs';
import {exportHistory, HistoryError} from '../../server-dist/export.js';
import {clientToken} from './steam-auth.mjs';
import {watchSteamConnection} from './steam-connection.mjs';
import {loadSteamProfile} from './steam-profile.mjs';
import {classifyMatch, isVerifiedMatch, hasTenPlayers} from './verified-matches.mjs';
import {openMatchDetailsCache} from './match-details-cache.mjs';
import {preloadMatches} from './verification-preloader.mjs';
import {createMatchesWorkbook} from './excel-export.mjs';

const appDirectory = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

export async function startWebServer({port = 1420, dataDir = process.cwd(), staticDir = path.join(appDirectory, 'dist'), cli = false, autoAuthenticate = true, tokenStore} = {}) {
const app = express();
let origin, directory, active = false, detailsBusy = false, authenticating = false, needsSignIn = false, conflict = false, client, request;
let detailsCache, detailsAccountId, verificationGeneration = 0, gcTail = Promise.resolve();
const logonID = randomInt(1, 0x100000000);
let state = {status: 'idle', message: 'Готово к подключению', authenticated: false, matches: []};
app.use((req, res, next) => {
  const host = req.headers.host;
  const port = server.address().port;
  if (!['localhost:' + port, '127.0.0.1:' + port].includes(host)) return res.sendStatus(403);
  if (req.method === 'POST' && req.headers.origin !== 'http://' + host) return res.sendStatus(403);
  res.set({'Cache-Control':'no-store', 'Referrer-Policy':'same-origin', 'X-Frame-Options':'DENY'});
  next();
});
function queueGC(operation) {
  const result = gcTail.then(operation);
  gcTail = result.catch(() => {});
  return result;
}
function updateVerifiedMatches() {
  if (!detailsCache || !detailsAccountId) return;
  const statuses = {};
  const playerCounts = {};
  for (const match of state.matches) {
    const details = detailsCache.get(match.match_id);
    if (details?.players) playerCounts[match.match_id] = details.players.length;
    const status = classifyMatch(details, detailsAccountId);
    if (status !== null) statuses[match.match_id] = status;
  }
  state.verifiedMatches = statuses;
  state.playerCounts = playerCounts;
}
async function getMatchDetails(matchId, generation) {
  const cached = detailsCache?.get(matchId);
  if (cached) return cached;
  if (!state.authenticated || !detailsCache) throw new Error('Steam unavailable');
  return queueGC(async () => {
    const existing = detailsCache?.get(matchId);
    if (existing) return existing;
    if (!state.authenticated || !detailsCache || (generation !== undefined && (generation !== verificationGeneration || active)))
      throw new Error('Verification interrupted');
    const requestGeneration = verificationGeneration;
    const result = await request.details(matchId);
    if (requestGeneration !== verificationGeneration) throw new Error('Verification interrupted');
    if (!result.match || result.match.match_id !== matchId || !result.match.players?.length) {
      const error = new Error('Match details unavailable');
      error.code = 'MATCH_UNAVAILABLE';
      throw error;
    }
    if (classifyMatch(result.match, detailsAccountId) !== null) {
      try { await detailsCache.put(result.match); }
      catch (error) { console.error('Не удалось сохранить состав матча:', error.message); }
    }
    return result.match;
  });
}
async function preloadMatchDetails() {
  if (!detailsCache || !state.authenticated || active || cli) return;
  const generation = ++verificationGeneration;
  await preloadMatches({
    matches: [...state.matches],
    load: id => getMatchDetails(id, generation),
    isCached: id => Boolean(detailsCache?.get(id)),
    isCurrent: () => generation === verificationGeneration && !active && state.authenticated,
    pause: () => new Promise(resolve => setTimeout(resolve, 250)),
    onProgress(progress) {
      updateVerifiedMatches();
      state.verificationProgress = progress;
    }
  });
}
function finish(status, message) {
  delete state.qr;
  state.status = status;
  state.message = message;
  active = false;
  if (cli) {
    console.log(message);
    process.exitCode = status === 'complete' ? 0 : status === 'partial' ? 2 : 1;
    server.close();
  }
}
async function authenticate() {
  if (authenticating || state.authenticated || active) return;
  authenticating = true;
  needsSignIn = false;
  conflict = false;
  state.status = 'login';
  delete state.account;
  state.message = 'Получение QR-кода для подключения к Steam';
  const current = new SteamUser({dataDirectory:null, enablePicsCache:false, autoRelogin:true});
  client = current;
  current.on('accountInfo', name => {
    if (client === current && state.account) state.account.name = name;
  });
  current.on('refreshToken', token => {
    void tokenStore?.save(token).catch(error => console.error('Не удалось сохранить вход Steam:', error.message));
  });
  request = gcSession(current);
  let savedToken;
  try {
    savedToken = await tokenStore?.load();
    if (savedToken) state.message = 'Восстановление подключения к Steam';
    const refreshToken = savedToken || await clientToken(qr => {
      state.qr = qr;
      state.message = 'Отсканируйте QR-код в мобильном Steam';
    });
    delete state.qr;
    const loggedOn = once(current, 'loggedOn', {signal:AbortSignal.timeout(90000)});
    current.logOn({refreshToken, logonID});
    await loggedOn;
    state.authenticated = true;
    if (!savedToken) await tokenStore?.save(refreshToken).catch(error => console.error('Не удалось сохранить вход Steam:', error.message));
    if (detailsAccountId && detailsAccountId !== current.steamID.accountid) {
      verificationGeneration++;
      detailsCache = undefined;
      detailsAccountId = undefined;
      directory = undefined;
      state.matches = [];
      delete state.summary;
      delete state.verifiedMatches;
      delete state.playerCounts;
      delete state.verificationProgress;
    }
    loadSteamProfile(current, profile => { if (client === current && state.authenticated) state.account = profile; });
    state.status = 'ready';
    state.message = 'Steam подключён. Выберите дату и нажмите «Найти»';
    watchSteamConnection(current, {
      onDisconnect() {
        if (client !== current) return;
        state.authenticated = false;
        verificationGeneration++;
        if (state.verificationProgress) state.verificationProgress.running = false;
        if (!active) {
          state.status = 'reconnecting';
          state.message = 'Связь со Steam прервана. Восстанавливаем подключение';
        }
      },
      onReconnect() {
        if (client !== current) return;
        state.authenticated = true;
        loadSteamProfile(current, profile => { if (client === current && state.authenticated) state.account = profile; });
        if (!active) {
          state.status = 'ready';
          state.message = 'Steam подключён. Выберите дату и нажмите «Найти»';
          void preloadMatchDetails();
        }
      },
      onFatal(error) {
        if (client !== current) return;
        state.authenticated = false;
        verificationGeneration++;
        if (state.verificationProgress) state.verificationProgress.running = false;
        conflict = error.eresult === SteamUser.EResult.LoggedInElsewhere || error.eresult === SteamUser.EResult.LogonSessionReplaced;
        needsSignIn = !conflict;
        console.error('Ошибка подключения Steam:', error.eresult ?? error.message);
        if (conflict) {
          state.status = 'conflict';
          state.message = 'Steam завершил подключение из-за другой сессии. Закройте другие копии приложения и повторите вход.';
        } else if (!active && !cli) setTimeout(() => void authenticate(), 3000);
      }
    });
    if (cli) void run();
  } catch (error) {
    delete state.qr;
    state.authenticated = false;
    if (savedToken && [SteamUser.EResult.InvalidPassword, SteamUser.EResult.Revoked, SteamUser.EResult.Expired].includes(error.eresult)) {
      await tokenStore?.clear().catch(clearError => console.error('Не удалось удалить вход Steam:', clearError.message));
    }
    conflict = error.eresult === SteamUser.EResult.LoggedInElsewhere || error.eresult === SteamUser.EResult.LogonSessionReplaced;
    state.status = conflict ? 'conflict' : 'error';
    state.message = conflict ? 'Steam завершил подключение из-за другой сессии. Закройте другие копии приложения и повторите вход.' : 'Не удалось подключиться к Steam. Повторяем попытку';
    console.error('Ошибка подключения Steam:', error.eresult ?? error.message);
    current.logOff();
    if (cli) return finish('error', state.message);
    if (!conflict) setTimeout(() => void authenticate(), 3000);
  } finally {
    authenticating = false;
  }
}
app.use(express.json());
app.post('/auth/retry', (req, res) => {
  if (!conflict || active || authenticating) return res.sendStatus(409);
  void authenticate();
  res.sendStatus(202);
});
app.post('/api/search', (req, res) => {
  const fromTime = req.body?.fromTime;
  const verified = req.body?.verified ?? false;
  if (typeof verified !== 'boolean') return res.sendStatus(400);
  if (fromTime !== undefined && (!Number.isSafeInteger(fromTime) || fromTime < 0 || fromTime > 253402300799)) return res.sendStatus(400);
  if (!state.authenticated || active || detailsBusy) return res.sendStatus(409);
  void run(fromTime, verified);
  res.sendStatus(202);
});
app.post('/api/clear', async (req, res) => {
  const accountId = detailsAccountId ?? client?.steamID?.accountid;
  if (!Number.isSafeInteger(accountId) || accountId <= 0 || active) return res.sendStatus(409);
  active = true;
  verificationGeneration++;
  request?.cancelPending();
  try {
    await queueGC(async () => {});
    await rm(path.resolve(dataDir, 'export', String(accountId)), {recursive: true, force: true, maxRetries: 3, retryDelay: 100});
    detailsCache = undefined;
    detailsAccountId = undefined;
    directory = undefined;
    state.matches = [];
    delete state.summary;
    delete state.diagnostics;
    delete state.verifiedMatches;
    delete state.playerCounts;
    delete state.verificationProgress;
    if (state.authenticated) state.status = 'ready';
    state.message = 'История очищена';
    res.sendStatus(204);
  } catch (error) {
    console.error('Failed to clear match history:', error);
    res.sendStatus(500);
  } finally { active = false; }
});
app.get('/confirm', (req, res) => {
  if (state.qr) return res.type('html').send('<meta charset="utf-8"><title>Steam Guard</title><h1>Подключение к Dota 2</h1><p>Закройте Dota 2 и не запускайте её до завершения поиска.</p><p>Отсканируйте QR-код в мобильном Steam и подтвердите вход в аккаунт.</p><img alt="QR-код Steam Guard" src="' + state.qr + '">');
  if (state.status === 'login') res.set('Refresh','2');
  res.type('text').send(state.message);
});
async function run(fromTime, verified = false) {
  if (active || !state.authenticated) return;
  active = true;
  verificationGeneration++;
  delete state.verificationProgress;
  delete state.verifiedMatches;
  delete state.playerCounts;
  directory = undefined;
  state.status = 'running';
  state.message = 'Подключение к Dota 2 GC';
  state.matches = [];
  delete state.summary;
  delete state.diagnostics;
  try {
    const accountId = client.steamID.accountid;
    if (!detailsCache || detailsAccountId !== accountId) {
      detailsCache = await openMatchDetailsCache(dataDir, accountId);
      detailsAccountId = accountId;
    }
    directory = path.resolve(dataDir, 'export', String(accountId), ...(fromTime === undefined ? [] : ['from-' + fromTime]), ...(verified ? ['verified-others'] : []));
    state.status = 'running';
    state.message = 'Подключение к Dota 2 GC';
    let pages = 0;
    const received = new Map();
    const historyPages = [];
    const final = await exportHistory({accountId, dir:directory, fromTime, tryHeroHistory: true,
      verifyMatch: verified ? async match => {
        const details = await getMatchDetails(match.match_id);
        return hasTenPlayers(details) && await isVerifiedMatch(match.match_id, async () => ({match: details}), accountId);
      } : undefined,
      request: async (cursor, heroId) => {
        const page = await queueGC(() => request(accountId, cursor, heroId));
        if (heroId !== undefined && page.matches.some(match => match.hero_id !== heroId))
          throw new HistoryError('Steam не применил фильтр героя; результат поиска нельзя считать достоверным');
        pages++;
        historyPages.push({cursor, heroId: heroId ?? null, matches:page.matches});
        for (const match of page.matches) received.set(match.match_id, match);
        const lobbyTypes = {};
        for (const match of received.values()) {
          const type = match.lobby_type === undefined ? 'unknown' : String(match.lobby_type);
          lobbyTypes[type] = (lobbyTypes[type] ?? 0) + 1;
        }
        state.diagnostics = {pages, received:received.size, practice:lobbyTypes['1'] ?? 0, lobbyTypes};
        state.message = heroId === undefined ? 'Получено страниц: ' + pages : 'Дополнительный поиск по героям · ID ' + heroId + ' · страниц: ' + pages;
        if (cli) console.log(state.message);
        return page;
      },
      onSaved(summary, matches) { state.summary = summary; state.matches = matches; updateVerifiedMatches(); }
    });
    try {
      await writeFile(path.join(directory, 'history-diagnostics.json'), JSON.stringify({accountId, fromTime: fromTime ?? null, verified, pages:historyPages}, null, 2) + '\n', {mode:0o600});
    } catch (error) {
      console.error('Не удалось сохранить диагностику истории:', error.message);
    }
    if (cli) {
      console.log(directory, final);
      console.log(final.winrate_percent === null ? 'Нет матчей с известным исходом' :
        (final.status === 'partial' ? 'Промежуточный винрейт ' : 'Винрейт ') + final.winrate_percent.toFixed(2).replace('.', ',') + '%');
    }
    finish(final.status, final.reason ?? 'Выгрузка завершена');
    if (!cli) void preloadMatchDetails();
  } catch {
    finish('error','Не удалось подтвердить сессию Steam или сохранить выгрузку');
  } finally {
    if (cli) client.logOff();
    else if (conflict) {
      state.status = 'conflict';
      state.message = 'Steam завершил подключение из-за другой сессии. Закройте другие копии приложения и повторите вход.';
    }
    else if (!state.authenticated && needsSignIn) setTimeout(() => void authenticate(), 3000);
    else if (!state.authenticated) {
      state.status = 'reconnecting';
      state.message = 'Связь со Steam прервана. Восстанавливаем подключение';
    }
  }
}
app.get('/api/state', (req, res) => res.json(state));
app.get('/api/matches/:matchId', async (req, res) => {
  const matchId = req.params.matchId;
  if (!state.matches.some(match => match.match_id === matchId)) return res.sendStatus(404);
  if (!state.authenticated || active || detailsBusy) return res.sendStatus(409);
  detailsBusy = true;
  try {
    const details = await getMatchDetails(matchId);
    updateVerifiedMatches();
    res.json(details);
  } catch {
    res.sendStatus(503);
  } finally {
    detailsBusy = false;
  }
});
app.get('/api/download/matches.json', (req, res) => {
  if (!directory || !state.summary) return res.sendStatus(404);
  res.attachment('matches.json').json({summary: state.summary, matches: state.matches});
});
app.get('/api/download/matches.xlsx', async (req, res) => {
  if (!directory || !state.summary) return res.sendStatus(404);
  try {
    const workbook = await createMatchesWorkbook(state.matches);
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.attachment('matches.xlsx');
    res.send(Buffer.from(workbook));
  } catch {
    res.sendStatus(500);
  }
});
app.get('/api/download/:file', (req, res) => {
  if (!directory || !state.summary || !['summary.json','matches.csv','history-diagnostics.json'].includes(req.params.file)) return res.sendStatus(404);
  res.download(path.join(directory, req.params.file));
});
app.use(express.static(staticDir));
app.use((error, req, res, next) => res.sendStatus(error.status ?? 500));
const server = await new Promise((resolve, reject) => {
  const listener = app.listen(port, '127.0.0.1', () => resolve(listener));
  listener.once('error', reject);
});
origin = 'http://127.0.0.1:' + server.address().port;
if (autoAuthenticate) void authenticate();
if (cli) {
  const url = origin + '/confirm';
  console.log('Открывается страница с QR-кодом. Если браузер не открылся, перейдите по ссылке:', url);
  try { await open(url); } catch { /* The link is also available in the terminal. */ }
} else {
  console.log(origin);
}
return {
  origin,
  close: () => new Promise((resolve, reject) => {
    verificationGeneration++;
    client?.logOff();
    server.close(error => error ? reject(error) : resolve());
  })
};
}

const direct = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (direct) {
  const cli = process.argv.includes('--cli');
  startWebServer({cli, port: cli ? 0 : 1420}).catch(error => {
    console.error('Не удалось запустить локальный сервер:', error.message);
    process.exitCode = 1;
  });
}
