// M1 probe (2026-12-28): message text keeps `&` (light escape, `escapeHTML(text, true)`, Message.js:541), so HTML entities reach
// innerHTML (Weedshaker: `&nbsp;` works for plain-text layout). Can an entity break out of an attribute processText builds (link href
// Message.js:718, magnet torrent-id :722), hide a scheme, build a tag, double-decode, or spoof a link (RTL override)?
// One client, a random room on an OWN y-websocket (no public providers: every other host goes to a dead proxy). Deletes its messages.
// Needs the DCN dev server (website: npm run serve -- --no-browser) and the website checkout for the y-websocket.
// Usage: DCN_REPO=/path/to/website node entity-check.mjs [chromium|firefox] [native|regex] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'

const engine = process.argv[2] || 'chromium'
const mode = process.argv[3] || 'native'
const base = process.argv[4] || 'http://localhost:4200/'
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')
const payloads = {
  nbsp: 'Session:&nbsp;&nbsp;&nbsp;bar',
  hrefNamedQuote: 'see https://example.com/a&quot;onmouseover=&quot;self.__xss=1&quot;probe=&quot;href1 end',
  hrefNumericQuote: 'see https://example.com/b&#34;onfocus=&#34;self.__xss=2&#34;autofocus&#34;probe=&#34;href2 end',
  hrefHexQuote: 'see https://example.com/c&#x22;style=&#x22;position:fixed;inset:0&#x22;probe=&#x22;href3 end',
  magnetQuote: 'file magnet:?xt=urn:btih:abc&quot;probe=&quot;magnet1&quot;onclick=&quot;self.__xss=3 end',
  hiddenScheme: 'click javascript&colon;self.__xss=4 or jav&#x61;script:self.__xss=4 or https&colon;//evil.example',
  entityTags: '&lt;img src=x onerror=self.__xss=5&gt; and &#60;b probe=tag1&#62;bold&#60;/b&#62;',
  doubleDecode: '&amp;lt;img src=x onerror=self.__xss=6&amp;gt; and &amp;#60;b probe=tag2&amp;#62;',
  rtl: 'see https://example.com/&#8238;gpj.exe end'
}

const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const url = `${base}?page=/chat&room=chat-entity-probe-${randomUUID()}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`
// every host but localhost goes to a closed port: no traffic on public providers, trackers or gateways
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await (engine === 'firefox' ? firefox.launch({ proxy }) : chromium.launch({ channel: 'chromium', proxy }))
const context = await browser.newContext()
if (mode === 'regex') await context.addInitScript(() => { delete Document.parseHTML })
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 160)))
page.on('dialog', dialog => { errors.push(`dialog: ${dialog.message()}`); dialog.dismiss() })
await page.goto(url)
await page.locator('chat-a-input').waitFor({ state: 'attached', timeout: 90000 })
await page.waitForTimeout(3000)
const env = await page.evaluate(() => ({ sanitizer: typeof self.Sanitizer, parseHTML: typeof Document.parseHTML, defaultPolicy: !!self.trustedTypes?.defaultPolicy }))

for (const [name, value] of Object.entries(payloads)) {
  await page.locator('chat-a-input').evaluate((el, value) => el.dispatchEvent(new CustomEvent('chat-add', {
    detail: { input: { value }, replyToTextObj: null, noDefaultEncryption: true },
    bubbles: true,
    cancelable: true,
    composed: true
  })), `${name}: ${value}`)
  await page.waitForTimeout(800)
}
await page.waitForTimeout(5000)
// hover and focus every link once, so injected handlers would fire
for (const link of await page.locator('chat-m-message a[href]').all()) await link.hover({ timeout: 2000 }).catch(() => {})

const result = await page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const texts = all(document, 'chat-m-message').map(m => m.shadowRoot?.querySelector('li > span.text')).filter(Boolean)
  const handlerAttrs = el => [...el.attributes].filter(a => /^on/i.test(a.name) || a.name === 'style' || a.name === 'autofocus' || a.name === 'probe').map(a => `${a.name}=${a.value}`)
  return {
    xss: self.__xss || 0,
    probeElements: all(document, '[probe]').map(el => `${el.nodeName} ${el.getAttribute('probe')}`),
    links: all(document, 'chat-m-message a[href]').map(a => ({ href: a.getAttribute('href'), text: a.textContent, extra: handlerAttrs(a) })).filter(l => l.href?.includes('example')),
    torrents: all(document, 'v-webtorrent').map(v => ({ id: v.getAttribute('torrent-id'), extra: handlerAttrs(v) })),
    imgs: all(document, 'chat-m-message img').map(img => img.outerHTML.slice(0, 120)).filter(h => /src="?x/.test(h)),
    rendered: texts.map(span => span.innerHTML.replace(/\s+/g, ' ').slice(0, 200))
  }
})
console.log(engine, mode, JSON.stringify(env))
console.log(JSON.stringify(result, null, 1))
console.log('page errors:', JSON.stringify(errors))

// cleanup: delete own messages (TextObjs from getAll, chat-delete, own uid, no forceDelete)
await page.locator('chat-a-input').evaluate(async el => {
  const detail = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
  for (const t of await detail.getAll()) if (t.isSelf) el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...t }, bubbles: true, cancelable: true, composed: true }))
})
await page.waitForTimeout(2000)
await browser.close()
yws.close()
