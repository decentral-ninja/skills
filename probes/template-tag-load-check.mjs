// Probe (2026-12-31, todo 16): own sent message stays a packed wct-load-template-tag (Chat.js:470) on a slow browser.
// His case: own message, just sent, non-main room, browser under load (trace: GC, long tasks, 77 tags at room render).
// One page, own y-websocket, dead proxy. Two rooms with history. CDP CPU throttle. Scenarios, each ROUNDS times:
//   reload   send right after the room reload (while the history tags render)
//   switch   room switch (pushState, like Rooms.js submit-room-name), send right after
//   near     scrolled near (not at) the bottom, send
//   hidden   tab hidden, send, tab shown
// After each send: the sent message's tag still packed after SETTLE ms → STUCK, with isObserving, rect, root.
// Usage: probe.sh template-tag-load-check [THROTTLE=6] [HISTORY=80] [ROUNDS=4] [SETTLE=4000] [chromium|firefox]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'

const engine = process.argv[2] || 'chromium'
const base = 'http://localhost:4200/'
const throttle = Number(process.env.THROTTLE || 6)
const history = Number(process.env.HISTORY || 80)
const rounds = Number(process.env.ROUNDS || 4)
const settle = Number(process.env.SETTLE || 4000)
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')

const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const roomUrl = room => `${base}?page=/chat&room=${room}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`
const rooms = [`chat-load-a-${randomUUID()}`, `chat-load-b-${randomUUID()}`]
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await (engine === 'firefox' ? firefox.launch({ proxy }) : chromium.launch({ channel: 'chromium', proxy }))
const context = await browser.newContext({ viewport: { width: 1000, height: 800 } })
const page = await context.newPage()
const logs = []
page.on('console', msg => { if (/IntersectionObserver|template tag|not\(:defined\)/i.test(msg.text())) logs.push(`${msg.type()}: ${msg.text().slice(0, 160)}`) })
page.on('pageerror', error => logs.push(`pageerror: ${error.message.slice(0, 160)}`))

const ready = async () => {
  await page.locator('chat-a-input').waitFor({ state: 'attached', timeout: 120000 })
}
const send = text => (sentRoom = new URL(page.url()).searchParams.get('room')?.slice(10, 16)) && page.locator('chat-a-input').evaluate((el, value) => (self.__probeSendInput = el) && (self.__probeSendConnected = el.isConnected) && el.dispatchEvent(new CustomEvent('chat-add', {
  detail: { input: { value }, replyToTextObj: null, noDefaultEncryption: true },
  bubbles: true,
  cancelable: true,
  composed: true
})), text)
// same as Rooms.js submit-room-name with a link: pushState on the own origin, the router (Router.js:167 proxy) routes it
const switchRoom = room => page.evaluate(url => self.history.pushState({ ...self.history.state }, '', url), roomUrl(room))
const findTag = label => page.evaluate(label => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const main = self.mainScrollElement || all(document, 'main')[0]
  const view = main.getBoundingClientRect()
  const tag = all(document, 'wct-load-template-tag[uid]').find(tag => tag.querySelector(':scope > template')?.innerHTML.includes(label))
  if (!tag) {
    const msg = all(document, 'chat-m-message[uid]').find(m => [m.textContent, m.shadowRoot?.textContent, m.querySelector('template')?.innerHTML].some(t => t?.includes(label)))
    return { packed: false, unpacked: !!msg, from: msg?.getAttribute('from-load-template-tag') }
  }
  const r = tag.getBoundingClientRect()
  return {
    packed: true,
    isObserving: tag.isObserving,
    isIntersecting: tag.isIntersecting,
    intersectingIsRender: tag.intersecting === tag.renderHTML,
    connected: tag.isConnected,
    rootIsMain: tag.intersectionObserverInitUsed?.root === main,
    rootConnected: tag.intersectionObserverInitUsed?.root?.isConnected,
    rootMargin: tag.intersectionObserverInitUsed?.rootMargin,
    rect: `${Math.round(r.top - view.top)}/${Math.round(r.height)} view ${Math.round(view.height)}`,
    scroll: `${Math.round(main.scrollTop)}/${Math.round(main.scrollHeight)}`,
    last: tag.parentNode?.lastElementChild === tag
  }
}, label)

