import {openDB} from 'idb';

export async function openMatchStore(name = 'dota-lobby-history') {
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
