import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Match } from './protocol.js';

export class HistoryError extends Error {}
// Dota hero IDs are not contiguous; keep the known IDs separate from match IDs.
const heroIds = [...Array.from({length:114}, (_, i) => i + 1).filter(id => id !== 24),
  119, 120, 121, 123, 126, 128, 129, 131, 135, 136, 137, 138, 145, 155].sort((a, b) => b - a);
interface State {
  account_id: string;
  cursor: string | null;
  status: 'partial' | 'complete';
  reason?: string;
  matches: Match[];
  history_ids?: string[];
  history_heroes?: number[];
  hero_queue?: number[];
  hero_index?: number;
}
async function atomic(file: string, data: string) {
  const temp = file + '.' + randomUUID() + '.tmp';
  await writeFile(temp, data, { mode: 0o600 });
  await rename(temp, file);
}
async function save(dir: string, state: State) {
  let wins = 0, losses = 0;
  const csv = ['match_id,start_time_utc,hero_id,duration_seconds,lobby_type,result'];
  for (const m of state.matches) {
    const result = !Object.hasOwn(m, 'winner') ? 'unknown' : m.winner ? 'win' : 'loss';
    if (result === 'win') wins++;
    if (result === 'loss') losses++;
    const utc = m.start_time === undefined ? '' : new Date(m.start_time * 1000).toISOString();
    csv.push([m.match_id, utc, m.hero_id, m.duration, m.lobby_type, result].join(','));
  }
  const total = state.matches.length;
  const summary = { account_id: state.account_id, status: state.status, practice_matches: total,
    wins, losses, unknown: total - wins - losses,
    winrate_percent: wins + losses ? Number((100 * wins / (wins + losses)).toFixed(2)) : null,
    ...(state.reason && { reason: state.reason }) };
  await atomic(path.join(dir, 'matches.csv'), csv.join('\n') + '\n');
  await atomic(path.join(dir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  await atomic(path.join(dir, 'checkpoint.json'), JSON.stringify(state) + '\n');
  return summary;
}
export async function exportHistory({ accountId, dir, request, onSaved, fromTime, verifyMatch, tryHeroHistory = false, retries = 3, delay = sleep }: {
  onSaved?: (summary: Awaited<ReturnType<typeof save>>, matches: Match[]) => void;
  accountId: number; dir: string; fromTime?: number; tryHeroHistory?: boolean; verifyMatch?: (match: Match) => Promise<boolean>; retries?: number; delay?: (ms: number) => Promise<unknown>;
  request: (cursor: string | null, heroId?: number) => Promise<{matches: Match[]}>;
}) {
  await mkdir(dir, { recursive: true });
  let state: State = { account_id: String(accountId), status: 'partial', cursor: null, matches: [] };
  try {
    state = JSON.parse(await readFile(path.join(dir, 'checkpoint.json'), 'utf8'));
    if (state.account_id !== String(accountId)) throw new Error('Другой аккаунт в контрольной точке');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  async function persist() {
    const summary = await save(dir, state);
    onSaved?.(summary, state.matches);
    return summary;
  }
  if (state.status === 'complete') state = { account_id: String(accountId), status: 'partial', cursor: null, matches: [] };
  else if (state.hero_queue && (state.hero_index ?? 0) >= state.hero_queue.length) {
    // A finished sweep has no cursor left to resume; start a new sweep but keep its results.
    state = { account_id: String(accountId), status: 'partial', cursor: null, matches: state.matches };
  }
  if (tryHeroHistory && (state.history_ids?.length ?? 0) >= 100 && !state.history_heroes && !state.hero_queue) {
    state.cursor = null;
    state.history_heroes = [];
  }
  const matches = new Map(state.matches.map(m => [m.match_id, m]));
  state.reason = 'Выгрузка прервана до завершения';
  await persist();
  const historyIds = new Set(state.history_ids ?? []);
  const historyHeroes = new Set(state.history_heroes ?? []);
  let failures = 0;
  const checked = new Map<string, boolean>();
  while (true) {
    if (state.hero_queue && (state.hero_index ?? 0) >= state.hero_queue.length) {
      state.status = 'partial';
      state.reason = 'Steam перестал возвращать историю. Возможно, лимит поиска на сегодня исчерпан. Попробуйте завтра снова; более старые матчи могли остаться ненайденными.';
      return persist();
    }
    let page: Match[], oldest: bigint | undefined;
    try {
      const heroId = state.hero_queue?.[state.hero_index ?? 0];
      page = (await request(state.cursor, heroId)).matches;
      for (const m of page) {
        if (!/^[1-9]\d*$/.test(m.match_id)) throw new HistoryError('В ответе отсутствует корректный match_id');
        const id = BigInt(m.match_id);
        if (oldest === undefined || id < oldest) oldest = id;
        historyIds.add(m.match_id);
        if (!state.hero_queue && m.hero_id !== undefined && m.hero_id > 0) historyHeroes.add(m.hero_id);
      }
      if (oldest !== undefined && state.cursor && oldest >= BigInt(state.cursor))
        throw new HistoryError('Нет продвижения курсора');
      for (const m of page) {
        if (m.lobby_type !== 1 || (fromTime !== undefined && m.start_time !== undefined && m.start_time < fromTime)) continue;
        let accepted = checked.get(m.match_id);
        if (accepted === undefined) {
          accepted = verifyMatch ? await verifyMatch(m) : true;
          checked.set(m.match_id, accepted);
        }
        if (accepted) matches.set(m.match_id, m);
      }
    } catch (error) {
      if (failures >= retries) {
        state.reason = error instanceof HistoryError ? error.message : 'Ошибка запроса истории GC';
        state.matches = [...matches.values()];
        return persist();
      }
      await delay(1000 * 2 ** failures++);
      continue;
    }
    const reachedDate = fromTime !== undefined && page.length > 0 && page.every(m => m.start_time !== undefined && m.start_time < fromTime);
    if (oldest === undefined || reachedDate) {
      if (state.hero_queue) {
        state.hero_index = (state.hero_index ?? 0) + 1;
        state.cursor = null;
        if (state.hero_index < state.hero_queue.length) {
          await persist();
          await delay(350);
          continue;
        }
        state.status = 'partial';
        state.reason = 'Steam перестал возвращать историю. Возможно, лимит поиска на сегодня исчерпан. Попробуйте завтра снова; более старые матчи могли остаться ненайденными.';
        return persist();
      }
      if (!reachedDate && tryHeroHistory && historyIds.size >= 100) {
        state.hero_queue = [...new Set([...heroIds, ...historyHeroes])].sort((a, b) => b - a);
        state.hero_index = 0;
        state.cursor = null;
        state.history_heroes = [...historyHeroes];
        await persist();
        await delay(350);
        continue;
      }
      if (!reachedDate && historyIds.size >= 100) {
        state.status = 'partial';
        state.reason = 'Steam перестал возвращать историю после ' + historyIds.size + ' матчей. Возможно, лимит поиска на сегодня исчерпан. Попробуйте завтра снова; более старые матчи могли остаться ненайденными.';
      } else {
        state.status = 'complete';
        delete state.reason;
      }
      return persist();
    }
    failures = 0;
    state.cursor = oldest.toString();
    state.history_ids = [...historyIds];
    state.history_heroes = [...historyHeroes];
    state.matches = [...matches.values()];
    await persist();
  }
}
