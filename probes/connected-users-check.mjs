// Probe: chat-m-connected-users (ConnectedUsers.js). Builds it like User.js:474 (escaped JSON template, uid attribute)
// next to chat-a-input, one crafted peer value per case. Checks injected elements / attributes, render result, page errors.
// Usage: node connected-users-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const page = await (await browser.newContext()).newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 160)))
const pixels = []
page.on('request', request => { if (request.url().includes('/probe-pixel')) pixels.push(request.url().split('?')[1]) })
page.on('console', message => { if (message.type() === 'warning' && message.text().includes('connected users')) errors.push(`warn: ${message.text().slice(0, 120)}`) })
await page.goto(`${base}/?page=/chat&room=chat-random-room-${randomUUID()}`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
await page.keyboard.press('Escape')
await page.evaluate(async () => {
  if (customElements.get('chat-m-connected-users')) return
  const url = new URL('./src/es/chat/es/components/molecules/ConnectedUsers.js', location.href).href
  customElements.define('chat-m-connected-users', (await import(url)).default)
})

const provider = 'websocket<>wss://example.com'
const peer = uid => ({ uid, nickname: 'peer' })
const cases = {
  baseline: { uid: 'card', connectedUsers: { [provider]: [peer('u1')] } },
  providerKeyMarkup: { uid: 'card', connectedUsers: { 'websocket<>x" data-probe="pid"><b data-probe="span">b</b>': [peer('u1')] } },
  providerKeyNoSeparator: { uid: 'card', connectedUsers: { nosep: [peer('u1')] } },
  connectedUidQuote: { uid: 'card', connectedUsers: { [provider]: [peer('u\' data-probe=\'cuid')] } },
  cardUidQuote: { uid: 'card\' data-probe=\'card', connectedUsers: { [provider]: [peer('u1')] } },
  providerKeyPixel: { uid: 'card', connectedUsers: { 'websocket<>x"><img src="/probe-pixel?providerKey">': [peer('u1')] } },
  connectedUidPixel: { uid: 'card', connectedUsers: { [provider]: [peer('u\'><img src="/probe-pixel?connectedUid">')] } },
  nonArrayValue: { uid: 'card', connectedUsers: { 'webrtc<>wss://example.org': 'not-an-array', [provider]: [peer('u1')] } },
  // CSS.escape sweep (3d0): second provider of an existing user card (:174) and of the lone providers card (:204), hostname with '
  secondProviderQuote: { uid: 'card', connectedUsers: { [provider]: [peer('u1')], 'websocket<>wss://a\'b.example.com': [peer('u1')] } },
  loneProviderQuote: { uid: 'card', connectedUsers: { [provider]: [], 'websocket<>wss://a\'b.example.com': [] } }
}

for (const [name, { uid, connectedUsers }] of Object.entries(cases)) {
  const before = errors.length
  const result = await page.locator('chat-a-input').evaluate((input, { name, uid, connectedUsers }) => new Promise(resolve => {
    const esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
    const div = document.createElement('div')
    div.innerHTML = `<chat-m-connected-users uid='${esc(uid)}' show-lone-providers data-case="${name}"><template>${esc(JSON.stringify({ connectedUsers }))}</template></chat-m-connected-users>`
    input.before(div)
    const el = div.firstElementChild
    setTimeout(() => {
      const root = el.shadowRoot || el
      const deep = node => [node, ...Array.from(node.querySelectorAll('*')).flatMap(child => child.shadowRoot ? [child, ...deep(child.shadowRoot)] : [child])]
      const all = deep(root).filter(node => node.nodeType === 1)
      resolve({
        userDetails: root.querySelectorAll('wct-details[uid]').length,
        providerNames: all.filter(node => node.matches('chat-a-provider-name')).map(node => node.textContent.trim().slice(0, 40)),
        probeAttr: all.filter(node => node.hasAttribute('data-probe')).map(node => `${node.tagName.toLowerCase()}[data-probe=${node.getAttribute('data-probe')}]`),
        hidden: el.hidden,
        detailsHTML: name === 'providerKeyMarkup' ? (root.querySelector('wct-details[uid]')?.innerHTML || '').replace(/\s+/g, ' ').replace(/<style[^]*?<\/style>/g, '').slice(0, 400) : undefined
      })
    }, 3000)
  }), { name, uid, connectedUsers })
  console.log(name, JSON.stringify(result), '| errors:', JSON.stringify(errors.slice(before)))
}
console.log('pixel requests (peer markup loaded):', JSON.stringify(pixels))
await browser.close()
