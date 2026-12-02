/**
 * everl/core/index.js
 * Kamuya açık yüzey: window.everl
 *
 *   everl.ready            Promise  — depolama hazır olduğunda çözülür
 *   everl.sexp             S-expression oku/yaz
 *   everl.learn/recall     olgu hafızası
 *   everl.remember/...     olay günlüğü
 *   everl.noteConcept/...  kavram sözlüğü
 *   everl.digest()         hafıza özeti
 *   everl.persistApp()     uygulama durumunu kalıcılaştır
 *   everl.restoreApp()     uygulama durumunu geri yükle
 *   everl.exportSexp()     her şeyi tek dosyaya yaz
 *   everl.importSexp()     dosyadan geri yükle
 */

import * as store from './store.js';
import memory from './memory.js';
import sexp from './sexp.js';

/** Uygulamanın localStorage anahtarları bu öneklerle başlar. */
const APP_KEY_RE = /^(duyus_|s2_)/;
const SNAPSHOT_KEY = 'app.snapshot';

function appKeys() {
  const out = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && APP_KEY_RE.test(k)) out[k] = localStorage.getItem(k);
    }
  } catch {
    /* localStorage erişilemez */
  }
  return out;
}

let persistTimer = null;
let persistPending = false;

/**
 * Uygulama durumunu kalıcı depoya yazar.
 * localStorage her zaman güncel kalır; bu yalnızca dayanıklı bir kopya tutar.
 * @param {{ immediate?: boolean }} [opts]
 */
export async function persistApp(opts = {}) {
  if (!opts.immediate) {
    persistPending = true;
    if (persistTimer) return;
    persistTimer = setTimeout(async () => {
      persistTimer = null;
      if (!persistPending) return;
      persistPending = false;
      await persistApp({ immediate: true });
    }, 400);
    return;
  }

  const snapshot = {
    t: Date.now(),
    version: 1,
    keys: appKeys()
  };
  try {
    await store.put('kv', SNAPSHOT_KEY, snapshot);
  } catch (err) {
    console.warn('[everl] persistApp başarısız:', err?.message || err);
  }
}

/**
 * Kalıcı kopyayı localStorage'a geri yükler.
 * localStorage'da hâlihazırda veri varsa üzerine yazmaz (yalnızca eksikleri doldurur),
 * böylece iki kopya çatıştığında en güncel olan kazanır.
 * @param {{ overwrite?: boolean }} [opts]
 */
export async function restoreApp(opts = {}) {
  const snapshot = await store.get('kv', SNAPSHOT_KEY);
  if (!snapshot?.keys) return { restored: 0, skipped: 0 };

  const current = appKeys();
  let restored = 0;
  let skipped = 0;

  for (const [key, value] of Object.entries(snapshot.keys)) {
    const exists = current[key] !== undefined;
    if (exists && !opts.overwrite) {
      skipped++;
      continue;
    }
    try {
      localStorage.setItem(key, value);
      restored++;
    } catch {
      /* kota */
    }
  }
  return { restored, skipped, at: snapshot.t };
}

/** Tüm kalıcı veriyi tek bir JS nesnesine döker. */
export async function dump() {
  const [facts, episodes, concepts, kv] = await Promise.all([
    store.all('facts'),
    store.all('episodes'),
    store.all('concepts'),
    store.all('kv')
  ]);
  return {
    meta: {
      version: 1,
      exportedAt: new Date().toISOString(),
      backend: store.isFallback() ? 'localStorage' : 'indexedDB'
    },
    facts,
    episodes,
    concepts,
    kv
  };
}

/** Dökümü S-expression metnine çevirir (git dostu, insan okur). */
export async function exportSexp() {
  const data = await dump();
  const appEntries = Object.entries(appKeys());

  const tree = [
    'everl',
    ['version', 1],
    ['exportedAt', data.meta.exportedAt],
    ['backend', data.meta.backend],
    [
      'facts',
      ...data.facts.map((f) => ['fact', f.k, JSON.stringify(f.v), f.conf ?? 0, f.t ?? 0])
    ],
    [
      'episodes',
      ...data.episodes.map((e) => ['episode', e.t ?? 0, e.kind || 'note', e.text || ''])
    ],
    [
      'concepts',
      ...data.concepts.map((c) => ['concept', c.label, c.count ?? 0, c.last ?? 0])
    ],
    [
      'app',
      ...appEntries.map(([k, v]) => ['key', k, v])
    ]
  ];
  return sexp.stringify(tree, { indent: 2 });
}

