// Сохранение миров в браузере (IndexedDB): список миров и изменённые чанки.
const DB = 'kubocraft';
let dbp = null;

function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('worlds')) d.createObjectStore('worlds', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('chunks')) d.createObjectStore('chunks');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function listWorlds() {
  const d = await db();
  const all = await req(d.transaction('worlds').objectStore('worlds').getAll());
  return all.sort((a, b) => (b.played || 0) - (a.played || 0));
}

export async function getWorld(id) {
  const d = await db();
  return req(d.transaction('worlds').objectStore('worlds').get(id));
}

export async function putWorld(meta) {
  const d = await db();
  return req(d.transaction('worlds', 'readwrite').objectStore('worlds').put(meta));
}

export async function deleteWorld(id) {
  const d = await db();
  const tx = d.transaction(['worlds', 'chunks'], 'readwrite');
  tx.objectStore('worlds').delete(id);
  tx.objectStore('chunks').delete(IDBKeyRange.bound(id + ':', id + ':￿'));
  return new Promise((res) => { tx.oncomplete = res; tx.onerror = res; });
}

export async function loadChunks(id, dim) {
  const d = await db();
  const out = new Map();
  const pre = `${id}:${dim}:`;
  const store = d.transaction('chunks').objectStore('chunks');
  await new Promise((res) => {
    const c = store.openCursor(IDBKeyRange.bound(pre, pre + '￿'));
    c.onsuccess = () => {
      const cur = c.result;
      if (!cur) return res();
      out.set(cur.key.slice(pre.length), cur.value);
      cur.continue();
    };
    c.onerror = () => res();
  });
  return out;
}

export async function saveChunks(id, dim, map) {
  const d = await db();
  const tx = d.transaction('chunks', 'readwrite');
  const st = tx.objectStore('chunks');
  for (const [k, v] of map) st.put(v, `${id}:${dim}:${k}`);
  return new Promise((res) => { tx.oncomplete = res; tx.onerror = res; });
}

// настройки игры
const SKEY = 'kubocraft.settings';
export const DEFAULT_SETTINGS = { dist: 6, fov: 75, sens: 1, vol: 0.7, music: 0.4, showFps: false, nick: '', map: true, bob: true, pad: true, padInv: false };
export function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(s) { localStorage.setItem(SKEY, JSON.stringify(s)); }
