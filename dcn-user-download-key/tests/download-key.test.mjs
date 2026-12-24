// Test for the download-key user skill: the key file to give away is saved, the backup only on request; an unknown epoch is refused.
// The test checks names and sizes only, never the files' content (they hold the key); dcn-user-upload-key's test loads one into bob.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, basename } from 'node:path'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { renameKey } from '../../dcn-user-rename-key/scripts/rename-key.mjs'
import { downloadKey } from '../scripts/download-key.mjs'

let dcn
let dir
before(async () => {
  dcn = await startLocalDcn()
  dir = await mkdtemp(join(tmpdir(), 'dcn-key-'))
})
after(async () => {
  await dcn?.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})

test('download a key file; with privateData only the backup', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('download-key'))
  const key = await generateKey(alice.page)
  await renameKey(alice.page, key.epoch, 'test-key')

  const shareable = await downloadKey(alice.page, key.epoch, { dir })
  assert.equal(shareable.files.length, 1)
  assert.match(basename(shareable.files[0].path), /^decentral-ninja-key_test-key(\.txt)?$/)
  assert.equal(shareable.files[0].privateData, false)
  assert.ok((await stat(shareable.files[0].path)).size > 0)

  const backup = await downloadKey(alice.page, key.epoch, { dir, privateData: true })
  assert.equal(backup.files.length, 1) // only the backup, not the shareable one too
  assert.equal(backup.files[0].privateData, true)
  assert.match(basename(backup.files[0].path), /^decentral-ninja-key_test-key_incl-private-data(\.txt)?$/)

  await assert.rejects(downloadKey(alice.page, 'no-such-epoch', { dir }), /no key with epoch/)
  assert.deepEqual(alice.errors, [])
})
