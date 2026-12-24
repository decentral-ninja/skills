// Test for the set-nickname user skill: alice sets a nickname, her next message carries it at bob.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { setNickname } from '../scripts/set-nickname.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('set the own nickname: shown at the other user', { timeout: 180000 }, async () => {
  const room = randomRoom('nickname')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const set = await setNickname(alice.page, 'alice-skill-test')
  assert.equal(set.nickname, 'alice-skill-test')
  assert.equal(set.attempts >= 1, true) // > 1: the first set got lost (own user entry not there yet, c-users.md: Mismatches)
  const sent = await sendMessage(alice.page, 'who am i', { noDefaultEncryption: true })
  assert.equal((await waitForMessage(bob.page, { timestamp: sent.timestamp })).nickname, 'alice-skill-test')
  await assert.rejects(setNickname(alice.page, ''), /empty nickname/)
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
