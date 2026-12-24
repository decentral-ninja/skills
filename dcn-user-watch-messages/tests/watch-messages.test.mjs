// Test for the watch-messages user skill: alice watches; older messages are not handed over; bob's messages (plain, reply, encrypted
// with a key alice lacks) and alice's own come once each, in order; a short page wait just waits again; break stops the watcher.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { watchMessages } from '../scripts/watch-messages.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('watch messages: each new one once, in order', { timeout: 180000 }, async () => {
  const room = randomRoom('watch')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  await sendMessage(bob.page, 'before the watch', { noDefaultEncryption: true })
  await new Promise(resolve => setTimeout(resolve, 50))

  const got = []
  const watching = (async () => {
    // wait: 2 s, so the test also passes through empty waits
    for await (const message of watchMessages(alice.page, { wait: 2000 })) {
      got.push(message)
      if (got.length === 4) break
    }
  })()

  await new Promise(resolve => setTimeout(resolve, 3000)) // one empty wait
  const first = await sendMessage(bob.page, 'one', { noDefaultEncryption: true })
  await sendMessage(bob.page, 'two', { noDefaultEncryption: true, replyTo: { timestamp: first.timestamp, uid: first.uid } })
  await generateKey(bob.page, { setActiveRoomDefaultKey: true })
  const secret = await sendMessage(bob.page, 'secret')
  await sendMessage(alice.page, 'mine', { noDefaultEncryption: true })
  await watching

  assert.deepEqual(got.map(message => message.timestamp), [...got.map(message => message.timestamp)].sort((a, b) => a - b))
  // plain: text; encrypted with a key alice lacks: decrypted false, keyEpoch of bob's key
  assert.deepEqual(got.map(message => message.encrypted && !message.decrypted ? `[${message.keyEpoch === secret.keyEpoch ? 'secret' : '?'}]` : message.text), ['one', 'two', '[secret]', 'mine'])
  assert.deepEqual(got[1].replyTo, { timestamp: first.timestamp, uid: first.uid })
  assert.deepEqual(got.map(message => message.isSelf), [false, false, false, true])
  assert.equal(new Set(got.map(message => `${message.timestamp}_${message.uid}`)).size, 4)
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
