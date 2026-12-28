// Probe (2026-12-28, todo item 4): after a remote batch delete, the open tab of another user kept one message ("ghost", gone on reload).
// Suspect: chat controllers/Chat.js:270 maps each deleted yjs Item with Object.assign(...item.content.arr). Yjs merges consecutive
// inserts of one client into one Item (arr of several messages); a remote update that deletes such a run without splitting it hands
// over one Item -> Object.assign folds the messages into ONE textObj -> only one gets removed, the others stay until reload.
// A sends N messages, B watches, A deletes all own messages in one quick loop (like dcn-user-delete-message batch), B counts A's
// messages still in its DOM after the delete animation. Also logs B's yjs-chat-update deleted sizes vs getDeleted() lengths.
// Own y-websocket, dead proxy. CHAT_FIX=<patched chat controllers/Chat.js> serves a fix.
// Usage: DCN_REPO=/path/to/website [CHAT_FIX=file] node ghost-delete-check.mjs [chromium|firefox] [messages] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'

const engine = process.argv[2] || 'chromium'
const n = Number(process.argv[3] || 40)
const base = process.argv[4] || 'http://localhost:4200/'
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')
const fix = process.env.CHAT_FIX

const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const url = `${base}?page=/chat&room=chat-ghost-probe-${randomUUID()}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await (engine === 'firefox' ? firefox.launch({ proxy }) : chromium.launch({ channel: 'chromium', proxy }))

// RESYNC=1: B's websocket drops all server messages during the delete and is then closed; y-websocket reconnects and gets every
// missed deletion in ONE sync update (the live case: Weedshaker was in another room). setOffline does not cut an open websocket.
const resync = { hold: false, sockets: [] }
const open = async (withResync = false) => {
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 } })
  if (withResync) {
    await context.routeWebSocket(/^ws:\/\/(localhost|127\.0\.0\.1):\d+/, ws => {
      const server = ws.connectToServer()
      resync.sockets.push(ws)
      ws.onMessage(message => server.send(message))
      server.onMessage(message => { if (!resync.hold) ws.send(message) })
    })
  }
  if (fix) await context.route(/\/chat\/es\/components\/controllers\/Chat\.js(\?.*)?$/, route => route.fulfill({ path: fix, contentType: 'text/javascript; charset=utf-8' }))
  const page = await context.newPage()
  await page.goto(url)
  await page.locator('chat-a-input').waitFor({ state: 'attached', timeout: 90000 })
  await page.waitForTimeout(2500)
  return page
}
const a = await open()
const b = await open(!!process.env.RESYNC)
// B: log every chat update with deletions: yjs deleted size vs textObjs from getDeleted()
await b.evaluate(() => {
  self.__deletes = []
  document.body.addEventListener('yjs-chat-update', async event => {
    if (!event.detail.deleted) return
    const textObjs = await event.detail.getDeleted()
    self.__deletes.push({ items: event.detail.deleted, textObjs: textObjs.length, texts: textObjs.map(t => t.text?.slice(0, 20)) })
  }, true)
})
for (let i = 1; i <= n; i++) {
  await a.locator('chat-a-input').evaluate((el, value) => el.dispatchEvent(new CustomEvent('chat-add', {
    detail: { input: { value }, replyToTextObj: null, noDefaultEncryption: true },
    bubbles: true,
    cancelable: true,
    composed: true
  })), `ghost test ${i} / ${n}`)
  await a.waitForTimeout(40)
}
await b.waitForTimeout(3000)
const uidOfA = await a.locator('chat-a-input').evaluate(async el => {
  const detail = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
  return (await detail.getAll()).find(t => t.isSelf)?.uid
})
const countA = page => page.evaluate(uid => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const els = all(document, `chat-m-message[uid='${uid}'], wct-load-template-tag[uid='${uid}']`)
  return { count: els.length, timestamps: els.map(el => el.getAttribute('timestamp')).slice(0, 5) }
}, uidOfA)
console.log(engine, fix ? `with fix ${fix}` : 'current code', `${n} messages`, process.env.RESYNC ? 'B misses the deletes, then resyncs' : 'B online')
console.log('B before delete:', JSON.stringify(await countA(b)))

const offline = !!process.env.RESYNC
if (offline) resync.hold = true
// A deletes all own messages in one loop, newest first (like the batch delete of dcn-user-delete-message)
await a.locator('chat-a-input').evaluate(async el => {
  const detail = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
  const own = (await detail.getAll()).filter(t => t.isSelf).sort((x, y) => y.timestamp - x.timestamp)
  for (const t of own) el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...t }, bubbles: true, cancelable: true, composed: true }))
})
if (offline) {
  await a.waitForTimeout(3000)
  resync.hold = false
  // close B's sockets: y-websocket reconnects and syncs the missed deletions in one update
  for (const ws of resync.sockets.splice(0)) await ws.close().catch(() => {})
  console.log('B socket closed, resync')
}
await b.waitForTimeout(offline ? 12000 : 6000)
const after = await countA(b)
const deletes = await b.evaluate(() => self.__deletes)
console.log('B yjs-chat-update with deletions:', JSON.stringify(deletes.map(d => `${d.items} items -> ${d.textObjs} textObjs`)))
console.log('B after delete:', JSON.stringify(after))
console.log(after.count ? `RESULT: ${after.count} GHOSTS in B` : 'RESULT: no ghost')
const folded = deletes.filter(d => d.textObjs < d.items)
// a merged Item counts as 1 item, so the honest check: total textObjs vs n
const totalTextObjs = deletes.reduce((sum, d) => sum + d.textObjs, 0)
console.log(`B getDeleted total: ${totalTextObjs} textObjs for ${n} deleted messages${folded.length ? `, ${folded.length} events with fewer textObjs than items` : ''}`)
await b.reload()
await b.locator('chat-a-input').waitFor({ state: 'attached', timeout: 90000 })
await b.waitForTimeout(3000)
console.log('B after reload:', JSON.stringify(await countA(b)))
await browser.close()
yws.close()
