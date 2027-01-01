// Test for the upload-files user skill, local tracker, no public trackers / gateways:
// unencrypted (two files) → bob downloads and renders the image; encrypted with the room key → alice's view decrypts it, bob's asks for the key.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { setDefaultKey } from '../../dcn-user-set-default-key/scripts/set-default-key.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { waitFileDone } from '../../dcn-user-file-actions/scripts/file-actions.mjs'
import { uploadFiles } from '../scripts/upload-files.mjs'

// 1×1 PNG
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

let dcn
before(async () => { dcn = await startLocalDcn({ tracker: true }) })
after(async () => { await dcn?.close() })

test('upload files: unencrypted and encrypted', { timeout: 300000 }, async () => {
  const room = randomRoom('upload')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const trackers = { webtorrentTrackers: [dcn.trackerUrl] }

  const plain = await uploadFiles(alice.page, [
    { name: 'noise.bin', content: randomBytes(64 * 1024) },
    { name: 'pixel.png', type: 'image/png', content: PIXEL }
  ], { encrypt: false, text: 'two files', ...trackers })
  assert.match(plain.infoHash, /^[0-9a-f]{40}$/)
  assert.equal(plain.keyEpoch, null)
  assert.equal(typeof plain.timestamp, 'number')
  assert.equal((await waitForMessage(bob.page, { timestamp: plain.timestamp })).text.includes(plain.infoHash), true)
  const atBob = await waitFileDone(bob.page, plain.infoHash)
  assert.equal(atBob.done, true)
  assert.equal(atBob.rendered.includes('img'), true)

  assert.deepEqual(alice.errors, [], 'alice page errors, plain upload')
  assert.deepEqual(bob.errors, [], 'bob page errors, plain upload')

  const key = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const secret = await uploadFiles(alice.page, [{ name: 'secret.png', type: 'image/png', content: PIXEL }], { encrypt: true, ...trackers })
  assert.equal(secret.keyEpoch, key.epoch)
  assert.equal((await waitFileDone(alice.page, secret.infoHash)).rendered.includes('img'), true)
  // bob gets the message encrypted with the same key: he can't read it, so he never sees the magnet and gets no file view
  // (he requests the key on the message: dcn-user-request-key)
  const atBobSecret = await waitForMessage(bob.page, { timestamp: secret.timestamp })
  assert.equal(atBobSecret.encrypted, true)
  assert.equal(atBobSecret.decrypted, false)
  assert.equal(atBobSecret.keyEpoch, key.epoch)
  await assert.rejects(waitFileDone(bob.page, secret.infoHash, { timeout: 5000 }), /not done/)

  // plain message, file encrypted with a chosen key: bob reads the message, his file view asks for the key
  await setDefaultKey(alice.page, '')
  const chosen = await uploadFiles(alice.page, [{ name: 'chosen.png', type: 'image/png', content: PIXEL }], { encrypt: key.epoch, text: 'file needs the key', ...trackers })
  assert.equal(chosen.keyEpoch, key.epoch)
  const atBobChosen = await waitForMessage(bob.page, { timestamp: chosen.timestamp })
  assert.equal(atBobChosen.encrypted, false)
  assert.equal(atBobChosen.text.includes(chosen.infoHash), true)
  assert.equal((await waitFileDone(bob.page, chosen.infoHash)).needsKey, true)

  await assert.rejects(uploadFiles(alice.page, []), /files required/)
  // the failed IPFS add of the encrypted file leaves its encrypt stream rejected, unhandled and without a stack
  // (dcn-files c-ipfs.md: Mismatches); filtered here only, a global KNOWN_PAGE_ERRORS entry would hide every 'network error'
  assert.deepEqual(alice.errors.filter(error => error !== 'network error'), [], 'alice page errors')
  assert.deepEqual(bob.errors, [], 'bob page errors')
})

// no OPFS (Safari Private Browsing, atoms/Input.js:632-639): encryption fails, DCN sends nothing; the skill rejects at once with the state,
// instead of waiting for a message until its timeout
test('upload files: encryption error rejects fast', { timeout: 120000 }, async () => {
  const noOpfs = () => { StorageManager.prototype.getDirectory = () => Promise.reject(new DOMException('no OPFS (test)', 'UnknownError')) }
  const carol = await dcn.open(randomRoom('upload-error'), { beforeEnter: context => context.addInitScript(noOpfs) })
  await generateKey(carol.page, { setActiveRoomDefaultKey: true })
  const startedAt = Date.now()
  await assert.rejects(
    uploadFiles(carol.page, [{ name: 'secret.png', type: 'image/png', content: PIXEL }], { encrypt: true, webtorrentTrackers: [dcn.trackerUrl], timeout: 30000 }),
    /no result \(states: .*error-encryption .*OPFS/
  )
  assert.ok(Date.now() - startedAt < 10000, `rejected within 10 s (took ${Date.now() - startedAt} ms)`)
  await carol.context.close()
})
