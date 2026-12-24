// Test for the share-provider user skill: alice shares her y-websocket server, bob gets the share-provider message.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { shareProvider } from '../scripts/share-provider.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('share a provider in the chat', { timeout: 180000 }, async () => {
  const room = randomRoom('share-provider')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const shared = await shareProvider(alice.page, { type: 'websocket', url: dcn.websocketUrl })
  assert.equal(shared.text, `websocket<>${new URL(dcn.websocketUrl).origin}`)
  assert.equal(shared.id, 'p_localhost')
  const atBob = await waitForMessage(bob.page, { timestamp: shared.timestamp })
  assert.equal(atBob.type, 'share-provider')
  assert.equal(atBob.text, shared.text)
  await assert.rejects(shareProvider(alice.page, { type: 'ftp', url: dcn.websocketUrl }), /type is/)
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
