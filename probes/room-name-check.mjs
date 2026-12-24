// Probe: chat-a-room-name (RoomName.js). Builds it like Rooms.js:552 / Key.js:490 (escaped JSON template) next to chat-a-input.
// Checks: title attribute (:158, setAttribute with an escaped value), link href without locationHref (:161, room not
// URL-encoded), name text, injected elements. Usage: node room-name-check.mjs [chromium|firefox] [base url]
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
await page.evaluate(async () => {
  if (customElements.get('chat-a-room-name')) return
  customElements.define('chat-a-room-name', (await import(new URL('./src/es/chat/es/components/atoms/roomName/RoomName.js', location.href).href)).default)
})
const result = await page.locator('chat-a-input').evaluate(input => new Promise(resolve => {
  const esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  const roomName = 'chat-a&b=1#c+d"<i data-probe=1>'
  const div = document.createElement('div')
  div.innerHTML = `<chat-a-room-name><template>${esc(JSON.stringify({ roomName, room: { entered: [1] }, isActiveRoom: false }))}</template></chat-a-room-name>`
  input.before(div)
  setTimeout(() => {
    const el = div.firstElementChild
    const a = el.shadowRoot?.querySelector('a')
    const href = a?.getAttribute('href') || ''
    resolve({
      title: el.getAttribute('title'),
      text: el.shadowRoot?.querySelector('a > div')?.textContent,
      href,
      roomFromHref: new URL(href, location.href).searchParams.get('room'),
      probe: el.shadowRoot?.querySelectorAll('[data-probe]').length
    })
  }, 2000)
}))
console.log(engine, JSON.stringify(result, null, 1))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
