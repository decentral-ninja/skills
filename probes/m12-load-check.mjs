// Probe (2026-12-28, maintenance M12): DCN performance under load, measured on viewer B (Chromium, CDP metrics).
// Phases: A writes HISTORY messages → B opens (big room: time to first message, long tasks, JS heap) → A sends a BURST
// (B: time until the last one shows, long tasks) → A deletes DELETES own messages in a row (B: time until gone, long tasks).
// Own y-websocket, dead proxy (no load on public providers).
// Usage: DCN_REPO=/path/to/website [HISTORY=3000] [BURST=60] [DELETES=50] [PROFILE=1] [CHAT_FIX=file] node m12-load-check.mjs [base url]
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'

const base = process.argv[2] || 'http://localhost:4200/'
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')
const HISTORY = Number(process.env.HISTORY || 3000)
const BURST = Number(process.env.BURST || 60)
const DELETES = Number(process.env.DELETES || 50)

const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const url = `${base}?page=/chat&room=chat-m12-probe-${randomUUID()}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await chromium.launch({ channel: 'chromium', proxy })

const open = async () => {
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 } })
  // CHAT_FIX=<path to a patched chat molecules/Chat.js>: served instead of the original (compare current code with a fix)
  if (process.env.CHAT_FIX) await context.route(/\/chat\/es\/components\/molecules\/Chat\.js(\?.*)?$/, route => route.fulfill({ path: process.env.CHAT_FIX, contentType: 'text/javascript; charset=utf-8' }))
  await context.addInitScript(() => {
    self.__longTasks = []
    try { new PerformanceObserver(list => list.getEntries().forEach(e => self.__longTasks.push(e.duration))).observe({ type: 'longtask', buffered: true }) } catch (error) {}
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message.slice(0, 160)))
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  return { context, page, errors, cdp }
}
const ready = page => page.locator('chat-a-input').waitFor({ state: 'attached', timeout: 120000 })
const send = (page, text) => page.locator('chat-a-input').evaluate((el, value) => el.dispatchEvent(new CustomEvent('chat-add', {
  detail: { input: { value }, replyToTextObj: null, noDefaultEncryption: true },
  bubbles: true,
  cancelable: true,
  composed: true
})), text)
// message nodes in the chat list (packed wct-load-template-tag + unpacked chat-m-message), through shadow roots
const nodes = page => page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  return all(document, 'wct-load-template-tag[uid], chat-m-message[uid]').length
})
// is the newest message unpacked and in view (no scrolling here: checks the chat's own scroll behavior)
const newest = page => page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const el = all(document, 'wct-load-template-tag[uid], chat-m-message[uid]').sort((a, b) => Number(a.getAttribute('timestamp').replace(/\D/g, '')) - Number(b.getAttribute('timestamp').replace(/\D/g, ''))).pop()
  const main = self.mainScrollElement
  if (!el || !main) return 'none'
  const r = el.getBoundingClientRect()
  const v = main.getBoundingClientRect()
  return `${el.localName === 'chat-m-message' ? 'unpacked' : 'PACKED'} ${r.bottom > v.top && r.top < v.bottom ? 'in view' : 'OUT OF VIEW'} · fromBottom ${Math.round(main.scrollHeight - main.scrollTop - main.clientHeight)}px`
})
const waitNodes = async (page, test, timeout = 180000) => {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout) { const n = await nodes(page); if (test(n)) return { ms: Date.now() - t0, n }; await page.waitForTimeout(50) }
  return { ms: -1, n: await nodes(page) }
}
const takeLong = page => page.evaluate(() => { const l = self.__longTasks.splice(0); return { count: l.length, total: Math.round(l.reduce((a, b) => a + b, 0)), max: Math.round(Math.max(0, ...l)) } })
const heapMb = async cdp => { const { metrics } = await cdp.send('Performance.getMetrics'); const m = Object.fromEntries(metrics.map(x => [x.name, x.value])); return { heapMb: Math.round(m.JSHeapUsedSize / 1048576), domNodes: m.Nodes } }
const profileStart = async cdp => { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start') }
// top functions by self time
const profileStop = async (cdp, label) => {
  const { profile } = await cdp.send('Profiler.stop')
  const byId = new Map(profile.nodes.map(n => [n.id, n]))
  const sum = new Map()
  profile.samples.forEach((id, i) => {
    const f = byId.get(id).callFrame
    const k = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber + 1}`
    sum.set(k, (sum.get(k) || 0) + (profile.timeDeltas[i] || 0))
  })
  console.log(`PROFILE ${label}, top self time (ms):`)
  ;[...sum].sort((x, y) => y[1] - x[1]).slice(0, 15).forEach(([k, us]) => console.log(`  ${Math.round(us / 1000)}  ${k}`))
  // who calls the hot native / urlless frames: self time per nearest caller with a script url
  const parent = new Map()
  profile.nodes.forEach(n => (n.children || []).forEach(c => parent.set(c, n.id)))
  const callers = new Map()
  profile.samples.forEach((id, i) => {
    const f = byId.get(id).callFrame
    if (f.url || ['(idle)', '(program)', '(garbage collector)', '(root)'].includes(f.functionName)) return
    let p = parent.get(id)
    while (p && !byId.get(p).callFrame.url) p = parent.get(p)
    const c = p ? byId.get(p).callFrame : null
    const k = `${f.functionName} ← ${c ? `${c.functionName || '(anon)'} ${c.url.split('?')[0].split('/').slice(-3).join('/')}:${c.lineNumber + 1}` : '?'}`
    callers.set(k, (callers.get(k) || 0) + (profile.timeDeltas[i] || 0))
  })
  console.log(`PROFILE ${label}, native / urlless by caller (ms):`)
  ;[...callers].sort((x, y) => y[1] - x[1]).slice(0, 10).forEach(([k, us]) => console.log(`  ${Math.round(us / 1000)}  ${k}`))
}
const rows = []
const row = (phase, data) => { rows.push({ phase, ...data }); console.log(phase, JSON.stringify(data)) }

