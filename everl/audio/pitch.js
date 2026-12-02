/**
 * everl/audio/pitch.js
 * Perde (pitch) tespiti — YIN algoritması + parabolik interpolasyon.
 *
 * Eski yöntemde frekans `sr / tau` ile bulunuyordu ve tau tam sayıydı.
 * 440 Hz'de 1 örnek hata ≈ ±16 cent demek; ±50 cent'lik kabul bandının
 * üçte biri sadece ölçüm hatasıydı. Bu sürüm:
 *
 *   1. YIN kümülatif ortalama normalize fark fonksiyonunu kullanır
 *      (oktav hatalarına karşı belirgin şekilde daha dayanıklı),
 *   2. minimumun çevresine parabol oturtarak alt-örnek hassasiyeti verir
 *      (tipik hata < 1 cent, temiz sinyalde),
 *   3. oktav düzeltmesi yapar (tau/2 adayı belirgin daha iyiyse),
 *   4. netlik (clarity) skoru döndürür: 1 = tam periyodik.
 *
 * Referans: de Cheveigné & Kawahara (2002), "YIN, a fundamental frequency
 * estimator for speech and music", JASA 111(4).
 */

const DEFAULTS = {
  minFreq: 65,
  maxFreq: 1200,
  // YIN eşiği: CMND bu değerin altına inen ilk gecikme periyot sayılır.
  // 0.10–0.15 arası tipik; düşük değer = daha katı.
  threshold: 0.12,
  // Sessizlik kapısı (RMS). Kalibrasyon bunu yükseltebilir.
  rmsGate: 0.008,
  // Parabolik interpolasyon uygulanacak minimum netlik
  minClarity: 0.55
};

/**
 * Ham perde tespiti.
 * @param {Float32Array|number[]} buf zaman alanı örnekleri
 * @param {number} sr örnekleme hızı (Hz)
 * @param {object} [opts]
 * @returns {{freq:number, rms:number, clarity:number, tau:number}}
 */
