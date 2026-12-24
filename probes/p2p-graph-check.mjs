// Probe: chat-a-p2p-graph (P2pGraph.js). Builds graphs like Users.js:470 (light-escaped JSON template) next to chat-a-input and checks:
// node names with markup render as text, p2p-graph-load fires, and a peer provider key with a space / empty id (classList.add, P2pGraph.js:175).
// Usage: node p2p-graph-check.mjs [chromium|firefox] [base url]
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
// chat-m-users registers chat-a-p2p-graph lazily: register it from its file
await page.evaluate(async () => {
  if (customElements.get('chat-a-p2p-graph')) return
  const url = new URL('./src/es/chat/es/components/atoms/p2pGraph/P2pGraph.js', location.href).href
  customElements.define('chat-a-p2p-graph', (await import(url)).default)
})

const build = data => page.locator('chat-a-input').evaluate((input, data) => new Promise(resolve => {
  const json = JSON.stringify(data).replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const div = document.createElement('div')
  div.style.width = '600px'
  div.innerHTML = `<chat-a-p2p-graph separator="&lt;&gt;"><template>${json}</template></chat-a-p2p-graph>`
  input.before(div)
  const el = div.firstElementChild
  let loaded = false
  el.addEventListener('p2p-graph-load', () => (loaded = true))
  el.scrollIntoView()
  setTimeout(() => resolve({
    loaded,
    updating: el.hasAttribute('updating'),
    noData: el.hasAttribute('no-data'),
    nodes: el.shadowRoot.querySelectorAll('svg g').length,
    texts: Array.from(el.shadowRoot.querySelectorAll('svg text')).map(t => t.textContent),
    elementsInTexts: Array.from(el.shadowRoot.querySelectorAll('svg text *')).length
  }), 5000)
}), data)

const user = (nickname, providers, isSelf = false) => ({ nickname, isSelf, mutuallyConnectedUsers: Object.fromEntries(providers.map(p => [p, [{ uid: 'x' }]])) })
console.log('normal:', JSON.stringify(await build([['u1', user('me [Chrome]', ['ws<>wss://p.one'], true)], ['u2', user('<b>bold</b>', ['ws<>wss://p.one'])]])))
console.log('provider with space:', JSON.stringify(await build([['u1', user('me', ['ws<>wss://a b'], true)], ['u2', user('other', ['ws<>wss://p.one'])]])))
console.log('empty provider key:', JSON.stringify(await build([['u1', user('me', [''], true)], ['u2', user('other', ['ws<>wss://p.one'])]])))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
