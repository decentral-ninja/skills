// Test for the answer-key-request user skill: alice answers bob's request, bob's DCN accepts the key and bob reads the message.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { requestKey } from '../../dcn-user-request-key/scripts/request-key.mjs'
import { renameKey } from '../../dcn-user-rename-key/scripts/rename-key.mjs'
import { answerKeyRequest } from '../scripts/answer-key-request.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('answer a key request: the requester gets the key and decrypts', { timeout: 180000 }, async () => {
  const room = randomRoom('answer-key')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const key = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const secret = await sendMessage(alice.page, 'now bob can read this')
  await waitForMessage(bob.page, { timestamp: secret.timestamp })
  const request = await requestKey(bob.page, secret.timestamp)
  await waitForMessage(alice.page, { timestamp: request.timestamp })

  await assert.rejects(answerKeyRequest(bob.page, request.timestamp), /own request/)
  const answer = await answerKeyRequest(alice.page, request.timestamp)
  assert.equal(answer.keyEpoch, key.epoch)
  assert.equal(answer.receiverUid, request.uid)
  const decrypted = await waitForMessage(bob.page, { timestamp: secret.timestamp, decrypted: true })
  assert.equal(decrypted.text, 'now bob can read this')
  // bob holds alice's key now: its public name stays alice's (rename-key, like the UI), the private name is bob's
  await assert.rejects(renameKey(bob.page, key.epoch, 'mine now', { which: 'public' }), /creator/)
  assert.equal((await renameKey(bob.page, key.epoch, 'from alice')).privateName, 'from alice')
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
