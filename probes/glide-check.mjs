// Probe: chat-a-glide-to-reveal (GlideToReveal.js:160-:168). The template text is decoded via textContent and each
// character is put back raw into <span>${char}</span>. Built like User.js:487 (escapeHTML(JSON.stringify(peer key))).
// Usage: node glide-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const page = await (await browser.newContext()).newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
let imgRequests = 0
page.on('request', request => { if (request.url().includes('probe-img')) imgRequests++ })
await page.goto(`${base}/?page=/chat&room=chat-probe-glide`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(6000)
const result = await page.evaluate(async () => {
  if (!customElements.get('chat-a-glide-to-reveal')) customElements.define('chat-a-glide-to-reveal', (await import(new URL('./src/es/chat/es/components/atoms/glideToReveal/GlideToReveal.js', location.href).href)).default)
  const { escapeHTML } = await import(new URL('./src/es/event-driven-web-components-prototypes/src/helpers/Helpers.js', location.href).href)
  const key = { x: '<img src=probe-img onerror="self.probeRan=1">&amp;<b data-probe=1>b</b>', y: '"\'' }
  const div = document.createElement('div')
  div.innerHTML = `<chat-a-glide-to-reveal><template>${escapeHTML(JSON.stringify(key))}</template></chat-a-glide-to-reveal>`
  document.body.appendChild(div)
  await new Promise(resolve => setTimeout(resolve, 1000))
  const root = div.firstElementChild.shadowRoot
  const text = Array.from(root.querySelectorAll('li span')).map(span => span.textContent).join('')
  return { same: text === JSON.stringify(key), injected: root.querySelectorAll('img, b, [data-probe]').length, probeRan: !!self.probeRan }
})
await page.waitForTimeout(1000)
console.log(engine, JSON.stringify({ ...result, imgRequests }, null, 1))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
