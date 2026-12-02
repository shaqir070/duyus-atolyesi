/**
 * everl/audio/rhythm.js
 * Ritim motoru: üretim, gösterim, zamanlama tabanlı puanlama.
 *
 * Neden ayrı motor?
 * Eski kod yalnızca "kaç kez vurdun" sayıyordu; ne zaman vurduğuna
 * bakmıyordu. Kayarak ya da rastgele vursan da tam puan alınabiliyordu.
 * Bu motor vuruşları beklenen zamana hizalayıp ms cinsinden sapma ölçer.
 *
 * Resmî sınav verileri (2026-2027 kılavuzları):
 *   YTÜ SSTP  : 2 ritim × 2 ölçü, ölçü başına 5 puan (toplam 20/100)
 *   MGÜ       : ritim tekrarı 4 ölçü
 *   İTÜ TMDK  : 2 ritim sorusu = 20 puan (melodi+ritim 20)
 *   DEÜ       : 1. aşamada ritim yok (tını ayrıştırma ayrı aşama)
 */

/* ==================================================================
   ÖLÇÜLER
   slots = sekizlik (eighth) dilim sayısı
   groups = vuruş grupları (sekizlik cinsinden); aksak usullerde 2+2+3 gibi
   ================================================================== */

export const METERS = {
  '2/4': { slots: 4, groups: [2, 2], label: '2/4', family: 'duz' },
  '3/4': { slots: 6, groups: [2, 2, 2], label: '3/4', family: 'duz' },
  '4/4': { slots: 8, groups: [2, 2, 2, 2], label: '4/4', family: 'duz' },
  '5/8': { slots: 5, groups: [2, 3], label: '5/8 (2+3)', family: 'aksak' },
  '7/8': { slots: 7, groups: [2, 2, 3], label: '7/8 (2+2+3)', family: 'aksak' },
  '9/8': { slots: 9, groups: [2, 2, 2, 3], label: '9/8 (2+2+2+3)', family: 'aksak' }
};

export const DUZ_METERS = ['2/4', '3/4', '4/4'];
export const AKSAK_METERS = ['5/8', '7/8', '9/8'];

/* ==================================================================
   ÜRETİM
   ================================================================== */

function rnd(n) {
  return Math.floor(Math.random() * n);
}

/**
 * Tek ölçü için vuruş deseni üretir.
 * @param {string} meterName
 * @param {1|2|3} level 1=temel, 2=orta, 3=senkoplu
 * @returns {number[]} uzunluk = slots, 1 = vuruş, 0 = es
 */
export function generateMeasure(meterName, level = 2) {
  const m = METERS[meterName];
  if (!m) throw new Error('rhythm: bilinmeyen ölçü ' + meterName);

  const slots = new Array(m.slots).fill(0);

  // 1) Grup başları her zaman çalınır (metrik iskelet)
  let pos = 0;
  for (const g of m.groups) {
    slots[pos] = 1;
    pos += g;
  }

  // 2) Seviyeye göre alt bölümleme ekle
  const density = level === 1 ? 0.15 : level === 2 ? 0.4 : 0.65;
  pos = 0;
  for (const g of m.groups) {
    // grubun iç dilimleri
    for (let k = 1; k < g; k++) {
      if (Math.random() < density) slots[pos + k] = 1;
    }
    pos += g;
  }

  // 3) Seviye 3: bazı grup başlarını es yap (senkop)
  if (level >= 3 && m.groups.length >= 3) {
    const candidates = [];
    pos = 0;
    for (let i = 1; i < m.groups.length; i++) {
      pos += m.groups[i - 1];
      candidates.push(pos);
    }
    if (candidates.length > 1 && Math.random() < 0.6) {
      const drop = candidates[rnd(candidates.length)];
      // ardından gelen dilimde vuruş varsa onu başlangıç yap (aksaklık)
      let next = -1;
      for (let k = drop + 1; k < m.slots; k++) {
        if (slots[k] === 1) { next = k; break; }
      }
      if (next > -1) {
        slots[drop] = 0;
        slots[next] = 1;
      }
    }
  }

  // 4) En az 3 vuruş kalsın
  let count = slots.reduce((a, b) => a + b, 0);
  if (count < 3) {
    // Önce grup başları dışındaki boş dilimlere ekle
    pos = 0;
    for (const g of m.groups) {
      for (let k = 1; k < g && count < 3; k++) {
        if (slots[pos + k] === 0) {
          slots[pos + k] = 1;
          count++;
        }
      }
      pos += g;
    }
    // Hâlâ eksikse kalan boş dilimleri doldur
    for (let i = 0; i < slots.length && count < 3; i++) {
      if (slots[i] === 0) {
        slots[i] = 1;
        count++;
      }
    }
  }

  return slots;
}

