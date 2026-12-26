// Test for the download-files user skill: bob downloads alice's plain file; alice downloads her own file encrypted with the room
// default key (decrypted on download). Both byte-equal to the original.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { uploadFiles } from '../../dcn-user-upload-files/scripts/upload-files.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { waitFileDone } from '../../dcn-user-file-actions/scripts/file-actions.mjs'
import { downloadFiles } from '../scripts/download-files.mjs'

let dcn
let dir
before(async () => {
  dcn = await startLocalDcn({ tracker: true })
  dir = mkdtempSync(join(tmpdir(), 'dcn-download-'))
})
after(async () => {
  await dcn?.close()
  if (dir) rmSync(dir, { recursive: true, force: true })
})

test('download files: plain from a peer, encrypted own file', { timeout: 300000 }, async () => {
  const room = randomRoom('download')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const trackers = { webtorrentTrackers: [dcn.trackerUrl] }

  const plain = randomBytes(32 * 1024)
  const { infoHash } = await uploadFiles(alice.page, [{ name: 'plain.bin', content: plain }], { encrypt: false, ...trackers })
  assert.equal((await waitFileDone(bob.page, infoHash)).done, true)
  const [got] = await downloadFiles(bob.page, infoHash, { dir: join(dir) })
  assert.equal(got.name, 'plain.bin')
  assert.ok(readFileSync(got.path).equals(plain), 'plain file byte-equal')

  await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const secret = randomBytes(16 * 1024)
  const encrypted = await uploadFiles(alice.page, [{ name: 'secret.bin', content: secret }], { encrypt: true, ...trackers })
  assert.equal((await waitFileDone(alice.page, encrypted.infoHash)).done, true)
  const [own] = await downloadFiles(alice.page, encrypted.infoHash, { dir })
  assert.equal(own.name, 'secret.bin')
  assert.ok(readFileSync(own.path).equals(secret), 'decrypted on download, byte-equal')

  await assert.rejects(downloadFiles(bob.page, '0'.repeat(40), { dir }), /no file view/)
  await assert.rejects(downloadFiles(bob.page, infoHash, {}), /dir is required/)
  assert.deepEqual(alice.errors, [], 'alice page errors')
  assert.deepEqual(bob.errors, [], 'bob page errors')
})
