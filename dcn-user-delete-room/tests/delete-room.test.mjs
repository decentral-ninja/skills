// Test for the delete-room user skill: alice leaves a room, deletes it from her list; the active room can't be deleted. Files: a pinned
// file survives the delete of its room, an unpinned one goes.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { enterRoom } from '../../dcn-user-enter-room/scripts/enter-room.mjs'
import { uploadFiles } from '../../dcn-user-upload-files/scripts/upload-files.mjs'
import { fileAction, waitFileDone } from '../../dcn-user-file-actions/scripts/file-actions.mjs'
import { deleteRoom } from '../scripts/delete-room.mjs'
import { randomBytes } from 'node:crypto'

let dcn
before(async () => { dcn = await startLocalDcn({ tracker: true }) })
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

// the OPFS containers of this device (c-webtorrent), by infoHash
const containers = page => page.locator('chat-m-rooms').evaluate(node => new Promise(resolve => node.dispatchEvent(new CustomEvent('webtorrent-get-all-torrent-containers', {
  detail: { resolve: all => Promise.resolve(all).then(all => resolve(Object.fromEntries((all || []).filter(c => c?.infoHash).map(c => [c.infoHash, { deleted: !!c.deleted, pinned: !!c.pinned }])))) },
  bubbles: true,
  cancelable: true,
  composed: true
}))))

// a pinned file survives the delete of its only room, an unpinned one goes (webtorrent e322fa7, Weedshaker 2026-12-26)
test('room delete: pinned file survives, unpinned file goes', { timeout: 240000 }, async () => {
  const first = randomRoom('delete-room-files')
  const alice = await dcn.open(first)
  const trackers = { webtorrentTrackers: [dcn.trackerUrl] }
  const kept = await uploadFiles(alice.page, [{ name: 'kept.bin', content: randomBytes(16 * 1024) }], { encrypt: false, ...trackers })
  const gone = await uploadFiles(alice.page, [{ name: 'gone.bin', content: randomBytes(16 * 1024) }], { encrypt: false, ...trackers })
  await waitFileDone(alice.page, kept.infoHash)
  await waitFileDone(alice.page, gone.infoHash)
  assert.equal((await fileAction(alice.page, kept.infoHash, 'pin')).pinned, true)

  await enterRoom(alice.page, randomRoom('delete-room-files-b'))
  assert.deepEqual(await deleteRoom(alice.page, [first]), { deleted: [first] })
  // c-webtorrent handles yjs-deleted-room without an answer event: check the containers until the unpinned one is gone (failure guard 30 s).
  // Gone = no container, or a `deleted: true` tombstone (removeEntry failed, e.g. a parallel save held the file: Webtorrent.js:876-882)
  const isGone = container => !container || container.deleted
  let state
  const end = Date.now() + 30000
  while (Date.now() < end) {
    state = await containers(alice.page)
    if (isGone(state[gone.infoHash.toLowerCase()])) break
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  assert.ok(isGone(state[gone.infoHash.toLowerCase()]), `unpinned file deleted with its room: ${JSON.stringify(state[gone.infoHash.toLowerCase()])}`)
  assert.deepEqual(state[kept.infoHash.toLowerCase()], { deleted: false, pinned: true }, 'pinned file kept')
  assert.deepEqual(alice.errors, [])
})
