import {HistoryError} from '../../server-dist/export.js';
import {createRequire} from 'node:module';

const playerIds = new Set(createRequire(import.meta.url)('../verified-players.json'));

export function classifyMatch(details, currentAccountId) {
  if (!Number.isSafeInteger(currentAccountId) || currentAccountId <= 0 || !details?.players?.length) return null;
  if (details.players.some(player => player?.account_id !== currentAccountId && playerIds.has(player?.account_id))) return true;
  if (details.players.some(player => !player?.account_id || player.account_id === 4294967295)) return null;
  return false;
}

export async function isVerifiedMatch(matchId, requestDetails, currentAccountId) {
  if (!Number.isSafeInteger(currentAccountId) || currentAccountId <= 0)
    throw new HistoryError('Неизвестен текущий аккаунт');
  const response = await requestDetails(matchId);
  const match = response.match;
  if (!match || match.match_id !== matchId || !match.players?.length)
    throw new HistoryError('Не удалось получить состав матча ' + matchId);
  const status = classifyMatch(match, currentAccountId);
  if (status === null) throw new HistoryError('Не все игроки матча ' + matchId + ' доступны для проверки');
  return status;
}

export function hasTenPlayers(details) {
  return details?.players?.length === 10;
}
