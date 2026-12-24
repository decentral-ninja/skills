// Test for the read-messages user skill: bob reads alice's messages (plain, reply) with uid, isSelf and replyTo.
// Decrypting is covered by the key skills' tests (dcn-user-request-key: bob reads the message once he got the key).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { readMessages, waitForMessage } from '../scripts/read-messages.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('read messages: other user\'s plain messages and a reply, in order', { timeout: 180000 }, async () => {
  const room = randomRoom('read')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const first = await sendMessage(alice.page, 'first', { noDefaultEncryption: true })
  const second = await sendMessage(alice.page, 'second', { noDefaultEncryption: true, replyTo: first })

  const atBob = await waitForMessage(bob.page, { timestamp: second.timestamp })
  assert.equal(atBob.text, 'second')
  assert.equal(atBob.isSelf, false)
  assert.equal(atBob.encrypted, false)
  assert.deepEqual(atBob.replyTo, { timestamp: first.timestamp, uid: first.uid })

  const all = await readMessages(bob.page)
  assert.deepEqual(all.filter(message => message.uid === first.uid).map(message => message.text), ['first', 'second'])
  assert.deepEqual((await readMessages(bob.page, { since: first.timestamp })).map(message => message.timestamp), [second.timestamp])
  assert.equal((await readMessages(alice.page)).find(message => message.timestamp === first.timestamp).isSelf, true)
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})

test('wait for a message: started before it is sent (yjs-chat-update), and the timeout', { timeout: 180000 }, async () => {
  const room = randomRoom('wait')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  // bob waits first; the message does not exist yet, so only an event can resolve it
  const waiting = waitForMessage(bob.page, { text: 'sent later', isSelf: false }, { timeout: 30000 })
  await new Promise(resolve => setTimeout(resolve, 1500))
  const sent = await sendMessage(alice.page, 'sent later', { noDefaultEncryption: true })
  const found = await waiting
  assert.deepEqual([found.timestamp, found.uid], [sent.timestamp, sent.uid])
  await assert.rejects(waitForMessage(bob.page, { text: 'never sent' }, { timeout: 2000 }), /no message .* within 2000 ms/)
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})

test('copied encrypted message: decrypted but copied: true, the original not', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('read-copied'))
  await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const sent = await sendMessage(alice.page, 'only mine')
  // a bad actor (any room member, no key needed) copies the TextObj under another uid / timestamp: straight into chat-test-1, not a skill
  await alice.page.locator('chat-a-input').evaluate(async (el, timestamp) => {
    const { type } = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-doc', { detail: { command: 'getArray', arguments: ['chat-test-1'], resolve }, bubbles: true, cancelable: true, composed: true })))
    const original = type.toArray().find(t => t.timestamp === timestamp)
    type.push([{ ...original, uid: JSON.stringify({ epoch: 1, uuid: 'bad-actor' }), nickname: 'bad actor', timestamp: timestamp + 1 }])
  }, sent.timestamp)
  const messages = await readMessages(alice.page, { since: sent.timestamp - 1 })
  assert.deepEqual(messages.map(m => [m.timestamp, m.text, m.decrypted, m.copied]), [
    [sent.timestamp, 'only mine', true, false],
    [sent.timestamp + 1, 'only mine', true, true]
  ])
  assert.deepEqual(alice.errors, [])
})
