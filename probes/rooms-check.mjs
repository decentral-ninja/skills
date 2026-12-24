// Probe: chat-m-rooms (Rooms.js). Opens DCN with a crafted room name in the URL (shared link), opens the rooms dialog
// and looks for injected markup: placeholder of the room name input (:415, and wct-input's own render of it),
// the room list (:550-:568). Payloads only push a marker into self.__xss.
// Usage: node rooms-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const page = await (await browser.newContext()).newPage()
const errors = []
const requests = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
page.on('request', request => { if (/probe-img/.test(request.url())) requests.push(request.url()) })
await page.addInitScript(() => { self.__xss = [] })
const payload = `chat-${randomUUID().slice(0, 8)}"><b data-probe="room">x</b><img src="probe-img" onerror="self.__xss.push('room')"><i a="`
await page.goto(`${base}/?page=/chat&room=${encodeURIComponent(payload)}`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
await page.keyboard.press('Escape')
// open the rooms dialog like the header does
await page.evaluate(() => (self.Environment?.activeRoute || document.body).dispatchEvent(new CustomEvent('open-room', { bubbles: true, composed: true })))
await page.waitForTimeout(3000)
const result = await page.evaluate(() => {
  // walk all shadow roots and template contents
  const findDeep = (root, selector, acc = []) => {
    acc.push(...root.querySelectorAll(selector))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) findDeep(el.shadowRoot, selector, acc) })
    root.querySelectorAll('template').forEach(t => findDeep(t.content, selector, acc))
    return acc
  }
  // host chain of a node, e.g. "chat-m-rooms > wct-dialog > wct-input"
  const hosts = node => {
    const chain = []
    let root = node.getRootNode()
    while (root?.host) { chain.unshift(root.host.tagName.toLowerCase()); root = root.host.getRootNode() }
    return chain.join(' > ') || (node.getRootNode() === document ? 'document' : 'template')
  }
  const templatesWithProbe = findDeep(document, 'template').filter(t => t.content.querySelector('[data-probe]')).map(t => `template in ${t.parentElement?.tagName.toLowerCase()} in ${hosts(t)}: ${t.innerHTML.slice(0, 200)}`)
  const everywhere = {
    templatesWithProbe,
    probeAttr: findDeep(document, '[data-probe]').map(e => `${e.tagName.toLowerCase()} in ${hosts(e)}`),
    probeImgs: findDeep(document, 'img[src*="probe-img"]').map(e => `${e.outerHTML.slice(0, 80)} in ${hosts(e)}`)
  }
  const rooms = findDeep(document, 'chat-m-rooms')[0]
  const start = rooms?.shadowRoot || rooms
  if (!start) return { everywhere, error: 'no chat-m-rooms' }
  const input = findDeep(start, '[inputId="room-name"]')[0]
  return {
    everywhere,
    probeAttr: findDeep(start, '[data-probe]').map(e => `${e.tagName.toLowerCase()}[data-probe=${e.getAttribute('data-probe')}] in ${e.getRootNode().host?.tagName.toLowerCase() || 'template/doc'}`),
    imgs: findDeep(start, 'img').map(e => e.outerHTML.slice(0, 100)),
    placeholderAttr: input?.getAttribute('placeholder')?.slice(0, 120) ?? null,
    innerPlaceholder: input?.inputField?.getAttribute('placeholder')?.slice(0, 120) ?? null,
    deleteHref: findDeep(start, '[delete]').map(e => e.getAttribute('href')?.slice(0, 160))
  }
})
console.log(JSON.stringify(result, null, 1))
console.log('markers run:', JSON.stringify(await page.evaluate(() => self.__xss)))
console.log('probe-img requests:', JSON.stringify(requests))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