let stuck = 0
const check = async (scenario, label) => {
  await page.waitForTimeout(settle)
  let r = await findTag(label)
  let late = ''
  if (!r.packed && !r.unpacked) {
    // diagnose: in the current room's data? which room is active? rendered later?
    const inData = await inRoomData(label)
    const gone = await sendInputGone()
    await page.waitForTimeout(10000)
    r = await findTag(label)
    late = ` → +10 s: ${r.packed ? 'packed' : r.unpacked ? 'ok ' + r.from : 'still not rendered'}, in room data ${inData}, url room ${new URL(page.url()).searchParams.get('room')?.slice(10, 16)}, sent to ${sentRoom}, send input replaced ${gone}`
    if (!r.packed && !r.unpacked) { notRendered++; lost.push(label) }
  }
  if (r.packed) stuck++
  console.log(`${scenario} ${label}: ${r.packed ? 'STUCK ' + JSON.stringify(r) : r.unpacked ? 'ok ' + r.from : 'not rendered'}${late}`)
}
let notRendered = 0
const lost = []
let sentRoom = ''
const inRoomData = label => page.locator('chat-a-input').evaluate(async (el, label) => {
  const detail = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
  return (await detail.getAll()).some(t => String(t.text).includes(label))
}, label).catch(error => `error ${error.message.slice(0, 60)}`)
// was the chat-a-input the send went to replaced meanwhile (old room's view)? send() marks it with self.__probeSendInput
const sendInputGone = () => page.evaluate(() => self.__probeSendInput ? `${!self.__probeSendInput.isConnected} (connected at dispatch ${self.__probeSendConnected})` : 'no mark')

// history in both rooms (no throttle, fast)
for (const room of rooms) {
  await page.goto(roomUrl(room))
  await ready()
  await page.waitForTimeout(1500)
  for (let i = 1; i <= history; i++) await send(`hist ${room.slice(10, 16)} ${i}`)
  await page.waitForTimeout(2000)
}
const cdp = engine === 'chromium' ? await context.newCDPSession(page) : null
if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
console.log(engine, `throttle ${cdp ? throttle : 'n/a'}x, history ${history}, rounds ${rounds}, settle ${settle} ms`)

let room = 1
for (let n = 1; n <= rounds; n++) {
  // reload: send while the history tags render
  await page.reload()
  await ready()
  let label = `reload-${n}-${randomUUID().slice(0, 6)}`
  await send(label)
  await check('reload', label)

  // switch: room switch, send right after (0 ms, then 300 ms)
  for (const wait of [0, 300]) {
    room = 1 - room
    await page.locator('chat-a-input').evaluate(el => { self.__probeOldInput = el })
    await switchRoom(rooms[room])
    if (wait) await page.waitForTimeout(wait)
    await ready()
    // the old room's chat-a-input stays attached for a moment: a send into it hits a detached element (probe race, no user can do that)
    await page.waitForFunction(() => { const all = (root, found = []) => { root.querySelectorAll('chat-a-input').forEach(el => found.push(el)); root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, found) }); return found }; return all(document).some(el => el !== self.__probeOldInput) || !self.__probeOldInput?.isConnected }, null, { timeout: 120000 })
    label = `switch${wait}-${n}-${randomUUID().slice(0, 6)}`
    await send(label)
    await check(`switch+${wait}`, label)
  }

  // near: one screen above the bottom
  await page.evaluate(() => { const m = self.mainScrollElement; if (m) m.scrollTop = m.scrollHeight - m.clientHeight * 2 })
  label = `near-${n}-${randomUUID().slice(0, 6)}`
  await send(label)
  await check('near', label)

  // hidden: another page in front, send, back
  const front = await context.newPage()
  await front.goto('about:blank')
  await front.bringToFront()
  label = `hidden-${n}-${randomUUID().slice(0, 6)}`
  await send(label)
  await page.waitForTimeout(500)
  await page.bringToFront()
  await front.close()
  await check('hidden', label)
}

// where did the lost ones go? fresh load of each room, no throttle
if (lost.length) {
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  for (const r of rooms) {
    await page.goto(roomUrl(r))
    await ready()
    await page.waitForTimeout(3000)
    for (const label of lost) console.log(`lost ${label} in room ${r.slice(10, 16)}: ${await inRoomData(label)}`)
  }
}
console.log('console:', JSON.stringify(logs.slice(0, 20), null, 1))
console.log(`RESULT: ${stuck} stuck tags, ${notRendered} not rendered after +10 s`)
await browser.close()
yws.close()
