// Test for the qr-code user skill: QR codes of a real room link and message link decode back to the exact link (PNG), the SVG is an SVG,
// the matrix equals the one of DCN's own qrcode.min.js (run in a blank page, not in DCN's origin), too long links are refused.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { shareRoom } from '../../dcn-user-share-room/scripts/share-room.mjs'
import { shareMessage } from '../../dcn-user-share-message/scripts/share-message.mjs'
import { qrCode, MAX_LENGTH } from '../scripts/qr-code.mjs'

const decode = buffer => {
  const png = PNG.sync.read(buffer)
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data
}

let dcn
let dir
before(async () => {
  dcn = await startLocalDcn()
  dir = await mkdtemp(join(tmpdir(), 'dcn-qr-'))
})
after(async () => {
  await dcn?.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})

test('qr code of a room link and a message link', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('qr'))
  const { timestamp } = await sendMessage(alice.page, 'scan me', { noDefaultEncryption: true })
  const roomLink = (await shareRoom(alice.page)).link
  const messageLink = (await shareMessage(alice.page, timestamp)).link

  for (const link of [roomLink, messageLink]) {
    const path = join(dir, 'code.png')
    const png = await qrCode(link, { path })
    assert.equal(decode(png.data), link)
    assert.deepEqual(await readFile(path), png.data)
  }
  const svg = await qrCode(messageLink, { format: 'svg' })
  assert.match(svg.data, /^<svg[\s\S]*<\/svg>\s*$/)

  // same matrix as DCN's own library (QrCodeSvg.js loads qrcode.min.js, qrcode 1.5.1)
  if (process.env.DCN_REPO) {
    const blank = await dcn.browser.newPage()
    await blank.addScriptTag({ path: join(process.env.DCN_REPO, 'src/es/web-components-toolbox/src/es/components/atoms/qrCodeSvg/qrcode.min.js') })
    const inBrowser = await blank.evaluate(link => Array.from(self.QRCode.create(link).modules.data), messageLink)
    assert.deepEqual(inBrowser, Array.from(QRCode.create(messageLink).modules.data))
    await blank.close()
  }

  await assert.rejects(qrCode('x'.repeat(MAX_LENGTH + 1)), /longer than/)
  await assert.rejects(qrCode(roomLink, { format: 'gif' }), /format/)
  assert.deepEqual(alice.errors, [])
})
