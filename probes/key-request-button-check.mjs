// Probe: chat-a-key-request-button (KeyRequestButton.js). Builds the button like Message.js:653 does (template with the escaped textObj JSON)
// and checks: rendered text, the peer ciphertext sink (:164, first 10 chars raw), a textObj without encrypted.key, the click details
// (chat-add key-request + yjs-accept-key-from, both caught on window and stopped), the requested state, keyboard (inner <a href=#>).
// Usage: node key-request-button-check.mjs [chromium|firefox] [base url, default http://localhost:4200]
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
await page.keyboard.press('Escape') // nickname modal of a fresh user
const send = (name, detail = {}) => page.locator('chat-a-input').evaluate((el, { name, detail }) => el.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, cancelable: true, composed: true })), { name, detail })
await send('chat-add', { input: { value: 'load message modules' } })
await page.waitForFunction(() => !!customElements.get('chat-a-key-request-button'), null, { timeout: 30000 })

// build a button like Message.js:653 (escapeHTML of the JSON → entities in the template, decoded by textContent)
const build = (textObj, attributes = '') => page.evaluate(({ textObj, attributes }) => new Promise(resolve => {
  const json = JSON.stringify(textObj).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const div = document.createElement('div')
  div.innerHTML = `<chat-a-key-request-button ${attributes}><template>${json}</template></chat-a-key-request-button>`
  document.body.appendChild(div)
  const el = div.firstElementChild
  el.id = 'probe-' + Math.random().toString(36).slice(2)
  setTimeout(() => resolve(el.id), 1500)
}), { textObj, attributes })
const inspect = id => page.evaluate(id => {
  const el = document.getElementById(id)
  const section = el?.root?.querySelector('section')
  return {
    text: section?.textContent.replace(/\s+/g, ' ').trim(),
    elementsInLastP: section ? Array.from(section.querySelectorAll(':scope > p *, :scope > :not(a):not(p)')).map(node => node.tagName + Array.from(node.attributes).map(attribute => `[${attribute.name}=${attribute.value.slice(0, 20)}]`).join('')) : null,
    sectionChildren: section ? Array.from(section.children).map(node => node.tagName) : null,
    requested: el?.hasAttribute('requested'),
    pointerEvents: el ? getComputedStyle(el).pointerEvents : null
  }
}, id)

const epoch = JSON.stringify({ epoch: Date.now(), uuid: randomUUID() })
const textObj = text => ({ uid: 'peer', timestamp: Date.now(), encrypted: { key: { epoch }, public: { name: 'peer-key' }, text, iv: 'x' } })

console.log('plain:', JSON.stringify(await inspect(await build(textObj('Q2lwaGVydGV4dEJhc2U2NA==')))))
for (const text of ['<b>bold</b>xx', '<style>xxxxxxx', '<img src="xx', '<a onblur=x', '<i>italic text']) {
  console.log(`ciphertext ${JSON.stringify(text.substring(0, 10))}:`, JSON.stringify(await inspect(await build(textObj(text)))))
}
console.log('public name "<b>n</b>":', JSON.stringify(await inspect(await build({ ...textObj('abc'), encrypted: { ...textObj('abc').encrypted, public: { name: '<b>n</b>' } } }))))
const errorsBefore = errors.length
console.log('no encrypted.key:', JSON.stringify(await inspect(await build({ uid: 'peer', timestamp: 1, encrypted: { public: { name: 'k' }, text: 'abc' } }))), '| new page errors:', JSON.stringify(errors.slice(errorsBefore)))
console.log('textObj.requested:', JSON.stringify(await inspect(await build({ ...textObj('abc'), requested: true }))))
console.log('type=file:', JSON.stringify(await inspect(await build({ ...textObj(''), encrypted: { public: { name: 'unknown key' }, key: { epoch }, text: '' } }, 'type=file'))))

// click: catch both events on window (capture) and stop them
await page.evaluate(() => {
  self.caught = []
  for (const name of ['chat-add', 'yjs-accept-key-from']) window.addEventListener(name, event => { if (event.composedPath()[0]?.id?.startsWith('probe-')) { self.caught.push({ name, detail: JSON.parse(JSON.stringify(event.detail)) }); event.stopImmediatePropagation() } }, { capture: true })
})
const clickId = await build(textObj('abcdefghijklmnop'))
await page.evaluate(id => document.getElementById(id).click(), clickId)
await page.waitForTimeout(300)
const caught = await page.evaluate(() => self.caught)
console.log('click events:', JSON.stringify(caught.map(({ name, detail }) => ({ name, detail: name === 'chat-add' ? { ...detail, replyToTextObj: Object.keys(detail.replyToTextObj) } : detail }))))
console.log('after click:', JSON.stringify(await inspect(clickId)))

