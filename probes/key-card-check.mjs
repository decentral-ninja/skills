// Probe: chat-m-key (Key.js) with a crafted key file. The upload path (KeysDialog #upload-key → yjs-set-key, acceptAnyKey)
// keeps the file's `private` part (Keys.js #setKey only fills gaps). Checks: forged origin.self (public name editable,
// "self made"), shared[].uid with ' into uid='…' (Key.js:487), page errors.
// Usage: node key-card-check.mjs [chromium|firefox] [base url, default http://localhost:4200]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const page = await (await browser.newContext()).newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
await page.goto(`${base}/?page=/chat&room=chat-random-room-${randomUUID()}`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
const ask = (name, detail = {}) => page.locator('chat-a-input').evaluate((el, { name, detail }) => new Promise(resolve => el.dispatchEvent(new CustomEvent(name, { detail: { resolve, ...detail }, bubbles: true, cancelable: true, composed: true }))), { name, detail })

// a valid key to borrow the jsonWebKey from, then a crafted file with a new epoch
const source = (await ask('yjs-set-new-key', { acceptAnyKey: true })).newKey
const epoch = JSON.stringify({ epoch: Date.now(), uuid: randomUUID() })
const uid = "u' onmouseover='self.pwned=1' a='"
const file = {
  key: { ...source.key, epoch },
  disabled: false,
  public: { name: 'crafted-file' },
  private: {
    name: 'crafted-file',
    origin: { room: 'chat-x', timestamp: Date.now(), self: true },
    shared: [{ uid, nickname: 'victim', room: 'chat-x', timestamp: Date.now() }]
  }
}
const result = await ask('yjs-set-key', { keyContainer: JSON.stringify(file), acceptAnyKey: true })
console.log('stored:', !result?.error, result?.message || '')
const stored = await ask('yjs-get-key', { epoch })
console.log('stored origin.self:', stored?.private?.origin?.self, '| stored shared[0].uid exact:', stored?.private?.shared?.[0]?.uid === uid)

await page.locator('chat-a-input').evaluate(el => document.body.dispatchEvent(new CustomEvent('keys-dialog-show-event', { detail: { command: 'show-modal' }, bubbles: true, cancelable: true, composed: true })))
await page.waitForTimeout(2000)
const card = page.locator(`chat-m-keys-dialog chat-m-key[epoch='${epoch}']`).first()
await card.scrollIntoViewIfNeeded()
await page.waitForTimeout(1500)
console.log('public name editable (forged self):', await card.locator('chat-a-key-name[public][is-editable]').count())
await card.locator('#shared summary').click()
await page.waitForTimeout(1500)
const nick = await card.locator('#shared chat-a-nick-name').evaluateAll(els => els.map(el => ({ uid: el.getAttribute('uid'), injected: el.hasAttribute('onmouseover') })))
console.log('shared nick names:', JSON.stringify(nick), '| uid exact:', nick.length > 0 && nick.every(n => n.uid === uid))
// download icon: two files (incl-private-data and public), then load the public one back into a fresh context
const files = []
page.on('download', download => files.push(download))
await card.locator('#download-icon').evaluate(el => el.click())
await page.waitForTimeout(2000)
const contents = []
for (const download of files) {
  const stream = await download.createReadStream()
  let text = ''
  for await (const chunk of stream) text += chunk
  contents.push({ name: download.suggestedFilename(), json: JSON.parse(text) })
}
console.log('downloads:', JSON.stringify(contents.map(c => ({ name: c.name, private: c.json.private === null ? null : typeof c.json.private }))))
const publicFile = contents.find(c => c.json.private === null)
if (publicFile) {
  const other = await (await browser.newContext()).newPage()
  await other.goto(`${base}/?page=/chat&room=chat-random-room-${randomUUID()}`)
  await other.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
  await other.waitForTimeout(8000)
  const askOther = (name, detail = {}) => other.locator('chat-a-input').evaluate((el, { name, detail }) => new Promise(resolve => el.dispatchEvent(new CustomEvent(name, { detail: { resolve, ...detail }, bubbles: true, cancelable: true, composed: true }))), { name, detail })
  const loaded = await askOther('yjs-set-key', { keyContainer: JSON.stringify(publicFile.json), acceptAnyKey: true })
  const back = await askOther('yjs-get-key', { epoch })
  console.log('public file loaded:', !loaded?.error, '| origin.self:', back?.private?.origin?.self, '| shared:', back?.private?.shared ?? null, '| public.name:', back?.public?.name)
}
console.log('window.pwned:', await page.evaluate(() => self.pwned ?? null), '| page errors:', JSON.stringify(errors))
await browser.close()
