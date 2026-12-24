// Test for the delete-message user skill: alice deletes her message, it is gone at bob; deleting someone else's message is refused.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { readMessages, waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { deleteMessage } from '../scripts/delete-message.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('delete an own message: removed for both users; other users\' messages refused', { timeout: 180000 }, async () => {
  const room = randomRoom('delete')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const sent = await sendMessage(alice.page, 'to be deleted', { noDefaultEncryption: true })
  const kept = await sendMessage(bob.page, 'bob keeps this', { noDefaultEncryption: true })
  await waitForMessage(bob.page, { timestamp: sent.timestamp })
  await waitForMessage(alice.page, { timestamp: kept.timestamp })

  await assert.rejects(deleteMessage(alice.page, kept.timestamp), /only own messages/)
  assert.deepEqual(await deleteMessage(alice.page, sent.timestamp), { timestamp: sent.timestamp, uid: sent.uid })

  const end = Date.now() + 30000
  while ((await readMessages(bob.page)).some(message => message.timestamp === sent.timestamp) && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 500))
  const atBob = await readMessages(bob.page)
  assert.equal(atBob.some(message => message.timestamp === sent.timestamp), false)
  assert.equal(atBob.some(message => message.timestamp === kept.timestamp), true)
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
