# Duyuş & Müzik Teknolojileri Atölyesi

YTÜ Ses Sanatları Tasarımı (Müzik Teknolojisi) hazırlığı için tarayıcıda çalışan atölye.

- **1. Aşama:** kulak eğitimi (tek/iki/üç/dört ses, ezgi, ritim), mikrofonla canlı entonasyon ölçümü, YTÜ formatında puanlama
- **2. Aşama:** alan bilgisi konu anlatımı, deneme sınavı, flashcard, stüdyo hesaplayıcıları, eser teslim rehberi, kaynak kütüphanesi
- **Kalıcı hafıza:** ilerleme ve oturum geçmişi cihazda (IndexedDB) saklanır; yedeklenebilir

Kurulum gerektirmez, sunucuya veri göndermez. Tek dosya olarak derlenir.

## Geliştirme

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # S-expression motor testleri
npm run build      # dist/index.html (tek dosya)
npm run preview    # derlenmiş sürümü önizle
```

`file://` üzerinden açmayın: mikrofon erişimi yalnızca `https` veya `localhost` üzerinde çalışır.

## Yayın

`main` dalına yapılan her push GitHub Actions ile otomatik yayınlanır.
Depo ayarlarında **Settings → Pages → Source: GitHub Actions** seçili olmalıdır.

## Hafıza motoru (`everl/`)

Kalıcı hafıza ayrı bir modül olarak durur ve `window.everl` üzerinden erişilir.

| Katman | Dosya | Görev |
| --- | --- | --- |
| depolama | `core/store.js` | IndexedDB (yoksa localStorage) |
| hafıza | `core/memory.js` | olgular, olay günlüğü, kavram sözlüğü |
| biçim | `core/sexp.js` | okunabilir yedek dosyası biçimi |
| yüzey | `core/index.js` | dışa/içe aktarma, uygulama durumu |

```js
await everl.learn('kullanici.adi', 'Meric', { conf: 0.95 })
await everl.remember('Hicaz dizisinde zorlandı', { kind: 'note' })
await everl.noteConcept('hicaz')
await everl.digest()          // metin özet
await everl.exportSexp()      // yedek metni
await everl.importSexp(text)  // geri yükle
```

## Perde tespiti (`everl/audio/pitch.js`)
`window.EverlPitch` altında. YIN algoritması (de Cheveigné & Kawahara 2002)
+ parabolik interpolasyon + oktav düzeltmesi + medyan yumuşatma.

```js
EverlPitch.detectPitch(float32Buffer, sampleRate)
// → { freq, rms, clarity, tau }

const tracker = new EverlPitch.PitchTracker({ window: 5 })
tracker.push(result, a4)   // → { freq, midi, nearest, cents, clarity, stable }
```

Ölçülen doğruluk (sentetik sinyal, 44.1 kHz):

| Sinyal | En kötü hata |
| --- | --- |
| saf sinüs, 110–880 Hz | 0.33 cent |
| harmonik zengin (vokal benzeri) | 0.16 cent |
| %3 gürültü altında | 4.25 cent |
| zayıf temel + güçlü 2./3. harmonik | oktav hatası yok |

Eski yöntem (tam sayı gecikmeli otokorelasyon) aynı sinyallerde 2400 cent'e
kadar sapıyordu. Testler: `npm test` → `scripts/test-pitch.mjs`.

Sessizlik eşiği arayüzden kalibre edilebilir: mikrofon açıkken
**"Ortam gürültüsünü kalibre et"** 1,5 saniye ölçüm yapıp eşiği ayarlar.

## Ritim motoru (`everl/audio/rhythm.js`)

Çok ölçülü ritim üretimi, gösterimi ve **zamanlama tabanlı** puanlama.
Eski sürüm yalnızca vuruş sayısını sayıyordu; kayarak vursan da tam puan
alınabiliyordu. Yeni motor beklenen zamana hizalayıp ms cinsinden sapma ölçer.

```js
const p = EverlRhythm.generateRhythm({ aksak: false, measures: 4, level: 2 })
const grid = EverlRhythm.onsets(p, 72)        // beklenen vuruş zamanları (ms)
EverlRhythm.scorePerformance(p, taps, { bpm: 72, toleranceMs: 130 })
// → { ratio, hits, extras, offsetMs, absDevMs, perMeasure[], details[] }
```

- **Ölçü başına puanlama** (YTÜ resmî kuralı): bir ölçüyü doğru yapmak kısmi puan kazandırır.- **Global kayma düzeltmesi**: kullanıcının sistematik tepki gecikmesini tahmin edip
  telafi eder (aksi halde herkes "geç" görünürdü).
- **Fazla vuruş cezası** ve **senkron bozulması** tespiti.
- Aksak usuller gerçek gruplamayla gösterilir: 5/8 (2+3), 7/8 (2+2+3), 9/8 (2+2+2+3).

