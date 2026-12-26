// Test: set-keep-alive against DCN's own y-websocket (local, persistence in a temp folder).
// Run: DCN_URL=http://localhost:4200 DCN_REPO=<website> node --test tests/set-keep-alive.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { readMessages, waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { setKeepAlive, keepAliveHref } from '../scripts/set-keep-alive.mjs'

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

test('keepAliveHref: sets the param on the matching provider only', () => {
  const list = 'wss://a.example/?keep-alive=86400000,wss://b.example/'
  assert.equal(keepAliveHref(list, { provider: 'b.example', keepAlive: 3600000 }), 'wss://b.example/?keep-alive=3600000')
  assert.equal(keepAliveHref(list, { provider: 'wss://a.example', keepAlive: 0 }), 'wss://a.example/?keep-alive=0')
  assert.throws(() => keepAliveHref(list, { provider: 'c.example', keepAlive: 1 }), /not a connected websocket provider/)
})

test('set keep-alive: one URL per host with the new param, the room still syncs', async () => {
  const dcn = await startLocalDcn()
  try {
    const room = randomRoom('keep-alive')
    const alice = await dcn.open(room)
    const bob = await dcn.open(room)
    const { websocketUrl, href } = await setKeepAlive(alice.page, { provider: dcn.websocketUrl, keepAlive: 3600000 })
    const sameHost = websocketUrl.split(',').filter(urlStr => new URL(urlStr).hostname === new URL(dcn.websocketUrl).hostname)
    assert.deepEqual(sameHost, [href])
    assert.equal(new URL(href).searchParams.get('keep-alive'), '3600000')
    const sent = await sendMessage(alice.page, 'after keep-alive change')
    await waitForMessage(bob.page, { timestamp: sent.timestamp })
    assert.deepEqual([...alice.errors, ...bob.errors], [])
  } finally {
    await dcn.close()
  }
})

// the last connection sets it: bob joins with the default, alice connects again with 0 afterwards, so 0 counts when both have left
test('room lifetime: keep-alive 0 drops the room when the last client leaves, the default keeps it', async () => {
  const dcn = await startLocalDcn()
  try {
    for (const keepAlive of [0, undefined]) {
      const room = randomRoom('keep-alive-life')
      const alice = await dcn.open(room)
      const bob = await dcn.open(room)
      if (keepAlive !== undefined) await setKeepAlive(alice.page, { provider: dcn.websocketUrl, keepAlive })
      const sent = await sendMessage(alice.page, `kept? ${keepAlive}`)
      await waitForMessage(bob.page, { timestamp: sent.timestamp })
      await alice.context.close()
      await bob.context.close()
      await sleep(2000) // the server handles the closed sockets
      const carol = await dcn.open(room) // fresh context: no IndexedDB, no peers online, only the server can have the room
      await sleep(3000) // sync from the server, if it still has the doc
      const found = (await readMessages(carol.page)).some(message => message.timestamp === sent.timestamp)
      assert.equal(found, keepAlive === undefined, `keep-alive ${keepAlive}: message ${found ? 'still there' : 'gone'}`)
      await carol.context.close()
    }
  } finally {
    await dcn.close()
  }
})
