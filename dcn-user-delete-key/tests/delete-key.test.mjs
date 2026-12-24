// Test for the delete-key user skill: the deleted key is gone, its message can't be decrypted any more, the other key stays.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { readMessages } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { deleteKey } from '../scripts/delete-key.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('delete a key: gone, its message unreadable, other keys kept', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('delete-key'))
  const doomed = await generateKey(alice.page)
  const kept = await generateKey(alice.page)
  const secret = await sendMessage(alice.page, 'lost with the key', { encrypt: doomed.epoch })

  assert.deepEqual((await deleteKey(alice.page, [doomed.epoch])).deleted, [doomed.epoch])
  const read = (await readMessages(alice.page)).find(message => message.timestamp === secret.timestamp)
  assert.equal(read.encrypted, true)
  assert.equal(read.decrypted, false)
  assert.equal((await sendMessage(alice.page, 'kept key works', { encrypt: kept.epoch })).keyEpoch, kept.epoch)
  await assert.rejects(deleteKey(alice.page, []), /epochs required/)
  assert.deepEqual(alice.errors, [])
})
