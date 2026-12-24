// Test for the request-key user skill: bob can't read alice's encrypted message, requests the key, alice gets the key-request for that epoch.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { requestKey } from '../scripts/request-key.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('request the key of an encrypted message', { timeout: 180000 }, async () => {
  const room = randomRoom('request-key')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const key = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const secret = await sendMessage(alice.page, 'for bob, once he has the key')
  const atBob = await waitForMessage(bob.page, { timestamp: secret.timestamp })
  assert.equal(atBob.decrypted, false)

  await assert.rejects(requestKey(alice.page, secret.timestamp), /own message/)
  const request = await requestKey(bob.page, secret.timestamp)
  assert.equal(request.keyEpoch, key.epoch)
  const atAlice = await waitForMessage(alice.page, { timestamp: request.timestamp })
  assert.equal(atAlice.type, 'key-request')
  assert.equal(atAlice.isSelf, false)
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
