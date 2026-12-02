/**
 * everl/audio/timbre-render.js
 * Mesleki işitme sorularının ses üretimi (Web Audio).
 *
 * Harici ses dosyası yok: her örnek sentezlenir. Aynı temel sinyalden
 * iki kopya üretilir; aralarındaki tek fark sorunun ölçtüğü şeydir.
 */

/* ---------- yardımcılar ---------- */

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function env(gain, t0, dur, attack, release, peak) {
  const a = attack ?? 0.012;
  const r = release ?? 0.3;
  const p = peak ?? 0.3;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(p, t0 + a);
  gain.gain.exponentialRampToValueAtTime(p * 0.5, t0 + dur * 0.65);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + r);
}

/**
 * Harmonik osilatör yığını. Tını burada oluşur.
 * @returns {GainNode} çıkış düğümü
 */
function voice(ctx, dest, freq, t0, dur, gainMul, harmonics) {
  const out = ctx.createGain();
  out.connect(dest);
  env(out, t0, dur, 0.015, 0.32, gainMul);

  const hs = harmonics || [1, 0.5, 0.25, 0.12];
  hs.forEach((h, i) => {
    if (h <= 0) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * (i + 1);
    const g = ctx.createGain();
    g.gain.value = h;
    osc.connect(g);
    g.connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.45);
  });

  return out;
}

/** Kısa beyaz gürültü tamponu */
function noiseBuffer(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Distorsiyon eğrisi */
function driveCurve(amount) {
  const n = 1024;
  const curve = new Float32Array(n);
  const k = amount;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/** Basit yapay oda yankısı */
function makeImpulse(ctx, seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const e = Math.pow(1 - t, decay);
      lp += (Math.random() * 2 - 1 - lp) * 0.35;
      d[i] = lp * e;
    }
  }
  return buf;
}

/* ---------- tiplere göre A/B ---------- */

function chainBase(ctx, dest) {
  const out = ctx.createGain();
  out.gain.value = 0.9;
  out.connect(dest);
  return out;
}

/**
 * Tek bir örneği (A veya B) çalar.
 * @param {AudioContext} ctx
 * @param {object} spec makeSpec çıktısı
 * @param {'A'|'B'} which
 * @param {AudioNode} dest
 * @returns {number} çalma süresi (sn)
 */
