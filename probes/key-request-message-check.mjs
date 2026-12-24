// Probe: chat-a-key-request-message (KeyRequestMessage.js). Builds the element like Message.js:671 (template with the escaped key-request TextObj)
// and checks: known / unknown / self states, escaping of peer names, a TextObj without key, unknown uid on click,
// click → yjs-share-key + chat-add key-answer (chat-add caught on window and stopped, so nothing is sent),
// the once-listener after an early return, re-render on yjs-received-key, keyboard on the inner link, and the real hide rule (Message.js:385).
// Usage: node key-request-message-check.mjs [chromium|firefox] [base url, default http://localhost:4200]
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
const openDialogs = () => page.evaluate(() => { const found = []; const walk = root => root.querySelectorAll('*').forEach(node => { if (node.tagName === 'DIALOG' && node.open) found.push(node.getRootNode().host?.tagName); if (node.shadowRoot) walk(node.shadowRoot) }); walk(document); return found })
const closeDialogs = async () => { for (let i = 0; i < 3 && (await openDialogs()).length; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(500) } }
await closeDialogs()
const ask = (name, detail = {}) => page.locator('chat-a-input').evaluate((el, { name, detail }) => new Promise(resolve => el.dispatchEvent(new CustomEvent(name, { detail: { resolve, ...detail }, bubbles: true, cancelable: true, composed: true }))), { name, detail })
const send = (name, detail = {}) => page.locator('chat-a-input').evaluate((el, { name, detail }) => el.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, cancelable: true, composed: true })), { name, detail })
await send('chat-add', { input: { value: 'load message modules' } })
await page.waitForFunction(() => !!customElements.get('chat-a-key-request-message'), null, { timeout: 30000 })

const key = (await ask('yjs-set-new-key', { acceptAnyKey: true })).newKey
await ask('yjs-set-key-public-name', { epoch: key.key.epoch, propertyValue: 'own <b>pub</b>' }).catch(() => {})
const ownUid = (await ask('yjs-get-user')).user?.uid
console.log('own uid found:', !!ownUid)

// build like Message.js:671, inside a wrapper in o-body so it is visible and focusable
// the element asks c-keys / c-users with bubbling events, so it sits next to chat-a-input (inside the controllers)
await page.evaluate(() => { self.probeFind = id => { const walk = root => { for (const node of root.querySelectorAll('*')) { if (node.id === id) return node; if (node.shadowRoot) { const found = walk(node.shadowRoot); if (found) return found } } return null }; return walk(document) } })
const build = (textObj, attributes = 'unknown') => page.locator('chat-a-input').evaluate((input, { textObj, attributes }) => new Promise(resolve => {
  const json = JSON.stringify(textObj).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const div = document.createElement('div')
  div.innerHTML = `<chat-a-key-request-message ${attributes}><template>${json}</template></chat-a-key-request-message>`
  input.before(div)
  const el = div.firstElementChild
  el.id = 'probe-' + Math.random().toString(36).slice(2)
  setTimeout(() => resolve(el.id), 1500)
}), { textObj, attributes })
const inspect = id => page.evaluate(id => {
  const el = self.probeFind(id)
  const section = el?.root?.querySelector('section')
  return {
    text: section?.textContent.replace(/\s+/g, ' ').trim(),
    elements: section ? Array.from(section.querySelectorAll('p *')).map(node => node.tagName) : null,
    attrs: ['unknown', 'answered', 'self'].filter(name => el?.hasAttribute(name)),
    pointerEvents: el ? getComputedStyle(el).pointerEvents : null
  }
}, id)
const request = (epoch, extra = {}) => ({ type: 'key-request', uid: ownUid, timestamp: Date.now(), key: { public: { name: 'req <i>name</i>' }, epoch }, ...extra })
const unknownEpoch = JSON.stringify({ epoch: Date.now(), uuid: randomUUID() })

console.log('known key:', JSON.stringify(await inspect(await build(request(key.key.epoch)))))
console.log('unknown key:', JSON.stringify(await inspect(await build(request(unknownEpoch)))))
console.log('isSelf:', JSON.stringify(await inspect(await build(request(key.key.epoch, { isSelf: true })))))
console.log('answered attribute:', JSON.stringify(await inspect(await build(request(key.key.epoch), 'unknown answered'))))
let before = errors.length
console.log('no key:', JSON.stringify(await inspect(await build({ type: 'key-request', uid: ownUid, timestamp: 1, public: { name: 'x' } }))), '| new page errors:', JSON.stringify(errors.slice(before)))

