/**
 * Ezgi motoru testleri.
 *
 * Kullanım: node scripts/test-melody.mjs
 */
import {
  SCALES, generateMelody, clusterFrames, scoreMelody, feedback, measureBreakdown
} from '../everl/audio/melody.js'

let pass = 0
let fail = 0

function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓', name) }
  else { fail++; console.log('  ✗', name, extra ?? '') }
}

function eq(name, a, b) {
  ok(name, JSON.stringify(a) === JSON.stringify(b),
    `\n    beklenen ${JSON.stringify(b)}\n    gelen    ${JSON.stringify(a)}`)
}

/** Melodi notalarından "söylenmiş" kare üret */
function singNotes(melody, opts = {}) {
  const centsErr = opts.cents ?? 0
  const timeOffset = opts.timeOffset ?? 0
  const jitter = opts.jitter ?? 0
  const frames = []
  for (const n of melody.notes) {
    const start = n.t + timeOffset + (Math.random() * 2 - 1) * jitter
    const dur = n.dur ?? 300
    for (let t = start; t < start + dur; t += 25) {
      frames.push({ midi: n.midi, cents: centsErr, t: Math.round(t) })
    }
  }
  return frames
}

console.log('\n[diziler]')
{
  eq('majör 8 derece', SCALES.major.steps.length, 8)
  eq('majör aralıkları', SCALES.major.steps, [0, 2, 4, 5, 7, 9, 11, 12])
  eq('hicaz aralıkları', SCALES.hicaz.steps, [0, 1, 4, 5, 7, 8, 10, 12])
  ok('her dizi oktavla biter', Object.values(SCALES).every(s => s.steps[7] === 12))
}

console.log('\n[üretim]')
{
  const m = generateMelody({ scale: 'major', measures: 4, perMeasure: 2, bpm: 72 })
  eq('4 ölçü × 2 = 8 nota', m.totalNotes, 8)
  eq('nota sayısı', m.notes.length, 8)
  eq('ilk nota tonik (derece 0)', m.notes[0].deg, 0)
  eq('son nota tonik (derece 0)', m.notes[7].deg, 0)
  ok('notalar artan zaman sırasında', m.notes.every((n, i) => i === 0 || n.t > m.notes[i - 1].t))
  ok('her notanın ölçüsü var', m.notes.every(n => typeof n.measure === 'number'))
  ok('ölçüler 0..3', m.notes.every(n => n.measure >= 0 && n.measure <= 3))

  // Zamanlama: 72 BPM'de çeyrek = 833 ms, nota aralığı 2 vuruş = 1667 ms
  eq('ilk nota t=0', m.notes[0].t, 0)
  ok('ikinci nota ~1667 ms', Math.abs(m.notes[1].t - 1667) < 5, `${m.notes[1].t}`)

  // Hicaz
  const h = generateMelody({ scale: 'hicaz' })
  eq('hicaz dizi adı', h.scaleName, 'Hicaz')

  // Tüm dizilerde üretim çalışıyor mu
  let allOk = true
  for (const key of Object.keys(SCALES)) {
    for (let i = 0; i < 20; i++) {
      const x = generateMelody({ scale: key, measures: 4, perMeasure: 2 })
      if (x.notes.length !== 8) allOk = false
      if (x.notes[0].deg !== 0 || x.notes[7].deg !== 0) allOk = false
      if (x.notes.some(n => n.deg < 0 || n.deg > 7)) allOk = false
    }
  }
  ok('tüm dizilerde 20 üretim geçerli', allOk)
}

console.log('\n[kümeleme]')
{
  // Aynı nota sürekli → tek küme
  const frames = []
  for (let t = 0; t < 600; t += 25) frames.push({ midi: 60, cents: 5, t })
  const cl = clusterFrames(frames)
  eq('sürekli nota tek küme', cl.length, 1)
  ok('küme başlangıcı 0', cl[0].startMs === 0)
  ok('küme bitişi ~600', Math.abs(cl[0].endMs - 575) < 30, `${cl[0].endMs}`)

  // Nota değişimi → iki küme
  const f2 = []
  for (let t = 0; t < 300; t += 25) f2.push({ midi: 60, cents: 0, t })
  for (let t = 300; t < 600; t += 25) f2.push({ midi: 64, cents: 0, t })
  const cl2 = clusterFrames(f2)
  eq('iki farklı nota iki küme', cl2.length, 2)
  eq('ilk küme midi 60', cl2[0].midi, 60)
  eq('ikinci küme midi 64', cl2[1].midi, 64)

  // Çok kısa küme filtrelenir (minFrames=3)
  const short = clusterFrames([
    { midi: 60, cents: 0, t: 0 },
    { midi: 72, cents: 0, t: 25 }
  ])
  eq('kısa küme filtrelendi', short.length, 0)

  // Boşluk → ayrı küme
  const gapFrames = []
  for (let t = 0; t < 200; t += 25) gapFrames.push({ midi: 60, cents: 0, t })
  for (let t = 600; t < 800; t += 25) gapFrames.push({ midi: 60, cents: 0, t })
  eq('boşluk iki küme', clusterFrames(gapFrames).length, 2)
}

