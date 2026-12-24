// Probe: chat-m-users (Users.js). Calls the static renderers and setActive with crafted peer uids.
// Sinks: uid in single-quoted attributes (:487, :489), active uid (:470), selectors from uid (:430, :497, :499).
// Payloads only push a marker into self.__xss. Checks: injected elements / attributes, thrown errors, listed users.
// Usage: node users-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const page = await (await browser.newContext()).newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
await page.goto(`${base}/?page=/chat&room=chat-random-room-${randomUUID()}`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
await page.keyboard.press('Escape')

const result = await page.locator('chat-a-input').evaluate(async input => {
  self.__xss = []
  const Users = (await import(new URL('./src/es/chat/es/components/molecules/Users.js', location.href).href)).default
  const img = marker => `<img src=x onerror="self.__xss.push('${marker}')">`
  const epoch = JSON.stringify({ epoch: Date.now() })
  const user = (uid, nickname) => ({ uid, nickname, epoch, awarenessEpoch: epoch, localEpoch: epoch, connectedUsers: {}, mutuallyConnectedUsers: {}, isSelf: false })
  // everything in the list, also inside <template> content (wct-load-template-tag unfolds it later)
  const scan = root => {
    const nodes = [root, ...Array.from(root.querySelectorAll('template')).map(t => t.content)]
    return {
      imgs: nodes.flatMap(n => Array.from(n.querySelectorAll('img')).map(e => e.outerHTML.slice(0, 100))),
      probeAttr: nodes.flatMap(n => Array.from(n.querySelectorAll('[data-probe]')).map(e => `${e.tagName.toLowerCase()}[data-probe=${e.getAttribute('data-probe')}]`))
    }
  }
  const list = async (name, users) => {
    const target = document.createElement('ol')
    const other = document.createElement('ol')
    input.before(target)
    const map = new Map(users.map(u => [u.uid, u]))
    let error = null
    try {
      await Users.renderUserTableList(target, other, undefined, map, map, { timestamp: Date.now() - 1000, uid: 'nobody' }, true, null, false)
    } catch (e) {
      error = e.message.slice(0, 150)
    }
    return [name, { error, listed: Array.from(target.children).map(n => n.getAttribute('uid')), ...scan(target) }]
  }
  const out = []
  // :487 / :489 attribute break-out
  out.push(await list('uidAttr', [user('u-good', 'good'), user(`x'>${img('uidAttr')}<b data-probe='uid`, 'evil')]))
  // :497 selector: a ' in a peer uid, next to a good user
  out.push(await list('uidSelector', [user('u-good', 'good'), user('o\'brien', 'quote')]))
  // :470 active uid into chat-a-p2p-graph
  const graph = document.createElement('div')
  input.before(graph)
  let graphError = null
  try {
    Users.renderP2pGraph(graph, new Map([['u-good', user('u-good', 'good')]]), '<>', `x'>${img('activeUid')}<b data-probe='active`)
  } catch (e) {
    graphError = e.message.slice(0, 150)
  }
  out.push(['activeUid', { error: graphError, ...scan(graph) }])
  // :430 setActive selector with a ' (card click / graph click / nickname click)
  const ol = document.createElement('ol')
  ol.innerHTML = '<li uid="u-good"></li>'
  const fakeThis = { setAttribute () {}, removeAttribute () {}, dialogEl: null }
  let activeError = null
  try {
    Users.prototype.setActive.call(fakeThis, 'uid', 'o\'brien', [ol], true, false)
  } catch (e) {
    activeError = e.message.slice(0, 150)
  }
  out.push(['setActive', { error: activeError }])
  await new Promise(resolve => setTimeout(resolve, 2000))
  return out
})
for (const [name, r] of result) console.log(name, JSON.stringify(r))
console.log('markers run:', JSON.stringify(await page.evaluate(() => self.__xss)))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
