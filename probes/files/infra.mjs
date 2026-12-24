// Local-only test setup for the DCN file-sharing probes (no uploads to DCN's public trackers / gateways).
//   tracker   bittorrent-tracker, ws://localhost:8000 (WebTorrent peer discovery between the test browsers)
//   gateway   http://127.0.0.1:5101 → Kubo (API 127.0.0.1:5001, gateway 127.0.0.1:8088), adds CORS, strips Origin
//             (Kubo's API rejects browser origins), logs every request, injects faults (gateway.mode)
//   yws       DCN's y-websocket server (servers/y-websocket/bin/server.js), ws://localhost:1239, so both users share the room
//   browser   Chromium with every host name but localhost / 127.0.0.1 / *.local unresolvable: nothing public is reachable
// Needs: a Kubo daemon (`ipfs daemon`, API 127.0.0.1:5001, gateway 127.0.0.1:8088), the dev server (`npm run serve` in the website
// repo), DCN_REPO = the website checkout.
import http from 'node:http'
import { spawn } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { chromium } from 'playwright'
import TrackerServer from 'bittorrent-tracker/server.js'

export const base = (process.env.DCN_URL || 'http://localhost:4200')
export const TRACKER = 'ws://localhost:8000'
export const GATEWAY = 'http://127.0.0.1:5101'
export const YWS = 'ws://localhost:1239'
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO to the website checkout')
const repo = `${process.env.DCN_REPO}/src/es/event-driven-web-components-yjs`

export function startTracker () {
  const server = new TrackerServer({ udp: false, http: false, ws: true, stats: false })
  const announces = []
  server.on('start', addr => announces.push(addr))
  return new Promise(resolve => server.listen(8000, 'localhost', () => resolve({ server, announces, close: () => new Promise(r => server.close(r)) })))
}

// mode: { fetchStatus?: number (answer every /ipfs/ GET with this status + an HTML body), fetchStatusFor?: string[] (only these CIDs),
//         catDelay?: ms (delay /api/v0/cat), catFail?: boolean, addFail?: boolean, fetchDelay?: ms }
export function startGateway () {
  const log = []
  const mode = {}
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, HEAD, OPTIONS',
    'access-control-allow-headers': '*',
    'access-control-expose-headers': 'X-Stream-Output, X-Chunked-Output, X-Content-Length, Content-Length'
  }
  const server = http.createServer(async (request, response) => {
    const entry = { t: Date.now(), method: request.method, path: request.url.slice(0, 160) }
    log.push(entry)
    if (request.method === 'OPTIONS') { response.writeHead(204, cors); return response.end() }
    const isApi = request.url.startsWith('/api/v0/')
    const isIpfs = request.url.startsWith('/ipfs/')
    if (!isApi && !isIpfs) { response.writeHead(404, cors); return response.end('not found') }
    const cid = isIpfs ? request.url.split('/')[2]?.split('?')[0] : new URL(request.url, 'http://x').searchParams.get('arg')
    if (isIpfs && mode.fetchStatus && (!mode.fetchStatusFor || mode.fetchStatusFor.includes(cid))) {
      if (mode.fetchDelay) await sleep(mode.fetchDelay)
      entry.injected = mode.fetchStatus
      response.writeHead(mode.fetchStatus, { ...cors, 'content-type': 'text/html' })
      return response.end(`<html><body><h1>${mode.fetchStatus} gateway error</h1></body></html>`)
    }
    if (isIpfs && mode.fetchDelay) await sleep(mode.fetchDelay)
    if (isApi && request.url.startsWith('/api/v0/cat')) {
      if (mode.catDelay) await sleep(mode.catDelay)
      if (mode.catFail) { entry.injected = 'catFail'; response.writeHead(500, cors); return response.end('{"Message":"injected"}') }
    }
    if (isApi && request.url.startsWith('/api/v0/add') && mode.addFail) {
      entry.injected = 'addFail'; response.writeHead(500, cors); return response.end('{"Message":"injected"}')
    }
    // only content headers: Kubo's API answers 403 to browser requests (Origin, Referer, Sec-Fetch-*, User-Agent)
    const headers = { host: isApi ? '127.0.0.1:5001' : '127.0.0.1:8088' }
    for (const key of ['content-type', 'content-length', 'transfer-encoding', 'range', 'accept']) if (request.headers[key]) headers[key] = request.headers[key]
    const upstream = http.request({ host: '127.0.0.1', port: isApi ? 5001 : 8088, method: request.method, path: request.url, headers }, upstreamResponse => {
      entry.status = upstreamResponse.statusCode
      const outHeaders = { ...upstreamResponse.headers }
      for (const key of Object.keys(outHeaders)) if (key.startsWith('access-control-')) delete outHeaders[key]
      response.writeHead(upstreamResponse.statusCode, { ...outHeaders, ...cors })
      upstreamResponse.pipe(response)
    })
    upstream.on('error', error => { entry.status = 'upstream-error'; response.writeHead(502, cors); response.end(String(error)) })
    request.pipe(upstream)
  })
  return new Promise(resolve => server.listen(5101, '127.0.0.1', () => resolve({ server, log, mode, close: () => new Promise(r => server.close(r)) })))
}

