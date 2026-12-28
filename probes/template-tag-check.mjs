// Probe (2026-12-28, todo 4a): a wct-load-template-tag (chat message wrapper, Chat.js:462) that keeps its <template> although it is in view.
// Seen once live: newest message, template present, tag.intersecting === renderHTML, calling it by hand unpacked it -> the
// IntersectionObserver never delivered an intersecting entry (LoadTemplateTag.js:47-55, Intersection.js:53-94).
// Two pages on one room (own y-websocket, dead proxy): A sends, B watches. Scenarios on B: burst while at the bottom,
// burst while B's tab is in the background, burst during a reload of B (first render). After each, every tag on B that
// still has its template and sits within one screen of the visible part of main is reported with isObserving, rect, root.
// Usage: DCN_REPO=/path/to/website node template-tag-check.mjs [chromium|firefox] [base url] [messages per burst]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || 'http://localhost:4200/'
const burst = Number(process.argv[4] || 40)
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')

const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const url = `${base}?page=/chat&room=chat-tag-probe-${randomUUID()}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await (engine === 'firefox' ? firefox.launch({ proxy }) : chromium.launch({ channel: 'chromium', proxy }))

const open = async name => {
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 } })
  const page = await context.newPage()
  const logs = []
  page.on('console', msg => { if (/IntersectionObserver|template tag|not\(:defined\)/i.test(msg.text())) logs.push(`${name} ${msg.type()}: ${msg.text().slice(0, 160)}`) })
  page.on('pageerror', error => logs.push(`${name} pageerror: ${error.message.slice(0, 160)}`))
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
const sendBurst = async (page, label, gap = 30) => {
  for (let i = 1; i <= burst; i++) {
    await send(page, `${label} ${i}/${burst}`)
    if (gap) await page.waitForTimeout(gap)
  }
}
// scroll B's main to the bottom, like a user reading the newest messages
const toBottom = page => page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const main = self.mainScrollElement || all(document, 'main')[0]
  if (main) main.scrollTop = main.scrollHeight
})
const stuck = page => page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const main = self.mainScrollElement || all(document, 'main')[0]
  const view = main.getBoundingClientRect()
  // message tags only (Chat.js:462 sets uid); the p2p graphs in the users / providers dialogs stay packed until opened
  const tags = all(document, 'wct-load-template-tag[uid]')
  const withTemplate = tags.filter(tag => tag.querySelector(':scope > template'))
  const inView = withTemplate.filter(tag => {
    const r = tag.getBoundingClientRect()
    return r.bottom >= view.top - self.innerHeight && r.top <= view.bottom + self.innerHeight
  })
  return {
    tags: tags.length,
    withTemplate: withTemplate.length,
    mainIsRoot: self.mainScrollElement === main,
    stuck: inView.map(tag => {
      const r = tag.getBoundingClientRect()
      return {
        text: tag.querySelector(':scope > template')?.innerHTML.match(/&quot;text&quot;:&quot;([^&]{0,30})/)?.[1] || tag.querySelector(':scope > template')?.innerHTML.slice(0, 60),
        isObserving: tag.isObserving,
        isIntersecting: tag.isIntersecting,
        intersectingIsRender: tag.intersecting === tag.renderHTML,
        connected: tag.isConnected,
        rect: `${Math.round(r.top - view.top)}/${Math.round(r.height)}`,
        display: getComputedStyle(tag).display
      }
    })
  }
})
const report = async (b, name) => {
  await b.page.waitForTimeout(3000)
  const s = await stuck(b.page)
  console.log(`${name}: ${s.tags} tags, ${s.withTemplate} still packed, mainIsRoot ${s.mainIsRoot}, STUCK in view: ${s.stuck.length}`)
  if (s.stuck.length) console.log(JSON.stringify(s.stuck.slice(0, 8), null, 1))
  return s.stuck.length
}

const a = await open('A')
const b = await open('B')
let total = 0
console.log(engine, `burst ${burst}`)

// 1 burst while B sits at the bottom
await toBottom(b.page)
await sendBurst(a.page, 'bottom')
await toBottom(b.page)
total += await report(b, '1 bottom burst')

// 2 burst while B's tab is in the background (another page in B's context in front)
const front = await b.context.newPage()
await front.goto('about:blank')
await front.bringToFront()
await sendBurst(a.page, 'hidden')
await b.page.bringToFront()
await toBottom(b.page)
total += await report(b, '2 background burst')
await front.close()

// 3 burst without gaps while B reloads (first render races the incoming updates)
const reload = b.page.reload()
await sendBurst(a.page, 'reload', 0)
await reload
await b.page.locator('chat-a-input').waitFor({ state: 'attached', timeout: 90000 })
await b.page.waitForTimeout(2500)
await toBottom(b.page)
total += await report(b, '3 reload burst')

// 4 single messages right after B scrolled to the top and back (scroll anchoring + newest message)
for (let i = 1; i <= 5; i++) {
  await b.page.evaluate(() => { const m = self.mainScrollElement; if (m) m.scrollTop = 0 })
  await send(a.page, `scroll ${i}/5`)
  await b.page.waitForTimeout(150)
  await toBottom(b.page)
}
total += await report(b, '4 scroll + single')

console.log('console:', JSON.stringify([...a.logs, ...b.logs].slice(0, 20), null, 1))
console.log(total ? `RESULT: ${total} stuck tags seen` : 'RESULT: no stuck tag')

await a.page.locator('chat-a-input').evaluate(async el => {
  const detail = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
  for (const t of await detail.getAll()) if (t.isSelf) el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...t }, bubbles: true, cancelable: true, composed: true }))
})
await a.page.waitForTimeout(2000)
await browser.close()
yws.close()
