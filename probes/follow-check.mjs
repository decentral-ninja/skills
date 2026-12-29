// Probe (2026-12-28, maintenance M12 follow-up): does viewer B, sitting at the bottom, follow new messages from others?
// A writes HISTORY messages, B opens, then A sends runs of 1, 5 and 20 messages back to back. After each run (and 3 s settle)
// B reports: distance from the bottom, the newest message (unpacked / in view), chat molecule isNearBottom.
// Own y-websocket, dead proxy. CHAT_FIX=<patched chat molecules/Chat.js> serves it instead of the original.
// Usage: DCN_REPO=/path/to/website [HISTORY=30] [CHAT_FIX=file] node follow-check.mjs [base url]
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'

const base = process.argv[2] || 'http://localhost:4200/'
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')
const HISTORY = Number(process.env.HISTORY || 30)
const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const url = `${base}?page=/chat&room=chat-follow-probe-${randomUUID()}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await chromium.launch({ channel: 'chromium', proxy })

const open = async () => {
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 } })
  if (process.env.CHAT_FIX) await context.route(/\/chat\/es\/components\/molecules\/Chat\.js(\?.*)?$/, route => route.fulfill({ path: process.env.CHAT_FIX, contentType: 'text/javascript; charset=utf-8' }))
  // FIX_DIR=<dir>: serve patched chat molecules (Users, Providers, Provider, dialogs/KeysDialog) found there
  if (process.env.FIX_DIR) await context.route(/\/chat\/es\/components\/molecules\/(dialogs\/)?(Users|Providers|Provider|KeysDialog)\.js(\?.*)?$/, route => route.fulfill({ path: `${process.env.FIX_DIR}/${/(\w+)\.js(\?.*)?$/.exec(route.request().url())[1]}.js`, contentType: 'text/javascript; charset=utf-8' }))
  const page = await context.newPage()
  page.on('pageerror', error => console.log('pageerror:', error.message?.slice(0, 160)))
  await page.goto(url)
  await page.locator('chat-a-input').waitFor({ state: 'attached', timeout: 90000 })
  await page.waitForTimeout(2500)
  return page
}
const send = (page, text) => page.locator('chat-a-input').evaluate((el, value) => el.dispatchEvent(new CustomEvent('chat-add', {
  detail: { input: { value }, replyToTextObj: null, noDefaultEncryption: true },
  bubbles: true,
  cancelable: true,
  composed: true
})), text)
const state = page => page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const chat = all(document, '*').find(el => el.localName.endsWith('-chat') && 'isNearBottom' in el)
  const els = all(document, 'wct-load-template-tag[uid], chat-m-message[uid]')
  const el = els.sort((a, b) => Number(a.getAttribute('timestamp').replace(/\D/g, '')) - Number(b.getAttribute('timestamp').replace(/\D/g, ''))).pop()
  const main = self.mainScrollElement
  const r = el.getBoundingClientRect()
  const v = main.getBoundingClientRect()
  return `fromBottom ${Math.round(main.scrollHeight - main.scrollTop - main.clientHeight)}px · newest ${el.localName === 'chat-m-message' ? 'unpacked' : 'PACKED'} ${r.bottom > v.top && r.top < v.bottom ? 'in view' : 'OUT OF VIEW'} · isNearBottom ${chat?.isNearBottom}`
})

const a = await open()
for (let i = 1; i <= HISTORY; i++) await send(a, `history ${i}/${HISTORY}`)
await a.waitForTimeout(1500)
const b = await open()
await b.waitForTimeout(2000)
console.log(process.env.CHAT_FIX ? 'WITH FIX' : 'current code')
console.log('B after open:', await state(b))
for (const run of [1, 5, 20]) {
  for (let i = 1; i <= run; i++) await send(a, `run ${run} · ${i}/${run}`)
  await b.waitForTimeout(3000)
  console.log(`B after run of ${run}:`, await state(b))
}
// the user scrolls up: B must stop following (stay where the user is)
await b.evaluate(() => self.mainScrollElement.scrollBy(0, -1500))
await b.waitForTimeout(1500)
console.log('B after user scroll up:', await state(b))
for (let i = 1; i <= 5; i++) await send(a, `after scroll up ${i}/5`)
await b.waitForTimeout(3000)
console.log('B after 5 more (must NOT follow):', await state(b))
// DIALOGS=1: open users, keys and providers dialogs on B (renders their lists; page errors are logged above)
if (process.env.DIALOGS) {
  for (const name of ['user-dialog-show-event', 'keys-dialog-show-event', 'provider-dialog-show-event']) {
    await b.evaluate(name => document.body.dispatchEvent(new CustomEvent(name, { detail: {}, bubbles: true, cancelable: true, composed: true })), name)
    await b.waitForTimeout(2500)
    const counts = await b.evaluate(() => {
      const all = (root, selector, found = []) => {
        root.querySelectorAll(selector).forEach(el => found.push(el))
        root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
        return found
      }
      return { users: all(document, '[uid]:is(chat-m-user, wct-load-template-tag)').filter(el => !el.matches('[timestamp]')).length, keys: all(document, '[epoch]:is(chat-m-key, wct-load-template-tag)').length, providers: all(document, 'chat-m-provider, wct-load-template-tag[id]').length }
    })
    console.log(`B after ${name}:`, JSON.stringify(counts))
    await b.keyboard.press('Escape')
    await b.waitForTimeout(800)
  }
}
await browser.close()
yws.close()
