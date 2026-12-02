/**
 * everl/audio/melody.js
 * Ezgi üretimi ve değerlendirmesi.
 *
 * Eski değerlendirme iki şeyi ölçmüyordu:
 *  1. SIRA — notaları ters sırayla söylesen de tam puan alıyordun,
 *     çünkü her hedef nota "herhangi bir" söylenen notayla eşleştiriliyordu.
 *  2. KULLANIM — aynı söylenen nota birden fazla hedefe eşleşebiliyordu
 *     (used işareti yoktu). Uzun tek nota, tekrarlı hedefleri "tutturuyordu".
 *
 * Yeni motor:
 *  - monoton hizalama (sıra korunur)
 *  - her söylenen nota en fazla bir hedefe eşleşir
 *  - ölçü başına puanlama (YTÜ resmî kuralı: "puanlama ölçü başına")
 *  - perde doğruluğu (cent) + ritmik doğruluk (ms) ayrı ayrı
 *  - ceza: eksik nota, fazla nota, yanlış sıra
 */

/* ==================================================================
   DİZİLER
   ================================================================== */

export const SCALES = {
  major: {
    name: 'Majör',
    steps: [0, 2, 4, 5, 7, 9, 11, 12]
  },
  // Hicaz: 1-2-1-2-2-2-1 (koma değil, tampere yaklaşım)
  hicaz: {
    name: 'Hicaz',
    steps: [0, 1, 4, 5, 7, 8, 10, 12]
  },
  // Uşşak benzeri (makamsal antrenman için)
  ussak: {
    name: 'Uşşak',
    steps: [0, 1, 3, 5, 7, 8, 10, 12]
  },
  naturalMinor: {
    name: 'Minör',
    steps: [0, 2, 3, 5, 7, 8, 10, 12]
  }
};

export const ROOTS = {
  major: 60,   // C4
  hicaz: 57,   // A3
  ussak: 57,   // A3
  naturalMinor: 57
};

/* ==================================================================
   ÜRETİM
   ================================================================== */

