export const SYNC_FARM_ENTRIES = 'swinesys-submit-entries';

export const entryPaths = new Set([
  '/breeding-stock', '/mating', '/farrow', '/weaning', '/health', '/feeding',
  '/feeding-monitor/inventory', '/sales', '/financials', '/performance', '/piglet-history', '/surveys',
]);

export type OfflineEntry = {
  id: string;
  ownerId: string;
  path: string;
  data: object;
  createdAt: number;
  review?: boolean;
};

let opening: Promise<IDBDatabase> | undefined;
function database() {
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('swinesys-offline', 1);
    request.onupgradeneeded = () => {
      const entries = request.result.createObjectStore('entries', { keyPath: 'id' });
      entries.createIndex('owner', 'ownerId');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => { opening = undefined; throw error; });
  return opening;
}

async function perform<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction('entries', mode);
    const request = operation(transaction.objectStore('entries'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? request.error);
    transaction.onerror = () => reject(transaction.error ?? request.error);
  });
}

export function listOfflineEntries(ownerId?: string): Promise<OfflineEntry[]> {
  return perform('readonly', store => ownerId ? store.index('owner').getAll(ownerId) : store.getAll());
}

export function putOfflineEntry(entry: OfflineEntry) {
  return perform('readwrite', store => store.put(entry));
}

export function removeOfflineEntry(id: string) {
  return perform('readwrite', store => store.delete(id));
}

const indexedEntries = {
  list: listOfflineEntries,
  save: putOfflineEntry,
  remove: removeOfflineEntry,
};

export async function syncOfflineEntries(
  ownerId: string,
  send: (entry: OfflineEntry) => Promise<number>,
  storage: typeof indexedEntries = indexedEntries,
) {
  const entries = await storage.list(ownerId);
  entries.sort((left, right) => left.createdAt - right.createdAt);
  for (const entry of entries) {
    if (entry.review) continue;
    let status: number;
    try {
      status = await send(entry);
    } catch {
      return false;
    }
    if (status >= 200 && status < 300) await storage.remove(entry.id);
    else if (status === 401 || status === 429 || status >= 500) return false;
    else await storage.save({ ...entry, review: true });
  }
  return true;
}
