/**
 * Mesleki işitme motoru testleri (saf kısım: spec üretimi + puanlama).
 * Ses üretimi Web Audio gerektirdiği için burada test edilmez;
 * spec -> yanıt eşleşmesi ve puanlama doğrulanır.
 *
 * Kullanım: node scripts/test-timbre.mjs
 */

import {
  QUESTION_TYPES, SKILLS, LEVELS, BLUEPRINT,
  makeSpec, buildTest, scoreTest, weakSkills, feedback
} from '../everl/audio/timbre.js'

let pass = 0
let fail = 0

function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓', name) }
  else { fail++; console.log('  ✗', name, extra ?? '') }
}

console.log('\n[soru tipleri]')
{
  const types = Object.keys(QUESTION_TYPES)
  ok(`9 soru tipi tanımlı (${types.length})`, types.length === 9, types.join(', '))

  // Her tipin geçerli yapısı var mı
  let structural = true
  for (const [id, def] of Object.entries(QUESTION_TYPES)) {
    if (!def.id || !def.skill || !def.ask || !Array.isArray(def.options)) structural = false
    if (def.options.length < 2) structural = false
    if (typeof def.correctIndex !== 'function') structural = false
    if (typeof def.explanation !== 'function') structural = false
    if (!SKILLS[def.skill]) structural = false
  }
  ok('tüm tipler yapısal olarak geçerli', structural)

  // correctIndex her zaman seçenek aralığında mı
  let inRange = true
  for (const id of types) {
    for (let lvl = 1; lvl <= 3; lvl++) {
      for (let k = 0; k < 20; k++) {
        const spec = makeSpec(id, lvl)
        const idx = QUESTION_TYPES[id].correctIndex(spec)
        if (idx < 0 || idx >= QUESTION_TYPES[id].options.length) inRange = false
      }
    }
  }
  ok('correctIndex daima seçenek aralığında', inRange)
}

console.log('\n[spec üretimi — doğru cevap seste mi?]')
{
  // Brightness: B daha parlak ise cutoffB > cutoffA olmalı
  let brightOk = true
  for (let i = 0; i < 50; i++) {
    const s = makeSpec('brightness', 2)
    if (s.bBrighter && !(s.cutoffB > s.cutoffA)) brightOk = false
    if (!s.bBrighter && !(s.cutoffA > s.cutoffB)) brightOk = false
  }
  ok('parlaklık: cutoff karşılaştırması tutarlı', brightOk)

  // LowEnd: baslı olanın boost değeri daha yüksek olmalı
  let lowOk = true
  for (let i = 0; i < 50; i++) {
    const s = makeSpec('lowEnd', 2)
    if (s.bBassier && !(s.boostB > s.boostA)) lowOk = false
    if (!s.bBassier && !(s.boostA > s.boostB)) lowOk = false
  }
  ok('bas: boost karşılaştırması tutarlı', lowOk)

  // Reverb: yankılı olanın wet değeri yüksek
  let revOk = true
  for (let i = 0; i < 50; i++) {
    const s = makeSpec('reverb', 2)
    if (s.bWetter && !(s.wetB > s.wetA)) revOk = false
    if (!s.bWetter && !(s.wetA > s.wetB)) revOk = false
  }
  ok('yankı: wet karşılaştırması tutarlı', revOk)

  // Dynamics: geniş olanın kompresyon oranı düşük olmalı
  let dynOk = true
  for (let i = 0; i < 50; i++) {
    const s = makeSpec('dynamics', 2)
    if (s.bWider && !(s.compB < s.compA)) dynOk = false
    if (!s.bWider && !(s.compA < s.compB)) dynOk = false
  }
  ok('dinamik: düşük oran = geniş aralık', dynOk)

  // Distortion: bozuk olanın drive değeri yüksek
  let distOk = true
  for (let i = 0; i < 50; i++) {
    const s = makeSpec('distortion', 2)
    if (s.bDirty && !(s.driveB > s.driveA)) distOk = false
    if (!s.bDirty && !(s.driveA > s.driveB)) distOk = false
  }
  ok('distorsiyon: drive karşılaştırması tutarlı', distOk)

  // Stereo
  let stOk = true
  for (let i = 0; i < 50; i++) {
    const s = makeSpec('stereo', 2)
    if (s.bWiderStereo && !(s.widthB > s.widthA)) stOk = false
    if (!s.bWiderStereo && !(s.widthA > s.widthB)) stOk = false
  }
  ok('stereo: genişlik karşılaştırması tutarlı', stOk)

  // Masking
  let maskOk = true
  for (let i = 0; i < 50; i++) {
    const s = makeSpec('masking', 2)
    if (s.bClearer && !(s.maskB < s.maskA)) maskOk = false
    if (!s.bClearer && !(s.maskA < s.maskB)) maskOk = false
  }
  ok('maskeleme: az maskeleyen = daha net', maskOk)

  // Separation: ses sayısı 2..4
  let sepOk = true
  for (let i = 0; i < 50; i++) {
    const s = makeSpec('separation', 2)
    if (s.voiceCount < 2 || s.voiceCount > 4) sepOk = false
  }
  ok('ayrıştırma: ses sayısı 2-4 arası', sepOk)
}

