// Test for the set-room-aka user skill: set the active room's aka (stored and shown in the room title), then clear it.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { setRoomAka } from '../scripts/set-room-aka.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('set and clear a room\'s aka name', { timeout: 180000 }, async () => {
  const room = randomRoom('aka')
  const alice = await dcn.open(room)
  assert.deepEqual(await setRoomAka(alice.page, 'our hideout'), { roomName: room, aka: 'our hideout' })
  await alice.page.waitForFunction(() => {
    const find = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'CHAT-A-ROOM-TITLE') return el; if (el.shadowRoot) { const f = find(el.shadowRoot); if (f) return f } } }
    const title = find(document)
    return (title?.shadowRoot || title)?.textContent?.includes('our hideout')
  }, null, { timeout: 10000 })
  assert.deepEqual(await setRoomAka(alice.page, ''), { roomName: room, aka: '' })
  await assert.rejects(setRoomAka(alice.page, 'x', { roomName: 'chat-never-visited' }), /unknown room/)
  assert.deepEqual(alice.errors, [])
})
