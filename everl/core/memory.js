/**
 * everl/core/memory.js
 * Kalıcı hafıza: olgular, olay günlüğü, kavram sözlüğü.
 *
 * Üç ayrı şey tutar, çünkü üçü farklı sorulara cevap verir:
 *   facts    "X nedir?"           → değer + güven katsayısı
 *   episodes "Ne oldu, ne zaman?" → zaman damgalı olaylar
 *   concepts "Hangi kavramlar         → sıklık + örnekler (aranabilir)
 *             geçiyor?"
 */

import * as store from './store.js';

let clock = () => Date.now();
export function setClock(fn) {
  clock = fn;
}

const clamp01 = (n) => Math.max(0, Math.min(1, n));

/* ==================== OLGULAR ==================== */

/**
 * Bir olguyu öğren. Aynı anahtar tekrar aynı değerle gelirse güven artar.
 * @param {string} k
 * @param {*} v
 * @param {{ conf?: number, source?: string }} [opts]
 */
export async function learn(k, v, opts = {}) {
  if (!k) throw new Error('everl.learn: anahtar gerekli');

  const key = String(k);
  const conf = clamp01(opts.conf ?? 0.6);
  const existing = await store.get('facts', key);
  const now = clock();

  if (!existing) {
    const fact = { k: key, v, conf, support: 1, t: now, source: opts.source || null, alts: [] };
    await store.put('facts', fact);
    return fact;
  }

  if (JSON.stringify(existing.v) === JSON.stringify(v)) {
    const fact = {
      ...existing,
      conf: clamp01(existing.conf + 0.12),
      support: (existing.support || 1) + 1,
      t: now
    };
    await store.put('facts', fact);
    return fact;
  }

  // Farklı değer: güven karşılaştırması yap, eskiyi alternatif olarak sakla
  const alts = (existing.alts || []).concat([
    { v: existing.v, conf: existing.conf, t: existing.t }
  ]).slice(-5);

  if (conf >= existing.conf - 0.05) {
    const fact = { ...existing, v, conf, support: 1, t: now, source: opts.source || existing.source, alts };
    await store.put('facts', fact);
    return fact;
  }

  const fact = { ...existing, alts };
  await store.put('facts', fact);
  return fact;
}

export async function recall(k) {
  const fact = await store.get('facts', String(k));
  return fact ? fact.v : undefined;
}

export async function fact(k) {
  return store.get('facts', String(k));
}

export async function forget(k) {
  return store.del('facts', String(k));
}

export async function facts() {
  return store.all('facts');
}

/* ==================== OLAY GÜNLÜĞÜ ==================== */

const MAX_EPISODES = 500;

/**
 * @param {string} text
 * @param {{ kind?: string, meta?: object }} [opts]
 */
export async function remember(text, opts = {}) {
  const episode = {
    t: clock(),
    kind: opts.kind || 'note',
    text: String(text ?? ''),
    meta: opts.meta || null
  };
  const id = await store.put('episodes', episode);
  await pruneEpisodes();
  return { id, ...episode };
}

/**
 * Günlük büyümeyi sınırla: en eski kayıtları at.
 * @param {number} [max]
 */
export async function pruneEpisodes(max = MAX_EPISODES) {
  const total = await store.count('episodes');
  if (total <= max) return { pruned: 0, total };

  const rows = await store.all('episodes');
  rows.sort((a, b) => (a.t || 0) - (b.t || 0));
  const excess = total - max;
  let pruned = 0;
  for (let i = 0; i < excess; i++) {
    try {
      await store.del('episodes', rows[i].id);
      pruned++;
    } catch {
      /* yoksay */
    }
  }
  return { pruned, total: total - pruned };
}

export async function episodes({ limit = 50, kind = null } = {}) {
  const rows = await store.all('episodes');
  const sorted = rows.slice().sort((a, b) => (b.t || 0) - (a.t || 0));
  const filtered = kind ? sorted.filter((r) => r.kind === kind) : sorted;
  return limit > 0 ? filtered.slice(0, limit) : filtered;
}