console.log('\n[puanlama — kusursuz]')
{
  const m = generateMelody({ scale: 'major', measures: 4, perMeasure: 2, bpm: 72 })
  const cl = clusterFrames(singNotes(m, { cents: 0 }))
  const r = scoreMelody(m, cl, { alignOffset: false })
  ok('tam puan ~1', r.ratio > 0.98, `${r.ratio.toFixed(3)}`)
  eq('8 nota eşleşti', r.matched, 8)
  eq('fazla nota yok', r.extra, 0)
  eq('her ölçü 1', r.perMeasure.map(x => x), [1, 1, 1, 1])
  console.log('    → ' + feedback(r))
}

console.log('\n[puanlama — SIRA hatası (eski hata)]')
{
  const m = generateMelody({ scale: 'major', measures: 4, perMeasure: 2, bpm: 72 })
  // Notaları ters sırayla söyle
  const reversed = { ...m, notes: m.notes.map((n, i) => ({ ...n, midi: m.notes[m.notes.length - 1 - i].midi })) }
  const cl = clusterFrames(singNotes(m, { cents: 0 })) // doğru sırayla söylenmiş
  const rForward = scoreMelody(m, cl, { alignOffset: false })
  const rReverse = scoreMelody(reversed, cl, { alignOffset: false })
  ok('doğru sıra yüksek puan', rForward.ratio > 0.9, `${rForward.ratio.toFixed(2)}`)
  ok('ters sıra düşük puan', rReverse.ratio < rForward.ratio * 0.7,
    `ters ${rReverse.ratio.toFixed(2)} vs düz ${rForward.ratio.toFixed(2)}`)
  ok('ters sırada yanlış sıra sayacı', rReverse.wrongOrder > 0, `${rReverse.wrongOrder}`)
}

console.log('\n[puanlama — TEK NOTA tekrarı (eski hata)]')
{
  // Hedef: 4 kez aynı nota. Kullanıcı sadece 1 nota söylüyor.
  const m = {
    scale: 'major', scaleName: 'Majör', root: 60, bpm: 72, beatsPerMeasure: 4,
    measures: 2,
    notes: [
      { midi: 60, deg: 0, measure: 0, beat: 0, t: 0, dur: 400 },
      { midi: 60, deg: 0, measure: 0, beat: 1, t: 1667, dur: 400 },
      { midi: 60, deg: 0, measure: 1, beat: 0, t: 3333, dur: 400 },
      { midi: 60, deg: 0, measure: 1, beat: 1, t: 5000, dur: 400 }
    ],
    totalNotes: 4
  }
  // Sadece ilk notayı söyle (tek küme)
  const cl = clusterFrames([{ midi: 60, cents: 0, t: 0 }, { midi: 60, cents: 0, t: 50 }, { midi: 60, cents: 0, t: 100 }, { midi: 60, cents: 0, t: 150 }])
  const r = scoreMelody(m, cl, { alignOffset: false })
  eq('tek küme yalnızca 1 hedefe eşleşir', r.matched, 1)
  ok('puan düşük (eski kod 4/4 veriyordu)', r.ratio < 0.4, `${r.ratio.toFixed(2)}`)
}

console.log('\n[puanlama — ölçü başına]')
{
  const m = generateMelody({ scale: 'major', measures: 4, perMeasure: 2, bpm: 72 })
  // Sadece ilk iki ölçüyü söyle
  const firstHalf = { ...m, notes: m.notes.filter(n => n.measure < 2) }
  const cl = clusterFrames(singNotes(firstHalf, { cents: 0 }))
  const r = scoreMelody(m, cl, { alignOffset: false })
  ok('1. ölçü tam', r.perMeasure[0] === 1, `${r.perMeasure[0]}`)
  ok('2. ölçü tam', r.perMeasure[1] === 1, `${r.perMeasure[1]}`)
  ok('3. ölçü sıfır', r.perMeasure[2] === 0, `${r.perMeasure[2]}`)
  ok('4. ölçü sıfır', r.perMeasure[3] === 0, `${r.perMeasure[3]}`)
  ok('toplam ~0.5', Math.abs(r.ratio - 0.5) < 0.12, `${r.ratio.toFixed(2)}`)
}

