// Test for the rename-key user skill: private and public name of an own key.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { renameKey } from '../scripts/rename-key.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('rename a key: private and public name', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('rename-key'))
  const { epoch } = await generateKey(alice.page)
  assert.equal((await renameKey(alice.page, epoch, 'only-mine')).privateName, 'only-mine')
  const renamed = await renameKey(alice.page, epoch, 'alice-team', { which: 'public' })
  assert.equal(renamed.publicName, 'alice-team')
  assert.equal(renamed.privateName, 'only-mine') // adjustRandomNames only touches a still random private name
  await assert.rejects(renameKey(alice.page, epoch, ''), /empty name/)
  assert.deepEqual(alice.errors, [])
})
