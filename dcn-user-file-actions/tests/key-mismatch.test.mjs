// A message encrypted with key 1 carries a file encrypted with key 2 (uploadFiles encrypt = key 2's epoch; the message text uses the room
// default key 1). Bob holds only key 1: he reads the text, the file view shows "request key" for key 2 and loads nothing
// (views/Webtorrent.js:818, :1430). Control: bob gets key 2 → request-key goes away, the image renders.
// Keys only browser → disk (temp dir) → browser; the test never reads a key file.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync, crc32 } from 'node:zlib'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { downloadKey } from '../../dcn-user-download-key/scripts/download-key.mjs'
import { uploadKey } from '../../dcn-user-upload-key/scripts/upload-key.mjs'
import { uploadFiles } from '../../dcn-user-upload-files/scripts/upload-files.mjs'
import { waitFileDone } from '../scripts/file-actions.mjs'

let dcn
let dir
before(async () => {
  dcn = await startLocalDcn({ tracker: true })
  dir = await mkdtemp(join(tmpdir(), 'dcn-key-'))
})
after(async () => {
  await dcn?.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})

function png (size = 64) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, Buffer.from([220, 40, 40]))])
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(Array(size).fill(row)))), chunk('IEND', Buffer.alloc(0))])
}

// bob's file view: request-key attribute, the epoch it wants, the slotted request-key button visible?
function viewState (page, infoHash) {
  return page.locator('m-chat').evaluate((node, infoHash) => {
    const find = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT' && el.infoHash?.toLowerCase() === infoHash) return el; if (el.shadowRoot) { const f = find(el.shadowRoot); if (f) return f } } return null }
    const view = find(document)
    if (!view) return null
    const button = view.root?.querySelector('[name=request-key]')?.assignedElements()?.[0] || null
    const rect = button?.getBoundingClientRect()
    return {
      requestKey: view.hasAttribute('request-key'),
      keyEpoch: view.keyEpoch || null,
      buttonVisible: !!button && !!rect && rect.width > 0 && rect.height > 0 && getComputedStyle(button).display !== 'none' && getComputedStyle(button).visibility !== 'hidden'
    }
  }, infoHash.toLowerCase())
}

async function waitView (page, infoHash, until, timeout = 30000) {
  const end = Date.now() + timeout
  let state = null
  while (Date.now() < end) {
    if ((state = await viewState(page, infoHash)) && until(state)) return state
    await new Promise(resolve => setTimeout(resolve, 300))
  }
  return state
}

test('message key 1, file key 2: bob with key 1 reads the text and sees request key for key 2', { timeout: 240000 }, async () => {
  const room = randomRoom('key-mismatch')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const key1 = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const key2 = await generateKey(alice.page)
  assert.notEqual(key1.epoch, key2.epoch)
  const { files } = await downloadKey(alice.page, key1.epoch, { dir })
  assert.equal((await uploadKey(bob.page, files[0].path)).epoch, key1.epoch)

  const text = 'text with key 1, file with key 2'
  const upload = await uploadFiles(alice.page, [{ name: 'red.png', type: 'image/png', content: png() }], { encrypt: key2.epoch, text, webtorrentTrackers: [dcn.trackerUrl] })
  assert.equal(upload.keyEpoch, key2.epoch, 'magnet carries key 2')
  assert.ok((await waitForMessage(bob.page, { timestamp: upload.timestamp, decrypted: true })).text.includes(text), 'bob reads the text (key 1)')

  const state = await waitView(bob.page, upload.infoHash, s => s.requestKey && s.buttonVisible)
  assert.equal(state?.requestKey, true, 'file view has request-key')
  assert.equal(state?.buttonVisible, true, 'request key button visible')
  assert.equal(state?.keyEpoch, key2.epoch, 'the view wants key 2, not key 1')
  assert.equal((await waitFileDone(bob.page, upload.infoHash, { timeout: 10000 })).needsKey, true)

  // control: key 2 arrives → request-key gone, image rendered (done comes before the decrypted render)
  const key2File = await downloadKey(alice.page, key2.epoch, { dir })
  assert.equal((await uploadKey(bob.page, key2File.files[0].path)).epoch, key2.epoch)
  assert.equal((await waitView(bob.page, upload.infoHash, s => !s.requestKey))?.requestKey, false, 'request-key gone after key 2')
  let done = await waitFileDone(bob.page, upload.infoHash, { timeout: 60000 })
  for (let i = 0; i < 30 && !done.rendered.includes('img'); i++) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    done = await waitFileDone(bob.page, upload.infoHash, { timeout: 5000 })
  }
  assert.equal(done.needsKey, false)
  assert.ok(done.rendered.includes('img'), 'image rendered with key 2')
  assert.deepEqual([...alice.errors, ...bob.errors], [], 'no page errors')
})