export function startYws () {
  const persistence = (process.env.DCN_PROBE_OUT || '/tmp/dcn-probes') + '/files/yws-leveldb'
  rmSync(persistence, { recursive: true, force: true })
  mkdirSync(persistence, { recursive: true })
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [`${repo}/servers/y-websocket/bin/server.js`], {
      env: { PATH: process.env.PATH, PORT: '1239', HOST: 'localhost', YPERSISTENCE: persistence },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    let out = ''
    const onData = data => { out += data; if (String(data).includes('running at')) resolve({ child, close: () => child.kill() }) }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.on('exit', code => reject(new Error(`y-websocket exited ${code}\n${out}`)))
    setTimeout(() => reject(new Error(`y-websocket start timeout\n${out}`)), 15000)
  })
}

export function launch (headless = true) {
  return chromium.launch({
    channel: 'chromium',
    headless,
    args: [
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE *.local',
      '--disable-features=WebRtcHideLocalIpsWithMdns'
    ]
  })
}

// one DCN user: own context (own OPFS, keys, uid), room on the local y-websocket only
export async function openUser (browser, room, name) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const user = { context, page, name, errors: [], console: [] }
  // known, accepted noise (dcn-router-pages c-router.md: Mismatches): Router.js doesn't catch the skipped transition's ready
  page.on('pageerror', error => { if (!error.message.includes('Transition was skipped')) user.errors.push(error.message.slice(0, 200)) })
  page.on('console', message => { if (/webtorrent|ipfs|cid|gateway|infoHash/i.test(message.text())) user.console.push(`${message.type()}: ${message.text().slice(0, 200)}`) })
  await page.goto(`${base}/?page=/chat&room=${encodeURIComponent(room)}&websocket-url=${encodeURIComponent(YWS)}`)
  await page.waitForFunction(() => !!self.Environment && document.body.getAttribute('webtorrent-ready') === 'true', null, { timeout: 90000 })
  await page.waitForTimeout(3000)
  await page.keyboard.press('Escape')
  return user
}

// the user skill: chat-input-upload on chat-a-input, local tracker + gateway only; returns the message text (magnet link)
export async function upload (user, files, { encrypt = false, text = '', send = true } = {}) {
  return user.page.locator('chat-a-input').evaluate((el, { files, encrypt, text, send, TRACKER, GATEWAY }) => new Promise(resolve => {
    const input = files.map(({ name, type, base64 }) => new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], name, { type }))
    self.__uploadLog = []
    el.dispatchEvent(new CustomEvent('chat-input-upload', {
      detail: { files: input, encrypt, pause: false, text, send, webtorrentTrackers: [TRACKER], ipfsTrackers: [GATEWAY], resolve, callback: (status, detail) => self.__uploadLog.push(`${status} ${detail?.cid || detail?.error || ''}`) },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  }).then(result => String(result)), { files, encrypt, text, send, TRACKER, GATEWAY })
}

export const file = (name, type, content) => ({ name, type, base64: Buffer.from(content).toString('base64') })
export const randomBytes = n => { const b = Buffer.alloc(n); for (let i = 0; i < n; i++) b[i] = (i * 7919 + n) % 251; return b }

// state of the v-webtorrent in the message with this infoHash
export function viewState (user, infoHash) {
  return user.page.evaluate(infoHash => {
    const views = []
    const walk = root => root.querySelectorAll('*').forEach(el => {
      if (el.tagName === 'V-WEBTORRENT' && el.infoHash === infoHash) views.push(el)
      if (el.shadowRoot) walk(el.shadowRoot)
    })
    walk(document)
    return views.map(view => ({
      attrs: Array.from(view.attributes).map(a => a.name).filter(name => !['torrent-id', 'uid', 'room', 'timestamp', 'class', 'style'].includes(name)),
      done: !!view.torrent?.done,
      progress: view.torrent?.progress,
      peers: view.torrent?.numPeers,
      status: view.root?.querySelector('#torrent-status')?.textContent,
      ipfs: view.root?.querySelector('#ipfs-status')?.textContent,
      rendered: Array.from(view.querySelectorAll('[is-clone]')).map(el => el.tagName.toLowerCase()).concat(Array.from(view.root.querySelectorAll('summary > figure > *, summary > a')).map(el => el.tagName.toLowerCase()))
    }))
  }, infoHash)
}

export async function startAll () {
  const [tracker, gateway, yws] = await Promise.all([startTracker(), startGateway(), startYws()])
  const browser = await launch(!process.argv.includes('headed'))
  return { tracker, gateway, yws, browser, close: async () => { await browser.close(); await tracker.close(); await gateway.close(); yws.close() } }
}
