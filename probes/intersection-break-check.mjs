// Probe (2026-12-28, todo 4a): chat messages (wct-load-template-tag) when the IntersectionObserver fails, with and without the fix.
// Modes (init script on viewer B):
//   normal  real IntersectionObserver (regression: everything in view unpacks, the self heal must stay silent)
//   silent  observe() of message tags never calls back (the "callback never fired" case seen live)
//   throw   the constructor throws when root is an Element (the catch in Intersection.js:88-94 made observing a no-op)
// A sends messages, then B opens the room (first render), then A sends one more (newest message while B is at the bottom).
// Count on B: message tags in view still packed, and the self heal warnings.
// Own y-websocket, dead proxy. TAG_FIX=<dir with Intersection.js + LoadTemplateTag.js> serves the patched toolbox files.
// Usage: DCN_REPO=/path/to/website [TAG_FIX=dir] node intersection-break-check.mjs [chromium|firefox] [normal|silent|throw] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'

const engine = process.argv[2] || 'chromium'
const mode = process.argv[3] || 'silent'
const base = process.argv[4] || 'http://localhost:4200/'
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')
const fix = process.env.TAG_FIX

const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const url = `${base}?page=/chat&room=chat-io-probe-${randomUUID()}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await (engine === 'firefox' ? firefox.launch({ proxy }) : chromium.launch({ channel: 'chromium', proxy }))

const breakIo = mode => {
  if (mode === 'normal') return
  const Real = self.IntersectionObserver
  self.IntersectionObserver = class extends Real {
    constructor (callback, init = {}) {
      if (mode === 'throw' && init.root instanceof Element) throw new TypeError('probe: root rejected')
      super(callback, init)
    }
    observe (target) {
      if (mode === 'silent' && target.matches?.('wct-load-template-tag[uid]')) return
      return super.observe(target)
    }
  }
}
const open = async (name, broken) => {
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 } })
  if (fix) {
    await context.route(/\/web-components-toolbox\/src\/es\/components\/prototypes\/Intersection\.js(\?.*)?$/, route => route.fulfill({ path: join(fix, 'Intersection.js'), contentType: 'text/javascript; charset=utf-8' }))
    await context.route(/\/web-components-toolbox\/src\/es\/components\/molecules\/loadTemplateTag\/LoadTemplateTag\.js(\?.*)?$/, route => route.fulfill({ path: join(fix, 'LoadTemplateTag.js'), contentType: 'text/javascript; charset=utf-8' }))
  }
  if (broken) await context.addInitScript(breakIo, mode)
  // main-thread cost: long tasks (Chromium only; Firefox has no longtask entries)
  await context.addInitScript(() => {
    self.__longTasks = []
    try { new PerformanceObserver(list => list.getEntries().forEach(e => self.__longTasks.push(e.duration))).observe({ type: 'longtask', buffered: true }) } catch (error) {}
  })
  const page = await context.newPage()
  const logs = []
  page.on('console', msg => { if (/IntersectionObserver|rect check/i.test(msg.text())) logs.push(msg.text().slice(0, 120)) })
  page.on('pageerror', error => logs.push(`pageerror: ${error.message.slice(0, 160)}`))
  await page.goto(url)
  await page.locator('chat-a-input').waitFor({ state: 'attached', timeout: 90000 })
  await page.waitForTimeout(2500)
  return { context, page, logs }
}
const send = (page, text) => page.locator('chat-a-input').evaluate((el, value) => el.dispatchEvent(new CustomEvent('chat-add', {
  detail: { input: { value }, replyToTextObj: null, noDefaultEncryption: true },
  bubbles: true,
  cancelable: true,
  composed: true
})), text)
const count = page => page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const main = self.mainScrollElement || all(document, 'main')[0]
  main.scrollTop = main.scrollHeight
  const view = main.getBoundingClientRect()
  const inView = el => { const r = el.getBoundingClientRect(); return el.getClientRects().length && r.bottom >= view.top && r.top <= view.bottom }
  const packed = all(document, 'wct-load-template-tag[uid]')
  const messages = all(document, 'chat-m-message[uid]')
  const ul = messages[0]?.parentNode || packed[0]?.parentNode
  const last = ul?.lastElementChild
  return {
    packedInView: packed.filter(inView).length,
    packedTotal: packed.length,
    messagesInView: messages.filter(inView).length,
    newest: last ? `${last.localName}${last.localName === 'wct-load-template-tag' ? ' (PACKED)' : ''}` : 'none'
  }
})

// HISTORY=<n> messages before B opens (default 30); a big room shows whether lazy loading still holds (packedTotal)
const history = Number(process.env.HISTORY || 30)
const a = await open('A', false)
for (let i = 1; i <= history; i++) await send(a.page, `history ${i}/${history}`)
await a.page.waitForTimeout(1500 + history * 5)
const t0 = Date.now()
const b = await open('B', true)
console.log(`B open + first render: ${Date.now() - t0} ms (includes the fixed 2.5 s wait)`)
await b.page.waitForTimeout(3000)
const long = await b.page.evaluate(() => ({ count: self.__longTasks.length, total: Math.round(self.__longTasks.reduce((a, b) => a + b, 0)), max: Math.round(Math.max(0, ...self.__longTasks)) }))
console.log(`B long tasks: ${long.count}, total ${long.total} ms, max ${long.max} ms`)
const first = await count(b.page)
await send(a.page, 'newest message')
await b.page.waitForTimeout(3000)
const newest = await count(b.page)
const heals = b.logs.filter(l => /rect check/.test(l)).length
console.log(engine, mode, fix ? 'WITH FIX' : 'current code')
console.log('first render:', JSON.stringify(first))
console.log('after newest:', JSON.stringify(newest))
console.log('self heal warnings:', heals, '| other console:', JSON.stringify(b.logs.filter(l => !/rect check/.test(l)).slice(0, 4)))
const ok = newest.packedInView === 0 && first.packedInView === 0 && !/PACKED/.test(newest.newest)
console.log(ok ? 'RESULT: all messages in view unpacked' : `RESULT: STUCK, ${Math.max(first.packedInView, newest.packedInView)} packed in view, newest ${newest.newest}`)
if (mode === 'normal' && heals) console.log('RESULT: self heal fired although the observer works (false positive)')

await a.page.locator('chat-a-input').evaluate(async el => {
  const detail = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
  for (const t of await detail.getAll()) if (t.isSelf) el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...t }, bubbles: true, cancelable: true, composed: true }))
})
await a.page.waitForTimeout(1500)
await browser.close()
yws.close()