// click: catch chat-add (stop), watch yjs-share-key / yjs-get-user (pass through)
await page.evaluate(() => {
  self.caught = []
  window.addEventListener('chat-add', event => { if (event.composedPath()[0]?.id?.startsWith('probe-')) { self.caught.push({ name: 'chat-add', detail: event.detail }); event.stopImmediatePropagation() } }, { capture: true })
  for (const name of ['yjs-share-key', 'yjs-get-user']) window.addEventListener(name, event => { if (event.composedPath()[0]?.id?.startsWith('probe-')) self.caught.push({ name, detail: { uid: event.detail.uid, hasPublicKey: !!event.detail.publicKey } }) }, { capture: true })
})
const summary = () => page.evaluate(() => self.caught.map(({ name, detail }) => name === 'chat-add' ? { name, type: detail.type, keyName: detail.keyName, keyEpochOk: !!detail.keyEpoch, sharedEncrypted: !!detail.sharedEncrypted, receiverUid: detail.receiver?.uid, replyTo: Object.keys(detail.replyToTextObj || {}) } : { name, ...detail }))
const clickId = await build(request(key.key.epoch))
await page.evaluate(id => self.probeFind(id).click(), clickId)
await page.waitForTimeout(1500)
console.log('click (own uid as requester):', JSON.stringify(await summary()), '|', JSON.stringify(await inspect(clickId)))
await page.evaluate(() => { self.caught = [] })
await page.evaluate(id => self.probeFind(id).click(), clickId)
await page.waitForTimeout(800)
console.log('second click:', JSON.stringify(await summary()))

// unknown uid: yjs-get-user answers no user
await page.evaluate(() => { self.caught = [] })
before = errors.length
const ghostId = await build(request(key.key.epoch, { uid: 'ghost-' + Date.now() }))
await page.evaluate(id => self.probeFind(id).click(), ghostId)
await page.waitForTimeout(1500)
console.log('click, unknown uid:', JSON.stringify(await summary()), '| new page errors:', JSON.stringify(errors.slice(before)))

// once listener: click while unknown (el.click ignores pointer-events), then the key arrives → click again
await page.evaluate(() => { self.caught = [] })
const lateEpoch = JSON.stringify({ epoch: Date.now(), uuid: randomUUID() })
const lateId = await build(request(lateEpoch))
await page.evaluate(id => self.probeFind(id).click(), lateId)
const lateKey = (await ask('yjs-set-new-key', { acceptAnyKey: true })).newKey
// fake a yjs-received-key for lateEpoch with the new key container but the requested epoch
await page.evaluate(({ id, container }) => { (self.Environment?.activeRoute || document.body).dispatchEvent(new CustomEvent('yjs-received-key', { detail: { decrypted: container }, bubbles: true, composed: true })) }, { id: lateId, container: { ...lateKey, key: { ...lateKey.key, epoch: lateEpoch } } })
await page.waitForTimeout(800)
console.log('after yjs-received-key:', JSON.stringify(await inspect(lateId)))
await page.evaluate(id => self.probeFind(id).click(), lateId)
await page.waitForTimeout(1500)
console.log('click after early return:', JSON.stringify(await summary()))

// keyboard: inner link
await closeDialogs()
await page.evaluate(() => { self.caught = [] })
const keyId = await build(request(key.key.epoch))
const focused = await page.evaluate(id => { const el = self.probeFind(id); const a = el.root.querySelector('section > a'); a.focus(); return { hostTabIndex: el.tabIndex, linkFocused: el.root.activeElement === a } }, keyId)
await page.keyboard.press('Enter')
await page.waitForTimeout(1500)
console.log('keyboard:', JSON.stringify(focused), '| Enter events:', JSON.stringify((await summary()).map(c => c.name)))

// real hide rule: a key-request of someone else for a key I don't have
await send('chat-add', { type: 'key-request', noDefaultEncryption: true, key: { public: { name: 'probe-unknown' }, epoch: unknownEpoch }, replyToTextObj: { uid: 'x', timestamp: 1 } })
await page.waitForTimeout(2500)
console.log('own real key-request (unknown key):', JSON.stringify(await page.locator('chat-m-message', { has: page.locator('chat-a-key-request-message') }).last().evaluate(el => ({ self: el.hasAttribute('self'), display: getComputedStyle(el).display, text: el.root.querySelector('chat-a-key-request-message')?.root?.querySelector('section')?.textContent.replace(/\s+/g, ' ').trim() }))))

console.log('window.pwned:', await page.evaluate(() => self.pwned ?? null), '| page errors:', JSON.stringify(errors))
await browser.close()
