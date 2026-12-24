// 3d probe: message text is only light-escaped (< >, Message.js:516) but processText puts URLs into attributes:
// link href (Message.js:693) and magnet torrent-id (Message.js:697). Does a " in the URL add attributes?
// One client in a random room on the dev server (own messages go through the same processText), deletes its messages at the end.
// Usage: node message-attr-check.mjs [chromium|firefox] [native|regex] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const mode = process.argv[3] || 'native'
const base = process.argv[4] || 'http://localhost:4200/'
const providers = '&websocket-url=wss%3A%2F%2Fheroku.decentral.ninja%2F%3Fkeep-alive%3D86400000%2Cwss%3A%2F%2Fwebsocket.peerweb.site%2F%3Fkeep-alive%3D864000000%2Cwss%3A%2F%2Fwebsocket-two.peerweb.site%2F%3Fkeep-alive%3D432000000&webrtc-url=wss%3A%2F%2Fwebrtc.peerweb.site%2F%2Cwss%3A%2F%2Fwebrtc-two.peerweb.site%2F'
const url = `${base}?page=/chat&room=chat-random-room-${randomUUID()}${providers}`
const payloads = {
  plain: 'hello plain text',
  plainLink: 'see https://example.com/plain end',
  quoteNoStyle: 'see https://example.com/q"probe="quote end',
  link: 'see https://example.com/x"style="position:fixed;inset:0;z-index:9999;background:rgba(255,0,0,.3)"probe="link end',
  magnet: 'file magnet:?xt=urn:btih:abc"style="outline:5px_solid_red"probe="magnet end',
  linkHandler: 'see https://example.com/y"onmouseover="self.__xss=1"probe="handler end'
}

// full Chromium build: the headless shell crashes the tab on chat-add (2026-12-16)
const browser = await (engine === 'firefox' ? firefox.launch() : chromium.launch({ channel: 'chromium' }))
const context = await browser.newContext()
if (mode === 'regex') await context.addInitScript(() => { delete Document.parseHTML })
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 160)))
await page.goto(url)
await page.locator('a-icon-reload[is-connected-to-providers=true]').waitFor({ state: 'attached', timeout: 60000 })
await page.waitForTimeout(3000)
const env = await page.evaluate(() => ({ sanitizer: typeof self.Sanitizer, parseHTML: typeof Document.parseHTML, defaultPolicy: !!self.trustedTypes?.defaultPolicy }))

const only = process.argv[5] // optional: one payload name
for (const [name, value] of Object.entries(payloads)) {
  if (only && name !== only) continue
  console.log('posting', name)
  await page.locator('chat-a-input').evaluate((el, value) => el.dispatchEvent(new CustomEvent('chat-add', {
    detail: { input: { value }, replyToTextObj: null, noDefaultEncryption: true },
    bubbles: true,
    cancelable: true,
    composed: true
  })), value)
  await page.waitForTimeout(1500)
}
await page.waitForTimeout(6000)

const result = await page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const texts = all(document, 'chat-m-message').map(m => m.shadowRoot?.querySelector('li > span.text')).filter(Boolean)
  return {
    xss: self.__xss || 0,
    rendered: texts.map(span => span.innerHTML.replace(/\s+/g, ' ').slice(0, 260)),
    probeAttrs: all(document, '[probe]').map(el => `${el.nodeName} probe=${el.getAttribute('probe')} style=${el.getAttribute('style') || ''} onmouseover=${el.getAttribute('onmouseover') || ''}`),
    fixedOverlay: all(document, 'a[style]').filter(a => getComputedStyle(a).position === 'fixed').map(a => { const r = a.getBoundingClientRect(); return { x: r.x, y: r.y, w: Math.round(r.width), h: Math.round(r.height), viewport: [innerWidth, innerHeight], topElementIsLink: (() => { let el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); while (el?.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(innerWidth / 2, innerHeight / 2); if (!inner || inner === el) break; el = inner } return el === a })() } })
  }
})
console.log(engine, mode, JSON.stringify(env))
console.log(JSON.stringify(result, null, 1))
console.log('page errors:', JSON.stringify(errors))
if (process.argv[6]) await page.screenshot({ path: process.argv[6] })

// cleanup: delete own messages (chat-delete, own uid, no forceDelete)
await page.evaluate(async () => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  for (const el of all(document, 'chat-m-message[self]')) {
    const textObj = await el.textObj
    if (textObj?.uid && textObj?.timestamp) el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...textObj }, bubbles: true, cancelable: true, composed: true }))
  }
})
await page.waitForTimeout(4000)
await browser.close()
