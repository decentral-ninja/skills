// Probe: chat-a-nick-name (NickName.js). Builds elements like the parents (escaped nickname attribute) next to chat-a-input
// and checks: rendered text + title for markup / & in nicknames, click events per attribute set, self → own uid.
// Usage: node nick-name-check.mjs [chromium|firefox] [base url]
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
await page.waitForFunction(() => !!customElements.get('chat-a-nick-name'), null, { timeout: 30000 })

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const build = (attrs) => page.locator('chat-a-input').evaluate((input, attrs) => new Promise(resolve => {
  const div = document.createElement('div')
  div.innerHTML = `<chat-a-nick-name ${attrs}></chat-a-nick-name>`
  input.before(div)
  const el = div.firstElementChild
  el.id = 'probe-' + Math.random().toString(36).slice(2)
  setTimeout(() => resolve(el.id), 2500)
}), attrs)
const state = id => page.evaluate(id => {
  const walk = root => { for (const n of root.querySelectorAll('*')) { if (n.id === id) return n; if (n.shadowRoot) { const f = walk(n.shadowRoot); if (f) return f } } return null }
  const el = walk(document)
  const h = el.shadowRoot.querySelector('h4')
  return { title: el.getAttribute('title'), text: h?.textContent, elementsInH4: h ? h.children.length : null, uid: el.getAttribute('uid') }
}, id)
const click = id => page.evaluate(id => {
  const walk = root => { for (const n of root.querySelectorAll('*')) { if (n.id === id) return n; if (n.shadowRoot) { const f = walk(n.shadowRoot); if (f) return f } } return null }
  const el = walk(document)
  const seen = []
  const names = ['user-dialog-show-event', 'open-nickname', 'nickname-click']
  const listener = event => { seen.push({ name: event.type, detail: event.detail }); event.stopPropagation() }
  names.forEach(name => self.addEventListener(name, listener, true))
  el.shadowRoot.querySelector('h4')?.click()
  names.forEach(name => self.removeEventListener(name, listener, true))
  return seen
}, id)

const nick = 'Tom & <b>Jerry</b> "q" \'s'
const plain = await build(`uid='ghost-1' nickname="${esc(nick)}"`)
console.log('peer nickname:', JSON.stringify(await state(plain)))
console.log('click plain:', JSON.stringify(await click(plain)))
const dialog = await build(`uid='ghost-2' nickname="x" user-dialog-show-event`)
console.log('click user-dialog-show-event:', JSON.stringify(await click(dialog)))
const self = await build('self')
console.log('self:', JSON.stringify(await state(self)))
console.log('click self (name):', JSON.stringify(await click(self)))
const noUid = await build('nickname="no uid"')
console.log('no uid:', JSON.stringify(await state(noUid)), 'click:', JSON.stringify(await click(noUid)))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
