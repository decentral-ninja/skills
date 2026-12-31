// Regression test: the same key received twice (two answers to one request, e.g. overlapping guard runs). yjs Keys.js #receiveKey must answer
// with the stored key container (with private), not the wire clone ({ key, disabled, public }, the sender deletes private): Message.js takes
// event.detail.decrypted as its keyContainer and KeyStatus reads private.name from it (the flaky "reading 'name'" page error).
// Red at yjs 94f64f4, green since yjs 16bd063 (#receiveKey returns the stored container; a parallel receive still setting it gets an error).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { requestKey } from '../../dcn-user-request-key/scripts/request-key.mjs'
import { answerKeyRequest } from '../scripts/answer-key-request.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

// bob logs the shape of every yjs-received-key (never the key)
function logReceived (page) {
  return page.evaluate(() => {
    window.__received = []
    const seen = new WeakSet()
    const log = event => {
      if (seen.has(event)) return
      seen.add(event)
      window.__received.push({ error: !!event.detail?.error, hasPrivate: !!event.detail?.decrypted?.private })
    }
    window.addEventListener('yjs-received-key', log, { capture: true })
    document.body.addEventListener('yjs-received-key', log, { capture: true })
  })
}

async function setup (name) {
  const room = randomRoom(name)
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  await logReceived(bob.page)
  await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const secret = await sendMessage(alice.page, 'secret for bob')
  assert.equal((await waitForMessage(bob.page, { timestamp: secret.timestamp })).decrypted, false)
  const request = await requestKey(bob.page, secret.timestamp)
  await waitForMessage(alice.page, { timestamp: request.timestamp })
  return { alice, bob, secret, request }
}

// the message's keyContainer at bob (KeyStatus inside the message reuses it)
const messageKeyHasPrivate = (page, timestamp) => page.locator(`m-chat chat-m-message[timestamp="t_${timestamp}"]`).first().evaluate(async el => !!(await el.keyContainer)?.private)

test('same key answered twice: every successful yjs-received-key carries the stored container', { timeout: 180000 }, async () => {
  const { alice, bob, secret, request } = await setup('double-answer')
  // two answers before the cleanup removes the request
  await Promise.all([answerKeyRequest(alice.page, request.timestamp), answerKeyRequest(alice.page, request.timestamp)])
  await waitForMessage(bob.page, { timestamp: secret.timestamp, decrypted: true })
  const end = Date.now() + 15000
  let received = []
  while (Date.now() < end && (received = await bob.page.evaluate(() => window.__received)).length < 2) await new Promise(resolve => setTimeout(resolve, 300))
  await new Promise(resolve => setTimeout(resolve, 1500))
  received = await bob.page.evaluate(() => window.__received)
  assert.ok(received.length >= 2, 'bob got two yjs-received-key')
  assert.ok(received.filter(r => !r.error).every(r => r.hasPrivate), `every successful received-key has private (${JSON.stringify(received)})`)
  assert.equal(await messageKeyHasPrivate(bob.page, secret.timestamp), true, "the message's keyContainer keeps private")
  assert.deepEqual([...alice.errors, ...bob.errors], [], 'no page errors')
})

test('control: one answer → received-key and message keyContainer with private', { timeout: 180000 }, async () => {
  const { alice, bob, secret, request } = await setup('single-answer')
  await answerKeyRequest(alice.page, request.timestamp)
  await waitForMessage(bob.page, { timestamp: secret.timestamp, decrypted: true })
  await new Promise(resolve => setTimeout(resolve, 1500))
  const received = await bob.page.evaluate(() => window.__received)
  assert.ok(received.length >= 1 && received.every(r => !r.error && r.hasPrivate), `single receive has private (${JSON.stringify(received)})`)
  assert.equal(await messageKeyHasPrivate(bob.page, secret.timestamp), true)
  assert.deepEqual([...alice.errors, ...bob.errors], [], 'no page errors')
})
