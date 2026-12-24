// Probe: chat-m-providers (Providers.js). Calls the static renderProvidersList and setActive with a peer-advertised
// hostname containing ' and " next to a good one (:689 #id selector inside the reduce, :629 attribute selector),
// and isDialogOpen on a not yet upgraded wct-dialog (:806). Usage: node providers-check.mjs [chromium|firefox] [base url]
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
  const Providers = (await import(new URL('./src/es/chat/es/components/molecules/Providers.js', location.href).href)).default
  const provider = host => ({ origins: ['crdt'], status: ['unknown'], urls: new Map([[`wss://${host}`, { name: 'websocket', url: new URL(`wss://${host}/`), status: 'unknown', origins: ['crdt'] }]]) })
  const out = {}
  // :689 one hostile host next to a good one, rendered twice (second run hits the selector for existing cards too)
  const div = document.createElement('div')
  const graph = document.createElement('div')
  input.before(div, graph)
  const data = { separator: '<>', getCompleteProviders: async () => new Map([['good.test', provider('good.test')], ['a\'b"c.test', provider('a\'b"c.test')]]) }
  try {
    await Providers.renderProvidersList(div, data, 'chat-probe', graph, false, [], false)
    out.list = { listed: Array.from(div.children).map(n => n.getAttribute('id')) }
  } catch (error) {
    out.list = { error: error.message.slice(0, 150), listed: Array.from(div.children).map(n => n.getAttribute('id')) }
  }
  // :629 setActive with that id
  const fakeThis = { setAttribute () {}, removeAttribute () {}, dialogEl: null, roomPromise: Promise.resolve({ room: Promise.resolve('chat-probe') }), providersDiv: div }
  try {
    await Providers.prototype.setActive.call(fakeThis, 'id', 'p_a\'b"c-test', [div], true, false)
    out.setActive = 'ok'
  } catch (error) {
    out.setActive = error.message.slice(0, 150)
  }
  // :806 isDialogOpen while wct-dialog is not upgraded
  const host = document.createElement('div')
  host.innerHTML = '<wct-dialog-not-upgraded></wct-dialog-not-upgraded>'
  const fakeDialogThis = { dialog: document.createElement('wct-dialog-probe') }
  try {
    Providers.prototype.isDialogOpen.call(fakeDialogThis)
    out.isDialogOpen = 'ok'
  } catch (error) {
    out.isDialogOpen = error.message.slice(0, 150)
  }
  return out
})
console.log(engine, JSON.stringify(result, null, 1))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