// keyboard: the inner <a href=#> is focusable; Enter on it fires a click that bubbles to the host
const keyId = await build(textObj('abcdefghijklmnop'))
const openDialogs = () => page.evaluate(() => { const found = []; const walk = root => root.querySelectorAll('*').forEach(node => { if (node.tagName === 'DIALOG' && node.open) found.push(node.getRootNode().host?.tagName); if (node.shadowRoot) walk(node.shadowRoot) }); walk(document); return found })
for (let i = 0; i < 3 && (await openDialogs()).length; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(500) }
console.log('open dialogs before keyboard:', JSON.stringify(await openDialogs()))
const keyboard = await page.evaluate(id => { const el = document.getElementById(id); const a = el.root.querySelector('section > a'); a.focus(); return { hostTabIndex: el.tabIndex, focused: el.root.activeElement === a, role: el.getAttribute('role') } }, keyId)
await page.evaluate(() => { self.caught = [] })
await page.keyboard.press('Enter')
await page.waitForTimeout(300)
console.log('keyboard:', JSON.stringify(keyboard), '| Enter events:', JSON.stringify(await page.evaluate(() => self.caught.map(c => c.name))), '| requested:', (await inspect(keyId)).requested)

// real message: own encrypted message, key deleted, reload → the message shows the button
const ask = (name, detail = {}) => page.locator('chat-a-input').evaluate((el, { name, detail }) => new Promise(resolve => el.dispatchEvent(new CustomEvent(name, { detail: { resolve, ...detail }, bubbles: true, cancelable: true, composed: true }))), { name, detail })
const key = (await ask('yjs-set-new-key', { acceptAnyKey: true })).newKey
await send('yjs-set-active-room-default-key', { epoch: key.key.epoch })
await page.waitForTimeout(800)
await send('chat-add', { input: { value: 'button probe' } })
await page.waitForTimeout(2000)
await send('yjs-delete-key', { epoch: key.key.epoch })
await page.waitForTimeout(800)
await page.reload()
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
const realButton = page.locator('chat-m-message chat-a-key-request-button').first()
await realButton.waitFor({ state: 'attached', timeout: 30000 })
await page.waitForTimeout(2000)
for (let i = 0; i < 3 && (await openDialogs()).length; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(500) }
console.log('real message:', JSON.stringify(await realButton.evaluate(el => ({ text: el.root.querySelector('section')?.textContent.replace(/\s+/g, ' ').trim(), hostTabIndex: el.tabIndex, linkTabIndex: el.root.querySelector('section > a')?.tabIndex }))))
await page.evaluate(() => {
  self.caught2 = []
  for (const name of ['chat-add', 'yjs-accept-key-from']) window.addEventListener(name, event => { if (event.composedPath()[0]?.tagName === 'CHAT-A-KEY-REQUEST-BUTTON') { self.caught2.push(name); event.stopImmediatePropagation() } }, { capture: true })
})
const focused = await realButton.evaluate(el => { const a = el.root.querySelector('section > a'); a.focus(); return el.root.activeElement === a })
await page.keyboard.press('Enter')
await page.waitForTimeout(300)
console.log('real message keyboard: link focused:', focused, '| Enter events:', JSON.stringify(await page.evaluate(() => self.caught2)), '| requested:', await realButton.evaluate(el => el.hasAttribute('requested')))
// Tab from the textarea: does it reach the button's link?
await page.locator('chat-a-input').evaluate(el => el.root.querySelector('textarea').focus())
const path = []
let reached = false
for (let i = 0; i < 15; i++) {
  await page.keyboard.press('Shift+Tab')
  const where = await page.evaluate(() => { let el = document.activeElement; const chain = []; while (el?.shadowRoot?.activeElement) { chain.push(el.tagName.toLowerCase()); el = el.shadowRoot.activeElement } chain.push(el?.tagName.toLowerCase()); return chain.slice(-2).join('>') })
  path.push(where)
  if (where.startsWith('chat-a-key-request-button')) { reached = true; break }
}
console.log('Shift+Tab from textarea:', JSON.stringify(path), '| reached button:', reached)

console.log('window.pwned:', await page.evaluate(() => self.pwned ?? null), '| page errors:', JSON.stringify(errors))
await browser.close()
