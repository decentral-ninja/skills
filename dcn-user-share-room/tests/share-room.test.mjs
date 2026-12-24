// Test for the share-room user skill: alice shares her room's link (with snapshot), bob, in another room, enters it by that link and reads
// alice's message; alice posts the link of a room she visited before into the chat.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { enterRoom } from '../../dcn-user-enter-room/scripts/enter-room.mjs'
import { shareRoom } from '../scripts/share-room.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('share a room link: the other user joins with it; another room\'s link posted into the chat', { timeout: 180000 }, async () => {
  const first = randomRoom('share-a')
  const alice = await dcn.open(first)
  const sent = await sendMessage(alice.page, 'join me', { noDefaultEncryption: true })
  const shared = await shareRoom(alice.page)
  assert.equal(shared.roomName, first)
  assert.equal(new URL(shared.link).searchParams.get('room'), first)
  await assert.rejects(shareRoom(alice.page, { postToChat: true }), /not posted into its own chat/)

  const bob = await dcn.open(randomRoom('share-bob'))
  assert.equal((await enterRoom(bob.page, shared.link)).room, first)
  assert.equal((await waitForMessage(bob.page, { timestamp: sent.timestamp })).text, 'join me')

  // alice moves on and posts the first room's link into the second room
  const second = randomRoom('share-b')
  await enterRoom(alice.page, second)
  const posted = await shareRoom(alice.page, { roomName: first, postToChat: true })
  assert.equal(posted.posted, true)
  assert.equal(new URL(posted.link).searchParams.get('room'), first)
  const atAlice = await waitForMessage(alice.page, { text: posted.link })
  assert.equal(atAlice.isSelf, true)
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
