// Test for the set-default-key user skill: switch between two keys and unset; each next message follows the default key.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { setDefaultKey } from '../scripts/set-default-key.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('change the room\'s default key and unset it', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('default-key'))
  const first = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const second = await generateKey(alice.page)

  assert.deepEqual(await setDefaultKey(alice.page, second.epoch), { epoch: second.epoch })
  assert.equal((await sendMessage(alice.page, 'with the second key')).keyEpoch, second.epoch)
  assert.deepEqual(await setDefaultKey(alice.page, first.epoch), { epoch: first.epoch })
  assert.equal((await sendMessage(alice.page, 'with the first key')).keyEpoch, first.epoch)
  assert.deepEqual(await setDefaultKey(alice.page, ''), { epoch: null })
  assert.equal((await sendMessage(alice.page, 'plain again')).encrypted, false)
  // an explicit key still wins over "no default"
  assert.equal((await sendMessage(alice.page, 'explicit key', { encrypt: second.epoch })).keyEpoch, second.epoch)

  await assert.rejects(setDefaultKey(alice.page, 'no-such-epoch'), /no key with epoch/)
  assert.deepEqual(alice.errors, [])
})
