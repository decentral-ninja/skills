// Test for the share-message user skill: alice shares the link to one of her messages, bob (in another room) opens it, lands in alice's room
// scrolled to that message and reads it; an unknown timestamp is refused.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { enterRoom } from '../../dcn-user-enter-room/scripts/enter-room.mjs'
import { shareMessage } from '../scripts/share-message.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('share a message link: the other user opens the room at that message', { timeout: 180000 }, async () => {
  const room = randomRoom('share-message')
  const alice = await dcn.open(room)
  const first = await sendMessage(alice.page, 'look at this', { noDefaultEncryption: true })
  await sendMessage(alice.page, 'and this one', { noDefaultEncryption: true })
  const shared = await shareMessage(alice.page, first.timestamp)
  assert.equal(shared.roomName, room)
  const url = new URL(shared.link)
  assert.equal(url.searchParams.get('room'), room)
  assert.equal(url.hash, `#t_${first.timestamp}`)
  await assert.rejects(shareMessage(alice.page, 1), /no message 1/)

  const bob = await dcn.open(randomRoom('share-message-bob'))
  assert.equal((await enterRoom(bob.page, shared.link)).room, room)
  assert.equal((await waitForMessage(bob.page, { timestamp: first.timestamp })).text, 'look at this')
  // the anchor did its job: m-chat scrolled to that message (scroll-target) and removed the anchor from the URL (m-chat.md: Scroll position)
  await bob.page.locator(`m-chat chat-m-message[timestamp="t_${first.timestamp}"][scroll-target]`).waitFor({ state: 'attached', timeout: 30000 })
  assert.equal(new URL(await bob.page.evaluate(() => location.href)).hash, '')
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