export function playExample(ctx, spec, which, dest) {
  const t0 = ctx.currentTime + 0.06;
  const dur = spec.duration || 1.8;
  const freq = midiToFreq(spec.root || 52);
  const out = chainBase(ctx, dest);
  const isB = which === 'B';

  switch (spec.type) {
    case 'brightness': {
      const cutoff = isB ? spec.cutoffB : spec.cutoffA;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = cutoff;
      flt.Q.value = 0.9;
      flt.connect(out);
      voice(ctx, flt, freq, t0, dur, 0.34, [1, 0.85, 0.7, 0.55, 0.42, 0.32, 0.24]);
      return dur + 0.5;
    }

    case 'lowEnd': {
      const boost = isB ? spec.boostB : spec.boostA;
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'lowshelf';
      shelf.frequency.value = spec.freq || 110;
      shelf.gain.value = boost;
      shelf.connect(out);
      voice(ctx, shelf, freq, t0, dur, 0.3, [1, 0.6, 0.4, 0.2]);
      return dur + 0.5;
    }

    case 'reverb': {
      const wet = isB ? spec.wetB : spec.wetA;
      const dry = ctx.createGain();
      dry.gain.value = 1 - wet * 0.5;
      dry.connect(out);

      const wetGain = ctx.createGain();
      wetGain.gain.value = wet;
      const conv = ctx.createConvolver();
      conv.buffer = makeImpulse(ctx, Math.max(0.4, spec.decay || 1.6), 2.4);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 4200;
      wetGain.connect(conv);
      conv.connect(lp);
      lp.connect(out);

      const src = ctx.createGain();
      src.connect(dry);
      src.connect(wetGain);
      voice(ctx, src, freq, t0, dur * 0.55, 0.3, [1, 0.55, 0.3]);
      return dur + (spec.decay || 1.6) + 0.4;
    }

    case 'dynamics': {
      const ratio = isB ? spec.compB : spec.compA;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = spec.threshold || -26;
      comp.knee.value = 6;
      comp.ratio.value = Math.max(1, ratio);
      comp.attack.value = 0.005;
      comp.release.value = 0.2;
      comp.connect(out);

      // Dinamik farkı duyulsun: zayıf ve güçlü vuruşlar
      voice(ctx, comp, freq, t0, dur * 0.28, 0.06, [1, 0.5, 0.25]);
      voice(ctx, comp, freq, t0 + dur * 0.34, dur * 0.28, 0.36, [1, 0.5, 0.25]);
      voice(ctx, comp, freq, t0 + dur * 0.68, dur * 0.3, 0.14, [1, 0.5, 0.25]);
      return dur + 0.5;
    }

    case 'distortion': {
      const drive = isB ? spec.driveB : spec.driveA;
      const shaper = ctx.createWaveShaper();
      shaper.curve = driveCurve(drive);
      shaper.oversample = '2x';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      shaper.connect(lp);
      lp.connect(out);
      voice(ctx, shaper, freq, t0, dur, 0.28, [1, 0.45, 0.2]);
      return dur + 0.5;
    }

    case 'stereo': {
      const width = isB ? spec.widthB : spec.widthA;
      const pan = ctx.createStereoPanner();
      pan.connect(out);
      if (width <= 0.06) {
        pan.pan.value = 0;
        voice(ctx, pan, freq, t0, dur, 0.3, [1, 0.5, 0.25]);
      } else {
        // genişlik: iki kopya hafif farklı faz/gecikme
        const split = ctx.createChannelMerger(2);
        split.connect(out);
        const left = ctx.createDelay(0.05);
        left.delayTime.value = 0.006 + width * 0.012;
        const right = ctx.createGain();
        const gl = ctx.createGain();
        gl.gain.value = 0.32;
        const gr = ctx.createGain();
        gr.gain.value = 0.32 * (1 - width * 0.4);
        const vL = voice(ctx, gl, freq, t0, dur, 0.5, [1, 0.5, 0.25]);
        const vR = voice(ctx, gr, freq * (1 + width * 0.002), t0, dur, 0.5, [1, 0.48, 0.26]);
        gl.connect(left);
        left.connect(split, 0, 0);
        gr.connect(right);
        right.connect(split, 0, 1);
      }
      return dur + 0.5;
    }

    case 'noise': {
      const noisy = spec.bNoisy;
      const thisIsNoisy = (which === 'A' && noisy) || (which === 'B' && !noisy);
      voice(ctx, out, freq, t0, dur, 0.3, [1, 0.5, 0.25]);

      if (thisIsNoisy) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer(ctx, dur + 0.4);
        const g = ctx.createGain();
        g.gain.value = spec.noiseLevel || 0.06;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2600;
        bp.Q.value = 0.4;
        src.connect(bp);
        bp.connect(g);
        g.connect(out);
        src.start(t0);
        src.stop(t0 + dur + 0.4);
      }
      return dur + 0.5;
    }

    case 'separation': {
      const n = spec.voiceCount || 2;
      // Her ses farklı harmonik ve farklı oktavda
      const profiles = [
        { mul: 1, harms: [1, 0.2, 0.05], pan: -0.5 },
        { mul: 1.5, harms: [1, 0.7, 0.4, 0.2], pan: 0.5 },
        { mul: 2, harms: [1, 0.1, 0.6], pan: -0.2 },
        { mul: 0.75, harms: [1, 0.9, 0.6], pan: 0.3 }
      ];
      for (let i = 0; i < n; i++) {
        const p = profiles[i % profiles.length];
        const pan = ctx.createStereoPanner();
        pan.pan.value = p.pan;
        pan.connect(out);
        voice(ctx, pan, freq * p.mul, t0, dur, 0.22, p.harms);
      }
      return dur + 0.6;
    }

    case 'masking': {
      const mask = isB ? spec.maskB : spec.maskA;
      // hedef ses
      voice(ctx, out, freq * 2, t0, dur, 0.24, [1, 0.32, 0.12]);
      // maskeleyici: yakın frekansta güçlü ses
      const m = ctx.createGain();
      m.gain.value = mask;
      m.connect(out);
      voice(ctx, m, freq * 2.05, t0, dur, 0.9, [1, 0.5, 0.3]);
      return dur + 0.5;
    }

    default:
      voice(ctx, out, freq, t0, dur, 0.3, [1, 0.5, 0.25]);
      return dur + 0.5;
  }
}

/**
 * Sorunun A ve B örneklerini sırayla çalar.
 * @returns {{total:number, aAt:number, bAt:number}} zaman bilgisi
 */
export function playPair(ctx, spec, dest, gap = 0.55) {
  const durA = playExample(ctx, spec, 'A', dest);
  const aAt = 0.06;
  const bAt = aAt + durA + gap;
  const durB = playExample(ctx, spec, 'B', dest);
  return { total: bAt + durB, aAt, bAt };
}

/** Tek bir örneği (A veya B) belirli bir gecikmeyle çalar */
export function playOne(ctx, spec, which, dest, delay = 0) {
  return playExample(ctx, spec, which, dest);
}