/**
 * S-expression dökümünü geri yükler.
 * @param {string} text
 * @param {{ merge?: boolean }} [opts]
 */
export async function importSexp(text, opts = {}) {
  const tree = sexp.parse(text);
  if (!Array.isArray(tree) || tree[0] !== 'everl') {
    throw new Error('everl.importSexp: geçersiz dosya (kök "everl" değil)');
  }

  // Bölüm adı → alt düğümler
  const sections = new Map();
  for (const node of tree.slice(1)) {
    if (!Array.isArray(node) || !node.length) continue;
    const name = typeof node[0] === 'string' ? node[0] : null;
    if (!name) continue;
    if (!sections.has(name)) sections.set(name, []);
    sections.get(name).push(...node.slice(1));
  }

  if (!opts.merge) {
    await Promise.all(store.stores.map((s) => store.clear(s)));
  }

  let facts = 0;
  let episodes = 0;
  let concepts = 0;
  let appKeysRestored = 0;

  for (const node of sections.get('facts') || []) {
    if (!Array.isArray(node) || node[0] !== 'fact') continue;
    const [, k, rawValue, conf, t] = node;
    if (typeof k !== 'string' || k === '') continue;

    let value;
    try {
      value = JSON.parse(rawValue);
    } catch {
      value = rawValue;
    }

    await store.put('facts', {
      k,
      v: value,
      conf: Number(conf ?? 0.6),
      support: 1,
      t: Number(t ?? Date.now()),
      alts: []
    });
    facts++;
  }

  for (const node of sections.get('episodes') || []) {
    if (!Array.isArray(node) || node[0] !== 'episode') continue;
    const [, t, kind, body] = node;
    await store.put('episodes', {
      t: Number(t ?? Date.now()),
      kind: typeof kind === 'string' ? kind : 'note',
      text: typeof body === 'string' ? body : '',
      meta: null
    });
    episodes++;
  }

  for (const node of sections.get('concepts') || []) {
    if (!Array.isArray(node) || node[0] !== 'concept') continue;
    const [, label, count, last] = node;
    if (typeof label !== 'string' || !label) continue;
    await store.put('concepts', {
      label,
      count: Number(count ?? 1),
      first: Number(last ?? Date.now()),
      last: Number(last ?? Date.now()),
      examples: []
    });
    concepts++;
  }

  for (const node of sections.get('app') || []) {
    if (!Array.isArray(node) || node[0] !== 'key') continue;
    const [, key, value] = node;
    if (typeof key !== 'string' || !APP_KEY_RE.test(key)) continue;
    try {
      localStorage.setItem(key, String(value ?? ''));
      appKeysRestored++;
    } catch {
      /* kota */
    }
  }

  return { facts, episodes, concepts, appKeys: appKeysRestored };
}

/** Hafızayı tamamen siler. */
export async function wipe() {
  await Promise.all(store.stores.map((s) => store.clear(s)));
  try {
    for (const key of Object.keys(appKeys())) localStorage.removeItem(key);
  } catch {
    /* yoksay */
  }
}

/** Bir açılır menü/araç için kısa istatistik. */
export async function stats() {
  const [f, e, c] = await Promise.all([
    store.count('facts'),
    store.count('episodes'),
    store.count('concepts')
  ]);
  return { facts: f, episodes: e, concepts: c, backend: store.isFallback() ? 'localStorage' : 'indexedDB' };
}

const everl = {
  ready: store.ready(),
  version: '1.0.0',
  store,
  sexp,
  ...memory,
  persistApp,
  restoreApp,
  dump,
  exportSexp,
  importSexp,
  wipe,
  stats
};

export { everl };
export default everl;
