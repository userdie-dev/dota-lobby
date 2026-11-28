import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';

export async function openMatchDetailsCache(dataDir, accountId) {
  if (!Number.isSafeInteger(accountId) || accountId <= 0) throw new Error('Invalid account ID');
  const directory = path.resolve(dataDir, 'export', String(accountId));
  const file = path.join(directory, 'match-details-cache.json');
  const entries = new Map();
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (data.version === 1 && data.accountId === accountId && data.matches && typeof data.matches === 'object') {
      for (const [id, match] of Object.entries(data.matches)) {
        if (/^[1-9]\d*$/.test(id) && match?.match_id === id && Array.isArray(match.players)) entries.set(id, match);
      }
    }
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
  }
  let writes = Promise.resolve();
  return {
    get: id => entries.get(id),
    async put(match) {
      if (!/^[1-9]\d*$/.test(match?.match_id) || !Array.isArray(match.players)) throw new Error('Invalid match details');
      entries.set(match.match_id, match);
      const data = JSON.stringify({version: 1, accountId, matches: Object.fromEntries(entries)});
      writes = writes.catch(() => {}).then(async () => {
        await mkdir(directory, {recursive: true});
        const temp = file + '.' + randomUUID() + '.tmp';
        await writeFile(temp, data, {mode: 0o600});
        await rename(temp, file);
      });
      await writes;
    }
  };
}
