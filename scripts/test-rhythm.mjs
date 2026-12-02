/**
 * Ritim motoru testleri.
 * Uygun vuruş = tam puan; kayan vuruş = ceza; fazla vuruş = ceza.
 *
 * Kullanım: node scripts/test-rhythm.mjs
 */
import {
  METERS, generateRhythm, generateMeasure, onsets, slotMs,
  scorePerformance, feedback, toDisplay, totalDuration
} from '../everl/audio/rhythm.js'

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

console.log('\n[ölçü tanımları]')
eq('4/4 dilim sayısı 8', METERS['4/4'].slots, 8)
eq('9/8 dilim sayısı 9', METERS['9/8'].slots, 9)
eq('9/8 gruplama 2+2+2+3', METERS['9/8'].groups, [2, 2, 2, 3])
eq('7/8 gruplama 2+2+3', METERS['7/8'].groups, [2, 2, 3])
ok('gruplama toplamı dilim sayısına eşit',
  Object.values(METERS).every(m => m.groups.reduce((a, b) => a + b, 0) === m.slots),
  Object.entries(METERS).filter(([, m]) => m.groups.reduce((a, b) => a + b, 0) !== m.slots).map(([k]) => k).join())

console.log('\n[üretim]')
{
  for (const meter of Object.keys(METERS)) {
    let allValid = true
    for (let i = 0; i < 40; i++) {
      const meas = generateMeasure(meter, 2)
      if (meas.length !== METERS[meter].slots) allValid = false
      if (meas.reduce((a, b) => a + b, 0) < 3) allValid = false
      if (meas.some(v => v !== 0 && v !== 1)) allValid = false
    }
    ok(`${meter}: 40 üretim geçerli (uzunluk, ≥3 vuruş, 0/1)`, allValid)
  }

  const p2 = generateRhythm({ measures: 2, aksak: false, level: 2 })
  eq('2 ölçü isteği → 2 ölçü', p2.measures.length, 2)
  ok('düz aile aksak değil', p2.aksak === false, p2.meter)

  const p8 = generateRhythm({ measures: 8, aksak: true, level: 3 })
  eq('8 ölçü isteği → 8 ölçü', p8.measures.length, 8)
  ok('aksak aile', p8.aksak === true, p8.meter)
  ok('ilk ölçünün ilk vuruşu her zaman var', p8.measures[0][0] === 1)

  // grup başları her ölçüde var mı
  const pm = generateRhythm({ measures: 6, meter: '9/8' })
  let groupStartsOk = true
  for (const meas of pm.measures) {
    let pos = 0
    for (const g of METERS['9/8'].groups) {
      if (meas[pos] !== 1) groupStartsOk = false
      pos += g
    }
  }
  ok('9/8: her ölçüde grup başları çalınıyor', groupStartsOk)
}

console.log('\n[zaman hesabı]')
{
  // 60 BPM: çeyrek = 1000 ms, sekizlik = 500 ms
  eq('slotMs(60) = 500', slotMs(60), 500)
  eq('slotMs(120) = 250', slotMs(120), 250)

  const pattern = {
    meter: '4/4', slots: 8, groups: [2, 2, 2, 2],
    measures: [[1, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0]],
    aksak: false, totalOnsets: 4
  }
  const t = onsets(pattern, 60)
  eq('4/4 iki ölçü vuruş zamanları',
    t.map(x => x.t), [0, 2000, 4000, 6000])
  eq('toplam süre 8 sn @60bpm', totalDuration(pattern, 60), 8000)
}

console.log('\n[puanlama — ideal]')
{
  const pattern = {
    meter: '4/4', slots: 8, groups: [2, 2, 2, 2],
    measures: [[1, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0]],
    aksak: false, totalOnsets: 4
  }
  const expect = onsets(pattern, 60).map(o => o.t)
  const perfect = scorePerformance(pattern, expect, { bpm: 60 })
  eq('tam vuruş oranı 1', perfect.ratio, 1)
  eq('tam vuruş hits', perfect.hits, 4)
  eq('tam vuruş extras 0', perfect.extras, 0)
  ok('ölçü başına 1', perfect.perMeasure.every(r => r === 1))
  console.log('    → ' + feedback(perfect))
}

console.log('\n[puanlama — kayma toleransı]')
{
  const pattern = {
    meter: '4/4', slots: 8, groups: [2, 2, 2, 2],
    measures: [[1, 0, 0, 0, 1, 0, 0, 0]],
    aksak: false, totalOnsets: 2
  }
  const expect = onsets(pattern, 60).map(o => o.t)
  // tamamı 80 ms geç → global offset düzeltmeli, yine 1.0
  const late = scorePerformance(pattern, expect.map(t => t + 80), { bpm: 60, alignOffset: true })
  eq('80 ms sistematik geç → offset düzeltir, oran 1', late.ratio, 1)
  ok('offset ~80 ms', Math.abs(Math.abs(late.offsetMs) - 80) <= 12, `${late.offsetMs}`)

  // rastgele ±300 ms → kabul penceresi dışı
  const wild = scorePerformance(pattern, expect.map(t => t + 300), { bpm: 60 })
  ok('300 ms sapma cezalandırılır', wild.ratio < 0.5, `${wild.ratio}`)
}

