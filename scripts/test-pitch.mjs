/**
 * everl/audio/pitch.js doğruluk testleri.
 * Bilinen frekansta sentetik sinyal üretir, tahmin hatasını cent cinsinden ölçer.
 *
 * Kullanım: node scripts/test-pitch.mjs
 */
import { detectPitch, PitchTracker, parabolic, centsOff, midiToFreq } from '../everl/audio/pitch.js'

let pass = 0
let fail = 0
let worstCents = 0

function ok(name, cond, extra) {
  if (cond) {
    pass++
    console.log('  ✓', name)
  } else {
    fail++
    console.log('  ✗', name, extra ?? '')
  }
}

/* ---------- sinyal üreticileri ---------- */

const SR = 44100

function sine(freq, n, sr = SR, amp = 0.4, phase = 0) {
  const b = new Float32Array(n)
  for (let i = 0; i < n; i++) b[i] = amp * Math.sin(2 * Math.PI * freq * i / sr + phase)
  return b
}

// Harmonikçe zengin "vokal benzeri" sinyal: sesli harf taklidi
function harmonic(freq, n, sr = SR, amp = 0.35, harmonics = [1, 0.6, 0.35, 0.2, 0.12]) {
  const b = new Float32Array(n)
  for (let h = 0; h < harmonics.length; h++) {
    const f = freq * (h + 1)
    if (f >= sr / 2) break
    for (let i = 0; i < n; i++) {
      b[i] += amp * harmonics[h] * Math.sin(2 * Math.PI * f * i / sr + h * 0.7)
    }
  }
  return b
}

function noise(n, level = 0.02) {
  const b = new Float32Array(n)
  for (let i = 0; i < n; i++) b[i] = (Math.random() * 2 - 1) * level
  return b
}

function mix(a, b) {
  const out = new Float32Array(a.length)
  for (let i = 0; i < a.length; i++) out[i] = a[i] + b[i]
  return out
}

/* ---------- test yardımcıları ---------- */

function errCents(freq, target) {
  return Math.abs(centsOff(freq, target))
}

function testFreq(label, target, maker, maxCents, n = 4096) {
  const buf = maker(target, n)
  const r = detectPitch(buf, SR)
  const err = r.freq ? errCents(r.freq, target) : Infinity
  if (isFinite(err)) worstCents = Math.max(worstCents, err)
  ok(
    `${label} ${target.toFixed(2)} Hz → ${r.freq ? r.freq.toFixed(2) : 'yok'} Hz (hata ${isFinite(err) ? err.toFixed(2) : '∞'}c)`,
    err <= maxCents,
    `beklenen ≤ ${maxCents}c`
  )
  return r
}

console.log('\n[parabolik interpolasyon]')
{
  // Simetrik üç nokta → tepe tam ortada
  ok('simetrik minimum → kayma yok', Math.abs(parabolic([1, 0, 1], 1) - 1) < 1e-9)
  // Sağa eğimli → pozitif kayma
  const r = parabolic([1, 0.2, 0.6], 1)
  ok('sağa eğimli → pozitif kayma', r > 1 && r < 1.5, `gelen ${r}`)
  ok('uç noktada güvenli', parabolic([1, 0], 0) === 0)
}

console.log('\n[saf sinüs — 4096 örnek ≈ 93 ms]')
// Müzikal aralıkta (insan sesi): A2..A5
for (const midi of [45, 48, 52, 55, 57, 60, 64, 67, 69, 72, 76, 79, 81]) {
  const f = midiToFreq(midi)
  testFreq('sinüs', f, sine, 3, 4096)
}

console.log('\n[harmonik zengin sinyal — gerçek sese daha yakın]')
for (const midi of [45, 50, 55, 60, 64, 69, 74]) {
  const f = midiToFreq(midi)
  testFreq('harmonik', f, harmonic, 5, 4096)
}

console.log('\n[gürültü altında dayanıklılık]')
for (const midi of [48, 55, 60, 67]) {
  const f = midiToFreq(midi)
  testFreq('sinüs+gürültü', f, (fr, n) => mix(sine(fr, n), noise(n, 0.03)), 8, 4096)
}

console.log('\n[oktav hatası direnci]')
{
  // 2. harmonik baskın olsa bile temel perdeyi bulmalı
  const f = midiToFreq(45) // A2 = 110 Hz
  const n = 4096
  const b = new Float32Array(n)
  // temel zayıf, 2. ve 3. harmonik güçlü (klasik oktav hatası tuzağı)
  const parts = [
    [1, 0.12],
    [2, 0.5],
    [3, 0.45],
    [4, 0.3]
  ]
  for (const [h, a] of parts) {
    for (let i = 0; i < n; i++) b[i] += a * Math.sin(2 * Math.PI * f * h * i / SR)
  }
  const r = detectPitch(b, SR)
  const err = r.freq ? errCents(r.freq, f) : Infinity
  ok(
    `zayıf temel 110 Hz → ${r.freq.toFixed(2)} Hz`,
    err <= 10,
    `oktav hatası olabilir (hata ${err.toFixed(2)}c)`
  )
}

