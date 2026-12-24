// Probe: chat-a-key-name (KeyName.js). Keyboard access of an editable name in the keys dialog: focus outline (:111),
// Enter opens chat-m-key-name-dialog; key-answer names (Message.js:672) are not editable; live rename via
// yjs-key-property-modified updates text and title.
// Usage: node key-name-check.mjs [chromium|firefox] [base url, default http://localhost:4200]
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
const send = (name, detail = {}) => page.locator('chat-a-input').evaluate((el, { name, detail }) => el.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, cancelable: true, composed: true })), { name, detail })

const epoch = (await ask('yjs-set-new-key', { acceptAnyKey: true })).newKey.key.epoch
await page.locator('chat-a-input').evaluate(el => document.body.dispatchEvent(new CustomEvent('keys-dialog-show-event', { detail: { command: 'show-modal' }, bubbles: true, cancelable: true, composed: true })))
await page.waitForTimeout(2000)
const name = page.locator(`chat-m-keys-dialog chat-a-key-name[private][epoch='${epoch}']`).first()
const link = name.locator('a').first()
await link.focus()
console.log('focused:', await link.evaluate(el => el.matches(':focus')), '| outline:', JSON.stringify(await link.evaluate(el => { const s = getComputedStyle(el); return `${s.outlineStyle} ${s.outlineWidth}` })), '| focus-visible:', await link.evaluate(el => el.matches(':focus-visible')))
const clicks = []
await name.evaluate(el => el.addEventListener('click', event => {
  self.keyNameClicks = (self.keyNameClicks || 0) + 1
  ;(self.keyNameClickLog = self.keyNameClickLog || []).push(`${event.composedPath()[0].tagName} x${event.clientX} y${event.clientY} detail${event.detail} dialogOpen:${!!el.root.querySelector('chat-m-key-name-dialog')?.root.querySelector('dialog[open]')}`)
}, { capture: true }))
await page.keyboard.press('Enter')
await page.waitForTimeout(4000)
console.log('Enter: click events:', await page.evaluate(() => self.keyNameClicks || 0), '| dialog element:', await name.locator('chat-m-key-name-dialog').count(), '| open:', await name.locator('chat-m-key-name-dialog dialog[open]').count(), '| active element:', await page.evaluate(() => document.activeElement?.tagName), '|', JSON.stringify(await page.evaluate(() => self.keyNameClickLog)))
if (await name.locator('chat-m-key-name-dialog dialog[open]').count()) {
  // keyboard close: focus the close icon, Enter
  await name.locator('chat-m-key-name-dialog wct-menu-icon#close').evaluate(el => el.focus())
  await page.keyboard.press('Enter')
  await page.waitForTimeout(1000)
  console.log('Enter on the focused close icon closed it:', (await name.locator('chat-m-key-name-dialog dialog[open]').count()) === 0)
}
await page.waitForTimeout(800)
// split the key press: open after keydown? closed by the keyup?
await link.focus()
await page.keyboard.down('Enter')
await page.waitForTimeout(1500)
const focusedAfterDown = await page.evaluate(() => { let el = document.activeElement; while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; return el?.tagName + (el?.id ? '#' + el.id : '') })
console.log('after keydown: open', await name.locator('chat-m-key-name-dialog dialog[open]').count(), '| deep focus:', focusedAfterDown)
await page.keyboard.up('Enter')
await page.waitForTimeout(1000)
console.log('after keyup: open', await name.locator('chat-m-key-name-dialog dialog[open]').count())
if (await name.locator('chat-m-key-name-dialog dialog[open]').count()) await page.keyboard.press('Escape')
await page.waitForTimeout(800)

// live rename from a script: yjs-key-property-modified updates text + title
await send('yjs-set-key-private-name', { epoch, propertyValue: 'renamed <i>live</i>' })
await page.waitForTimeout(1000)
console.log('live rename: text exact:', (await name.locator('a > h4').textContent()) === 'renamed <i>live</i>', '| title exact:', (await name.getAttribute('title')) === 'renamed <i>live</i>', '| <i> rendered:', await name.locator('a > h4 i').count())
await page.keyboard.press('Escape')

// key-answer message: not editable
await send('chat-add', { type: 'key-answer', noDefaultEncryption: true, sharedEncrypted: {}, keyName: 'probe-key', keyEpoch: epoch, receiver: { nickname: 'probe' }, replyToTextObj: { timestamp: Date.now(), uid: 'probe' } })
const answerName = page.locator('chat-m-message #key-answer chat-a-key-name').first()
await answerName.waitFor({ state: 'attached', timeout: 15000 })
console.log('key-answer name editable:', await answerName.evaluate(el => el.hasAttribute('is-editable')), '| renders as:', await answerName.evaluate(el => el.root.firstElementChild?.nextElementSibling?.tagName || [...el.root.children].map(c => c.tagName).join(',')))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
