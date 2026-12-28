// Probe (2026-12-28, todo item 4b): the mute button (bell) of a room or provider stops the notification fetch, push messages keep coming.
// Cause: chat molecules/Notifications.js sends yjs-mute-notifications; yjs controllers/Notifications.js only stores the mutes and
// _getNotifications filters the fetch with them. The push subscription at the server stays, the auto subscribe on every load
// (permission granted) subscribes the muted room again, and the service worker's resubscribeAll renews it, too.
// Part 1, browser: the page gets a fake service worker registration with a fake push subscription (headless has no push service),
//   the server's /subscribe and /unsubscribe are caught by context.route. Mute a room / a server, reload: no server subscribe for it
//   allowed, the worker must get the mutes. Unmute: the worker gets the new mutes.
// Part 2, node: the real NotificationServiceWorker.js runs in a vm with stubbed localforage, fetch, push subscription and clients;
//   checks that mutes unsubscribe at the server, unmute subscribes again, resubscribeAll skips muted, a push of a muted room stays silent.
// Controllers listen on self.Environment.activeRoute, events on document.body never reach them.
// Own y-websocket, dead proxy. NOTIF_FIX=<patched controllers/Notifications.js>, SW_FIX=<patched serviceWorkers/NotificationServiceWorker.js>.
// Usage: DCN_REPO=/path/to/website [NOTIF_FIX=file] [SW_FIX=file] node unsubscribe-push-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || 'http://localhost:4200/'
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')
const fix = process.env.NOTIF_FIX
const swFile = process.env.SW_FIX || `${process.env.DCN_REPO}/src/es/event-driven-web-components-yjs/src/es/serviceWorkers/NotificationServiceWorker.js`
const results = []
const check = (name, ok, info = '') => {
  results.push(ok)
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ` ${info}` : ''}`)
}

// ---------- Part 1: controller in the browser ----------
const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const httpOrigin = new URL(yws.url.replace(/^ws/, 'http')).origin
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await (engine === 'firefox' ? firefox.launch({ proxy }) : chromium.launch({ channel: 'chromium', proxy }))

const fakeServiceWorker = () => {
  self.__swMessages = []
  const subscription = {
    endpoint: 'https://push.invalid/probe-endpoint',
    options: {},
    toJSON () { return { endpoint: this.endpoint, keys: { p256dh: 'probe', auth: 'probe' } } },
    unsubscribe: async () => true
  }
  const registration = {
    active: { postMessage: message => self.__swMessages.push(JSON.parse(message)) },
    update () {},
    pushManager: { getSubscription: async () => subscription, subscribe: async () => subscription }
  }
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { register: async () => registration, ready: Promise.resolve(registration), controller: null, addEventListener () {}, removeEventListener () {}, getRegistrations: async () => [registration] }
  })
  // a user who allowed notifications earlier: the controller subscribes on load
  if (!self.Notification) self.Notification = class {}
  Object.defineProperty(self.Notification, 'permission', { configurable: true, get: () => 'granted' })
  self.Notification.requestPermission = async () => 'granted'
}

const runBrowser = async (name, muteDetail) => {
  const room = `chat-unsub-probe-${randomUUID()}`
  const url = `${base}?page=/chat&room=${room}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 } })
  await context.addInitScript(fakeServiceWorker)
  const posts = []
  await context.route(new RegExp(`^${httpOrigin.replace(/[.]/g, '\\.')}/(un)?subscribe$`), async route => {
    const body = JSON.parse(route.request().postData() || '{}')
    posts.push({ route: new URL(route.request().url()).pathname.slice(1), room: body.room })
    await route.fulfill({ status: 200, body: 'ok' })
  })
  if (fix) await context.route(/\/event-driven-web-components-yjs\/src\/es\/controllers\/Notifications\.js(\?.*)?$/, route => route.fulfill({ path: fix, contentType: 'text/javascript; charset=utf-8' }))
  const page = await context.newPage()
  const load = async () => {
    await page.goto(url)
    await page.locator('chat-a-input').waitFor({ state: 'attached', timeout: 90000 })
    await page.waitForTimeout(2500)
  }
  const dispatch = async (type, detail) => {
    await page.evaluate(([type, detail]) => (self.Environment?.activeRoute || document.body).dispatchEvent(new CustomEvent(type, { detail, bubbles: true, cancelable: true, composed: true })), [type, detail])
    await page.waitForTimeout(2000)
  }
  const mutesMessages = async () => (await page.evaluate(() => self.__swMessages)).filter(m => m.key === 'mutes').map(m => m.value)
  await load()
  check(`${name}: control, subscribe on load`, posts.some(p => p.route === 'subscribe' && p.room === room), JSON.stringify(posts.map(p => p.route)))
  const detail = muteDetail(room)
  await dispatch('yjs-mute-notifications', detail)
  const mutedNow = (await mutesMessages()).at(-1)
  check(`${name}: worker gets the mutes`, !!mutedNow && (detail.hostname ? mutedNow.hostnames.includes(detail.hostname) : mutedNow.roomNames.includes(room)), JSON.stringify(mutedNow || null))
  posts.length = 0
  await load()
  check(`${name}: reload, no server subscribe for the muted ${detail.hostname ? 'server' : 'room'}`, !posts.some(p => p.route === 'subscribe' && p.room === room), JSON.stringify(posts.map(p => p.route)))
  const swEntry = (await page.evaluate(() => self.__swMessages)).some(m => m.key === 'subscription' && m.route === 'subscribe' && m.room === room)
  check(`${name}: worker still remembers the room (for unmute)`, swEntry)
  await dispatch('yjs-unmute-notifications', detail)
  const unmutedNow = (await mutesMessages()).at(-1)
  check(`${name}: unmute, worker gets the new mutes`, !!unmutedNow && !(detail.hostname ? unmutedNow.hostnames.includes(detail.hostname) : unmutedNow.roomNames.includes(room)), JSON.stringify(unmutedNow || null))
  await context.close()
}

