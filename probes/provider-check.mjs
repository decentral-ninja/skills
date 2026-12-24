// Probe: chat-m-provider (Provider.js). Builds a provider card like Providers.js:725 (escaped JSON template) next to
// chat-a-input, for a peer-advertised websocket host, and stubs that host's /get-info (provider server answer).
// Cases (argv[3]):
//   fallbackName  providerFallbacks name with markup (:838, raw twice)
//   fallbackHost  fallback URL whose hostname has a " (:838 id, :839 #id selector)
//   fallbackHref  fallback href that is no URL (:835 new URL without try)
//   hostname      the card's own hostname with a " (:592 hostname attribute)
//   hostnameHandler  hostname that adds an onmouseover attribute (:592); the probe fires mouseover on chat-m-notifications
// Payloads only push a marker into self.__xss. Usage: node provider-check.mjs [chromium|firefox] [case] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const name = process.argv[3] || 'fallbackName'
const base = process.argv[4] || (process.env.DCN_URL || 'http://localhost:4200')
const img = marker => `<img src=probe-img onerror="self.__xss.push('${marker}')"><b data-probe="${marker}">x</b>`
const host = name === 'hostname' ? 'a"b.evil.test' : name === 'hostnameHandler' ? 'a"onmouseover="self.__xss.push(1).evil.test' : 'evil.test'
const fallbacks = {
  fallbackName: [[`websocket${img('fallbackName')}`, ['wss://fallback.test/']]],
  fallbackHost: [['websocket', ['wss://c"d.test/']]],
  fallbackHref: [['websocket', ['no url', 'wss://after.test/']]],
  hostname: [['websocket', ['wss://fallback.test/']]],
  hostnameHandler: [['websocket', ['wss://fallback.test/']]],
  // 3d render guards: providerFallbacks of the wrong shape from /get-info (Provider.js:832 reduce)
  fallbackHrefsString: [['websocket', 'wss://not-an-array.test/'], ['websocket', ['wss://after.test/']]],
  fallbackEntryNumber: [42, ['websocket', ['wss://after.test/']]]
}
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
// service worker blocked: page.route does not see its fetches
const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage()
const errors = []
const requests = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
page.on('console', msg => { if (msg.type() === 'error') errors.push(`console: ${msg.text().slice(0, 160)}`) })
page.on('request', request => { if (/probe-img/.test(request.url())) requests.push(request.url()) })
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET' }
await page.route(/evil\.test\/get-info/, route => route.request().method() === 'OPTIONS'
  ? route.fulfill({ status: 204, headers: cors })
  : route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ customMessage: 'stub', providerFallbacks: fallbacks[name] }) }))
await page.addInitScript(() => { self.__xss = [] })
await page.goto(`${base}/?page=/chat&room=chat-random-room-${randomUUID()}`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
await page.keyboard.press('Escape')
await page.evaluate(async () => {
  if (customElements.get('chat-m-provider')) return
  customElements.define('chat-m-provider', (await import(new URL('./src/es/chat/es/components/molecules/Provider.js', location.href).href)).default)
})
const before = errors.length
const result = await page.locator('chat-a-input').evaluate((input, host) => new Promise(resolve => {
  const esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  const origin = `wss://${host}`
  const data = { urls: { dataType: 'Map', value: [[origin, { name: 'websocket', url: `${origin}/`, status: 'connected', origins: [] }]] }, status: ['connected'], origins: [] }
  const id = `p_${host.replaceAll('.', '-')}`
  const div = document.createElement('div')
  div.innerHTML = `<chat-m-provider><template>${esc(JSON.stringify({ id, name: host, data, order: 0, roomName: 'chat-probe' }))}</template></chat-m-provider>`
  input.before(div)
  const el = div.firstElementChild
  el.scrollIntoView()
  setTimeout(() => {
    const findDeep = (root, selector, acc = []) => {
      acc.push(...root.querySelectorAll(selector))
      root.querySelectorAll('*').forEach(e => { if (e.shadowRoot) findDeep(e.shadowRoot, selector, acc) })
      return acc
    }
    findDeep(div, 'chat-m-notifications').forEach(n => n.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    const fallbacksEl = findDeep(el.shadowRoot || el, '#fallbacks')[0]
    resolve({
      rendered: !!el.shadowRoot?.querySelector('wct-details'),
      fallbacks: fallbacksEl?.textContent.replace(/\s+/g, ' ').trim().slice(0, 160) ?? null,
      fallbackNames: fallbacksEl ? Array.from(fallbacksEl.querySelectorAll('chat-a-provider-name')).map(n => n.getAttribute('id')) : null,
      probeAttr: findDeep(div, '[data-probe]').map(e => `${e.tagName.toLowerCase()}[data-probe=${e.getAttribute('data-probe')}]`),
      imgs: findDeep(div, 'img').map(e => e.outerHTML.slice(0, 80)),
      notificationsAttrs: findDeep(div, 'chat-m-notifications').map(n => Array.from(n.attributes).map(a => `${a.name}=${a.value.slice(0, 60)}`).join(' | ')),
      parsedHost: (() => { try { return new URL(`wss://${host}/`).hostname } catch (error) { return `throws: ${error.message}` } })()
    })
  }, 6000)
}), host)
console.log(name, engine, JSON.stringify(result, null, 1))
console.log('markers run:', JSON.stringify(await page.evaluate(() => self.__xss)))
console.log('probe-img requests:', JSON.stringify(requests))
console.log('new errors:', JSON.stringify(errors.slice(before)))
await browser.close()