function rnd(n) {
  return Math.floor(Math.random() * n);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Ezgi üretir.
 *
 * @param {object} opts
 * @param {string} [opts.scale] 'major' | 'hicaz' | 'ussak' | 'naturalMinor'
 * @param {number} [opts.measures] ölçü sayısı
 * @param {number} [opts.perMeasure] ölçü başına nota
 * @param {number} [opts.bpm]
 * @param {number} [opts.beatsPerMeasure]
 * @param {1|2|3} [opts.level] 1=saf ardışık, 3=sıçramalı
 * @returns {{scale:string, scaleName:string, root:number, bpm:number,
 *            beatsPerMeasure:number, measures:number,
 *            notes:{midi:number, deg:number, measure:number, beat:number, t:number, dur:number}[],
 *            totalNotes:number}}
 */
export function generateMelody(opts = {}) {
  const scaleKey = opts.scale || 'major';
  const scale = SCALES[scaleKey] || SCALES.major;
  const root = opts.root ?? (ROOTS[scaleKey] ?? 60);
  const measures = opts.measures ?? 4;
  const perMeasure = opts.perMeasure ?? 2;
  const bpm = opts.bpm ?? 72;
  const beatsPerMeasure = opts.beatsPerMeasure ?? 4;
  const level = opts.level ?? 2;

  const beatMs = 60000 / bpm;
  const totalNotes = measures * perMeasure;

  // Her nota bir vuruş; ölçüyü vuruşlara yay
  const slotSpan = beatsPerMeasure / perMeasure; // nota başına vuruş aralığı

  const notes = [];
  let deg = 0; // dizi derecesi (0..7)
  const maxDeg = scale.steps.length - 1;

  for (let m = 0; m < measures; m++) {
    for (let k = 0; k < perMeasure; k++) {
      const idx = m * perMeasure + k;
      const prev = idx > 0 ? notes[idx - 1].deg : null;

      if (idx === 0) {
        deg = 0; // ilk nota tonik
      } else if (idx === totalNotes - 1) {
        deg = 0; // son nota tonik
      } else if (idx === totalNotes - 2) {
        deg = pick([3, 4]); // yarım kalış
      } else {
        const maxStep = level === 1 ? 1 : level === 2 ? 2 : 3;
        const isMeasureEnd = k === perMeasure - 1;

        let candidate;
        if (isMeasureEnd && Math.random() < 0.6) {
          // karara yaklaş, ama önceki dereceyle aynı olmasın
          const pool = [0, 4, 7].filter((d) => d !== prev);
          candidate = pool.length ? pick(pool) : deg + pickStep(maxStep, deg, maxDeg);
        } else {
          candidate = deg + pickStep(maxStep, deg, maxDeg);
        }
        deg = clamp(candidate, 0, maxDeg);
      }

      // Ardışık aynı dereceyi önle: kümeleme onları tek nota sanır
      if (prev !== null && deg === prev) {
        const up = prev < maxDeg ? prev + 1 : prev - 1;
        deg = clamp(up, 0, maxDeg);
      }

      const midi = root + scale.steps[deg];
      const t = (m * beatsPerMeasure + k * slotSpan) * beatMs;
      // Nota süresini kısa tut: aynı perde tekrarında artikülasyon boşluğu kalsın
      const dur = slotSpan * beatMs * 0.66;

      notes.push({
        midi,
        deg,
        measure: m,
        beat: k,
        t: Math.round(t),
        dur: Math.round(dur)
      });
    }
  }

  return {
    scale: scaleKey,
    scaleName: scale.name,
    root,
    bpm,
    beatsPerMeasure,
    measures,
    notes,
    totalNotes
  };
}

function pick(arr) {
  return arr[rnd(arr.length)];
}

/** Derece sınırında yönü ters çevirerek adım seçer */
function pickStep(maxStep, deg, maxDeg) {
  const options = [];
  for (let s = -maxStep; s <= maxStep; s++) {
    if (s === 0) continue;
    const target = deg + s;
    if (target < 0 || target > maxDeg) continue;
    options.push(s);
  }
  if (!options.length) return 1;
  return pick(options);
}

/* ==================================================================
   DEĞERLENDİRME
   ================================================================== */

export const DEFAULTS = {
  centsTolerance: 50,      // perde kabul bandı (±cent)
  timingTolerance: 180,    // ritmik sapma toleransı (ms)
  pitchWeight: 0.72,       // perde ağırlığı
  rhythmWeight: 0.28,      // ritim ağırlığı
  extraPenalty: 0.5,       // fazla nota cezası (oran cinsinden)
  orderPenalty: 0.35       // sıra hatası cezası
};

/**
 * Söylenen notaları kümeler.
 *
 * @param {Array<{midi:number, cents:number, t:number}>} frames
 * @param {{minFrames?:number, gapMs?:number}} [opts]
 * @returns {Array<{midi:number, startMs:number, endMs:number, cents:number, frames:number}>}
 */
export function clusterFrames(frames, opts = {}) {
  const minFrames = opts.minFrames ?? 3;
  const gapMs = opts.gapMs ?? 160;

  const sorted = (frames || [])
    .filter((f) => f && f.midi > 0)
    .slice()
    .sort((a, b) => a.t - b.t);

  const clusters = [];
  for (const f of sorted) {
    const last = clusters[clusters.length - 1];
    const sameNote = last && Math.abs(last.midi - f.midi) === 0;
    const near = last && f.t - last.endMs <= gapMs;

    if (sameNote && near) {
      last.endMs = f.t;
      last.sumCents += f.cents;
      last.frames++;
      last._maxMidi = Math.max(last._maxMidi, f.midi);
    } else {
      clusters.push({
        midi: f.midi,
        startMs: f.t,
        endMs: f.t,
        sumCents: f.cents,
        frames: 1,
        _maxMidi: f.midi
      });
    }
  }

  return clusters
    .filter((c) => c.frames >= minFrames)
    .map((c) => ({
      midi: c.midi,
      startMs: c.startMs,
      endMs: c.endMs,
      cents: Math.round(c.sumCents / c.frames),
      frames: c.frames
    }));
}

/**
 * Ezgi performansını puanlar.
 *
 * Sıra koruması için dinamik programlama (DP) kullanır:
 * her hedef nota en fazla bir söylenen nota ile eşleşir ve eşleşmeler
 * zaman sırasını bozamaz. Tek bir sürekli nota, tekrarlı hedeflerin
 * hepsini "tutturamaz".
 *
 * @param {object} melody generateMelody çıktısı
 * @param {Array} sung clusterFrames çıktısı
 * @param {object} [opts]
 */
export function scoreMelody(melody, sung, opts = {}) {
  const cfg = { ...DEFAULTS, ...opts };
  const targets = melody.notes || [];
  const expected = targets.length || 1;
  const clusters = (sung || []).slice().sort((a, b) => a.startMs - b.startMs);

  // --- Global zaman kayması (kullanıcı tepki gecikmesi) ---
  let offset = 0;
  if (cfg.alignOffset !== false && targets.length && clusters.length) {
    const deltas = [];
    const n = Math.min(targets.length, clusters.length);
    for (let i = 0; i < n; i++) {
      deltas.push(clusters[i].startMs - targets[i].t);
    }
    if (deltas.length >= 3) {
      const s = deltas.slice().sort((a, b) => a - b);
      offset = s[Math.floor(s.length / 2)];
      offset = clamp(offset, -700, 700);
    }
  }

  const n = targets.length;
  const m = clusters.length;

  /* ---------- eşleşme kalitesi ---------- */
  // Perde uyuşmazsa null döner (eşleşme imkânsız)
  function matchQuality(ti, ci) {
    const target = targets[ti];
    const c = clusters[ci];
    const semiDiff = Math.abs((c.midi - target.midi) % 12);
    const wrapped = semiDiff > 6 ? 12 - semiDiff : semiDiff;
    if (wrapped !== 0) return null;
    if (Math.abs(c.cents) > cfg.centsTolerance) return null;

    const dev = c.startMs - (target.t + offset);
    // Zaman yakınlığı: tolerans içinde 1.0'a yakın, dışında azalır
    const timing = 1 - Math.min(1, Math.abs(dev) / (cfg.timingTolerance * 3));

    // NEGATİF ağırlık: DP maksimize eder, eşleşmeyi tercih etsin diye
    // temel ödül 100, zamanlama cezası 0..60
    return 100 + timing * 60;
  }

  /* ---------- DP ---------- */
  // dp[i][j]: ilk i hedef, ilk j küme ile en iyi skor
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const back = Array.from({ length: n + 1 }, () => new Int8Array(m + 1)); // 0=başlangıç,1=atla hedef,2=atla küme,3=eşleş

  for (let i = 1; i <= n; i++) back[i][0] = 1;
  for (let j = 1; j <= m; j++) back[0][j] = 2;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      // 1) hedef i-1 atlandı
      let best = dp[i - 1][j];
      let which = 1;

      // 2) küme j-1 kullanılmadı
      if (dp[i][j - 1] > best) {
        best = dp[i][j - 1];
        which = 2;
      }

      // 3) eşleşme
      const q = matchQuality(i - 1, j - 1);
      if (q !== null) {
        const cand = dp[i - 1][j - 1] + q;
        if (cand > best) {
          best = cand;
          which = 3;
        }
      }

      dp[i][j] = best;
      back[i][j] = which;
    }
  }

  /* ---------- geri izleme ---------- */
  const matches = new Array(n).fill(-1);
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const w = back[i][j];
    if (w === 3) {
      matches[i - 1] = j - 1;
      i--; j--;
    } else if (w === 1) {
      i--;
    } else if (w === 2) {
      j--;
    } else {
      break;
    }
  }

  /* ---------- sonuçları topla ---------- */
  const usedCluster = new Array(m).fill(false);
  const details = [];
  let matched = 0;
  const centsList = [];
  const devList = [];

  const perMeasureNotes = melody.measures
    ? Array.from({ length: melody.measures }, () => [])
    : [[]];

  for (let ti = 0; ti < n; ti++) {
    const target = targets[ti];
    const ci = matches[ti];

    if (ci >= 0) {
      usedCluster[ci] = true;
      matched++;
      const c = clusters[ci];
      const dev = Math.round(c.startMs - (target.t + offset));
      const cents = c.cents;
      centsList.push(cents);
      devList.push(dev);

      const rec = { i: ti, ok: true, cents, devMs: dev, measure: target.measure };
      details.push(rec);
      if (perMeasureNotes[target.measure]) perMeasureNotes[target.measure].push(rec);
    } else {
      const rec = { i: ti, ok: false, cents: null, devMs: null, measure: target.measure };
      details.push(rec);
      if (perMeasureNotes[target.measure]) perMeasureNotes[target.measure].push(rec);
    }
  }

  // Kullanılmayan ama doğru perdede olan kümeler = yanlış sırada söylenmiş
  let wrongOrder = 0;
  for (let ci = 0; ci < m; ci++) {
    if (usedCluster[ci]) continue;
    const c = clusters[ci];
    for (let ti = 0; ti < n; ti++) {
      if (matches[ti] >= 0) continue;
      const semiDiff = Math.abs((c.midi - targets[ti].midi) % 12);
      const wrapped = semiDiff > 6 ? 12 - semiDiff : semiDiff;
      if (wrapped === 0) { wrongOrder++; break; }
    }
  }

  const extra = usedCluster.filter((u) => !u).length;

  /* ---------- oranlar ---------- */
  const pitchRatio = matched / expected;

  let rhythmRatio = 0;
  if (devList.length) {
    const inTime = devList.filter((d) => Math.abs(d) <= cfg.timingTolerance).length;
    rhythmRatio = inTime / expected;
  }

  const perMeasure = perMeasureNotes.map((arr) => {
    if (!arr.length) return 1;
    return arr.filter((x) => x.ok).length / arr.length;
  });

  let ratio = cfg.pitchWeight * pitchRatio + cfg.rhythmWeight * rhythmRatio;
  ratio -= (extra / expected) * cfg.extraPenalty;
  ratio -= (wrongOrder / expected) * cfg.orderPenalty;
  ratio = clamp(ratio, 0, 1);

  const meanCents = centsList.length ? Math.round(centsList.reduce((a, b) => a + b, 0) / centsList.length) : 0;
  const meanAbsCents = centsList.length
    ? Math.round(centsList.reduce((a, b) => a + Math.abs(b), 0) / centsList.length)
    : 0;
  const meanDevMs = devList.length
    ? Math.round(devList.reduce((a, b) => a + b, 0) / devList.length)
    : 0;

  return {
    ratio,
    pitchRatio,
    rhythmRatio,
    perMeasure,
    details,
    matched,
    expected,
    extra,
    wrongOrder,
    meanCents,
    meanAbsCents,
    meanDevMs,
    offsetMs: Math.round(offset)
  };
}