/**
 * Çok ölçülü ritim üretir.
 * @param {object} opts
 * @param {boolean} [opts.aksak] aksak usullerden seç
 * @param {number} [opts.measures] ölçü sayısı
 * @param {1|2|3} [opts.level]
 * @param {string} [opts.meter] belirli ölçü zorla
 * @returns {{meter:string, slots:number, groups:number[], measures:number[][], aksak:boolean, totalOnsets:number}}
 */
export function generateRhythm(opts = {}) {
  const aksak = !!opts.aksak;
  const measures = opts.measures || 2;
  const level = opts.level || 2;

  const pool = aksak ? AKSAK_METERS : DUZ_METERS;
  const meterName = opts.meter && METERS[opts.meter] ? opts.meter : pool[rnd(pool.length)];
  const m = METERS[meterName];

  const out = [];
  for (let i = 0; i < measures; i++) out.push(generateMeasure(meterName, level));

  // İlk ölçünün ilk vuruşu her zaman çalınır (giriş net olsun)
  out[0][0] = 1;

  const totalOnsets = out.reduce((sum, meas) => sum + meas.reduce((a, b) => a + b, 0), 0);

  return {
    meter: meterName,
    meterLabel: m.label,
    slots: m.slots,
    groups: m.groups,
    measures: out,
    aksak: m.family === 'aksak',
    totalOnsets
  };
}

/* ==================================================================
   ZAMAN
   ================================================================== */

/** Sekizlik dilim süresi (ms). BPM çeyrek vuruştur. */
export function slotMs(bpm) {
  return 30000 / Math.max(20, bpm);
}

/**
 * Beklenen vuruş zamanlarını (ms) hesaplar.
 * @returns {{t:number, measure:number, slot:number}[]}
 */
export function onsets(pattern, bpm) {
  const step = slotMs(bpm);
  const list = [];
  for (let mIdx = 0; mIdx < pattern.measures.length; mIdx++) {
    const meas = pattern.measures[mIdx];
    for (let s = 0; s < meas.length; s++) {
      if (meas[s] === 1) {
        list.push({
          t: mIdx * pattern.slots * step + s * step,
          measure: mIdx,
          slot: s
        });
      }
    }
  }
  return list;
}

/** Toplam süre (ms): tüm ölçüler + kuyruk */
export function totalDuration(pattern, bpm) {
  return pattern.measures.length * pattern.slots * slotMs(bpm);
}

/* ==================================================================
   PUANLAMA
   ================================================================== */

const DEFAULTS = {
  toleranceMs: 130, // bir vuruşun kabul penceresi (±)
  earlyGraceMs: 0,  // ekstra hoşgörü (insan gecikmesi)
  extraPenalty: 0.5, // fazla vuruş başına ceza (oran cinsinden)
  alignOffset: true // global zaman kaymasını tahmin et
};

function median(arr) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Vuruşları beklenen zamana göre puanlar.
 *
 * @param {object} pattern generateRhythm çıktısı
 * @param {number[]} taps ms cinsinden vuruş zamanları (dinleme başlangıcına göre)
 * @param {{bpm:number, toleranceMs?:number, alignOffset?:boolean}} opts
 * @returns {{
 *   ratio:number, earned:number, hits:number, expected:number, extras:number,
 *   offsetMs:number, meanDevMs:number, perMeasure:number[], measureHits:number[][],
 *   details:{t:number, measure:number, hit:boolean, devMs:number|null}[]
 * }}
 */
