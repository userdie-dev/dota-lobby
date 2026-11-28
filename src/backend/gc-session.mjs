import { Request, MatchDetailsRequest, decodeHistory, decodeMatchDetails } from '../../server-dist/protocol.js';
import { HistoryError } from '../../server-dist/export.js';

// Only accept a history reply for the outstanding request. A timed-out reply
// may still arrive after a retry has started.
export function gcSession(client) {
  let ready = false;
  let pending;
  let serial = 0;
  function disconnect() {
    ready = false;
    pending?.reject(new HistoryError('Соединение с GC прервано'));
  }
  client.on('disconnected', disconnect);
  client.on('error', disconnect);
  client.on('loggedOn', () => client.gamesPlayed([570]));
  function receive(app, type, body, jobId) {
    if (app !== 570) return;
    if (type === 4004) {
      ready = true;
      pending?.hello?.();
    }
    if (type === 7096 && pending?.details) {
      try {
        const details = decodeMatchDetails(body);
        if ((details.match?.match_id === pending.matchId) || (jobId === pending.id && !details.match))
          pending.details(details);
      } catch {
        pending.reject(new HistoryError('Некорректный ответ GC о матче'));
      }
    }
    if (type === 7409 && pending?.page) {
      try {
        const page = decodeHistory(body);
        if ((page.request_id ?? jobId) === pending.id) pending.page(page);
      } catch {
        pending.reject(new HistoryError('Некорректный ответ GC'));
      }
    }
  }
  client.on('receivedFromGC', receive);
  async function wait(create, send) {
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        pending = { ...create(resolve), reject };
        timer = setTimeout(() => reject(new HistoryError('Тайм-аут ответа GC')), 15000);
        send();
      });
    } finally {
      pending = undefined;
      clearTimeout(timer);
    }
  }
  async function ensureReady() {
    if (!ready) await wait(hello => ({ hello }),
      () => client.sendToGC(570, 4006, {}, Buffer.from([0x38, 1]))); // ClientHello.engine = Source2
  }
  async function history(accountId, cursor, heroId) {
    await ensureReady();
    const id = ++serial;
    const message = Request.fromObject({ account_id: accountId, matches_requested: 20,
      include_practice_matches: true, request_id: id, ...(heroId !== undefined && {hero_id:heroId}), ...(cursor && {start_at_match_id: cursor}) });
    try {
      return await wait(page => ({ page, id }),
        () => client.sendToGC(570, 7408, {}, Buffer.from(Request.encode(message).finish()),
          (app, type, body) => { if (pending?.id === id) receive(app, type, body, id); }));
    } catch (error) {
      ready = false;
      throw error;
    }
  }
  history.cancelPending = () => pending?.reject(new HistoryError('Request cancelled'));
  history.details = async matchId => {
    await ensureReady();
    const id = ++serial;
    return wait(details => ({details, id, matchId}), () =>
      client.sendToGC(570, 7095, {}, Buffer.from(MatchDetailsRequest.encode(MatchDetailsRequest.fromObject({match_id:matchId})).finish()),
        (app, type, body) => { if (pending?.id === id) receive(app, type, body, id); }));
  };
  return history;
}
