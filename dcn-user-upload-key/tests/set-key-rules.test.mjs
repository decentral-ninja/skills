// c-keys #setKey rules (Keys.js:399, #acceptKeyFrom :961) behind every key upload: epoch regex, acceptAnyKey, whitelist with and without a
// sample, whitelist `remove`. Fresh throwaway AES-GCM keys made in the test page; only { error, message, held } goes back to Node.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

function checkInDcn (node) {
  const ask = (name, detail = {}) => new Promise(resolve => node.dispatchEvent(new CustomEvent(name, { detail: { ...detail, resolve }, bubbles: true, cancelable: true, composed: true })))
  const freshKey = async epoch => ({ key: { epoch, jsonWebKey: await crypto.subtle.exportKey('jwk', await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])) } })
  const setKey = async (epoch, detail = {}) => {
    const r = await ask('yjs-set-key', { keyContainer: await freshKey(epoch), ...detail })
    return { error: !!r?.error, message: r?.message || null, held: !!(await ask('yjs-get-key', { epoch })) }
  }
  const id = () => crypto.randomUUID()
  return (async () => {
    const out = {}
    const gen = await ask('yjs-set-new-key', {})
    out.generate = { error: !!gen?.error, held: !!(await ask('yjs-get-key', { epoch: gen?.newKey?.key?.epoch })) }
    out.uploadNoFlag = await setKey(`e-${id()}`)
    out.uploadAcceptAny = await setKey(`e-${id()}`, { acceptAnyKey: true })
    const wl = `e-${id()}`
    await ask('yjs-accept-key-from', { command: 'set', keyEpochs: [[wl, '']] })
    out.whitelisted = await setKey(wl)
    // the sample is encrypted with the generated key: a fresh key under a whitelisted epoch must not decrypt it
    const sample = (await ask('yjs-encrypt', { text: 'sample', key: gen.newKey })).encrypted
    const wls = `e-${id()}`
    await ask('yjs-accept-key-from', { command: 'set', keyEpochs: [[wls, JSON.stringify(sample)]] })
    out.whitelistedWrongSample = await setKey(wls)
    out.craftedHtml = await setKey('<img src=x onerror=alert(1)>', { acceptAnyKey: true })
    out.craftedSpace = await setKey('a b', { acceptAnyKey: true })
    out.realFormat = await setKey(JSON.stringify({ epoch: String(Date.now()), uuid: id() }), { acceptAnyKey: true })
    out.numberEpoch = await setKey(123456, { acceptAnyKey: true })
    const removed = `e-${id()}`
    await ask('yjs-accept-key-from', { command: 'set', keyEpochs: [[removed, '']] })
    await ask('yjs-accept-key-from', { command: 'remove', keyEpochs: [[removed, '']] })
    out.removed = await setKey(removed)
    return out
  })()
}

test('#setKey: epoch regex, acceptAnyKey and whitelist rules', { timeout: 120000 }, async () => {
  const u = await dcn.open(randomRoom('set-key-rules'))
  const r = await u.page.locator('chat-a-input').first().evaluate(checkInDcn)
  assert.deepEqual(r.generate, { error: false, held: true })
  assert.match(r.uploadNoFlag.message || '', /not listed/)
  assert.equal(r.uploadNoFlag.held, false)
  assert.equal(r.uploadAcceptAny.held, true)
  assert.equal(r.whitelisted.held, true)
  assert.match(r.whitelistedWrongSample.message || '', /does not decrypt/)
  assert.equal(r.whitelistedWrongSample.held, false)
  for (const crafted of ['craftedHtml', 'craftedSpace', 'numberEpoch']) {
    assert.match(r[crafted].message || '', /Invalid key epoch/, crafted)
    assert.equal(r[crafted].held, false, crafted)
  }
  assert.equal(r.realFormat.held, true)
  assert.match(r.removed.message || '', /not listed/)
  assert.equal(r.removed.held, false)
  assert.deepEqual(u.errors, [], 'page errors')
})
