import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Tek dosya çıktısı: dist/index.html içinde CSS + JS gömülü.
// Göreli yollar sayesinde alt-dizin (GitHub Pages proje sayfası) da çalışır.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    reportCompressedSize: false
  },
  server: {
    port: 5173,
    host: true
  }
})
