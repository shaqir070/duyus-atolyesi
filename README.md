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


## Teknoloji

Bağımlılıksız tarayıcı kodu (Web Audio, MediaDevices, IndexedDB). Derleme için Vite + `vite-plugin-singlefile`.