export function detectPitch(buf, sr, opts = {}) {
  const cfg = { ...DEFAULTS, ...opts };
  const n = buf.length;

  // ---- 1. RMS (sessizlik kapısı) ----
  let energy = 0;
  for (let i = 0; i < n; i++) energy += buf[i] * buf[i];
  const rms = Math.sqrt(energy / n);
  if (rms < cfg.rmsGate) return { freq: 0, rms, clarity: 0, tau: 0 };

  // ---- 2. Gecikme aralığı ----
  const minLag = Math.max(2, Math.floor(sr / cfg.maxFreq));
  const maxLag = Math.min(n - 1, Math.ceil(sr / cfg.minFreq));
  if (maxLag <= minLag) return { freq: 0, rms, clarity: 0, tau: 0 };

  // Karşılaştırma penceresi: tüm gecikmeler için aynı uzunlukta olsun
  const W = Math.min(Math.floor(n / 2), n - maxLag);
  if (W < 16) return { freq: 0, rms, clarity: 0, tau: 0 };

  // ---- 3. Fark fonksiyonu d(tau) ----
  const d = new Float32Array(maxLag + 1);
  for (let tau = 0; tau <= maxLag; tau++) {
    let sum = 0;
    for (let j = 0; j < W; j++) {
      const diff = buf[j] - buf[j + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }

  // ---- 4. Kümülatif ortalama normalize fark (CMND) ----
  const cmnd = new Float32Array(maxLag + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    running += d[tau];
    cmnd[tau] = running > 1e-12 ? (d[tau] * tau) / running : 1;
  }

  // ---- 5. Mutlak eşik: ilk geçen gecikme, sonra yerel minimuma in ----
  let tau = -1;
  for (let t = minLag; t <= maxLag; t++) {
    if (cmnd[t] < cfg.threshold) {
      while (t + 1 <= maxLag && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }

  // Eşiği geçen yoksa: global minimum (gürültülü ama en iyi tahmin)
  if (tau === -1) {
    let best = Infinity;
    for (let t = minLag; t <= maxLag; t++) {
      if (cmnd[t] < best) {
        best = cmnd[t];
        tau = t;
      }
    }
    // Netlik çok düşükse perde yok say
    if (1 - best < cfg.minClarity) return { freq: 0, rms, clarity: 1 - best, tau: 0 };
  }

  // ---- 6. Oktav düzeltmesi ----
  // YIN oktav hatalarına dayanıklıdır ama tamamen bağışık değildir.
  // Yarım periyot adayı belirgin daha iyiyse (bir oktav tiz) onu seç.
  const half = Math.round(tau / 2);
  if (half >= minLag && cmnd[half] < cmnd[tau] * 0.6) tau = half;

  // İki katı periyot adayı belirgin daha iyiyse (bir oktav pes) onu seç.
  const dbl = tau * 2;
  if (dbl <= maxLag && cmnd[dbl] < cmnd[tau] * 0.75) tau = dbl;

  // ---- 7. Parabolik interpolasyon (alt-örnek hassasiyet) ----
  const refined = parabolic(cmnd, tau);
  const freq = sr / refined;
  const clarity = Math.max(0, Math.min(1, 1 - cmnd[tau]));

  if (!isFinite(freq) || freq < cfg.minFreq || freq > cfg.maxFreq) {
    return { freq: 0, rms, clarity, tau: 0 };
  }

  return { freq, rms, clarity, tau: refined };
}

/**
 * Minimumun çevresine parabol oturtup tepe noktasını döndürür.
 * tau + 0.5·(a−c)/(a−2b+c)
 */
export function parabolic(arr, tau) {
  if (tau <= 0 || tau >= arr.length - 1) return tau;
  const a = arr[tau - 1];
  const b = arr[tau];
  const c = arr[tau + 1];
  const denom = a - 2 * b + c;
  if (Math.abs(denom) < 1e-12) return tau;
  const delta = (0.5 * (a - c)) / denom;
  // Aşırı sapmayı engelle (yarım örnekten fazlası güvenilmez)
  if (delta > 0.5 || delta < -0.5) return tau;
  return tau + delta;
}

/* ==================================================================
   İzleyici: kare kare tahminleri yumuşatır, oktav sıçramalarını eler
   ================================================================== */

export class PitchTracker {
  /**
   * @param {{ window?: number, maxJumpCents?: number }} [opts]
   */
  constructor(opts = {}) {
    this.size = opts.window ?? 5;
    this.maxJumpCents = opts.maxJumpCents ?? 700; // oktavdan büyük atlama = hata
    this.history = [];
  }

  reset() {
    this.history = [];
  }

  /**
   * @returns {{freq:number, midi:number, cents:number, clarity:number, stable:boolean}}
   */
  push(result, a4 = 440) {
    if (!result || !result.freq || result.clarity < 0.5) {
      // Geçersiz kare: geçmişi yavaşça boşalt
      if (this.history.length) this.history.shift();
      return {
        freq: 0,
        midi: 0,
        cents: 0,
        clarity: result ? result.clarity : 0,
        stable: false
      };
    }

    const midi = 69 + 12 * Math.log2(result.freq / a4);

    // Oktav sıçramasını ayıkla
    if (this.history.length) {
      const prev = this.history[this.history.length - 1].midi;
      const jump = Math.abs(midi - prev) * 100;
      if (jump > this.maxJumpCents) {
        // Aynı notanın oktavıysa yakın oktava çek
        const rounded = Math.round((midi - prev) / 12) * 12;
        if (rounded !== 0) {
          return this.push({ ...result, freq: result.freq * Math.pow(2, -rounded / 12) }, a4);
        }
      }
    }

    this.history.push({ midi, freq: result.freq, clarity: result.clarity });
    if (this.history.length > this.size) this.history.shift();

    const sorted = this.history.map((h) => h.midi).slice().sort((x, y) => x - y);
    const med = sorted[Math.floor(sorted.length / 2)];
    const nearest = Math.round(med);
    const cents = (med - nearest) * 100;
    const avgClarity =
      this.history.reduce((s, h) => s + h.clarity, 0) / this.history.length;

    return {
      freq: a4 * Math.pow(2, (med - 69) / 12),
      midi: med,
      nearest,
      cents,
      clarity: avgClarity,
      stable: this.history.length >= 3 && avgClarity > 0.8
    };
  }
}

/* ==================================================================
   Yardımcılar
   ================================================================== */

export function freqToMidi(freq, a4 = 440) {
  return 69 + 12 * Math.log2(freq / a4);
}

export function midiToFreq(midi, a4 = 440) {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

export function centsOff(freq, targetFreq) {
  return 1200 * Math.log2(freq / targetFreq);
}

/**
 * Gürültü tabanını ölçüp sessizlik kapısını ayarlar.
 * Sessiz ortamda düşük, gürültülü ortamda yüksek eşik.
 * @returns {number} önerilen rmsGate
 */
export function calibrateGate(samples) {
  if (!samples.length) return DEFAULTS.rmsGate;
  const sorted = samples.slice().sort((a, b) => a - b);
  // 95. yüzdelik: konuşma/ses olmayan karelerin üst sınırı
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return Math.max(DEFAULTS.rmsGate, p95 * 3);
}

export const defaults = DEFAULTS;
