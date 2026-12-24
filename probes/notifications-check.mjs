// Probe: chat-m-notifications (Notifications.js). Header instance (no room attribute): dispatches yjs-notifications with
// one notification, then with none, and checks counter / has-notifications / document.title (:66-:80; reset only runs
// when navigator.clearAppBadge exists). Also a room instance with a markup nickname / text (textContent, :34).
// Usage: node notifications-check.mjs [chromium|firefox] [base url]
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
await page.keyboard.press('Escape')
const result = await page.locator('chat-a-input').evaluate(input => new Promise(resolve => {
  const target = self.Environment?.activeRoute || document.body
  const div = document.createElement('div')
  div.innerHTML = '<chat-m-notifications data-case="global"></chat-m-notifications><chat-m-notifications data-case="room" room="chat-probe" no-click></chat-m-notifications>'
  input.before(div)
  const [globalEl, roomEl] = div.children
  const state = el => ({ counter: el.shadowRoot?.querySelector('a-icon-states')?.getAttribute('counter') ?? null, hasNotifications: el.hasAttribute('has-notifications'), hidden: el.hidden })
  const detail = notifications => ({ notifications, rooms: { value: { 'chat-probe': {} } }, notificationMutes: {}, origins: [] })
  const out = { hasClearAppBadge: typeof navigator.clearAppBadge === 'function' }
  setTimeout(() => {
    target.dispatchEvent(new CustomEvent('yjs-notifications', { detail: detail({ 'chat-probe': [{ timestamp: 1, hostname: null, nickname: '<b data-probe=1>n</b>', text: '<img src=probe-img>' }] }) }))
    out.afterOne = { global: state(globalEl), room: state(roomEl), title: document.title, message: roomEl.shadowRoot?.querySelector('#message')?.textContent, probe: roomEl.shadowRoot?.querySelectorAll('[data-probe], img').length }
    target.dispatchEvent(new CustomEvent('yjs-notifications', { detail: detail({}) }))
    out.afterNone = { global: state(globalEl), room: state(roomEl), title: document.title }
    resolve(out)
  }, 2000)
}))
console.log(engine, JSON.stringify(result, null, 1))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
