// 3d render guard probe: c-users getData (yjs controllers/Users.js:209) calls .forEach on every connectedUsers[url]
// without an array check. B writes one extra entry into the room's users Y.Map (yjs-doc getMap, like c-users itself);
// A records whether getData() of its yjs-users events still resolves, and what the users dialog shows.
// Two clients in a random room on the dev server (public providers). B deletes the entry at the end.
// Usage: node users-map-poison-check.mjs [chromium|firefox] [case] [base url]
//   cases: string (connectedUsers value is a string), noSeparator (key without the separator, referenced user)
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const name = process.argv[3] || 'string'
const base = process.argv[4] || 'http://localhost:4200/'
const providers = '&websocket-url=wss%3A%2F%2Fheroku.decentral.ninja%2F%3Fkeep-alive%3D86400000%2Cwss%3A%2F%2Fwebsocket.peerweb.site%2F%3Fkeep-alive%3D864000000%2Cwss%3A%2F%2Fwebsocket-two.peerweb.site%2F%3Fkeep-alive%3D432000000&webrtc-url=wss%3A%2F%2Fwebrtc.peerweb.site%2F%2Cwss%3A%2F%2Fwebrtc-two.peerweb.site%2F'
const url = `${base}?page=/chat&room=chat-random-room-${randomUUID()}${providers}`
const poisonKey = '{"epoch":1,"uuid":"poison-probe"}'

const browser = await (engine === 'firefox' ? firefox.launch() : chromium.launch({ channel: 'chromium' }))
const open = async label => {
  const page = await (await browser.newContext()).newPage()
  page.errors = []
  page.on('pageerror', error => page.errors.push(error.message.slice(0, 160)))
  page.on('console', msg => { if (msg.type() === 'error') page.errors.push('console: ' + msg.text().slice(0, 160)) })
  await page.goto(url)
  await page.locator('a-icon-reload[is-connected-to-providers=true]').waitFor({ state: 'attached', timeout: 60000 })
  return page
}
const a = await open('A')
// A: record every yjs-users getData outcome
await a.evaluate(() => {
  self.__getData = []
  document.addEventListener('yjs-users', event => {
    event.detail.getData().then(data => self.__getData.push('ok ' + data.allUsers?.size), error => self.__getData.push('ERROR ' + (error?.message || error)))
  }, true)
  document.body.addEventListener('yjs-users', event => {
    event.detail.getData().then(data => self.__getData.push('ok ' + data.allUsers?.size), error => self.__getData.push('ERROR ' + (error?.message || error)))
  })
})
const b = await open('B')
await a.waitForTimeout(8000)
const before = await a.evaluate(() => self.__getData.slice())

// B: write the poison entry
const written = await b.locator('chat-a-input').evaluate((el, { poisonKey, name }) => new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-doc', {
  detail: {
    command: 'getMap',
    arguments: ['users'],
    resolve: result => {
      const map = result.type
      const someUid = Array.from(map.keys()).find(key => key !== poisonKey)
      const value = name === 'noSeparator'
        ? { uid: poisonKey, connectedUsers: { nosep: [{ uid: someUid }] } }
        : { uid: poisonKey, connectedUsers: { 'websocket<>wss://poison.test': 'not-an-array' } }
      map.set(poisonKey, value)
      resolve({ keys: Array.from(map.keys()).length })
    }
  },
  bubbles: true,
  cancelable: true,
  composed: true
}))), { poisonKey, name })
await a.waitForTimeout(10000)
const after = await a.evaluate(() => self.__getData.slice())

// A: open the users dialog and count cards
const dialog = await a.evaluate(async () => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  document.body.dispatchEvent(new CustomEvent('user-dialog-show-event', { bubbles: true, cancelable: true, composed: true }))
  await new Promise(resolve => setTimeout(resolve, 4000))
  return { userCards: all(document, 'chat-m-user').length, usersIconCounter: all(document, 'chat-m-users a-icon-states')[0]?.getAttribute('counter') ?? null }
})

console.log(engine, name, JSON.stringify({ written, before: before.slice(-3), after: after.slice(before.length).slice(-5), dialog }, null, 1))
console.log('A errors:', JSON.stringify(a.errors.slice(-5)))

// cleanup: B removes the entry
await b.locator('chat-a-input').evaluate((el, poisonKey) => new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-doc', {
  detail: { command: 'getMap', arguments: ['users'], resolve: result => { result.type.delete(poisonKey); resolve() } },
  bubbles: true,
  cancelable: true,
  composed: true
}))), poisonKey)
await a.waitForTimeout(6000)
console.log('after cleanup:', JSON.stringify(await a.evaluate(() => self.__getData.slice(-2))))
await browser.close()