console.log('\n[zorluk etkisi]')
{
  // Kolayda fark büyük, zorda küçük olmalı
  const easy = makeSpec('brightness', 1)
  const hard = makeSpec('brightness', 3)
  const easyDelta = Math.abs(Math.log2(easy.cutoffB / easy.cutoffA))
  const hardDelta = Math.abs(Math.log2(hard.cutoffB / hard.cutoffA))
  ok('kolay seviyede fark zordan büyük', easyDelta > hardDelta,
    `kolay ${easyDelta.toFixed(2)} vs zor ${hardDelta.toFixed(2)}`)

  ok('3 zorluk seviyesi var', Object.keys(LEVELS).length === 3)
}

console.log('\n[test üretimi]')
{
  const t = buildTest({ blueprint: 'exam', level: 2 })
  ok('sınav planı 14 soru üretir', t.length === 14, `${t.length}`)

  const g = buildTest({ blueprint: 'general', level: 2 })
  ok('genel plan 18 soru üretir', g.length === 18, `${g.length}`)

  const uniqueIds = new Set(t.map(q => q.id))
  ok('soru kimlikleri benzersiz', uniqueIds.size === t.length)

  let valid = true
  for (const q of t) {
    if (!q.ask || !q.options || q.correct === undefined) valid = false
    if (q.correct < 0 || q.correct >= q.options.length) valid = false
    if (!q.explain || q.explain.length < 10) valid = false
    if (!SKILLS[q.skill]) valid = false
  }
  ok('tüm sorular geçerli yapıda', valid)

  // sınav planında tını ayrıştırma var mı
  const sepCount = t.filter(q => q.skill === 'separation').length
  ok('sınav planında ayrıştırma soruları var', sepCount >= 4, `${sepCount}`)
}

console.log('\n[puanlama]')
{
  const t = buildTest({ blueprint: 'exam', level: 1 })

  // Hepsi doğru
  const allRight = {}
  t.forEach((q, i) => { allRight[i] = q.correct })
  const perfect = scoreTest(t, allRight)
  ok('tümü doğru → 100 puan', perfect.score === 100, `${perfect.score}`)
  ok('oran 1', perfect.ratio === 1)
  ok('beceri kırılımı tüm alanları içerir', Object.keys(perfect.bySkill).length >= 4,
    Object.keys(perfect.bySkill).join(','))

  // Hepsi yanlış
  const allWrong = {}
  t.forEach((q, i) => { allWrong[i] = (q.correct + 1) % q.options.length })
  const zero = scoreTest(t, allWrong)
  ok('tümü yanlış → 0 puan', zero.score === 0, `${zero.score}`)

  // Boş bırakma
  const blank = scoreTest(t, {})
  ok('boş → 0 puan', blank.score === 0)

  // Yarısı doğru
  const half = {}
  t.forEach((q, i) => { if (i % 2 === 0) half[i] = q.correct })
  const sHalf = scoreTest(t, half)
  const expected = Math.round((Math.ceil(t.length / 2) / t.length) * 100)
  ok('yarısı doğru → ~50 puan', Math.abs(sHalf.score - expected) <= 8, `${sHalf.score} vs ${expected}`)
}

console.log('\n[zayıf beceri tespiti]')
{
  const t = buildTest({ blueprint: 'general', level: 1 })
  const wrongOnlyTimbre = {}
  t.forEach((q, i) => {
    wrongOnlyTimbre[i] = q.skill === 'timbre' ? (q.correct + 1) % q.options.length : q.correct
  })
  const r = scoreTest(t, wrongOnlyTimbre)
  const weak = weakSkills(r)
  ok('tını soruları yanlışsa zayıf alan tespit edilir',
    weak.some(w => w.skill === 'timbre'),
    JSON.stringify(weak))

  const fb = feedback(r)
  ok('geri bildirim metni üretilir', typeof fb === 'string' && fb.length > 15, fb)
  ok('geri bildirim zayıf alanı anar', fb.includes('Tını') || fb.includes('zayıf'), fb)
  console.log('    → ' + fb)
}

console.log('\n[alanlar]')
{
  const skills = Object.keys(SKILLS)
  ok('7 beceri alanı', skills.length === 7, skills.join(', '))
  ok('her alanın etiketi var', skills.every(s => SKILLS[s].label))

  // Her beceri en az bir soru tipiyle temsil ediliyor mu
  const used = new Set(Object.values(QUESTION_TYPES).map(d => d.skill))
  ok('tüm beceri alanları kullanılıyor', skills.every(s => used.has(s)),
    skills.filter(s => !used.has(s)).join(','))
}

console.log(`\nSONUÇ: ${pass} geçti, ${fail} başarısız`)
if (fail > 0) process.exitCode = 1
