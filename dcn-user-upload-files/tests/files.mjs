// Test files of a chosen size: valid PDFs (one page + random binary stream as filler) and PNGs (random pixels, ≈ 4 × size² bytes).
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'

const { PNG } = createRequire(import.meta.url)('pngjs')

/**
 * @param {string} name
 * @param {number} bytes approximate size
 * @returns {{ name: string, type: string, content: Buffer }}
 */
export function pdfFile (name, bytes) {
  const parts = []
  const offsets = []
  let length = 0
  const push = data => { const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data, 'latin1'); parts.push(buffer); length += buffer.length }
  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
  const text = `BT /F1 24 Tf 72 720 Td (${name.replace(/[()\\]/g, '')}) Tj ET`
  const filler = randomBytes(Math.max(0, bytes - 700))
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>',
    [`<< /Length ${text.length} >>\nstream\n`, text, '\nendstream'],
    [`<< /Length ${filler.length} >>\nstream\n`, filler, '\nendstream']
  ]
  objects.forEach((object, n) => {
    offsets.push(length)
    push(`${n + 1} 0 obj\n`)
    ;[].concat(object).forEach(push)
    push('\nendobj\n')
  })
  const xref = length
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`)
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return { name, type: 'application/pdf', content: Buffer.concat(parts) }
}

/**
 * @param {string} name
 * @param {number} bytes approximate size
 * @returns {{ name: string, type: string, content: Buffer }}
 */
export function pngFile (name, bytes) {
  const size = Math.max(1, Math.ceil(Math.sqrt(bytes / 4)))
  const image = new PNG({ width: size, height: size })
  image.data.set(randomBytes(image.data.length))
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255
  return { name, type: 'image/png', content: PNG.sync.write(image) }
}
