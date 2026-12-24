// Test for the upload-key user skill: alice downloads her key file, bob uploads it and reads alice's encrypted message; a broken file is
// refused. The key only goes browser → disk → browser; the test never reads the key file.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { downloadKey } from '../../dcn-user-download-key/scripts/download-key.mjs'
import { uploadKey } from '../scripts/upload-key.mjs'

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

test('upload a key file: the other user decrypts with it', { timeout: 180000 }, async () => {
  const room = randomRoom('upload-key')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const key = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const secret = await sendMessage(alice.page, 'only with the key file')
  assert.equal((await waitForMessage(bob.page, { timestamp: secret.timestamp })).decrypted, false)

  const { files } = await downloadKey(alice.page, key.epoch, { dir })
  assert.equal(files[0].privateData, false) // the file to give to others
  const uploaded = await uploadKey(bob.page, files[0].path)
  assert.equal(uploaded.epoch, key.epoch)
  assert.equal(uploaded.isDefault, true) // bob's room had no default key: the upload became it (KeysDialog.js:114)
  assert.equal((await waitForMessage(bob.page, { timestamp: secret.timestamp, decrypted: true })).text, 'only with the key file')

  // no pause needed: the skills open no dialog (the keys dialog race, dcn-crypto-keys chat-m-keys-dialog.md: Mismatches, can't happen)
  assert.deepEqual(bob.errors, [], 'bob page errors after the upload and decrypting')

  const broken = join(dir, 'broken.txt')
  await writeFile(broken, 'not a key')
  await assert.rejects(uploadKey(bob.page, broken), /Invalid JSON/)
  assert.deepEqual(alice.errors, [], 'alice page errors')
  assert.deepEqual(bob.errors, [], 'bob page errors')
})
