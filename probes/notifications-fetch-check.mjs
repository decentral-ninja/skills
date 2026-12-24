// 3d render guard probe: c-notifications fetched notifications (yjs controllers/Notifications.js).
// Stubs a provider server's /get-notifications and calls the live element's real _fetchNotifications, then the real
// static _updateNotifications with that result (the same chain updateNotifications runs).
// Cases: nullEntry (a null notification next to a good one, :716), originOverride (server sends its own origin: 42, :640).
// Expected after yjs 64a4c1f: no throw, the good notification survives, origin is ours.
// Usage: node notifications-fetch-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const room = `chat-random-room-${randomUUID()}`
const stubOrigin = 'https://notify.evil.test'
const now = Date.now()
const bodies = {
  nullEntry: { [room]: [null, { timestamp: now + 1000, nickname: 'good' }] },
  originOverride: { origin: 42, [room]: [{ timestamp: now + 2000, nickname: 'good' }] }
}

const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
// service worker blocked: page.route does not see its fetches
const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST' }
let current = 'nullEntry'
await page.route(/notify\.evil\.test\/get-notifications/, route => route.request().method() === 'OPTIONS'
  ? route.fulfill({ status: 204, headers: cors })
  : route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(bodies[current]) }))
await page.goto(`${base}/?page=/chat&room=${room}`)
// c-notifications sits in p-chat's shadow root: deep lookup, kept as self.__cNotifications
await page.waitForFunction(() => {
  const find = root => root.querySelector('c-notifications') || Array.from(root.querySelectorAll('*')).reduce((acc, el) => acc || (el.shadowRoot && find(el.shadowRoot)), null)
  return !!(self.__cNotifications = find(document))?._fetchNotifications
}, null, { timeout: 90000 })

for (const name of Object.keys(bodies)) {
  current = name
  const result = await page.evaluate(async ({ stubOrigin, room }) => {
    const el = self.__cNotifications
    const fetched = await el._fetchNotifications(stubOrigin, JSON.stringify([room]))
    let updated
    try {
      updated = el.constructor._updateNotifications(null, { [room]: { entered: [0] } }, {}, [fetched], /^[a-zA-Z0-9+.-]*:\/\//, [])
    } catch (error) {
      return { fetchedOrigin: fetched.origin, throws: error.message }
    }
    return { fetchedOrigin: fetched.origin, notifications: (updated[room] || []).map(n => `${n.nickname}@${n.host}`) }
  }, { stubOrigin, room })
  console.log(engine, name, JSON.stringify(result))
}
console.log('page errors:', JSON.stringify(errors.filter(e => /notification|replace|timestamp/i.test(e))))
await browser.close()
