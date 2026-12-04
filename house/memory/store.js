// Au revoir - house / memory: the on-device store (IndexedDB). One object store per future server table
// (docs/handoff/house-memory-album-handoff.md, "데이터 구조"): assets, moments, albums, letters, kv.
const STORES = ['assets', 'moments', 'albums', 'letters', 'kv'];

export function openStore(name = 'aurevoir.memory.v1') {
  const db = new Promise((res, rej) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { for (const s of STORES) r.result.createObjectStore(s, { keyPath: s === 'kv' ? 'key' : 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const run = async (stores, mode, fn) => {
    const d = await db;
    return new Promise((res, rej) => {
      const t = d.transaction(stores, mode), out = fn(t);
      t.oncomplete = () => res(out?.result); t.onerror = t.onabort = () => rej(t.error);
    });
  };
  return {
    all: (s) => run(s, 'readonly', (t) => t.objectStore(s).getAll()),
    get: (s, id) => run(s, 'readonly', (t) => t.objectStore(s).get(id)),
    put: (s, v) => run(s, 'readwrite', (t) => t.objectStore(s).put(v)),
    del: (s, id) => run(s, 'readwrite', (t) => t.objectStore(s).delete(id)),
    /** Several stores in one transaction: { assets: [...], moments: [...] } is written all or nothing. */
    putMany: (sets) => run(Object.keys(sets), 'readwrite', (t) => { for (const [s, list] of Object.entries(sets)) for (const v of list) t.objectStore(s).put(v); }),
    clear: () => run(STORES, 'readwrite', (t) => { for (const s of STORES) t.objectStore(s).clear(); }),
  };
}
