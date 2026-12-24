// Test for the enter-room user skill: alice enters a second room by name and posts there; bob opens that room and reads it.
// Entering by share link is covered by dcn-user-share-room's test.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom, DCN_URL } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { enterRoom } from '../scripts/enter-room.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('enter another room by name: messages go there', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('enter-a'))
  const second = randomRoom('enter-b')
  const entered = await enterRoom(alice.page, second.replace('chat-', '')) // without prefix: the skill adds it
  assert.equal(entered.room, second)
  assert.equal(entered.how, 'url') // the room of this page session was set from the URL: read only, switch through the URL
  assert.equal(new URL(alice.page.url()).searchParams.get('room'), second)
  const sent = await sendMessage(alice.page, 'posted in the second room', { noDefaultEncryption: true })

  const bob = await dcn.open(second)
  assert.equal((await waitForMessage(bob.page, { timestamp: sent.timestamp })).text, 'posted in the second room')
  assert.equal((await enterRoom(bob.page, second)).how, 'already')
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})

test('first room of a page opened without a room: set once by yjs-set-room, then through the URL', { timeout: 180000 }, async () => {
  const context = await dcn.browser.newContext()
  try {
    const page = await context.newPage()
    const url = new URL(DCN_URL)
    url.searchParams.set('page', '/chat')
    url.searchParams.set('websocket-url', dcn.websocketUrl)
    await page.goto(url.href)
    await page.locator('chat-a-input').waitFor({ timeout: 60000 })
    const first = randomRoom('enter-first')
    const entered = await enterRoom(page, first)
    assert.deepEqual([entered.room, entered.how], [first, 'set-room'])
    assert.equal(new URL(page.url()).searchParams.get('room'), first) // c-event-driven-yjs writes it into the URL
    const next = randomRoom('enter-next')
    assert.deepEqual([(await enterRoom(page, next)).how, new URL(page.url()).searchParams.get('room')], ['url', next])
  } finally {
    await context.close()
  }
})