// 1. A writes the history
const a = await open()
await a.page.goto(url)
await ready(a.page)
await a.page.waitForTimeout(2500)
let t = Date.now()
for (let i = 1; i <= HISTORY; i++) await send(a.page, `history ${i}/${HISTORY}`)
await waitNodes(a.page, n => n >= HISTORY)
await a.page.waitForTimeout(4000)
row('A write history', { messages: HISTORY, ms: Date.now() - t - 4000, ...(await takeLong(a.page)), ...(await heapMb(a.cdp)), aNewest: await newest(a.page) })

// 2. B opens the big room
const b = await open()
t = Date.now()
await b.page.goto(url)
await ready(b.page)
await waitNodes(b.page, n => n > 0)
const firstMessageMs = Date.now() - t
const all = await waitNodes(b.page, n => n >= HISTORY)
const allNodesMs = all.ms >= 0 ? Date.now() - t : -1
await b.page.waitForTimeout(2000)
row('B open big room', { firstMessageMs, allNodesMs, nodes: all.n, ...(await takeLong(b.page)), ...(await heapMb(b.cdp)) })

// 3. burst: A sends BURST messages back to back
const before = await nodes(b.page)
// PROFILE=1 (or b): CPU profile on B during the burst; PROFILE=a: on sender A during the burst and the batch delete
const profiled = process.env.PROFILE === 'a' ? a : process.env.PROFILE ? b : null
if (profiled) await profileStart(profiled.cdp)
t = Date.now()
for (let i = 1; i <= BURST; i++) await send(a.page, `burst ${i}/${BURST}`)
const sentMs = Date.now() - t
const burst = await waitNodes(b.page, n => n >= before + BURST)
if (profiled) await profileStop(profiled.cdp, `${process.env.PROFILE === 'a' ? 'A' : 'B'} burst`)
await b.page.waitForTimeout(1500)
await a.page.waitForTimeout(2500)
row('B burst', { messages: BURST, aSendMs: sentMs, bAllShownMs: burst.ms >= 0 ? Date.now() - t - 4000 : -1, ...(await takeLong(b.page)), ...(await heapMb(b.cdp)), aNewest: await newest(a.page), bNewest: await newest(b.page) })

// 4. batch delete: A chat-deletes DELETES own messages in a row (the newest ones)
const beforeDel = await nodes(b.page)
if (process.env.PROFILE === 'a') await profileStart(a.cdp)
t = Date.now()
await a.page.locator('chat-a-input').evaluate(async (el, count) => {
  const detail = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
  const own = (await detail.getAll()).filter(t => t.isSelf).slice(-count)
  for (const t of own) el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...t }, bubbles: true, cancelable: true, composed: true }))
}, DELETES)
const aDelMs = Date.now() - t
const del = await waitNodes(b.page, n => n <= beforeDel - DELETES, 900000)
if (process.env.PROFILE === 'a') await profileStop(a.cdp, 'A batch delete')
await b.page.waitForTimeout(1500)
row('B batch delete', { deletes: DELETES, aDeleteMs: aDelMs, bAllGoneMs: del.ms >= 0 ? Date.now() - t - 1500 : -1, nodes: del.n, ...(await takeLong(b.page)), ...(await heapMb(b.cdp)) })

console.log('page errors A:', JSON.stringify(a.errors.slice(0, 3)), 'B:', JSON.stringify(b.errors.slice(0, 3)))
console.log('RESULT', JSON.stringify({ HISTORY, BURST, DELETES, rows }))
await browser.close()
yws.close()
