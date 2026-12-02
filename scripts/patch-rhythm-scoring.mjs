import fs from 'node:fs'

const p = 'index.html'
let t = fs.readFileSync(p, 'utf8')

const marker = "    if (S.soru.tur === 'ritim') {\n      var targetHits = S.soru.totalHits;"
const start = t.indexOf(marker)
if (start < 0) {
  console.error('BLOK BULUNAMADI')
  process.exit(1)
}

// blok: marker'dan "    } else {" satırının sonuna kadar
const elseIdx = t.indexOf('    } else {', start)
if (elseIdx < 0) {
  console.error('ELSE BULUNAMADI')
  process.exit(1)
}
const tail = t.indexOf('\n', elseIdx) + 1

const newBlock = `    if (S.soru.tur === 'ritim') {
      var eng = window.EverlRhythm;
      var rhythmResult = null;

      if (eng && eng.scorePerformance && S.soru.pattern) {
        // Zamanlama tabanlı puanlama: vuruş sayısı değil, ne zaman vurduğun
        rhythmResult = eng.scorePerformance(S.soru.pattern, S.rhyTaps, {
          bpm: BPM,
          toleranceMs: 130,
          alignOffset: true
        });
        ratio = rhythmResult.ratio;
        earned = Math.round(S.soru.puan * ratio * 10) / 10;
      } else {
        // yedek: eski sayım yöntemi
        var targetHits = S.soru.totalHits;
        var diff = Math.abs(S.rhyTaps.length - targetHits);
        ratio = Math.max(0, 1 - diff / Math.max(1, targetHits));
        earned = Math.round(S.soru.puan * ratio * 10) / 10;
      }

      var rhythmCls = ratio >= 0.85 ? 'c-ok' : (ratio >= 0.5 ? 'c-warn' : 'c-bad');
      var detailTxt = rhythmResult
        ? (rhythmResult.hits + ' / ' + rhythmResult.expected + ' vuruş · sapma ' + rhythmResult.absDevMs + ' ms')
        : (S.rhyTaps.length + ' / ' + S.soru.totalHits + ' vuruş');
      E('stage').innerHTML = '<span class="' + rhythmCls + '">' + detailTxt + ' (+' + earned + ' puan)</span>';

      // Ölçü başına kırılım + pedagojik geri bildirim
      renderRhythmBox(false, rhythmResult);
`

t = t.slice(0, start) + newBlock + t.slice(tail)
fs.writeFileSync(p, t, 'utf8')
console.log('blok değiştirildi')