console.log('\n[puanlama — eksik ve fazla vuruş]')
{
  const pattern = {
    meter: '4/4', slots: 8, groups: [2, 2, 2, 2],
    measures: [[1, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0]],
    aksak: false, totalOnsets: 4
  }
  const expect = onsets(pattern, 60).map(o => o.t)

  const missing = scorePerformance(pattern, [expect[0], expect[1], expect[2]], { bpm: 60 })
  eq('bir vuruş eksik → 3 isabet', missing.hits, 3)
  ok('oran 0.75', Math.abs(missing.ratio - 0.75) < 1e-9, `${missing.ratio}`)

  // doğru vuruşlar + 2 fazla
  const extra = scorePerformance(pattern, expect.concat([expect[0] + 250, expect[1] + 250]), { bpm: 60 })
  eq('fazla vuruş sayısı 2', extra.extras, 2)
  ok('fazla vuruş cezası uygulandı', extra.ratio < 1, `${extra.ratio}`)
  console.log('    → ' + feedback(extra))
}

console.log('\n[puanlama — ölçü başına (YTÜ resmî kuralı)]')
{
  // 2 ölçü: ilk ölçü mükemmel, ikinci ölçü hiç vurulmamış
  const pattern = {
    meter: '4/4', slots: 8, groups: [2, 2, 2, 2],
    measures: [[1, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0]],
    aksak: false, totalOnsets: 4
  }
  const expect = onsets(pattern, 60)
  const taps = expect.filter(o => o.measure === 0).map(o => o.t)
  const s = scorePerformance(pattern, taps, { bpm: 60, alignOffset: false })
  eq('1. ölçü tam', s.perMeasure[0], 1)
  eq('2. ölçü sıfır', s.perMeasure[1], 0)
  ok('genel oran 0.5', Math.abs(s.ratio - 0.5) < 1e-9, `${s.ratio}`)
}

console.log('\n[puanlama — ritim bozulması (kayarak vurma)]')
{
  // 4 ölçü, vuruşlar 0/1000/2000/3000... ama kullanıcı giderek yavaşlıyor
  const pattern = {
    meter: '4/4', slots: 8, groups: [2, 2, 2, 2],
    measures: [
      [1, 0, 0, 0, 0, 0, 0, 0],
      [1, 0, 0, 0, 0, 0, 0, 0],
      [1, 0, 0, 0, 0, 0, 0, 0],
      [1, 0, 0, 0, 0, 0, 0, 0]
    ],
    aksak: false, totalOnsets: 4
  }
  const expect = onsets(pattern, 60).map(o => o.t) // 0, 4000, 8000, 12000
  const drifts = expect.map((t, i) => t + i * 400) // giderek 400 ms geride
  const s = scorePerformance(pattern, drifts, { bpm: 60, alignOffset: false })
  ok('kayma tespit edilir (oran < 1)', s.ratio < 1, `${s.ratio}`)
  ok('isabetler azalır', s.hits < 4, `${s.hits}/4`)
}

console.log('\n[gösterim]')
{
  const pattern = {
    meter: '9/8', slots: 9, groups: [2, 2, 2, 3],
    measures: [[1, 0, 1, 0, 1, 0, 1, 1, 0]],
    aksak: true, totalOnsets: 4
  }
  const d = toDisplay(pattern)
  eq('tek ölçü', d.length, 1)
  eq('dört vuruş grubu', d[0].beats.length, 4)
  eq('grup uzunlukları 2,2,2,3', d[0].beats.map(b => b.length), [2, 2, 2, 3])
  eq('ilk grup [true,false]', d[0].beats[0], [true, false])
  eq('son grup [true,true,false]', d[0].beats[3], [true, true, false])
}

console.log('\n[gerçekçi senaryo — 4 ölçü 9/8, 72 BPM]')
{
  const pattern = generateRhythm({ measures: 4, aksak: true, meter: '9/8', level: 2 })
  const bpm = 72
  const expect = onsets(pattern, bpm)

  // ±40 ms rastgele sapma ile insan benzeri performans
  const human = expect.map(o => o.t + (Math.random() * 80 - 40))
  const s = scorePerformance(pattern, human, { bpm, toleranceMs: 130 })

  ok('insan benzeri performans yüksek puan', s.ratio > 0.85, `${s.ratio.toFixed(2)}`)
  ok('ölçü sayısı 4', s.perMeasure.length, 4)
  console.log(`    ${pattern.meterLabel} · ${expect.length} vuruş · oran ${(s.ratio * 100).toFixed(0)}% · sapma ${s.absDevMs} ms`)
}

console.log(`\nSONUÇ: ${pass} geçti, ${fail} başarısız`)
if (fail > 0) process.exitCode = 1
