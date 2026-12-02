// İkonları SVG'den üretir. Yalnızca geliştirme zamanı aracıdır; çıktıya girmez.
// Kullanım: node scripts/make-icons.mjs
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'

const OUT = 'public/icons'

function svg(size, { padding = 0.18 } = {}) {
  const inset = size * padding
  const inner = size - inset * 2
  const note = inner * 0.82
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1d4ed8"/>
      <stop offset="1" stop-color="#3b82f6"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${size * 0.22}" fill="url(#g)"/>
  <g transform="translate(${size / 2},${size / 2}) scale(${note / 100}) translate(-50,-50)">
    <path d="M62 8 L62 62 A18 14 0 1 1 52 50 L52 26 L26 32 L26 70 A18 14 0 1 1 16 58 L16 18 Z"
          fill="#ffffff" fill-opacity="0.97"/>
  </g>
</svg>`
}

await mkdir(OUT, { recursive: true })

const jobs = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'icon-maskable-512.png', size: 512, padding: 0.28, square: true },
  { file: 'apple-touch-icon-180.png', size: 180, square: true }
]

for (const job of jobs) {
  let buf = Buffer.from(svg(job.size, { padding: job.padding }))
  const img = sharp(buf)
  // maskable/apple ikonlarında yuvarlatılmış köşe istenmez
  if (job.square) {
    buf = Buffer.from(
      svg(job.size, { padding: job.padding }).replace(`rx="${job.size * 0.22}"`, 'rx="0"')
    )
    await sharp(buf).png({ compressionLevel: 9 }).toFile(`${OUT}/${job.file}`)
  } else {
    await img.png({ compressionLevel: 9 }).toFile(`${OUT}/${job.file}`)
  }
  console.log('üretildi:', `${OUT}/${job.file}`)
}