## Sınav profilleri (`everl/data/exams.js`)

Kaynağı ve yılı belirtilmiş üç profil. Uygulama ritim ölçü sayısını,
soru dağılımını ve toplam puanı buradan alır.

| Profil | Ritim | Kaynak |
| --- | --- | --- |
| **YTÜ** | 2 × 2 ölçü | YTÜ 2026-27 içerik bilgisi PDF |
| **YTÜ+** | 2 × 4 ölçü | YTÜ yapısı + akran üniversite standardı |
| **İTÜ** | 2 × 4 ölçü, tek ses dahil | İTÜ TMDK 2026-27 kabul esasları |

Önemli bulgu: ritim ölçü sayısı üniversiteye göre değişiyor. YTÜ 2 ölçü,
İTÜ 4 ölçü sorar. YTÜ+ profili sınav günü beklenmedik uzun ritimlere karşı
dayanıklılık içindir.

## Mesleki işitme (`everl/audio/timbre.js`)

Müzik teknolojisi yetenek sınavlarının ölçtüğü beceri: kayıtlı örneklerden
**tını ayrıştırma ve ses karşılaştırma**. Uygulama bunu harici ses dosyası
kullanmadan, sentezle üretilen A/B çiftleriyle ölçer.

| Soru tipi | Beceri | Ne ölçülür |
| --- | --- | --- |
| Parlaklık | tını | Yüksek frekans içeriği (filtre kesimi) |
| Bas | denge | 120 Hz altı enerji |
| Yankı | uzam | Kuru/yansıma oranı, kuyruk uzunluğu |
| Dinamik | dinamik | Kompresyon oranı (aralık genişliği) |
| Distorsiyon | çözünürlük | Dalga formu kırpılması |
| Stereo | genişlik | Kanallar arası fark |
| Gürültü | çözünürlük | Sinyal-gürültü oranı |
| Ayrıştırma | ayrıştırma | Aynı anda kaç tını var (2–4) |
| Maskeleme | ayrıştırma | Rakip sesin hedefi örtmesi |

- 3 zorluk seviyesi: fark büyüklüğü kademeli (kolay belirgin, zor ince).
- Her soru tek bir değişken içerir; A ve B aynı temel sinyalden türetilir.
- Sonuçta **beceri bazlı kırılım** (hangi alanda zayıf) ve çalışma önerisi.
- Zayıf alanlar kalıcı hafızaya kavram olarak yazılır.

```js
const test = EverlTimbre.buildTest({ blueprint: 'exam', level: 2 })
EverlTimbre.scoreTest(test, answers)   // → { score, bySkill, details }
EverlTimbre.weakSkills(result)         // → [{ skill, pct }]
```

Ses üretimi `everl/audio/timbre-render.js` içinde; soru tanımları saf nesne
olduğu için Node'da test edilebilir (30 test).

## Ezgi değerlendirmesi (`everl/audio/melody.js`)

4 ölçülük tonal/makamsal ezgi üretimi ve **sıra korumalı** değerlendirme.

Eski değerlendirme iki şeyi ölçmüyordu:

1. **Sıra** — notaları ters sırayla söylesen de tam puan alıyordun.
2. **Kullanım** — aynı söylenen nota birden fazla hedefe eşleşebiliyordu;
   tek bir uzun nota, tekrarlı hedeflerin hepsini "tutturuyordu".

Yeni motor **dinamik programlama (DP)** ile monoton hizalama yapar: her hedef
nota en fazla bir söylenen notayla eşleşir ve eşleşmeler zaman sırasını bozamaz.

| Senaryo | Eski | Yeni |
| --- | --- | --- |
| Doğru sırayla | 1.00 | **1.00** |
| Ters sırayla | 1.00 | **0.27** |
| Tek nota (8 hedef) | 8/8 | **1/8** |

- **Perde** (cent) ve **ritim** (ms) ayrı ayrı puanlanır.
- **Ölçü başına kırılım** (YTÜ resmî kuralı).
- Global zaman kayması telafisi (sistematik tepki gecikmesini düşer).
- Fazla nota ve yanlış sıra cezası.

```js
const m = EverlMelody.generateMelody({ scale: 'hicaz', measures: 4, bpm: 72 })
const cl = EverlMelody.clusterFrames(sungFrames)
EverlMelody.scoreMelody(m, cl)   // → { ratio, pitchRatio, rhythmRatio, perMeasure, ... }
```

Diziler: majör, hicaz, uşşak, doğal minör. 50 test.

## Teknoloji

Bağımlılıksız tarayıcı kodu (Web Audio, MediaDevices, IndexedDB). Derleme için Vite + `vite-plugin-singlefile`.
