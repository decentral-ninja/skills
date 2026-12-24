// Probe: chat-a-provider-name (ProviderName.js). Builds it like ConnectedUsers.js:165 next to chat-a-input.
// Cases: markup name (escaping :209, title :202), key without '<>' whose name part matches a connected provider
// (:60-61 split without separator → providerName undefined). Checks injected elements, title, page errors.
// Usage: node provider-name-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const page = await (await browser.newContext()).newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
page.on('console', msg => { if (msg.type() === 'error') errors.push(`console: ${msg.text().slice(0, 200)}`) })
await page.goto(`${base}/?page=/chat&room=chat-random-room-${randomUUID()}`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(10000)
await page.keyboard.press('Escape')
const before = errors.length
const result = await page.locator('chat-a-input').evaluate(input => new Promise(resolve => {
  const esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  const names = {
    markup: 'websocket<>wss://x"<b data-probe=1>.com',
    noSeparator: 'websocket'
  }
  const div = document.createElement('div')
  div.innerHTML = Object.entries(names).map(([key, name]) => `<chat-a-provider-name data-case="${key}" provider-dialog-show-event><span name>${esc(name)}</span></chat-a-provider-name>`).join('')
  input.before(div)
  // a providers event so the timeout (:54) runs
  setTimeout(() => (self.Environment?.activeRoute || document.body).dispatchEvent(new CustomEvent('yjs-providers-change', { bubbles: true, composed: true })), 1000)
  setTimeout(() => resolve(Array.from(div.children).map(el => ({
    case: el.getAttribute('data-case'),
    title: el.getAttribute('title'),
    text: el.shadowRoot?.querySelector('h4')?.textContent,
    probe: el.shadowRoot?.querySelectorAll('[data-probe]').length,
    connected: el.hasAttribute('is-connected-with-self')
  }))), 5000)
}))
console.log(engine, JSON.stringify(result, null, 1))
console.log('new errors:', JSON.stringify(errors.slice(before)))
await browser.close()
