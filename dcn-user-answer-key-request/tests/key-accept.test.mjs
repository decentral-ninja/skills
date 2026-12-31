// Key accept rules (c-keys #setKey whitelist, Keys.js:399): A owns key K and posts with it, B (persistent profile, can go offline) requests K,
// C is a third peer and attacker. B must take K from A's answer, also after being offline, and refuse unrequested or fake keys.
// The verdict is B's own `yjs-received-key` (molecules/Chat.js:588 dispatches it). Only epochs and booleans go back to Node.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startLocalDcn, randomRoom, openProfile } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { requestKey } from '../../dcn-user-request-key/scripts/request-key.mjs'
import { answerKeyRequest } from '../scripts/answer-key-request.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

function askInDcn (node, { name, detail }) {
  return new Promise(resolve => node.dispatchEvent(new CustomEvent(name, { detail: { ...detail, resolve }, bubbles: true, cancelable: true, composed: true })))
}
const holdsKey = (page, epoch) => page.locator('chat-a-input').first().evaluate(askInDcn, { name: 'yjs-get-key', detail: { epoch } }).then(Boolean)

// B: the next own yjs-received-key; answers for others come as decryptionError and are skipped
function nextReceivedKeyInDcn (node, timeout) {
  const target = self.Environment?.activeRoute || document.body
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { target.removeEventListener('yjs-received-key', listener); reject(new Error('no yjs-received-key')) }, timeout)
    const listener = event => {
      if (event.detail?.decryptionError) return
      clearTimeout(timer)
      target.removeEventListener('yjs-received-key', listener)
      resolve({ error: !!event.detail?.error, message: event.detail?.message || null })
    }
    target.addEventListener('yjs-received-key', listener)
  })
}
const nextReceivedKey = page => page.locator('chat-a-input').first().evaluate(nextReceivedKeyInDcn, 60000)

// C, the attacker: sends its own key `epoch` as key-answer to the author of the target message, optionally under a forged epoch (KeyRequestMessage.js:24 steps)
function pushKeyInDcn (messageEl, { epoch, asEpoch }) {
  const ask = (name, detail = {}) => new Promise(resolve => messageEl.dispatchEvent(new CustomEvent(name, { detail: { ...detail, resolve }, bubbles: true, cancelable: true, composed: true })))
  return messageEl.textObj.then(async textObj => {
    const own = await ask('yjs-get-key', { epoch })
    const key = asEpoch ? { ...own, key: { ...own.key, epoch: asEpoch } } : own
    const { user } = await ask('yjs-get-user', { uid: textObj.uid })
    const shared = await ask('yjs-share-key', { key, publicKey: JSON.parse(user.publicKey384 || user.publicKey) })
    if (shared?.error) throw new Error('share failed')
    messageEl.dispatchEvent(new CustomEvent('chat-add', {
      detail: { type: 'key-answer', noDefaultEncryption: true, sharedEncrypted: shared.encrypted, keyName: key.public.name, keyEpoch: key.key.epoch, receiver: user, replyToTextObj: textObj },
      bubbles: true, cancelable: true, composed: true
    }))
    return true
  })
}
const pushKey = (page, timestamp, options) => page.locator(`m-chat chat-m-message[timestamp="t_${Number(timestamp)}"]`).first().evaluate(pushKeyInDcn, options)

/** A with K and a message encrypted with K, C (unless withoutC), B on a persistent profile */
async function setup (label, { withoutC = false } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'dcn-key-accept-'))
  const room = randomRoom(label)
  const openB = () => openProfile(dir, { room, websocketUrl: dcn.websocketUrl, localOnly: true })
  const a = await dcn.open(room)
  const c = withoutC ? null : await dcn.open(room)
  const s = { a, c, b: await openB(), dir, errors: [] }
  s.reopenB = async () => { s.errors.push(...s.b.errors); await s.b.close(); s.b = null }
  s.openB = async () => { s.b = await openB() }
  s.k = await generateKey(a.page, { setActiveRoomDefaultKey: true })
  s.secret = await sendMessage(a.page, 'secret for B')
  await waitForMessage(s.b.page, { timestamp: s.secret.timestamp })
  s.done = async () => {
    const errors = [...s.errors, ...a.errors, ...(c?.errors || []), ...(s.b?.errors || [])]
    await s.b?.close()
    await rm(dir, { recursive: true, force: true })
    assert.deepEqual(errors, [], 'page errors')
  }
  return s
}

async function requestAnswerDecrypt (s, { offline = false } = {}) {
  const request = await requestKey(s.b.page, s.secret.timestamp)
  await waitForMessage(s.a.page, { timestamp: request.timestamp })
  if (offline) await s.reopenB()
  await answerKeyRequest(s.a.page, request.timestamp)
  if (offline) await s.openB()
  assert.equal((await waitForMessage(s.b.page, { timestamp: s.secret.timestamp, decrypted: true })).text, 'secret for B')
  assert.equal(await holdsKey(s.b.page, s.k.epoch), true)
}

test('roundtrip: B requests K, A answers, B decrypts', { timeout: 180000 }, async () => {
  const s = await setup('accept-roundtrip')
  await requestAnswerDecrypt(s)
  await s.done()
})

test('unrequested: B refuses a valid key C pushes without a request', { timeout: 180000 }, async () => {
  const s = await setup('accept-unrequested')
  const hi = await sendMessage(s.b.page, 'hi from B')
  await waitForMessage(s.c.page, { timestamp: hi.timestamp })
  const k2 = await generateKey(s.c.page)
  const verdict = nextReceivedKey(s.b.page)
  await pushKey(s.c.page, hi.timestamp, { epoch: k2.epoch })
  assert.match((await verdict).message || '', /not listed/)
  assert.equal(await holdsKey(s.b.page, k2.epoch), false)
  await s.done()
})

test('fake: B refuses C\'s own key under K\'s epoch, then takes A\'s real answer', { timeout: 180000 }, async () => {
  const s = await setup('accept-fake')
  const request = await requestKey(s.b.page, s.secret.timestamp)
  await waitForMessage(s.c.page, { timestamp: request.timestamp })
  const k2 = await generateKey(s.c.page)
  const verdict = nextReceivedKey(s.b.page)
  await pushKey(s.c.page, request.timestamp, { epoch: k2.epoch, asEpoch: s.k.epoch })
  assert.match((await verdict).message || '', /does not decrypt/)
  assert.equal(await holdsKey(s.b.page, s.k.epoch), false)
  await waitForMessage(s.a.page, { timestamp: request.timestamp })
  await answerKeyRequest(s.a.page, request.timestamp)
  assert.equal((await waitForMessage(s.b.page, { timestamp: s.secret.timestamp, decrypted: true })).text, 'secret for B')
  await s.done()
})

test('offline: B is away while A answers (C online), B takes K when back', { timeout: 180000 }, async () => {
  const s = await setup('accept-offline')
  await requestAnswerDecrypt(s, { offline: true })
  await s.done()
})

test('offline without C: the same, control run', { timeout: 180000 }, async () => {
  const s = await setup('accept-offline-noc', { withoutC: true })
  await requestAnswerDecrypt(s, { offline: true })
  await s.done()
})