export async function recallRecent(query, { limit = 10 } = {}) {
  const rows = await episodes({ limit: 0 });
  if (!query) return rows.slice(0, limit);

  const needle = String(query).toLowerCase();
  const scored = rows
    .map((row) => {
      const hay = (row.text + ' ' + JSON.stringify(row.meta || '')).toLowerCase();
      const hit = hay.indexOf(needle);
      return hit === -1 ? null : { row, score: hit };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score || (b.row.t || 0) - (a.row.t || 0));

  return scored.slice(0, limit).map((s) => s.row);
}

/* ==================== KAVRAM SÖZLÜĞÜ ==================== */

/**
 * Metinden kavram çıkar ve say.
 * @param {string} label
 * @param {{ weight?: number, example?: string }} [opts]
 */
export async function noteConcept(label, opts = {}) {
  const key = String(label || '').trim().toLowerCase();
  if (!key) return null;

  const weight = opts.weight ?? 1;
  const existing = await store.get('concepts', key);
  const now = clock();

  if (!existing) {
    const rec = {
      label: key,
      count: weight,
      first: now,
      last: now,
      examples: opts.example ? [String(opts.example).slice(0, 160)] : []
    };
    await store.put('concepts', rec);
    return rec;
  }

  const examples = existing.examples ? existing.examples.slice(-4) : [];
  if (opts.example) {
    const ex = String(opts.example).slice(0, 160);
    if (!examples.includes(ex)) examples.push(ex);
  }

  const rec = {
    ...existing,
    count: (existing.count || 0) + weight,
    last: now,
    examples
  };
  await store.put('concepts', rec);
  return rec;
}

export async function concepts({ limit = 40 } = {}) {
  const rows = await store.all('concepts');
  return rows
    .slice()
    .sort((a, b) => (b.count || 0) - (a.count || 0))
    .slice(0, limit);
}

export async function conceptsLike(query, { limit = 20 } = {}) {
  const rows = await store.all('concepts');
  const needle = String(query || '').toLowerCase();
  return rows
    .filter((r) => !needle || r.label.includes(needle))
    .sort((a, b) => (b.count || 0) - (a.count || 0))
    .slice(0, limit);
}

/* ==================== ÖZET ==================== */

/**
 * Hafızanın kompakt, insan ve LLM tarafından okunabilir özeti.
 */
export async function digest({ episodes: epLimit = 12, facts: fLimit = 30, concepts: cLimit = 15 } = {}) {
  const [f, e, c] = await Promise.all([
    facts(),
    episodes({ limit: epLimit }),
    concepts({ limit: cLimit })
  ]);

  const top = f.sort((a, b) => (b.conf || 0) - (a.conf || 0)).slice(0, fLimit);

  const lines = [];
  lines.push('[OLGULAR]');
  if (!top.length) lines.push('  (henüz yok)');
  for (const row of top) {
    lines.push(`  ${row.k} = ${JSON.stringify(row.v)} (güven ${(row.conf * 100).toFixed(0)}%)`);
  }

  lines.push('');
  lines.push('[SON OLAYLAR]');
  if (!e.length) lines.push('  (henüz yok)');
  for (const row of e) {
    const d = new Date(row.t).toISOString().slice(0, 16).replace('T', ' ');
    lines.push(`  ${d} · ${row.kind} · ${String(row.text).slice(0, 110)}`);
  }

  lines.push('');
  lines.push('[KAVRAMLAR]');
  if (!c.length) lines.push('  (henüz yok)');
  for (const row of c) {
    lines.push(`  ${row.label} ×${Math.round(row.count)}`);
  }

  return lines.join('\n');
}

export default {
  learn,
  recall,
  fact,
  forget,
  facts,
  remember,
  episodes,
  recallRecent,
  noteConcept,
  concepts,
  conceptsLike,
  digest,
  setClock
};
