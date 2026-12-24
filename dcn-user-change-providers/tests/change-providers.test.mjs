// Test for the change-providers user skill: alice connects a second y-websocket server, disconnects the first, and bob, only on the second
// server, gets her next message. Needs DCN_REPO (starts the second server).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, startYWebsocket, freePort, randomRoom, openRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { changeProviders } from '../scripts/change-providers.mjs'

let dcn, other
before(async () => {
  if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the second y-websocket)')
  dcn = await startLocalDcn()
  other = await startYWebsocket(process.env.DCN_REPO, await freePort())
})
after(async () => {
  await dcn?.close()
  other?.close()
})

test('connect a provider, disconnect another, set the list', { timeout: 180000 }, async () => {
  const room = randomRoom('providers')
  const alice = await dcn.open(room)
  // DCN keeps one URL per hostname (connect drops the same hostname, Providers.js:180): the second server goes in as 127.0.0.1
  other.url = other.url.replace('localhost', '127.0.0.1')
  const connected = await changeProviders(alice.page, { type: 'websocket', connect: other.url })
  assert.deepEqual(connected.websocketUrl.split(',').map(url => new URL(url).port).sort(), [new URL(dcn.websocketUrl).port, new URL(other.url).port].sort())
  const disconnected = await changeProviders(alice.page, { type: 'websocket', disconnect: dcn.websocketUrl })
  assert.deepEqual(disconnected.websocketUrl.split(',').map(url => new URL(url).port), [new URL(other.url).port])

  const bob = await openRoom(dcn.browser, { room, websocketUrl: other.url })
  const sent = await sendMessage(alice.page, 'over the second server', { noDefaultEncryption: true })
  assert.equal((await waitForMessage(bob.page, { timestamp: sent.timestamp })).text, 'over the second server')

  const reset = await changeProviders(alice.page, { type: 'websocket', set: [dcn.websocketUrl] })
  assert.deepEqual(reset.websocketUrl.split(',').map(url => new URL(url).port), [new URL(dcn.websocketUrl).port])
  await assert.rejects(changeProviders(alice.page, { type: 'websocket' }), /exactly one/)
  await assert.rejects(changeProviders(alice.page, { type: 'websocket', set: ['not a url'] }), /Invalid URL/) // DCN would drop it silently
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
