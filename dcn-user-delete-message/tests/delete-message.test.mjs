// Test for the delete-message user skill: alice deletes her message, it is gone at bob; deleting someone else's message is refused.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom, resyncSocket } from '../../dcn-playwright/scripts/dcn.mjs'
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

// Yjs merges consecutive inserts of one client into one Item; a user who missed a batch delete gets it in ONE sync update. Before chat
// 2ce14c2, c-chat's getDeleted folded such an Item into one message and the other user's open list kept a "ghost" until reload.
test('batch delete seen by a user who resyncs: nothing left in the list', { timeout: 240000 }, async () => {
  const room = randomRoom('delete-batch')
  const n = 12
  const socket = resyncSocket()
  const alice = await dcn.open(room)
  const bob = await dcn.open(room, { beforeEnter: socket.beforeEnter })
  const sent = []
  for (let i = 1; i <= n; i++) sent.push(await sendMessage(alice.page, `batch ${i} / ${n}`, { noDefaultEncryption: true }))
  await waitForMessage(bob.page, { timestamp: sent.at(-1).timestamp })
  const inBobsList = () => bob.page.locator(`chat-m-message[uid='${sent[0].uid}'], wct-load-template-tag[uid='${sent[0].uid}']`).count()
  assert.equal(await inBobsList(), n)

  socket.hold()
  // newest first, each through the skill
  for (const message of [...sent].reverse()) await deleteMessage(alice.page, message.timestamp)
  await socket.resync()

  const end = Date.now() + 30000
  while (((await readMessages(bob.page)).some(message => message.uid === sent[0].uid) || await inBobsList()) && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 500))
  assert.equal((await readMessages(bob.page)).filter(message => message.uid === sent[0].uid).length, 0, 'CRDT at bob')
  // the delete animation removes the element after up to 3 s; the loop above waited for it
  assert.equal(await inBobsList(), 0, 'ghosts in bob\'s open list')
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
