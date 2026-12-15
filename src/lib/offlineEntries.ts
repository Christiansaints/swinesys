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
  method?: 'PUT' | 'DELETE';
  revision?: number;
  dependsOn?: string;
};

export function canReplayEntry(entry: OfflineEntry) {
  if (!entry.method) return entryPaths.has(entry.path);
  return (entry.method === 'PUT' || entry.method === 'DELETE') &&
    /^\/health\/[\w-]+$/.test(entry.path) && Number.isSafeInteger(entry.revision) && entry.revision! >= 0;
}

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

async function completeOfflineEntry(id: string, dependents: OfflineEntry[]) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('entries', 'readwrite');
    const entries = transaction.objectStore('entries');
    for (const dependent of dependents) {
      const request = entries.get(dependent.id);
      request.onsuccess = () => {
        const current: OfflineEntry | undefined = request.result;
        if (current?.dependsOn === id) entries.put({ ...current, dependsOn: undefined });
      };
    }
    entries.delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}

const indexedEntries = {
  list: listOfflineEntries,
  save: putOfflineEntry,
  remove: removeOfflineEntry,
  complete: completeOfflineEntry,
};

export async function syncOfflineEntries(
  ownerId: string,
  send: (entry: OfflineEntry) => Promise<number>,
  storage: Omit<typeof indexedEntries, 'complete'> & Partial<Pick<typeof indexedEntries, 'complete'>> = indexedEntries,
) {
  const entries = await storage.list(ownerId);
  entries.sort((left, right) => Number(Boolean(left.dependsOn)) - Number(Boolean(right.dependsOn)) ||
    left.createdAt - right.createdAt);
  const blockedPaths = new Set<string>();
  const queued = new Map(entries.map(entry => [entry.id, entry]));
  for (const entry of entries) {
    if (entry.review || (entry.method && blockedPaths.has(entry.path))) {
      if (entry.method) blockedPaths.add(entry.path);
      continue;
    }
    if (entry.dependsOn) {
      const parent = queued.get(entry.dependsOn);
      if (!parent || parent.review) await storage.save({ ...entry, review: true });
      continue;
    }
    let status: number;
    try {
      status = await send(entry);
    } catch {
      return false;
    }
    if (status >= 200 && status < 300) {
      const dependents = entries.filter(child => child.dependsOn === entry.id);
      if (storage.complete) await storage.complete(entry.id, dependents);
      else {
        for (const dependent of dependents) await storage.save({ ...dependent, dependsOn: undefined });
        await storage.remove(entry.id);
      }
      for (const dependent of dependents) dependent.dependsOn = undefined;
      queued.delete(entry.id);
    }
    else if (status === 401 || status === 429 || status >= 500) return false;
    else {
      await storage.save({ ...entry, review: true });
      entry.review = true;
      if (entry.method) blockedPaths.add(entry.path);
    }
  }
  return true;
}
