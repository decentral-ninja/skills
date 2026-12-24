// End-to-end probe: which pushes does DCN's y-websocket server send, and to whom? A local HTTPS fake push service receives them and
// decrypts them (keys generated here); each page gets a fake PushSubscription (test-only init script, headless Chromium has no push
// service). Own server with NODE_TLS_REJECT_UNAUTHORIZED=0 (only for the local self-signed fake endpoint). Reads uids and push payloads.
import { spawn } from 'node:child_process'
import { createECDH, randomBytes } from 'node:crypto'
import { readFileSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:https'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// DCN_REPO: the website checkout. DCN_PUSH_CERTS: a folder with a self-signed key.pem + cert.pem for the fake push service, e.g.
// openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 30 -subj /CN=localhost
if (!process.env.DCN_REPO || !process.env.DCN_PUSH_CERTS) throw new Error('set DCN_REPO and DCN_PUSH_CERTS')
const repo = process.env.DCN_REPO
const yjsServer = join(repo, 'src/es/event-driven-web-components-yjs/servers/y-websocket')
const ece = createRequire(join(yjsServer, 'package.json'))('http_ece')
const dir = process.env.DCN_PUSH_CERTS
const b64u = buffer => Buffer.from(buffer).toString('base64url')

// fake push service
const users = {}
const pushes = []
const pushServer = createServer({ key: readFileSync(join(dir, 'key.pem')), cert: readFileSync(join(dir, 'cert.pem')) }, (request, response) => {
  const chunks = []
  request.on('data', chunk => chunks.push(chunk))
  request.on('end', () => {
    const name = request.url.split('/').pop()
    const user = users[name]
    let data = null
    try {
      const plain = ece.decrypt(Buffer.concat(chunks), { version: 'aes128gcm', privateKey: user.ecdh, authSecret: user.auth })
      const json = JSON.parse(plain.toString())
      data = json.web_push === 8030 ? json.notification.data : json
    } catch (error) { data = `decrypt error ${error.message}` }
    pushes.push({ to: name, at: Date.now(), data })
    response.writeHead(201)
    response.end()
  })
})
await new Promise(resolve => pushServer.listen(0, 'localhost', resolve))
const pushPort = pushServer.address().port
for (const name of ['alice', 'bob']) {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const auth = randomBytes(16)
  users[name] = { ecdh, auth, subscription: { endpoint: `https://localhost:${pushPort}/push/${name}`, expirationTime: null, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) } } }
}

// own y-websocket
const wsPort = 20000 + Math.floor(Math.random() * 20000)
const yws = spawn(process.execPath, [join(yjsServer, 'bin/server.js')], { env: { PATH: process.env.PATH, PORT: String(wsPort), HOST: 'localhost', YPERSISTENCE: mkdtempSync(join(tmpdir(), 'yws-')), NODE_TLS_REJECT_UNAUTHORIZED: '0' }, stdio: ['ignore', 'pipe', 'pipe'] })
let ywsOut = ''
yws.stdout.on('data', d => { ywsOut += d })
yws.stderr.on('data', d => { ywsOut += d })
await new Promise(resolve => setTimeout(resolve, 2500))
process.env.DCN_WEBSOCKET_URL = `ws://localhost:${wsPort}`

const { startLocalDcn, randomRoom } = await import('../../dcn-playwright/scripts/dcn.mjs')
const { sendMessage } = await import('../../dcn-user-send-message/scripts/send-message.mjs')
const { enterRoom } = await import('../../dcn-user-enter-room/scripts/enter-room.mjs')

const ownUid = page => page.locator('m-chat').evaluate(async node => {
  const answer = await new Promise(resolve => node.dispatchEvent(new CustomEvent('yjs-get-user', { detail: { resolve }, bubbles: true, composed: true })))
  return (await answer)?.user?.uid
})
const fakePush = subscription => {
  const fake = { ...subscription, toJSON () { return subscription }, unsubscribe: () => Promise.resolve(true), options: {} }
  PushManager.prototype.subscribe = () => Promise.resolve(fake)
  PushManager.prototype.getSubscription = () => Promise.resolve(fake)
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

const dcn = await startLocalDcn()
const log = []
try {
  const roomA = randomRoom('push-a')
  const open = async name => {
    const user = await dcn.open(roomA)
    await user.context.addInitScript(fakePush, users[name].subscription)
    await user.context.grantPermissions(['notifications'], { origin: new URL(user.page.url()).origin })
    // reload: with permission granted c-notifications subscribes at once (Notifications.js:488)
    await user.page.reload()
    await user.page.locator('chat-a-input').waitFor({ state: 'attached' })
    return user
  }
  const alice = await open('alice')
  const bob = await open('bob')
  await wait(5000)
  const uids = { aliceA: await ownUid(alice.page), bobA: await ownUid(bob.page) }
  const step = async (name, fn) => {
    const from = pushes.length
    await fn()
    await wait(4000)
    log.push({ step: name, pushes: pushes.slice(from).map(p => ({ to: p.to, room: p.data?.room, fromUid: p.data?.uid === uids.aliceA ? 'aliceA' : p.data?.uid === uids.bobA ? 'bobA' : p.data?.uid === uids.aliceB ? 'aliceB' : p.data?.uid, text: p.data?.text })) })
  }
  await step('alice sends in A', () => sendMessage(alice.page, 'alice in A'))
  await step('bob sends in A', () => sendMessage(bob.page, 'bob in A'))
  await step('alice enters B (no message)', async () => { await enterRoom(alice.page, randomRoom('push-b').replace(/^chat-/, '')); await wait(3000) })
  uids.aliceB = await ownUid(alice.page)
  await step('alice sends in B', () => sendMessage(alice.page, 'alice in B'))
  await step('bob sends in A while alice in B', () => sendMessage(bob.page, 'bob in A again'))
  console.log(JSON.stringify({ uidsDiffer: uids.aliceA !== uids.aliceB, log }, null, 1))
} finally {
  await dcn.close()
  yws.kill()
  pushServer.close()
  if (process.env.SHOW_YWS) console.log(ywsOut)
}
