// Probe: chat-m-key-name-dialog (KeyNameDialog.js). Own key in the keys dialog: click the editable public name, set a name
// with HTML special chars, check c-keys (public + random private name adjusted), the input round trip on reopen, page errors.
// Usage: node key-name-dialog-check.mjs [chromium|firefox] [base url, default http://localhost:4200]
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
const generated = await ask('yjs-set-new-key', { dispatch: true, acceptAnyKey: true })
const epoch = generated.newKey.key.epoch
console.log('key', generated.newKey.public.name, '/', generated.newKey.private.name)
await page.locator('chat-a-input').evaluate(el => document.body.dispatchEvent(new CustomEvent('keys-dialog-show-event', { detail: { command: 'show-modal' }, bubbles: true, cancelable: true, composed: true })))
await page.waitForTimeout(2000)
const publicName = page.locator('chat-m-keys-dialog chat-m-key chat-a-key-name[public][is-editable]').first()
await publicName.click()
const nameDialog = page.locator('chat-m-key-name-dialog[public]').first()
await nameDialog.locator('dialog[open]').waitFor({ timeout: 10000 })
const input = nameDialog.locator('wct-input input').first()
console.log('input prefilled with public name:', (await input.inputValue()) === generated.newKey.public.name)
const crafted = `probe & <b>"x'</b>`
await input.fill(crafted)
await nameDialog.locator('wct-button').first().click()
await page.waitForTimeout(1500)
const key = await ask('yjs-get-key', { epoch })
console.log('c-keys public.name exact:', key.public.name === crafted, '| private.name followed (was random):', key.private.name === crafted)
const state = () => nameDialog.evaluate(el => { const d = el.root.querySelector('dialog'); return { open: d.hasAttribute('open'), closedClass: d.classList.contains('closed'), hostTabindex: el.getAttribute('tabindex'), focused: document.activeElement?.tagName } })
console.log('name dialog open after set:', await nameDialog.locator('dialog[open]').count(), '| state after set:', JSON.stringify(await state()))
await publicName.click()
await nameDialog.locator('dialog[open]').waitFor({ timeout: 10000 })
console.log('state while open:', JSON.stringify(await state()))
await nameDialog.locator('wct-menu-icon#close').click()
await page.waitForTimeout(500)
console.log('state after close icon:', JSON.stringify(await state()))
console.log('injected <b> in the name dialog:', await nameDialog.locator('b').count())
console.log('html.no-scroll after set (keys dialog still open):', await page.evaluate(() => document.documentElement.classList.contains('no-scroll')))
await page.locator('chat-m-keys-dialog wct-menu-icon#close').first().click()
await page.waitForTimeout(1000)
console.log('html.no-scroll after keys dialog closed:', await page.evaluate(() => document.documentElement.classList.contains('no-scroll')))
await page.locator('chat-a-input').evaluate(el => document.body.dispatchEvent(new CustomEvent('keys-dialog-show-event', { detail: { command: 'show-modal' }, bubbles: true, cancelable: true, composed: true })))
await page.waitForTimeout(2000)
await publicName.click()
await nameDialog.locator('dialog[open]').waitFor({ timeout: 10000 })
console.log('reopen: input shows the new name exactly:', (await input.inputValue()) === crafted)
console.log('page errors:', JSON.stringify(errors))
await browser.close()
