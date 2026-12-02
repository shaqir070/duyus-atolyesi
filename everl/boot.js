/**
 * everl/boot.js
 * Motoru global yüzeye bağlar ve uygulamaya "hazır" sinyali verir.
 *
 * Uygulamanın kendi <script>'i klasik (deferred olmayan) olduğu için
 * önce çalışır. Bu yüzden uygulama, everl:ready olayını bekler.
 */
import { everl } from './core/index.js';
import * as pitch from './audio/pitch.js';

window.everl = everl;
window.EverlPitch = pitch;

everl.ready
  .then(() => window.dispatchEvent(new CustomEvent('everl:ready', { detail: everl })))
  .catch((err) => {
    console.warn('[everl] başlatılamadı:', err?.message || err);
    // Yine de olayı yay: uygulama hafızasız ama çalışır durumda kalsın.
    window.dispatchEvent(new CustomEvent('everl:ready', { detail: everl }));
  });
