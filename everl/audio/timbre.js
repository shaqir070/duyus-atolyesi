/**
 * everl/audio/timbre.js
 * Mesleki işitme: tını ayrıştırma ve ses karşılaştırma.
 *
 * DEÜ Müzik Teknolojisi 2. aşaması "kaydedilmiş örneklerden yola çıkılarak
 * adayın tını ayrıştırma ve ses karşılaştırma becerisi ölçülür" der.
 * Bu modül o beceriyi harici ses dosyası olmadan ÖLÇER: her soru, iki sentetik
 * ses örneği üretir ve aralarındaki tek bir akustik farkı duymayı ister.
 *
 * Tasarım ilkeleri:
 *  - Tüm örnekler aynı temel sinyalden türetilir; tek değişken farklıdır.
 *  - Zorluk, farkın büyüklüğüyle ayarlanır (kolay = belirgin, zor = ince).
 *  - Yanıt seçenekleri her soruda karıştırılır (ezber bozulur).
 *  - Puanlama: doğru/yanlış + gerekçe metni.
 *
 * Ses üretimi Web Audio gerektirir; soru TANIMLARI (spec) saf nesnedir,
 * bu yüzden Node'da test edilebilir.
 */

/* ==================================================================
   SORU TİPLERİ
   Her tip: { id, label, skill, ask, options, difficulty }
   ================================================================== */

export const SKILLS = {
  timbre: { id: 'timbre', label: 'Tını', color: 'blue' },
  balance: { id: 'balance', label: 'Denge', color: 'ok' },
  space: { id: 'space', label: 'Uzam', color: 'warn' },
  dynamics: { id: 'dynamics', label: 'Dinamik', color: 'bad' },
  width: { id: 'width', label: 'Genişlik', color: 'blue' },
  resolution: { id: 'resolution', label: 'Çözünürlük', color: 'ok' },
  separation: { id: 'separation', label: 'Ayrıştırma', color: 'warn' }
};

export const QUESTION_TYPES = {
  brightness: {
    id: 'brightness',
    skill: 'timbre',
    ask: 'Hangisi daha parlak?',
    options: ['A daha parlak', 'B daha parlak'],
    correctIndex: (spec) => (spec.bBrighter ? 1 : 0),
    explanation: (spec) =>
      'Daha yüksek frekans içeriği "parlak" duyulur. ' +
      (spec.bBrighter ? 'B' : 'A') + ' örneğinde 4 kHz üstü belirgin.'
  },

  lowEnd: {
    id: 'lowEnd',
    skill: 'balance',
    ask: 'Hangisinde bas daha güçlü?',
    options: ['A daha baslı', 'B daha baslı'],
    correctIndex: (spec) => (spec.bBassier ? 1 : 0),
    explanation: (spec) =>
      (spec.bBassier ? 'B' : 'A') + ' örneğinde 120 Hz altı yükseltilmiş; ' +
      'bas enerjisi gövdeyi ve ağırlığı belirler.'
  },

  reverb: {
    id: 'reverb',
    skill: 'space',
    ask: 'Hangisi daha yankılı (uzam geniş)?',
    options: ['A daha yankılı', 'B daha yankılı'],
    correctIndex: (spec) => (spec.bWetter ? 1 : 0),
    explanation: (spec) =>
      (spec.bWetter ? 'B' : 'A') + ' örneğinde yansıma kuyruğu daha uzun; ' +
      'kuru sinyal ile yansıma oranı uzam algısını belirler.'
  },

  dynamics: {
    id: 'dynamics',
    skill: 'dynamics',
    ask: 'Hangisinin dinamik aralığı daha geniş?',
    options: ['A daha geniş', 'B daha geniş'],
    correctIndex: (spec) => (spec.bWider ? 1 : 0),
    explanation: (spec) =>
      (spec.bWider ? 'B' : 'A') + ' örneği daha az sıkıştırılmış; ' +
      'kompresör eşiği geçen tepe noktalarını bastırır, aralığı daraltır.'
  },

  distortion: {
    id: 'distortion',
    skill: 'resolution',
    ask: 'Hangisi bozulmuş (distorsiyonlu)?',
    options: ['A bozuk', 'B bozuk'],
    correctIndex: (spec) => (spec.bDirty ? 1 : 0),
    explanation: (spec) =>
      (spec.bDirty ? 'B' : 'A') + ' örneği kırpılmış; ' +
      'dalga formunun tepe noktaları kesilince harmonik bozulma oluşur.'
  },

  stereo: {
    id: 'stereo',
    skill: 'width',
    ask: 'Hangisi daha geniş (stereo)?',
    options: ['A daha geniş', 'B daha geniş'],
    correctIndex: (spec) => (spec.bWiderStereo ? 1 : 0),
    explanation: (spec) =>
      (spec.bWiderStereo ? 'B' : 'A') + ' örneğinde kanallar arası fark daha büyük; ' +
      'mono uyumluluk azalırken algılanan genişlik artar.'
  },

  noise: {
    id: 'noise',
    skill: 'resolution',
    ask: 'Hangisinde gürültü var?',
    options: ['A gürültülü', 'B gürültülü'],
    correctIndex: (spec) => (spec.bNoisy ? 0 : 1),
    explanation: (spec) =>
      (spec.bNoisy ? 'A' : 'B') + ' örneğine geniş bant gürültü eklenmiş; ' +
      'sinyal-gürültü oranı düşük kayıtlarda duyulur.'
  },

  separation: {
    id: 'separation',
    skill: 'separation',
    ask: 'Kaç ayrı ses duyuyorsun?',
    options: ['1 ses', '2 ses', '3 ses', '4 ses'],
    correctIndex: (spec) => spec.voiceCount - 1,
    explanation: (spec) =>
      'Bu örnekte ' + spec.voiceCount + ' ayrı tını aynı anda çalınıyor; ' +
      'her biri farklı dalga formu ve frekans bandında.'
  },

  masking: {
    id: 'masking',
    skill: 'separation',
    ask: 'Hangi örnekte hedef ses daha net?',
    options: ['A daha net', 'B daha net'],
    correctIndex: (spec) => (spec.bClearer ? 1 : 0),
    explanation: (spec) =>
      (spec.bClearer ? 'B' : 'A') + ' örneğinde rakip ses daha zayıf; ' +
      'aynı frekans bandındaki güçlü ses zayıf olanı maskeler.'
  }
};

