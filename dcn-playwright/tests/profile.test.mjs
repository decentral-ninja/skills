// Test for openProfile: a persistent profile keeps the user's identity (uid), nickname and keys between runs; a fresh context doesn't.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startLocalDcn, randomRoom, openProfile } from '../scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { setNickname } from '../../dcn-user-set-nickname/scripts/set-nickname.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { readMessages } from '../../dcn-user-read-messages/scripts/read-messages.mjs'

let dcn
let dir
before(async () => {
  dcn = await startLocalDcn()
  dir = await mkdtemp(join(tmpdir(), 'dcn-profile-'))
})
after(async () => {
  await dcn?.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})

test('a persistent profile keeps uid, nickname and keys', { timeout: 180000 }, async () => {
  const room = randomRoom('profile')
  const options = { room, websocketUrl: dcn.websocketUrl, localOnly: true }
  let profile
  try {
    profile = await openProfile(dir, options)
    await setNickname(profile.page, 'profile-bot')
    const key = await generateKey(profile.page, { setActiveRoomDefaultKey: true })
    var sent = await sendMessage(profile.page, 'first run') // eslint-disable-line no-var
    assert.deepEqual(profile.errors, [])
    await profile.close()

    profile = await openProfile(dir, options)
    const again = await sendMessage(profile.page, 'second run')
    assert.equal(again.uid, sent.uid)
    assert.equal(again.keyEpoch, key.epoch) // the key and the room's default key survived
    // the nickname comes from the users map after the restart (async, slower under load): wait for it, up to 15 s
    let mine = []
    for (let i = 0; i < 30; i++) {
      mine = (await readMessages(profile.page)).filter(message => message.isSelf)
      if (mine.length === 2 && mine.every(message => message.nickname === 'profile-bot')) break
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    assert.deepEqual(mine.map(message => message.text), ['first run', 'second run']) // both decrypted with the kept key
    assert.deepEqual(mine.map(message => message.nickname), ['profile-bot', 'profile-bot']) // as the UI shows it (updatedNickname)
    assert.deepEqual(profile.errors, [])
  } finally {
    await profile?.close().catch(() => {}) // a persistent context left open keeps the test process alive
  }

  // a fresh context is a new user
  const stranger = await dcn.open(room)
  assert.notEqual((await sendMessage(stranger.page, 'new user', { noDefaultEncryption: true })).uid, sent.uid)
})