console.log('\n[zayıf sinyal — iPhone mikrofon senaryosu]')
{
  // iPhone uzaktayken tipik tepe genlik 0.005-0.03 arası
  const cases = [
    { amp: 0.006, label: 'çok zayıf (0.006)' },
    { amp: 0.012, label: 'zayıf (0.012)' },
    { amp: 0.03, label: 'orta (0.03)' }
  ]
  for (const c of cases) {
    const f = midiToFreq(57)
    const buf = sine(f, 4096, SR, c.amp)
    const r = detectPitch(buf, SR, { rmsGate: 0.002 })
    const err = r.freq ? errCents(r.freq, f) : Infinity
    ok(`${c.label} algılanıyor`, err <= 5, `hata ${isFinite(err) ? err.toFixed(1) : 'yok'}`)
  }

  const f = midiToFreq(64)
  const quiet = sine(f, 4096, SR, 0.006)
  const gained = new Float32Array(quiet.length)
  for (let i = 0; i < quiet.length; i++) gained[i] = quiet[i] * 20
  const r = detectPitch(gained, SR, { rmsGate: 0.002 })
  ok('kazanç sonrası doğru perde', r.freq && errCents(r.freq, f) <= 5,
    `${r.freq ? r.freq.toFixed(1) : 'yok'}`)
  ok('kazanç perdeyi bozmuyor (ölçekten bağımsız)',
    Math.abs(errCents(r.freq, f)) < 1, `${errCents(r.freq, f).toFixed(2)}c`)
}

console.log('\n[sessizlik]')
{
  const r = detectPitch(new Float32Array(4096), SR)
  ok('tam sessizlik → perde yok', r.freq === 0 && r.clarity === 0)
  const r2 = detectPitch(noise(4096, 0.001), SR)
  ok('çok düşük gürültü → perde yok', r2.freq === 0, `gelen ${r2.freq}`)
}

console.log('\n[kısa tampon — düşük frekans sınırı]')
{
  // 1024 örnek ≈ 23 ms; 110 Hz'de sadece 2.5 periyot. En azından çökmemeli.
  const r = detectPitch(sine(midiToFreq(45), 1024), SR)
  ok('kısa tamponda çökme yok', typeof r.freq === 'number', `freq=${r.freq}`)
}

console.log('\n[PitchTracker — oktav sıçraması ayıklama]')
{
  const t = new PitchTracker({ window: 5 })
  const f = midiToFreq(60) // C4
  let last
  // 4 kare doğru, sonra 1 kare oktav yukarı (hata)
  for (let i = 0; i < 4; i++) last = t.push({ freq: f, clarity: 0.95 })
  const beforeJump = last.nearest
  last = t.push({ freq: f * 2, clarity: 0.95 })
  ok(
    `oktav sıçraması yutuldu (${beforeJump} → ${last.nearest})`,
    Math.abs(last.nearest - beforeJump) < 2,
    `sıçradı`
  )
  ok('medyan C4 civarında', Math.abs(last.midi - 60) < 1, `midi ${last.midi}`)
}

console.log('\n[PitchTracker — kararlılık]')
{
  const t = new PitchTracker({ window: 5 })
  const f = midiToFreq(69)
  let last
  for (let i = 0; i < 5; i++) last = t.push({ freq: f + (Math.random() - 0.5) * 2, clarity: 0.95 })
  ok('5 kareden sonra kararlı', last.stable === true)
  ok('cent sapması küçük', Math.abs(last.cents) < 5, `${last.cents.toFixed(2)}c`)
}

console.log('\n[eski yöntemle karşılaştırma]')
{
  // Eski yöntem: tam sayı gecikme → sr/tau
  function oldDetect(buf, sr) {
    const n = buf.length
    let rms = 0
    for (let i = 0; i < n; i++) rms += buf[i] * buf[i]
    rms = Math.sqrt(rms / n)
    if (rms < 0.014) return 0
    const minLag = Math.floor(sr / 1100)
    const maxLag = Math.min(Math.floor(sr / 75), Math.floor(n / 2))
    let bestLag = -1, bestCorr = 0
    for (let lag = minLag; lag <= maxLag; lag++) {
      let corr = 0, e1 = 0, e2 = 0
      for (let j = 0; j < n - lag; j += 2) {
        const v1 = buf[j], v2 = buf[j + lag]
        corr += v1 * v2; e1 += v1 * v1; e2 += v2 * v2
      }
      const norm = corr / (Math.sqrt(e1 * e2) + 1e-9)
      if (norm > bestCorr) { bestCorr = norm; bestLag = lag }
    }
    return bestLag > 0 ? sr / bestLag : 0
  }

  const tests = [45, 52, 57, 60, 64, 69, 72].map((m) => midiToFreq(m))
  let oldWorst = 0
  let newWorst = 0
  for (const f of tests) {
    const buf = sine(f, 4096)
    const o = oldDetect(buf, SR)
    const nw = detectPitch(buf, SR).freq
    oldWorst = Math.max(oldWorst, o ? errCents(o, f) : 999)
    newWorst = Math.max(newWorst, nw ? errCents(nw, f) : 999)
  }
  console.log(`    eski yöntem en kötü hata: ${oldWorst.toFixed(1)} cent`)
  console.log(`    yeni yöntem en kötü hata: ${newWorst.toFixed(2)} cent`)
  ok('yeni yöntem en az 10 kat daha doğru', newWorst * 10 < oldWorst,
    `eski ${oldWorst.toFixed(1)}c, yeni ${newWorst.toFixed(2)}c`)
  ok('yeni yöntem 1 cent altında', newWorst < 1, `${newWorst.toFixed(2)}c`)
}

console.log(`\nEn kötü hata (tüm testler): ${worstCents.toFixed(2)} cent`)
console.log(`SONUÇ: ${pass} geçti, ${fail} başarısız`)
if (fail > 0) process.exitCode = 1
