// Tiny IndexedDB key/value wrapper (projects + autosave live here, images as Blobs).
const DB = 'velox-patternlab';
let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('projects'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export const kvGet = <T>(k: string) => tx<T>('kv', 'readonly', (s) => s.get(k));
export const kvSet = (k: string, v: unknown) => tx('kv', 'readwrite', (s) => s.put(v, k));
export const kvDel = (k: string) => tx('kv', 'readwrite', (s) => s.delete(k));
export const projGet = <T>(id: string) => tx<T>('projects', 'readonly', (s) => s.get(id));
export const projSet = (id: string, v: unknown) => tx('projects', 'readwrite', (s) => s.put(v, id));
export const projDel = (id: string) => tx('projects', 'readwrite', (s) => s.delete(id));
export const projAll = <T>() => tx<T[]>('projects', 'readonly', (s) => s.getAll());
