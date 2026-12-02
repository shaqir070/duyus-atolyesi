/**
 * everl/data/exams.js
 * Üniversite yetenek sınavı profilleri — resmî kılavuzlardan.
 *
 * Her profilde kaynak, yıl ve doğrulama tarihi tutulur.
 * Bir değeri değiştirmeden önce kaynağı tekrar kontrol edin.
 *
 * Doğrulanan kaynaklar (2026-2027 kılavuzları):
 *  • YTÜ SSTP: mssb.yildiz.edu.tr/.../muzik-bolumu-ozel-yetenek-sinavi-icerik-bilgisi.pdf
 *  • İTÜ TMDK: sis.itu.edu.tr/duyuru_ekler/TMDK/202710/TMDK_giris_kriterleri_esaslar_202710.pdf
 *  • DEÜ GSF : gsf.deu.edu.tr/tr/muzikoloji/muzik-teknolojisi
 *  • MGÜ     : mgu.edu.tr/.../Muzik-Teknolojisi-Bolumu-2026-2027-...-Kilavuzu.pdf
 */

export const VERIFIED_AT = '2026-12-02';

export const EXAMS = {
  ytu: {
    id: 'ytu',
    short: 'YTÜ',
    name: 'YTÜ SSTP (Ses Sanatları Tasarımı)',
    subtitle: '1. Aşama Duyuş Sınavı',
    baraj: 50,
    total: 100,
    // Ağırlıklar: 1. aşama %10, alan bilgisi %60, eser %30
    stageWeight: 10,
    rhythmMeasures: 2,
    rhythmQuestions: 2,
    ezgiMeasures: 4,
    ezgiQuestions: 2,
    scoring: 'Ölçü başına puanlama (resmî kural)',
    questions: [
      { id: 'iki', label: 'İki ses', count: 5, pointsEach: 2, type: 'chord' },
      { id: 'uc', label: 'Üç ses', count: 3, pointsEach: 5, type: 'chord' },
      { id: 'dort', label: 'Dört ses', count: 2, pointsEach: 7.5, type: 'chord' },
      { id: 'ezgi1', label: 'Ezgi (tonal, 4 ölçü)', count: 1, pointsEach: 20, type: 'melody' },
      { id: 'ezgi2', label: 'Ezgi (makamsal, 4 ölçü)', count: 1, pointsEach: 20, type: 'melody' },
      { id: 'ritim1', label: 'Ritim (düz, 2 ölçü)', count: 1, pointsEach: 10, type: 'rhythm' },
      { id: 'ritim2', label: 'Ritim (aksak, 2 ölçü)', count: 1, pointsEach: 10, type: 'rhythm' }
    ],
    source: 'YTÜ Müzik Bölümü Özel Yetenek Sınavı İçerik Bilgisi, 2026-2027',
    sourceUrl: 'https://mssb.yildiz.edu.tr/sites/mssb.yildiz.edu.tr/files/2026-07/muzik-bolumu-ozel-yetenek-sinavi-icerik-bilgisi.pdf',
    notes: [
      'Her soru en fazla 2 kez çalınır.',
      'Ritim: biri aksak olmayan, biri aksak; her biri 2 ölçü. Kalemle masaya vurarak veya el çırparak tekrar.',
      'Puanlama ölçü başına yapılır: bir ölçüyü doğru yapmak kısmi puan kazandırır.'
    ]
  },

  ytuGenis: {
    id: 'ytuGenis',
    short: 'YTÜ+',
    name: 'YTÜ genişletilmiş antrenman',
    subtitle: 'Sınav baskısına hazırlık (daha uzun ritim)',
    baraj: 50,
    total: 100,
    stageWeight: 10,
    rhythmMeasures: 4,
    rhythmQuestions: 2,
    ezgiMeasures: 4,
    ezgiQuestions: 2,
    rhythmLevel: 2,
    scoring: 'Ölçü başına puanlama',
    custom: true,
    questions: [
      { id: 'iki', label: 'İki ses', count: 5, pointsEach: 2, type: 'chord' },
      { id: 'uc', label: 'Üç ses', count: 3, pointsEach: 5, type: 'chord' },
      { id: 'dort', label: 'Dört ses', count: 2, pointsEach: 7.5, type: 'chord' },
      { id: 'ezgi1', label: 'Ezgi (tonal, 4 ölçü)', count: 1, pointsEach: 20, type: 'melody' },
      { id: 'ezgi2', label: 'Ezgi (makamsal, 4 ölçü)', count: 1, pointsEach: 20, type: 'melody' },
      { id: 'ritim1', label: 'Ritim (düz, 4 ölçü)', count: 1, pointsEach: 10, type: 'rhythm' },
      { id: 'ritim2', label: 'Ritim (aksak, 4 ölçü)', count: 1, pointsEach: 10, type: 'rhythm' }
    ],
    source: 'YTÜ resmî yapısı + akran üniversitelerin 4 ölçülük ritim standardı (MGÜ, Harran)',
    sourceUrl: 'https://www.mgu.edu.tr/wp-content/uploads/2026/07/Muzik-Teknolojisi-Bolumu-2026-2027-Egitim-Ogretim-Yili-Ozel-Yetenek-Sinav-Kilavuzu.pdf',
    notes: [
      'Resmî YTÜ sınavı 2 ölçüdür; bu profil sınav günü beklenmedik uzun ritimlere karşı dayanıklılık içindir.',
      'MGÜ ve birçok müzik bölümü ritmi 4 ölçü olarak sorar.'
    ]
  },

  itu: {
    id: 'itu',
    short: 'İTÜ',
    name: 'İTÜ TMDK — Müzik Teknolojisi',
    subtitle: 'Eleme (Müzik Algısı) + Duyum',
    baraj: 50,
    total: 100,
    rhythmMeasures: 4,
    rhythmQuestions: 2,
    ezgiMeasures: 4,
    ezgiQuestions: 3,
    scoring: 'Eleme: tek ses 5, çift ses 5, üç ses 4, melodi 3, ritim 2 soru',
    questions: [
      { id: 'tek', label: 'Tek ses', count: 5, pointsEach: 1, type: 'single' },
      { id: 'iki', label: 'Çift ses', count: 5, pointsEach: 5, type: 'chord' },
      { id: 'uc', label: 'Üç ses', count: 4, pointsEach: 5, type: 'chord' },
      { id: 'ezgi', label: 'Melodi', count: 3, pointsEach: 10, type: 'melody' },
      { id: 'ritim', label: 'Ritim', count: 2, pointsEach: 10, type: 'rhythm' }
    ],
    source: 'İTÜ TMDK Lisans Kayıt Kabul Esasları, 2026-2027 (Eleme Sınavı tablosu)',
    sourceUrl: 'https://www.sis.itu.edu.tr/duyuru_ekler/TMDK/202710/TMDK_giris_kriterleri_esaslar_202710.pdf',
    notes: [
      'Eleme sınavı herkes için ortak: Tek ses 5 puan, Çift ses 25, Üç ses 20, Melodi 30, Ritim 20.',
      'Tek ses İTÜ’de ayrı bir soru tipi — YTÜ’de yok.',
      'Müzik Teknolojisi kesin kabul: Duyum 30 puan (iki ses 5, üç ses 5, melodi+ritim 20) + alan yazılı 20 + sözlü 40 + İngilizce 10.',
      'Kesin kabul barajı 70/100.'
    ]
  },

  deu: {
    id: 'deu',
    short: 'DEÜ',
    name: 'DEÜ GSF — Müzik Teknolojisi',
    subtitle: '1. Aşama Müziksel İşitme (ortak)',
    baraj: 50,
    total: 100,
    pointsUnverified: true,
    rhythmMeasures: 0,
    rhythmQuestions: 0,
    ezgiMeasures: 4,
    ezgiQuestions: 2,
    scoring: 'Çift ses 5, üç ses 5, dört ses 1, ezgi 2 (puan dağılımı kılavuzda yok)',
    questions: [
      { id: 'iki', label: 'Çift ses', count: 5, pointsEach: 10, type: 'chord' },
      { id: 'uc', label: 'Üç ses', count: 5, pointsEach: 6, type: 'chord' },
      { id: 'dort', label: 'Dört ses', count: 1, pointsEach: 10, type: 'chord' },
      { id: 'ezgi', label: 'Ezgi', count: 2, pointsEach: 5, type: 'melody' }
    ],
    source: 'DEÜ Güzel Sanatlar Fakültesi Müzik Teknolojisi Yetenek Sınavı sayfası (2026-2027)',
    sourceUrl: 'https://gsf.deu.edu.tr/tr/muzikoloji/muzik-teknolojisi',
    notes: [
      'DEÜ 1. aşamada RİTİM SORMAZ. Ritim yerine tını ayrıştırma ölçülür.',
      'Ağırlıklar: 1. aşama %40, 2. aşama mesleki işitme %20, 3. aşama sözlü+performans %40.',
      '2. aşama: kayıtlı örneklerden tını ayrıştırma ve ses karşılaştırma.',
      'Soru sayıları kılavuzdan; soru başına puan dağılımı yayımlanmamış — burada eşit ağırlığa yakın dağıtıldı.'
    ]
  },

  mgu: {
    id: 'mgu',
    short: 'MGÜ',
    name: 'MGÜ — Müzik Teknolojisi',
    subtitle: 'Duyuş (işitme kısmı)',
    baraj: 50,
    total: 70,
    fullTotal: 100,
    earTotal: 70,
    rhythmMeasures: 4,
    rhythmQuestions: 1,
    ezgiMeasures: 4,
    ezgiQuestions: 1,
    scoring: 'İki ses 6×5 + ezgi 20 + ritim 20 + mülakat 30 = 100',
    questions: [
      { id: 'iki', label: 'İki ses', count: 6, pointsEach: 5, type: 'chord' },
      { id: 'ezgi', label: 'Ezgi (4 ölçü)', count: 1, pointsEach: 20, type: 'melody' },
      { id: 'ritim', label: 'Ritim (4 ölçü)', count: 1, pointsEach: 20, type: 'rhythm' }
    ],
    excludedPart: { label: 'Mülakat', points: 30 },
    source: 'MGÜ Müzik Teknolojisi Lisans Programı Özel Yetenek Sınavı Kılavuzu, 2026-2027',
    sourceUrl: 'https://www.mgu.edu.tr/wp-content/uploads/2026/07/Muzik-Teknolojisi-Bolumu-2026-2027-Egitim-Ogretim-Yili-Ozel-Yetenek-Sinav-Kilavuzu.pdf',
    notes: [
      'MGÜ ritmi 4 ölçü olarak sorar — YTÜ’nün 2 ölçüsünden uzun.',
      'Ritim ve ezgi tek soru ama yüksek puanlı (20’şer).',
      'Sınavın 30 puanı mülakattır; bu uygulama işitme kısmını (70 puan) çalıştırır.',
      'Müzik Eğitimi programında: 1 basit + 1 aksak ritim (4 ölçü) 8 puan, 1 tonal + 1 makamsal ezgi (4 ölçü) 12 puan.'
    ]
  }
};

export const DEFAULT_EXAM = 'ytu';

export function getExam(id) {
  return EXAMS[id] || EXAMS[DEFAULT_EXAM];
}

export function examList() {
  return Object.values(EXAMS);
}

/** Toplam puan doğrulaması (kılavuzla tutarlılık) */
export function checkTotal(exam) {
  const sum = exam.questions.reduce((s, q) => s + q.count * q.pointsEach, 0);
  return { sum, ok: Math.abs(sum - exam.total) < 0.01 };
}
