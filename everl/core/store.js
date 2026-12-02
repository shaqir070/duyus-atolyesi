/**
 * everl/core/store.js
 * Kalıcı depolama.
 *
 * Birincil: IndexedDB (yapılandırılmış, büyük veri, kalıcı).
 * Yedek   : localStorage (IndexedDB yoksa — gizli sekme, eski tarayıcı).
 *
 * Depolar:
 *   kv       anahtar → değer      (yapılandırma, oturum, uygulama anlık görüntüsü)
 *   facts    keyPath 'k'          (öğrenilmiş olgular: kaynak → değer + güven)
 *   episodes keyPath 'id'         (zaman damgalı olay günlüğü)
 *   concepts keyPath 'label'      (kavram sözlüğü: sıklık, örnekler)
 */

const DB_NAME = 'everl';
const DB_VERSION = 1;
const STORES = ['kv', 'facts', 'episodes', 'concepts'];
const LS_PREFIX = 'everl:';

let dbPromise = null;
let fallbackMode = false;

function hasIDB() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openDb() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');

      if (!db.objectStoreNames.contains('facts')) {
        db.createObjectStore('facts', { keyPath: 'k' });
      }

      if (!db.objectStoreNames.contains('episodes')) {
        const s = db.createObjectStore('episodes', { keyPath: 'id', autoIncrement: true });
        s.createIndex('t', 't');
        s.createIndex('kind', 'kind');
      }

      if (!db.objectStoreNames.contains('concepts')) {
        const c = db.createObjectStore('concepts', { keyPath: 'label' });
        c.createIndex('count', 'count');
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB açılamadı'));
    req.onblocked = () => reject(new Error('IndexedDB başka bir sekmede açık'));
  }).catch((err) => {
    console.warn('[everl] IndexedDB kullanılamıyor, localStorage yedeğine geçiliyor:', err?.message || err);
    fallbackMode = true;
    return null;
  });

  return dbPromise;
}

/* ---------- localStorage yedeği ---------- */

const ls = {
  read(name) {
    try {
      return JSON.parse(localStorage.getItem(LS_PREFIX + name) || '{}');
    } catch {
      return {};
    }
  },
  write(name, data) {
    try {
      localStorage.setItem(LS_PREFIX + name, JSON.stringify(data));
    } catch {
      /* kota dolu — sessiz geç */
    }
  }
};

/* ---------- işlem yardımcıları ---------- */

function tx(db, store, mode, run) {
  return new Promise((resolve, reject) => {
    let t;
    try {
      t = db.transaction(store, mode);
    } catch (err) {
      reject(err);
      return;
    }
    const os = t.objectStore(store);
    let result;
    try {
      result = run(os);
    } catch (err) {
      reject(err);
      return;
    }
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('işlem iptal edildi'));
  });
}

function wrap(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/* ---------- genel API ---------- */

export async function ready() {
  await openDb();
  return true;
}

export async function get(store, key) {
  const db = await openDb();
  if (!db) {
    const data = ls.read(store);
    return data[key];
  }
  return tx(db, store, 'readonly', (os) => wrap(os.get(key)));
}

export async function put(store, keyOrValue, maybeValue) {
  const db = await openDb();
  const record = store === 'kv' ? maybeValue : keyOrValue;

  if (!db) {
    const data = ls.read(store);
    const key = store === 'kv' ? keyOrValue : (record?.k ?? record?.label ?? record?.id);
    data[key] = record;
    ls.write(store, data);
    return key;
  }

  return tx(db, store, 'readwrite', (os) =>
    store === 'kv' ? os.put(record, keyOrValue) : os.put(record)
  );
}

export async function del(store, key) {
  const db = await openDb();
  if (!db) {
    const data = ls.read(store);
    delete data[key];
    ls.write(store, data);
    return true;
  }
  return tx(db, store, 'readwrite', (os) => os.delete(key));
}

export async function all(store) {
  const db = await openDb();
  if (!db) {
    return Object.values(ls.read(store));
  }
  return tx(db, store, 'readonly', (os) => wrap(os.getAll()));
}

export async function clear(store) {
  const db = await openDb();
  if (!db) {
    ls.write(store, {});
    return true;
  }
  return tx(db, store, 'readwrite', (os) => os.clear());
}

export async function count(store) {
  const db = await openDb();
  if (!db) return Object.keys(ls.read(store)).length;
  return tx(db, store, 'readonly', (os) => wrap(os.count()));
}

export const stores = STORES;
export const isFallback = () => fallbackMode;

export default {
  ready,
  get,
  put,
  del,
  all,
  clear,
  count,
  stores,
  isFallback
};
