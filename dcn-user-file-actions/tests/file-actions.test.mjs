// Test for the file-actions user skill: bob downloads alice's file, then pin, pause, resume, unpin, delete and restore it.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { uploadFiles } from '../../dcn-user-upload-files/scripts/upload-files.mjs'
import { fileAction, waitFileDone } from '../scripts/file-actions.mjs'

let dcn
before(async () => { dcn = await startLocalDcn({ tracker: true }) })
after(async () => { await dcn?.close() })

test('file actions: pin, pause, resume, unpin, delete, restore', { timeout: 300000 }, async () => {
  const room = randomRoom('file-actions')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const { infoHash } = await uploadFiles(alice.page, [{ name: 'act.bin', content: randomBytes(32 * 1024) }], { encrypt: false, webtorrentTrackers: [dcn.trackerUrl] })
  assert.equal((await waitFileDone(bob.page, infoHash)).done, true)

  assert.equal((await fileAction(bob.page, infoHash, 'pin')).pinned, true)
  assert.equal((await fileAction(bob.page, infoHash, 'pause')).paused, true)
  assert.equal((await fileAction(bob.page, infoHash, 'resume')).paused, false)
  assert.equal((await fileAction(bob.page, infoHash, 'unpin')).pinned, false)
  assert.equal((await fileAction(bob.page, infoHash, 'delete')).deleted, true)
  // restore by event right away; after a reload the file is back and complete
  assert.equal((await fileAction(bob.page, infoHash, 'restore')).deleted, false)
  await bob.page.reload()
  assert.equal((await waitFileDone(bob.page, infoHash)).done, true)
  // pause and pin need the file loaded in the view
  await assert.rejects(fileAction(alice.page, '0'.repeat(40), 'pause'), /no file view/)

  await assert.rejects(fileAction(bob.page, infoHash, 'burn'), /action is/)
  await assert.rejects(fileAction(bob.page, '0'.repeat(40), 'pin'), /no file view/)
  assert.deepEqual(alice.errors, [], 'alice page errors')
  assert.deepEqual(bob.errors, [], 'bob page errors')
})
