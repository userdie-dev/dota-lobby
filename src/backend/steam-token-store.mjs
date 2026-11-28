import {readFile, writeFile, rm} from 'node:fs/promises';
import path from 'node:path';

export function createTokenStore(dataDir, safeStorage) {
  const file = path.join(dataDir, 'steam-token.enc');
  return {
    async load() {
      if (!safeStorage.isEncryptionAvailable()) return null;
      try { return safeStorage.decryptString(await readFile(file)); }
      catch { return null; }
    },
    async save(token) {
      if (!safeStorage.isEncryptionAvailable()) return;
      await writeFile(file, safeStorage.encryptString(token), {mode: 0o600});
    },
    async clear() { await rm(file, {force: true}); }
  };
}
