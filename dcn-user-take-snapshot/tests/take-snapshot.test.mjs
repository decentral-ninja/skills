// Test for the take-snapshot user skill: alice snapshots her room; the URL gets magnet + cid; unchanged room = same snapshot, a new
// message = a new one.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { takeSnapshot } from '../scripts/take-snapshot.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('take a snapshot: magnet and cid in the URL, new only after a change', { timeout: 180000 }, async () => {
  const room = randomRoom('snapshot')
  const alice = await dcn.open(room)
  await sendMessage(alice.page, 'in the snapshot', { noDefaultEncryption: true })
  const first = await takeSnapshot(alice.page)
  assert.match(first.magnet, /^magnet:\?xt=urn:btih:[0-9a-f]{40}/)
  assert.ok(first.cid)
  const url = new URL(alice.page.url())
  assert.deepEqual([url.searchParams.get('room'), url.searchParams.get('cid')], [room, first.cid])

  const again = await takeSnapshot(alice.page)
  assert.equal(again.cid, first.cid) // same Yjs state, same file

  await sendMessage(alice.page, 'after the snapshot', { noDefaultEncryption: true })
  const changed = await takeSnapshot(alice.page)
  assert.notEqual(changed.cid, first.cid)
  assert.deepEqual(alice.errors, [])
})