export function scorePerformance(pattern, taps, opts = {}) {
  const cfg = { ...DEFAULTS, ...opts };
  const bpm = cfg.bpm || 72;
  const expected = onsets(pattern, bpm);
  const tol = cfg.toleranceMs;

  const cleanTaps = (taps || [])
    .filter((t) => typeof t === 'number' && isFinite(t) && t >= 0)
    .slice()
    .sort((a, b) => a - b);

  // --- 1) Global kayma tahmini (kullanıcı tepki süresi + ses gecikmesi) ---
  let offset = 0;
  if (cfg.alignOffset && expected.length && cleanTaps.length) {
    const deltas = [];
    for (const e of expected) {
      let best = null;
      let bestAbs = Infinity;
      for (const t of cleanTaps) {
        const d = t - e.t;
        const abs = Math.abs(d);
        if (abs < bestAbs && abs <= tol * 2) {
          bestAbs = abs;
          best = d;
        }
      }
      if (best !== null) deltas.push(best);
    }
    if (deltas.length >= 2) {
      offset = median(deltas);
      // Aşırı kaymayı kırp (yarım dilimden fazlası anlamsız)
      const cap = slotMs(bpm) * 0.9;
      offset = Math.max(-cap, Math.min(cap, offset));
    }
  }

  // --- 2) Açgözlü eşleştirme ---
  const used = new Array(cleanTaps.length).fill(false);
  const details = [];
  let hits = 0;
  const perMeasure = new Array(pattern.measures.length).fill(0);
  const perMeasureTotal = new Array(pattern.measures.length).fill(0);
  const measureHits = pattern.measures.map(() => []);
  const devs = [];

  for (const e of expected) {
    perMeasureTotal[e.measure]++;
    const target = e.t + offset;

    let bestIdx = -1;
    let bestDev = Infinity;
    for (let i = 0; i < cleanTaps.length; i++) {
      if (used[i]) continue;
      const dev = cleanTaps[i] - target;
      if (Math.abs(dev) <= tol && Math.abs(dev) < Math.abs(bestDev)) {
        bestDev = dev;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      used[bestIdx] = true;
      hits++;
      perMeasure[e.measure]++;
      devs.push(bestDev);
      details.push({ t: e.t, measure: e.measure, hit: true, devMs: Math.round(bestDev) });
    } else {
      details.push({ t: e.t, measure: e.measure, hit: false, devMs: null });
    }
  }

  const extras = used.filter((u) => !u).length;
  const expectedCount = expected.length || 1;

  // --- 3) Oran: isabet − fazla vuruş cezası ---
  let ratio = hits / expectedCount;
  ratio -= (extras / expectedCount) * cfg.extraPenalty;
  ratio = Math.max(0, Math.min(1, ratio));

  // --- 4) Ölçü başına oran (YTÜ resmî kuralı: puanlama ölçü başına) ---
  const measureRatios = perMeasure.map((h, i) =>
    perMeasureTotal[i] ? h / perMeasureTotal[i] : 1
  );
  for (let i = 0; i < measureRatios.length; i++) {
    measureHits[i] = details
      .filter((d) => d.measure === i)
      .map((d) => (d.hit ? 1 : 0));
  }

  return {
    ratio,
    hits,
    expected: expectedCount,
    extras,
    offsetMs: Math.round(offset),
    meanDevMs: devs.length ? Math.round(devs.reduce((a, b) => a + b, 0) / devs.length) : 0,
    absDevMs: devs.length ? Math.round(devs.reduce((a, b) => a + Math.abs(b), 0) / devs.length) : 0,
    perMeasure: measureRatios,
    measureTotals: perMeasureTotal,
    measureCounts: perMeasure,
    measureHits,
    details
  };
}

/**
 * Geri bildirim metni üretir (Türkçe, pedagojik).
 */
export function feedback(score) {
  if (!score) return '';
  const parts = [];

  if (score.hits === 0) {
    return 'Hiçbir vuruş yakalanamadı. Önce sadece dinle, sonra nabız gibi içinden say.';
  }

  const pct = Math.round(score.ratio * 100);
  if (pct >= 95) parts.push('Ritim çok sağlam.');
  else if (pct >= 80) parts.push('İyi; küçük sapmalar var.');
  else if (pct >= 50) parts.push('İskelet var, oturmamış.');
  else parts.push('Vuruşlar kayıyor.');

  parts.push(score.hits + ' / ' + score.expected + ' vuruş yakalandı.');

  if (score.extras > 0) {
    parts.push(score.extras + ' fazla vuruş (ceza).');
  }

  if (Math.abs(score.meanDevMs) >= 45) {
    parts.push(score.meanDevMs > 0
      ? 'Ortalama ' + Math.abs(score.meanDevMs) + ' ms geç kalıyorsun — tepki değil, nabzı bekle.'
      : 'Ortalama ' + Math.abs(score.meanDevMs) + ' ms erken giriyorsun — acele etme.');
  } else if (score.absDevMs > 0) {
    parts.push('Zamanlama sapması ortalama ' + score.absDevMs + ' ms.');
  }

  return parts.join(' ');
}

/** Deseni ekran için satırlara böler. */
export function toDisplay(pattern) {
  return pattern.measures.map((meas, mi) => {
    let pos = 0;
    const beats = [];
    for (const g of pattern.groups) {
      const cells = [];
      for (let k = 0; k < g; k++) cells.push(meas[pos + k] === 1);
      beats.push(cells);
      pos += g;
    }
    return { index: mi, beats };
  });
}

export const defaults = DEFAULTS;
