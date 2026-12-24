// Probe: chat-a-key-status (KeyStatus.js). States next to the input (default → has-key → default on delete), in a message
// (decrypted / key-not-found with the sender's public name as text), click → keys-dialog-show-event detail, keyboard reach.
// Usage: node key-status-check.mjs [chromium|firefox] [base url, default http://localhost:4200]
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
const inputStatus = page.locator('chat-a-input chat-a-key-status').first()
const state = loc => loc.evaluate(el => ({ state: el.getAttribute('state'), icon: el.root.querySelector('a-icon-states').getAttribute('state'), text: el.root.querySelector('#key-name chat-a-key-name')?.getAttribute('name') ?? el.root.querySelector('#key-name').textContent.trim() }))

console.log('input, no key:', JSON.stringify(await state(inputStatus)))
const key = (await ask('yjs-set-new-key', { acceptAnyKey: true })).newKey
await send('yjs-set-active-room-default-key', { epoch: key.key.epoch })
await page.waitForTimeout(1000)
console.log('input, default key set:', JSON.stringify(await state(inputStatus)))

// click → keys-dialog-show-event detail
await page.evaluate(() => document.body.addEventListener('keys-dialog-show-event', event => { self.lastShow = { ...event.detail } }, { capture: true }))
console.log('element at the status centre:', await inputStatus.evaluate(el => { const r = el.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2; let hit = document.elementFromPoint(x, y); const path = [hit?.tagName]; while (hit?.shadowRoot) { const inner = hit.shadowRoot.elementFromPoint(x, y); if (!inner || inner === hit) break; hit = inner; path.push(hit.tagName + (hit.id ? '#' + hit.id : '')) } return `${path.join('>')} (viewport ${innerWidth}x${innerHeight}, status at y ${Math.round(r.y)})` }))
await inputStatus.evaluate(el => el.click())
await page.waitForTimeout(800)
console.log('click detail:', JSON.stringify(await page.evaluate(() => self.lastShow)), '| epoch matches:', (await page.evaluate(() => self.lastShow?.epoch)) === key.key.epoch)
await page.keyboard.press('Escape')
await page.waitForTimeout(800)

// message child: own encrypted message (decrypted), and one with a key this client doesn't have (key-not-found)
await send('chat-add', { input: { value: 'status probe' } })
const msgStatus = page.locator('chat-m-message', { hasText: 'status probe' }).locator('chat-a-key-status').first()
await msgStatus.waitFor({ state: 'attached', timeout: 15000 })
await page.waitForTimeout(1500)
console.log('message, own key:', JSON.stringify(await state(msgStatus)))
await send('yjs-delete-key', { epoch: key.key.epoch })
await page.waitForTimeout(1500)
console.log('input, after deleting the default key:', JSON.stringify(await state(inputStatus)))
await page.reload()
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
const msgStatus2 = page.locator('chat-m-message chat-a-key-status[epoch]').first()
await msgStatus2.waitFor({ state: 'attached', timeout: 15000 })
await page.waitForTimeout(1000)
console.log('message, key deleted (after reload):', JSON.stringify(await state(msgStatus2)), '| pointer-events:', await msgStatus2.evaluate(el => getComputedStyle(el).pointerEvents))

// keyboard: close the fresh user's nickname dialog (modal, traps Tab), then: can Tab reach the status next to the input?
if (await page.locator('chat-m-nick-name-dialog dialog[open]').count()) await page.keyboard.press('Escape')
await page.waitForTimeout(800)
console.log('open dialogs before Tab:', JSON.stringify(await page.evaluate(() => {
  const found = []
  const walk = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'DIALOG' && el.open) found.push(`${el.getRootNode().host?.tagName} modal:${el.matches(':modal')}`); if (el.shadowRoot) walk(el.shadowRoot) } }
  walk(document)
  return found
})))
console.log('message status (key-not-found) tabindex:', await msgStatus2.getAttribute('tabindex'), '| role:', await msgStatus2.getAttribute('role'))
const reach = await inputStatus.evaluate(el => ({ hostTabIndex: el.tabIndex, focusableInside: el.root.querySelectorAll('a[href], button, input, [tabindex]:not([tabindex="-1"])').length, role: el.getAttribute('role') }))
await page.locator('chat-a-input textarea').first().focus()
const seen = []
for (let i = 0; i < 12; i++) {
  await page.keyboard.press('Tab')
  seen.push(await page.evaluate(() => { let el = document.activeElement; const path = []; while (el) { path.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '')); el = el.shadowRoot?.activeElement } return path.slice(-2).join('>') }))
}
console.log('keyboard:', JSON.stringify(reach), '| Tab from textarea:', JSON.stringify(seen), '| reached key status:', seen.some(s => s.includes('chat-a-key-status')))
if (reach.hostTabIndex === 0) {
  for (const key of ['Enter', ' ']) {
    await page.evaluate(() => { self.lastShow = null })
    await inputStatus.focus()
    const look = await inputStatus.evaluate(el => ({ focusVisible: el.matches(':focus-visible'), outline: `${getComputedStyle(el).outlineStyle} ${getComputedStyle(el).outlineWidth}` }))
    await page.keyboard.press(key)
    await page.waitForTimeout(1500)
    const opened = await page.locator('chat-m-keys-dialog dialog[open]').count()
    console.log(`key ${JSON.stringify(key)}: focus ${JSON.stringify(look)} | keys-dialog-show-event:`, JSON.stringify(await page.evaluate(() => self.lastShow)), '| keys dialog open:', opened)
    if (opened) await page.keyboard.press('Escape')
    await page.waitForTimeout(800)
  }
}
console.log('page errors:', JSON.stringify(errors))
await browser.close()
