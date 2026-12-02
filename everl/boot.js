/**
 * everl/boot.js
 * Motoru global yüzeye bağlar ve uygulamaya "hazır" sinyali verir.
 */
import { everl } from './core/index.js';
import * as pitch from './audio/pitch.js';
import * as rhythm from './audio/rhythm.js';
import * as timbre from './audio/timbre.js';
import * as timbreRender from './audio/timbre-render.js';
import * as melody from './audio/melody.js';
import * as exams from './data/exams.js';

window.everl = everl;
window.EverlPitch = pitch;
window.EverlRhythm = rhythm;
window.EverlTimbre = timbre;
window.EverlTimbreRender = timbreRender;
window.EverlMelody = melody;
window.EverlExams = exams;

everl.ready
  .then(() => window.dispatchEvent(new CustomEvent('everl:ready', { detail: everl })))
  .catch((err) => {
    console.warn('[everl] başlatılamadı:', err?.message || err);
    window.dispatchEvent(new CustomEvent('everl:ready', { detail: everl }));
  });
