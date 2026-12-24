// User skill: the QR code of a share link (room: dcn-user-share-room, message: dcn-user-share-message, provider), as PNG or SVG, to show
// or save. chat-m-share-dialog draws it with `wct-qr-code-svg` (ShareDialog.js:183; web-components-toolbox atoms/qrCodeSvg/QrCodeSvg.js:81):
// the `qrcode` library 1.5.1, `margin: 0`, the theme color on a transparent background, at most 1264 characters. This skill uses the same
// library and version, so the code matrix is the same; DCN's UI has no download, the file is this skill's addition.
// Runs outside DCN (no events, nothing injected into the page): the link comes from a share skill, which runs inside DCN.
import QRCode from 'qrcode'

/** Same limit as wct-qr-code-svg (QrCodeSvg.js:83): longer links show "String too long" there. */
export const MAX_LENGTH = 1264

/**
 * @param {string} link the link to encode, e.g. shareRoom(page).link or shareMessage(page, timestamp).link
 * @param {{ format?: 'png'|'svg', path?: string, margin?: number, width?: number, dark?: string, light?: string }} [options]
 *   defaults for a file that scans anywhere: black on white with a quiet zone (`margin: 4`); DCN's dialog look: `margin: 0, light: '#0000'`
 * @return {Promise<{ link: string, format: 'png'|'svg', data: Buffer|string, path: string|null }>} data: PNG bytes or SVG text
 */
export async function qrCode (link, { format = 'png', path = null, margin = 4, width = 512, dark = '#000000', light = '#ffffff' } = {}) {
  if (typeof link !== 'string' || !link) throw new Error('qr-code: link required')
  if (link.length > MAX_LENGTH) throw new Error(`qr-code: link longer than ${MAX_LENGTH} characters, DCN's QR code can't show it either`)
  if (format !== 'png' && format !== 'svg') throw new Error('qr-code: format is \'png\' or \'svg\'')
  const options = { margin, width, color: { dark, light } }
  const data = format === 'svg'
    ? await QRCode.toString(link, { ...options, type: 'svg' })
    : await QRCode.toBuffer(link, { ...options, type: 'png' })
  if (path) {
    const { writeFile } = await import('node:fs/promises')
    await writeFile(path, data)
  }
  return { link, format, data, path }
}