console.log(engine, fix ? `controller fix ${fix}` : 'current controller', '|', process.env.SW_FIX ? `worker fix ${swFile}` : 'current worker')
await runBrowser('room muted', room => ({ roomName: room }))
await runBrowser('server muted', () => ({ hostname: new URL(httpOrigin).hostname }))
await browser.close()
yws.close()

// ---------- Part 2: service worker in a node vm ----------
const store = new Map()
const fetches = []
const shown = []
const listeners = {}
const subscription = { endpoint: 'https://push.invalid/probe', toJSON () { return { endpoint: this.endpoint, keys: { p256dh: 'p', auth: 'a' } } } }
const sandbox = {
  console,
  URL,
  navigator: { userAgent: 'Mozilla/5.0 Chrome/140', language: 'en' },
  fetch: async (url, init) => { fetches.push({ url, room: JSON.parse(init.body).room }); return { ok: true, status: 200 } },
  clients: { matchAll: async () => [] },
  location: { origin: 'https://probe.invalid' }
}
sandbox.self = sandbox
sandbox.addEventListener = (type, listener) => (listeners[type] = listener)
sandbox.registration = {
  pushManager: { getSubscription: async () => subscription },
  showNotification: async (title, options) => shown.push({ title, tag: options.tag }),
  getNotifications: async () => []
}
vm.createContext(sandbox)
vm.runInContext(`${readFileSync(swFile, 'utf8')}\n;globalThis.__NSW = NotificationServiceWorker`, sandbox)
// in-memory localforage instead of indexedDB
sandbox.localforage = {
  config () {},
  getItem: async key => (store.has(key) ? structuredClone(store.get(key)) : null),
  setItem: async (key, value) => store.set(key, structuredClone(value)),
  removeItem: async key => store.delete(key),
  iterate: async callback => store.forEach((value, key) => callback(value, key))
}
vm.runInContext('new (globalThis.__NSW())()', sandbox)
const message = async data => {
  const promises = []
  await listeners.message({ data: JSON.stringify(data), waitUntil: promise => promises.push(promise), preventDefault () {} })
  await Promise.all(promises)
}
const push = async data => {
  const promises = []
  listeners.push({ data: { json: () => data }, waitUntil: promise => promises.push(promise) })
  await Promise.all(promises)
}
const take = () => fetches.splice(0).map(f => `${f.url.replace(/^http:\/\//, '')} ${f.room}`)
await message({ key: 'subscription', route: 'subscribe', url: 'http://a.test:1', room: 'r1', uid: 'u' })
await message({ key: 'subscription', route: 'subscribe', url: 'http://b.test:2', room: 'r2', uid: 'u' })
await message({ key: 'mutes', value: { roomNames: ['r1'], hostnames: [] } })
let got = take()
check('worker: mute room r1 -> unsubscribe r1 at its server', got.length === 1 && got[0] === 'a.test:1/unsubscribe r1', JSON.stringify(got))
await message({ key: 'mutes', value: { roomNames: [], hostnames: ['b.test'] } })
got = take()
check('worker: unmute r1, mute server b.test -> subscribe r1, unsubscribe r2', got.length === 2 && got.includes('a.test:1/subscribe r1') && got.includes('b.test:2/unsubscribe r2'), JSON.stringify(got))
await message({ key: 'resubscribe' })
got = take()
check('worker: resubscribeAll skips the muted server', got.length === 1 && got[0] === 'a.test:1/subscribe r1', JSON.stringify(got))
shown.length = 0
await push({ room: 'r2', sendNotifications: true, hostAndPort: 'ws://b.test:2', uid: 'other', timestamp: 1, text: 'hi' })
check('worker: push from the muted server stays silent', shown.length === 1 && shown[0].tag.startsWith('silent|'), JSON.stringify(shown))
shown.length = 0
await push({ room: 'r1', sendNotifications: true, hostAndPort: 'ws://a.test:1', uid: 'other', timestamp: 2, text: 'hi' })
check('worker: control, push of an unmuted room shows', shown.length === 1 && !shown[0].tag.startsWith('silent|'), JSON.stringify(shown))
check('worker: mutes are no room in the notification list', (await new Promise(resolve => {
  const keys = []
  sandbox.localforage.iterate((value, key) => keys.push(key)).then(() => resolve(keys))
})).includes('mutes') ? vm.runInContext('new (globalThis.__NSW())().reservedKeys', sandbox).includes('mutes') : true)

console.log(results.every(Boolean) ? 'RESULT: mute stops push, too' : `RESULT: ${results.filter(ok => !ok).length} FAILS, MUTED ROOMS STILL GET PUSH`)
