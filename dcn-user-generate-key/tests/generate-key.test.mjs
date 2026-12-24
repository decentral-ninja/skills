// Test for the generate-key user skill: a new key (not default), a new key as room default; the next message is encrypted with it.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { readMessages } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { generateKey } from '../scripts/generate-key.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('generate a key, then one as room default: messages get encrypted with it, the sender reads them', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('generate-key'))
  const plainKey = await generateKey(alice.page)
  assert.match(plainKey.epoch, /\S/)
  assert.equal(plainKey.isDefault, false)
  const plain = await sendMessage(alice.page, 'still plain')
  assert.equal(plain.encrypted, false)

  const roomKey = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  assert.notEqual(roomKey.epoch, plainKey.epoch)
  assert.equal(roomKey.isDefault, true)
  assert.equal(typeof roomKey.publicName, 'string')
  const secret = await sendMessage(alice.page, 'encrypted now')
  assert.equal(secret.encrypted, true)
  assert.equal(secret.keyEpoch, roomKey.epoch)
  const read = (await readMessages(alice.page)).find(message => message.timestamp === secret.timestamp)
  assert.equal(read.decrypted, true)
  assert.equal(read.text, 'encrypted now')
  assert.deepEqual(alice.errors, [])
})
