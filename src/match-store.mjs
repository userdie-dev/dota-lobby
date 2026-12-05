import {openDB} from 'idb';

async function openLegacyStore(name = 'dota-lobby-history') {
  const db = await openDB(name, 1, {
    upgrade(database) {
      const matches = database.createObjectStore('matches', {keyPath: ['accountId', 'match_id']});
      matches.createIndex('accountId', 'accountId');
    }
  });
  return {
    async read(accountId) {
      return db.getAllFromIndex('matches', 'accountId', String(accountId));
    },
    async clear(accountId) {
      const tx = db.transaction('matches', 'readwrite');
      let cursor = await tx.store.index('accountId').openCursor(String(accountId));
      while (cursor) {
        await cursor.delete();
        cursor = await cursor.continue();
      }
      await tx.done;
    },
    async merge(accountId, matches, statuses = {}) {
      const id = String(accountId);
      const tx = db.transaction('matches', 'readwrite');
      for (const match of matches) {
        if (!/^[1-9]\d*$/.test(match.match_id)) continue;
        const previous = await tx.store.get([id, match.match_id]);
        const record = {...previous, accountId: id, match_id: match.match_id, match: {...previous?.match, ...match}};
        if (typeof statuses[match.match_id] === 'boolean') record.verified = statuses[match.match_id];
        await tx.store.put(record);
      }
      await tx.done;
    },
    async saveDetails(accountId, matchId, details) {
      const id = String(accountId);
      const tx = db.transaction('matches', 'readwrite');
      const previous = await tx.store.get([id, matchId]);
      if (previous && details?.match_id === matchId) await tx.store.put({...previous, details});
      await tx.done;
    },
    close() { db.close(); }
  };
}

export async function openMatchStore(name = 'dota-lobby-history') {
  const storage = globalThis.localStorage;
  const legacy = await openLegacyStore(name).catch(() => null);
  const key = accountId => name + ':matches:' + accountId;
  async function read(accountId) {
    const stored = storage.getItem(key(accountId));
    if (stored !== null) return JSON.parse(stored);
    const records = legacy ? await legacy.read(accountId) : [];
    storage.setItem(key(accountId), JSON.stringify(records));
    return records;
  }
  function write(accountId, records) { storage.setItem(key(accountId), JSON.stringify(records)); }
  return {
    read,
    async clear(accountId) { write(accountId, []); },
    async merge(accountId, matches, statuses = {}) {
      const records = new Map((await read(accountId)).map(record => [record.match_id, record]));
      for (const match of matches) {
        if (!/^[1-9]\d*$/.test(match.match_id)) continue;
        const previous = records.get(match.match_id);
        const record = {...previous, accountId: String(accountId), match_id: match.match_id, match: {...previous?.match, ...match}};
        if (typeof statuses[match.match_id] === 'boolean') record.verified = statuses[match.match_id];
        records.set(match.match_id, record);
      }
      write(accountId, [...records.values()]);
    },
    async saveDetails(accountId, matchId, details) {
      const records = await read(accountId);
      const record = records.find(item => item.match_id === matchId);
      if (record && details?.match_id === matchId) { record.details = details; write(accountId, records); }
    },
    close() { legacy?.close(); }
  };
}