/**
 * Türkçe pedagojik geri bildirim.
 */
export function feedback(result) {
  if (!result) return '';
  const parts = [];

  const pct = Math.round(result.ratio * 100);
  if (pct >= 90) parts.push('Ezgi sağlam.');
  else if (pct >= 70) parts.push('Ezgi oturmuş, ayrıntı kaldı.');
  else if (pct >= 45) parts.push('Ezgi kısmen doğru.');
  else parts.push('Ezgi henüz oturmamış.');

  parts.push(result.matched + ' / ' + result.expected + ' nota doğru.');

  if (result.meanAbsCents > 25 && result.matched > 0) {
    parts.push('Perde sapması ortalama ' + result.meanAbsCents + ' cent.');
  }

  if (result.meanDevMs > 120) {
    parts.push(Math.abs(result.meanDevMs) + ' ms geç kalıyorsun — ezginin nabzını içinden say.');
  } else if (result.meanDevMs < -120) {
    parts.push(Math.abs(result.meanDevMs) + ' ms erken giriyorsun.');
  }

  if (result.wrongOrder > 0) {
    parts.push(result.wrongOrder + ' nota yanlış sırada.');
  }

  if (result.extra > 0) {
    parts.push(result.extra + ' fazla nota (ceza).');
  }

  return parts.join(' ');
}

/**
 * Ölçü başına kırılım (gösterim için).
 */
export function measureBreakdown(result, melody) {
  return result.perMeasure.map((r, i) => ({
    measure: i + 1,
    ratio: r,
    pct: Math.round(r * 100),
    notes: melody?.measures ? melody.notes.filter((n) => n.measure === i).length : 0
  }));
}
