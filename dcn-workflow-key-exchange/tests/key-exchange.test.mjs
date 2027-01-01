// dcn-workflow-key-exchange: alice (owner) and bob (requester), each in their own browser context, local DCN only (startLocalDcn).
// roundtrip: bob reads the secret. refused: allow() says no, bob never gets the key. forged: carol's explanation points to alice's
// secret, bob's part refuses to follow it.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { keyExchange, keyExchangeOwner, keyExchangeRequester } from '../scripts/key-exchange.mjs'

const TEXT = 'the secret for bob'
const EXPLAIN = 'Encrypted message above: request the key to read it.'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

async function users (label, count) {
  const room = randomRoom(label)
  const list = []
  for (let i = 0; i < count; i++) list.push(await dcn.open(room))
  return list
}
const close = async list => {
  const errors = list.flatMap(user => user.errors)
  for (const user of list) await user.context.close()
  assert.deepEqual(errors, [], 'page errors')
}

test('roundtrip: alice allows bob, bob reads the secret', { timeout: 180000 }, async () => {
  const [alice, bob] = await users('kx-roundtrip', 2)
  const hi = await sendMessage(bob.page, 'hi from bob')
  await waitForMessage(alice.page, { timestamp: hi.timestamp })
  const result = await keyExchange({ owner: alice.page, requester: bob.page, text: TEXT, explain: EXPLAIN, allow: request => request.uid === hi.uid })
  console.log(JSON.stringify(result))
  assert.equal(result.owner.answered, true)
  assert.equal(result.owner.request.uid, hi.uid)
  assert.equal(result.requester.text, TEXT)
  assert.deepEqual(result.requester.secret, result.owner.secret)
  await close([alice, bob])
})

test('refused: allow says no, the key does not leave', { timeout: 180000 }, async () => {
  const [alice, bob] = await users('kx-refused', 2)
  const [owner, requester] = await Promise.allSettled([
    keyExchangeOwner(alice.page, { text: TEXT, explain: EXPLAIN, allow: () => false }),
    keyExchangeRequester(bob.page, { explain: EXPLAIN, timeout: 20000 })
  ])
  console.log(JSON.stringify({ owner: owner.value, requester: requester.reason?.message }))
  assert.equal(owner.status, 'fulfilled')
  assert.equal(owner.value.answered, false)
  assert.equal(requester.status, 'rejected', 'bob waits in vain')
  assert.match(requester.reason.message, /decrypted":true/)
  await close([alice, bob])
})

test('forged: carol\'s explanation points to alice\'s secret, bob does not follow', { timeout: 180000 }, async () => {
  const [alice, bob, carol] = await users('kx-forged', 3)
  const key = await generateKey(alice.page)
  const secret = await sendMessage(alice.page, TEXT, { encrypt: key.epoch })
  await waitForMessage(carol.page, { timestamp: secret.timestamp })
  await sendMessage(carol.page, EXPLAIN, { replyTo: secret, noDefaultEncryption: true })
  await assert.rejects(keyExchangeRequester(bob.page, { explain: EXPLAIN, timeout: 30000 }), /another sender/)
  await close([alice, bob, carol])
})