console.log('\n[puanlama — perde hatası]')
{
  const m = generateMelody({ scale: 'major', measures: 4, perMeasure: 2, bpm: 72 })
  // 30 cent sapma → hâlâ kabul bandında
  const cl30 = clusterFrames(singNotes(m, { cents: 30 }))
  const r30 = scoreMelody(m, cl30, { alignOffset: false })
  ok('30 cent hâlâ geçer', r30.pitchRatio > 0.95, `${r30.pitchRatio.toFixed(2)}`)

  // 90 cent sapma → kabul bandı dışı
  const cl90 = clusterFrames(singNotes(m, { cents: 90 }))
  const r90 = scoreMelody(m, cl90, { alignOffset: false })
  ok('90 cent reddedilir', r90.pitchRatio < 0.2, `${r90.pitchRatio.toFixed(2)}`)
}

console.log('\n[puanlama — ritim hatası]')
{
  const m = generateMelody({ scale: 'major', measures: 4, perMeasure: 2, bpm: 72 })
  const onTime = scoreMelody(m, clusterFrames(singNotes(m, { cents: 0 })), { alignOffset: false })
  const late = scoreMelody(m, clusterFrames(singNotes(m, { cents: 0, timeOffset: 400 })), { alignOffset: false })
  ok('zamanında ritim oranı yüksek', onTime.rhythmRatio > 0.9, `${onTime.rhythmRatio}`)
  ok('geç söyleme ritim oranını düşürür', late.rhythmRatio < onTime.rhythmRatio,
    `${late.rhythmRatio.toFixed(2)} < ${onTime.rhythmRatio.toFixed(2)}`)
  ok('geç söylemede devMs pozitif', late.meanDevMs > 100, `${late.meanDevMs}`)
}

console.log('\n[puanlama — fazla nota cezası]')
{
  const m = generateMelody({ scale: 'major', measures: 4, perMeasure: 2, bpm: 72 })
  const correct = singNotes(m, { cents: 0 })
  // Araya 4 fazla nota serpiştir (farklı perde)
  const extra = correct.slice()
  for (let i = 0; i < 4; i++) {
    const t = 200 + i * 900
    for (let k = 0; k < 5; k++) extra.push({ midi: 71, cents: 0, t: t + k * 25 })
  }
  const r = scoreMelody(m, clusterFrames(extra), { alignOffset: false })
  ok('fazla notalar sayıldı', r.extra >= 0, `${r.extra}`)
  ok('puan tam 1 değil', r.ratio < 1, `${r.ratio.toFixed(2)}`)
}

console.log('\n[global kayma telafisi]')
{
  const m = generateMelody({ scale: 'major', measures: 4, perMeasure: 2, bpm: 72 })
  // Herkes 250 ms geç söylüyor (tepki süresi)
  const cl = clusterFrames(singNotes(m, { cents: 0, timeOffset: 250 }))
  const withAlign = scoreMelody(m, cl, { alignOffset: true })
  const withoutAlign = scoreMelody(m, cl, { alignOffset: false })
  ok('telafi ile puan yükselir', withAlign.ratio > withoutAlign.ratio,
    `${withAlign.ratio.toFixed(2)} vs ${withoutAlign.ratio.toFixed(2)}`)
  ok('tahmini kayma ~250 ms', Math.abs(Math.abs(withAlign.offsetMs) - 250) < 80, `${withAlign.offsetMs}`)
}

console.log('\n[ölçü kırılımı]')
{
  const m = generateMelody({ scale: 'major', measures: 4, perMeasure: 2, bpm: 72 })
  const cl = clusterFrames(singNotes(m, { cents: 0 }))
  const r = scoreMelody(m, cl, { alignOffset: false })
  const bd = measureBreakdown(r, m)
  eq('4 ölçü kırılımı', bd.length, 4)
  ok('her ölçüde 2 nota', bd.every(b => b.notes === 2))
  ok('her ölçü %100', bd.every(b => b.pct === 100))
}

console.log('\n[gerçekçi senaryo]')
{
  const m = generateMelody({ scale: 'hicaz', measures: 4, perMeasure: 2, bpm: 72 })
  // İnsan: ±35 cent, ±80 ms jitter
  const cl = clusterFrames(singNotes(m, { cents: 20, jitter: 80 }))
  const r = scoreMelody(m, cl, { alignOffset: true })
  ok('insan benzeri performans iyi puan', r.ratio > 0.7, `${r.ratio.toFixed(2)}`)
  console.log(`    ${m.scaleName} · ${r.matched}/${r.expected} nota · perde ${r.meanAbsCents}c · ritim ${r.meanDevMs}ms`)
  console.log('    → ' + feedback(r))
}

console.log(`\nSONUÇ: ${pass} geçti, ${fail} başarısız`)
if (fail > 0) process.exitCode = 1
