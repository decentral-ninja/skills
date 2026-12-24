// Runs the real notification observer from servers/y-websocket/bin/utils.js (the chat.observe(...) block,
// cut out of the file) on a server Y.Doc fed by two client docs, with web-push stubbed.
// usage: DCN_REPO=<website checkout> node real-check.mjs [path to yjs module]
import { readFileSync } from 'node:fs'

if (!process.env.DCN_REPO) throw new Error('set DCN_REPO to the website checkout')
const yjsRepo = `${process.env.DCN_REPO}/src/es/event-driven-web-components-yjs`
const utilsPath = `${yjsRepo}/servers/y-websocket/bin/utils.js`
const Y = await import(process.argv[2] || `${yjsRepo}/src/es/dependencies/yjs.js`)
console.log('yjs:', process.argv[2] || 'repo bundle (13.6)')

// cut out "chat.observe(" ... matching ")"
const source = readFileSync(utilsPath, 'utf8')
const start = source.indexOf('chat.observe(')
if (start === -1) throw new Error('chat.observe not found')
let depth = 0
let end = -1
for (let i = start + 'chat.observe'.length; i < source.length; i++) {
  if (source[i] === '(') depth++
  if (source[i] === ')' && --depth === 0) { end = i + 1; break }
}
const observeBlock = source.slice(start, end)
console.log('observer from utils.js line', source.slice(0, start).split('\n').length, `(${observeBlock.split('\n').length} lines)`)

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

function server () {
  const name = 'room1'
  const doc = new Y.Doc()
  const notifications = {}
  const pushed = []
  const subscriptions = new Map([[name, [{ endpoint: 'stub' }]]])
  const webpush = { sendNotification: (subscription, json) => { pushed.push(JSON.parse(json).text); return Promise.resolve() } }
  const hostAndPort = { protocol: 'wss://', host: 'example.test', port: '' }
  const chat = doc.getArray(`${name}-chat-test-1`)
  // eslint-disable-next-line no-new-func
  new Function('chat', 'name', 'timeoutIDs', 'notifications', 'subscriptions', 'webpush', 'hostAndPort', 'notificationsTextMax', 'notificationsMax', observeBlock)(
    chat, name, new Map(), notifications, subscriptions, webpush, hostAndPort, 10, 10)
  return { doc, notifications, pushed, name }
}

function client (serverDoc) {
  const doc = new Y.Doc()
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(serverDoc))
  doc.on('update', update => Y.applyUpdate(serverDoc, update))
  serverDoc.on('update', update => Y.applyUpdate(doc, update))
  return doc.getArray('room1-chat-test-1')
}

const list = notifications => (notifications || []).map(n => n.text || `{${n.timestamp}}`).join(', ')

async function run (scenario) {
  const { doc, notifications, pushed, name } = server()
  const alice = client(doc)
  const bob = client(doc)
  const senders = scenario === 'same user' ? [alice, alice, alice] : [alice, bob, alice]
  for (const [i, sender] of senders.entries()) {
    sender.push([{ timestamp: i + 1, uid: sender === alice ? 'a' : 'b', text: `msg ${i + 1}`, sendNotifications: true }])
    await sleep(1100)
  }
  const stored = list(notifications[name])
  alice.delete(2, 1)
  alice.delete(0, 1)
  await sleep(1100)
  return `pushed: [${pushed.join(', ')}]  stored: [${stored}]  after deleting msg 3 + msg 1: [${list(notifications[name])}]`
}

for (const scenario of ['alternating users', 'same user']) {
  try {
    console.log(`${scenario.padEnd(17)}: ${await run(scenario)}`)
  } catch (error) {
    console.log(`${scenario}: THREW ${error.message}`)
  }
}
