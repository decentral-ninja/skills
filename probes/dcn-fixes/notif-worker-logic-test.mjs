// Logic test of NotificationServiceWorker.handlePush in a Node vm with stubs: which notifications does it show for a push?
// Usage: node notif-worker-logic-test.mjs <path to NotificationServiceWorker.js>. Says nothing about Chrome's own enforcement.
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const file = process.argv[2]
const own = '{"epoch":1,"uuid":"own"}'
const stranger = '{"epoch":2,"uuid":"stranger"}'
const run = async ({ userAgent, clients, data, declarative = false }) => {
  const shown = []
  const store = new Map([['uid', [own]]])
  const context = {
    console,
    navigator: { userAgent, language: 'en' },
    location: { origin: 'https://decentral.ninja' },
    URL,
    Promise,
    setTimeout,
    clients: { matchAll: async () => clients.map(client => ({ ...client, postMessage () {} })), openWindow: async () => {} },
    addEventListener: () => {}
  }
  context.self = context
  context.registration = {
    showNotification: async (title, options) => { shown.push({ title, tag: options.tag, closed: false }) },
    getNotifications: async ({ tag } = {}) => shown.filter(n => !n.closed && (!tag || n.tag === tag)).map(n => ({ close: () => { n.closed = true } }))
  }
  vm.createContext(context)
  vm.runInContext(`${readFileSync(file, 'utf8')}\n;this.NotificationServiceWorker = NotificationServiceWorker`, context)
  context.localforage = { config () {}, getItem: async key => store.get(key) ?? null, setItem: async (key, value) => store.set(key, value), iterate: async () => {}, removeItem: async () => {} }
  const worker = new (context.NotificationServiceWorker())()
  await worker.handlePush(data, declarative)
  return shown.map(n => `${n.title}${n.closed ? ' (closed at once)' : ''}`)
}
const chrome = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'
const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1'
const push = uid => ({ room: 'chat-a', type: 'update', uid, nickname: 'n', text: 't', timestamp: Date.now(), sendNotifications: true })
const visibleA = [{ visibilityState: 'visible', url: 'https://decentral.ninja/?page=/chat&room=chat-a' }]
const visibleB = [{ visibilityState: 'visible', url: 'https://decentral.ninja/?page=/chat&room=chat-b' }]
const hidden = [{ visibilityState: 'hidden', url: 'https://decentral.ninja/?page=/chat&room=chat-a' }]
const cases = [
  ['Chrome, own message, room visible (just sent it)', { userAgent: chrome, clients: visibleA, data: push(own) }],
  ['Chrome, own message, other room visible', { userAgent: chrome, clients: visibleB, data: push(own) }],
  ['Chrome, own message, no window visible', { userAgent: chrome, clients: hidden, data: push(own) }],
  ['Chrome, stranger, room visible', { userAgent: chrome, clients: visibleA, data: push(stranger) }],
  ['Chrome, stranger, other room visible', { userAgent: chrome, clients: visibleB, data: push(stranger) }],
  ['Chrome, stranger, no window visible', { userAgent: chrome, clients: hidden, data: push(stranger) }],
  ['Safari, own message, room visible', { userAgent: safari, clients: visibleA, data: push(own) }],
  ['Safari, stranger, room visible', { userAgent: safari, clients: visibleA, data: push(stranger) }],
  ['Safari, stranger, no window visible', { userAgent: safari, clients: hidden, data: push(stranger) }]
]
for (const [name, options] of cases) console.log(`${name}: ${JSON.stringify(await run(options))}`)