/* ==================================================================
   ZORLUK
   ================================================================== */

export const LEVELS = {
  1: { id: 1, label: 'Kolay', delta: 1.0, note: 'Fark belirgin' },
  2: { id: 2, label: 'Orta', delta: 0.6, note: 'Dikkat ister' },
  3: { id: 3, label: 'Zor', delta: 0.3, note: 'İnce ayrım' }
};

/* ==================================================================
   SORU ÜRETİMİ
   ================================================================== */

function rnd(n) {
  return Math.floor(Math.random() * n);
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

/** Soru bankası: her tip için kaç soru, hangi zorluk dağılımı */
export const BLUEPRINT = {
  // DEÜ ağırlıklı: tını ayrıştırma + karşılaştırma
  deu: [
    { type: 'brightness', count: 2 },
    { type: 'lowEnd', count: 2 },
    { type: 'reverb', count: 2 },
    { type: 'dynamics', count: 1 },
    { type: 'distortion', count: 1 },
    { type: 'stereo', count: 1 },
    { type: 'noise', count: 1 },
    { type: 'separation', count: 2 },
    { type: 'masking', count: 2 }
  ],
  // genel müzik teknolojisi antrenmanı
  general: [
    { type: 'brightness', count: 2 },
    { type: 'lowEnd', count: 2 },
    { type: 'reverb', count: 2 },
    { type: 'dynamics', count: 2 },
    { type: 'distortion', count: 2 },
    { type: 'stereo', count: 2 },
    { type: 'noise', count: 2 },
    { type: 'separation', count: 2 },
    { type: 'masking', count: 2 }
  ]
};

/**
 * Tek bir soru spec'i üretir.
 * @param {string} typeId
 * @param {1|2|3} level
 * @returns {object} spec — ses üreteci bunu okur
 */
export function makeSpec(typeId, level = 2) {
  const delta = (LEVELS[level] || LEVELS[2]).delta;
  const base = {
    type: typeId,
    level,
    root: 48 + rnd(8), // C3..G3 civarı
    duration: 1.8
  };

  switch (typeId) {
    case 'brightness': {
      const bBrighter = Math.random() < 0.5;
      // kesim frekansı farkı: kolay 5x, zor 1.25x
      const ratio = 1 + (2.2 * delta);
      return { ...base, bBrighter, cutoffA: 2200, cutoffB: 2200 * (bBrighter ? ratio : 1 / ratio) };
    }

    case 'lowEnd': {
      const bBassier = Math.random() < 0.5;
      const db = 3 + 7 * delta; // 3..10 dB
      return { ...base, bBassier, boostA: bBassier ? 0 : db, boostB: bBassier ? db : 0, freq: 110 };
    }

    case 'reverb': {
      const bWetter = Math.random() < 0.5;
      const wet = 0.12 + 0.5 * delta; // 0.12..0.62
      return { ...base, bWetter, wetA: bWetter ? 0.1 : wet, wetB: bWetter ? wet : 0.1, decay: 1.2 + 1.4 * delta };
    }

    case 'dynamics': {
      const bWider = Math.random() < 0.5;
      const ratio = 1 + 6 * delta; // 1..7 (yüksek oran = dar aralık)
      return {
        ...base, bWider,
        // Geniş aralık = düşük kompresyon oranı
        compA: bWider ? ratio : 1,
        compB: bWider ? 1 : ratio,
        threshold: -26
      };
    }

    case 'distortion': {
      const bDirty = Math.random() < 0.5;
      const drive = 4 + 14 * delta; // 4..18
      return { ...base, bDirty, driveA: bDirty ? 1 : drive, driveB: bDirty ? drive : 1 };
    }

    case 'stereo': {
      const bWiderStereo = Math.random() < 0.5;
      const width = 0.2 + 0.8 * delta; // 0.2..1.0
      return { ...base, bWiderStereo, widthA: bWiderStereo ? 0.05 : width, widthB: bWiderStereo ? width : 0.05 };
    }

    case 'noise': {
      const bNoisy = Math.random() < 0.5;
      const snr = 32 - 14 * delta; // 18..32 dB (düşük = daha gürültülü)
      return { ...base, bNoisy, noiseLevel: 0.02 + 0.12 * delta, target: bNoisy ? 'A' : 'B' };
    }

    case 'separation': {
      const voiceCount = 2 + rnd(3); // 2,3,4
      return { ...base, voiceCount };
    }

    case 'masking': {
      const bClearer = Math.random() < 0.5;
      const maskGain = 0.35 + 0.5 * delta;
      return {
        ...base, bClearer,
        maskA: bClearer ? maskGain : 0.05,
        maskB: bClearer ? 0.05 : maskGain
      };
    }

    default:
      throw new Error('timbre: bilinmeyen soru tipi ' + typeId);
  }
}

/**
 * Tam bir mesleki işitme testi üretir.
 * @param {{ blueprint?: string, level?: number }} opts
 * @returns {Array} sorular
 */
export function buildTest(opts = {}) {
  const key = opts.blueprint || 'general';
  const blueprint = BLUEPRINT[key] || BLUEPRINT.general;
  const level = opts.level || 2;

  const questions = [];
  for (const block of blueprint) {
    const def = QUESTION_TYPES[block.type];
    if (!def) continue;
    for (let i = 0; i < block.count; i++) {
      // Zorluk kademeli: blok ilerledikçe artar
      const lvl = Math.min(3, level + (i > 0 ? 1 : 0));
      const spec = makeSpec(block.type, lvl);
      questions.push({
        id: block.type + '-' + i,
        type: block.type,
        skill: def.skill,
        ask: def.ask,
        options: def.options.slice(),
        spec,
        level: lvl,
        correct: def.correctIndex(spec),
        explain: def.explanation(spec)
      });
    }
  }

  // Soru sırasını karıştır ama tipler arasında denge korunur
  return shuffle(questions);
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ==================================================================
   PUANLAMA
   ================================================================== */

/**
 * @param {Array} questions buildTest çıktısı
 * @param {Object<number, number>} answers soru indeksi → seçilen şık
 */
export function scoreTest(questions, answers) {
  let correct = 0;
  const bySkill = {};
  const details = [];

  questions.forEach((q, i) => {
    const given = answers[i];
    const ok = given === q.correct;
    if (ok) correct++;

    if (!bySkill[q.skill]) bySkill[q.skill] = { correct: 0, total: 0 };
    bySkill[q.skill].total++;
    if (ok) bySkill[q.skill].correct++;

    details.push({ i, type: q.type, ok, given: given ?? null, correct: q.correct });
  });

  const total = questions.length || 1;
  const ratio = correct / total;

  return {
    correct,
    total,
    ratio,
    score: Math.round(ratio * 100),
    bySkill,
    details
  };
}

/**
 * Zayıf beceri alanlarını döndürür (çalışma önerisi için).
 */
export function weakSkills(result) {
  const out = [];
  for (const [skill, s] of Object.entries(result.bySkill)) {
    const pct = s.total ? s.correct / s.total : 1;
    if (pct < 0.6) out.push({ skill, pct: Math.round(pct * 100), correct: s.correct, total: s.total });
  }
  return out.sort((a, b) => a.pct - b.pct);
}

/** Pedagojik özet */
export function feedback(result) {
  if (!result) return '';
  const parts = [];
  if (result.score >= 90) parts.push('Mesleki işitmen çok güçlü.');
  else if (result.score >= 70) parts.push('İyi seviye; ince ayrımlarda çalış.');
  else if (result.score >= 50) parts.push('Temel ayrımlar var, pekiştir.');
  else parts.push('Önce belirgin farklarla başla.');

  const weak = weakSkills(result);
  if (weak.length) {
    const names = weak.slice(0, 2).map((w) => SKILLS[w.skill]?.label || w.skill);
    parts.push('Zayıf alan: ' + names.join(', ') + '.');
  }
  return parts.join(' ');
}

export const defaults = { BLUEPRINT, QUESTION_TYPES, LEVELS };
