// Test for the mute-notifications user skill: mute and unmute the room and a provider hostname.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { muteNotifications } from '../scripts/mute-notifications.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('mute and unmute a room and a provider', { timeout: 240000 }, async () => {
  const room = randomRoom('mute')
  const alice = await dcn.open(room)
  assert.equal((await muteNotifications(alice.page, { roomName: room })).roomNames.includes(room), true)
  assert.equal((await muteNotifications(alice.page, { mute: false, roomName: room })).roomNames.includes(room), false)
  assert.equal((await muteNotifications(alice.page, { hostname: 'localhost' })).hostnames.includes('localhost'), true)
  assert.equal((await muteNotifications(alice.page, { mute: false, hostname: 'localhost' })).hostnames.includes('localhost'), false)
  await assert.rejects(muteNotifications(alice.page, {}), /exactly one/)
  assert.deepEqual(alice.errors, [])
})
