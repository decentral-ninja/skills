// Test for the send-message user skill: alice sends and replies, bob (second user, same room) renders both.
// usage: DCN_URL=http://localhost:4200 DCN_REPO=/path/to/website node --test dcn-user-send-message/tests/
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../scripts/send-message.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('send a message and a reply: own TextObj from c-chat, rendered at the other user', { timeout: 180000 }, async () => {
  const room = randomRoom('send')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const text = `hello from the send-message test ${Date.now()}`

  const sent = await sendMessage(alice.page, text, { noDefaultEncryption: true })
  assert.equal(typeof sent.timestamp, 'number')
  assert.equal(sent.encrypted, false)
  await alice.page.locator(`m-chat chat-m-message[timestamp="t_${sent.timestamp}"]`).waitFor({ state: 'attached', timeout: 30000 })
  const atBob = bob.page.locator(`m-chat chat-m-message[timestamp="t_${sent.timestamp}"]`)
  await atBob.waitFor({ state: 'attached', timeout: 60000 })
  const bobTextObj = await atBob.evaluate(async el => { const textObj = await el.textObj; return { text: textObj.text, uid: textObj.uid, isSelf: textObj.isSelf } })
  assert.deepEqual(bobTextObj, { text, uid: sent.uid, isSelf: false })

  // bob replies to alice's message
  const reply = await sendMessage(bob.page, 'a reply', { noDefaultEncryption: true, replyTo: sent })
  const replyAtAlice = alice.page.locator(`m-chat chat-m-message[timestamp="t_${reply.timestamp}"]`)
  await replyAtAlice.waitFor({ state: 'attached', timeout: 60000 })
  assert.deepEqual(await replyAtAlice.evaluate(async el => (await el.textObj).replyTo), { timestamp: sent.timestamp, uid: sent.uid })

  // noDeleteAnimation: the TextObj carries it, chat-m-message gets the attribute (no 3 s delete animation)
  // sendNotifications: false (a progress message): the TextObj carries false; a normal message keeps true
  const quick = await sendMessage(alice.page, 'gone at once when deleted', { noDefaultEncryption: true, noDeleteAnimation: true, sendNotifications: false })
  const quickEl = alice.page.locator(`m-chat chat-m-message[timestamp="t_${quick.timestamp}"]`)
  await quickEl.waitFor({ state: 'attached', timeout: 30000 })
  assert.equal(await quickEl.evaluate(el => el.hasAttribute('no-delete-animation')), true)
  assert.equal(await quickEl.evaluate(async el => (await el.textObj).sendNotifications), false)
  assert.equal(await replyAtAlice.evaluate(async el => (await el.textObj).sendNotifications), true)

  await assert.rejects(sendMessage(alice.page, ''), /empty text/)
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
