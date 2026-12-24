// Test for the delete-room user skill: alice leaves a room, deletes it from her list; the active room can't be deleted.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { enterRoom } from '../../dcn-user-enter-room/scripts/enter-room.mjs'
import { deleteRoom } from '../scripts/delete-room.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('delete a visited room; not the active one', { timeout: 180000 }, async () => {
  const first = randomRoom('delete-room-a')
  const second = randomRoom('delete-room-b')
  const alice = await dcn.open(first)
  await enterRoom(alice.page, second)
  await assert.rejects(deleteRoom(alice.page, [second]), /not the active room/)
  await assert.rejects(deleteRoom(alice.page, ['chat-never-visited']), /unknown rooms/)
  assert.deepEqual(await deleteRoom(alice.page, [first]), { deleted: [first] })
  assert.deepEqual(alice.errors, [])
})
