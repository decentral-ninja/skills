// Probe (2026-12-29): does v-webtorrent drop its `updating` attribute after an upload renders? (views/Webtorrent.js loadedEventListener)
// The uploader posts one file per type (link .js, image .png, embed .txt, iframe .html), then lists every v-webtorrent with its
// rendered tag and whether `updating` is still set. Own y-websocket, dead proxy (the uploader renders from its own seed).
// WT_FIX=<patched views/Webtorrent.js> serves it instead of the original.
// Usage: DCN_REPO=/path/to/website [WT_FIX=file] node webtorrent-updating-check.mjs [base url]
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'
import { uploadFiles } from '../dcn-user-upload-files/scripts/upload-files.mjs'

const base = process.argv[2] || 'http://localhost:4200/'
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')
const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const url = `${base}?page=/chat&room=chat-wt-probe-${randomUUID()}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await chromium.launch({ channel: 'chromium', proxy })
const context = await browser.newContext({ viewport: { width: 1000, height: 900 } })
if (process.env.WT_FIX) await context.route(/\/views\/Webtorrent\.js(\?.*)?$/, route => route.fulfill({ path: process.env.WT_FIX, contentType: 'text/javascript; charset=utf-8' }))
const page = await context.newPage()
page.on('pageerror', error => console.log('pageerror:', error.message?.slice(0, 160)))
await page.goto(url)
await page.locator('chat-a-input').waitFor({ state: 'attached', timeout: 90000 })
await page.waitForTimeout(2500)

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
for (const file of [
  { name: 'probe.js', type: 'text/javascript', content: 'console.log("probe")\n' },
  { name: 'probe.png', type: 'image/png', content: png },
  { name: 'probe.txt', type: 'text/plain', content: 'probe text\n' },
  { name: 'probe.html', type: 'text/html', content: '<p>probe</p>\n' }
]) await uploadFiles(page, [file], { encrypt: false, text: file.name })
await page.waitForTimeout(8000)
const views = await page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  return all(document, 'v-webtorrent').map(v => {
    const target = all(v.shadowRoot || v, 'a[download], img, embed, iframe, video, audio, track').find(el => !(el.localName === 'a' && el.parentElement?.matches('img, embed, iframe, video, audio')))
    return `${v.getAttribute('file-name') || v.fileNameEl?.textContent || '?'} · ${target?.localName || 'no target'} · ${v.hasAttribute('updating') ? 'UPDATING (stuck)' : 'updated'}`
  })
})
console.log(process.env.WT_FIX ? 'WITH FIX' : 'current code')
views.forEach(line => console.log(' ', line))
await browser.close()
yws.close()
