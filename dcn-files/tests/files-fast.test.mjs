// How fast a shared image renders on the receiver, per IPFS gateway behavior, and that the IPFS fallback delivers when the uploader
// is gone (references/c-webtorrent.md: where webtorrent-add gets the torrent; v-webtorrent.md: view-is-stalled, ?render).
// Local only: y-websocket + tracker from startLocalDcn; the IPFS gateways are Playwright routes (no public host).
// Modes: neterr (route.abort), 404 (fast answer, content not there), hang (never answers, like an uncached lookup), serve (like prod:
// the add gateway ipfs.peerweb.site keeps what alice adds and serves cat, dcn-web.peerweb.site serves fetch + ranges, every other
// gateway 404), catonly (like serve, but no web seed delivers: only ipfs cat). DCN_MOBILE=1: bob on 150 ms / 1.6 Mbit, CPU 4x.
// One JSON line per scenario with the event times (ms after the view appeared), the activity log and the gateway requests.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { deflateSync, crc32 } from 'node:zlib'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { uploadFiles } from '../../dcn-user-upload-files/scripts/upload-files.mjs'

const MOBILE = !!process.env.DCN_MOBILE
// DCN_ONLY=<key>: run only that scenario (neterr, notfound, hang, serve, servegone, hanggone)
const only = key => ({ skip: !!process.env.DCN_ONLY && process.env.DCN_ONLY !== key })
let dcn
before(async () => { dcn = await startLocalDcn({ tracker: true }) })
after(async () => { await dcn?.close() })

// a valid noisy RGB png (noise does not compress: several torrent pieces, more than one 256 KiB ipfs chunk)
function png (size = 384) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2
  const rows = []
  for (let y = 0; y < size; y++) rows.push(Buffer.from([0]), randomBytes(size * 3))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))])
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': '*' }
const isGateway = url => url.hostname !== 'localhost' && url.hostname !== '127.0.0.1' && /^\/(ipfs|api\/v0)\//.test(url.pathname)

// the first file part of a multipart body (kubo-rpc-client add)
function multipartFile (body, contentType) {
  const boundary = Buffer.from(`--${/boundary=([^;]+)/.exec(contentType)[1]}`)
  let at = body.indexOf(boundary)
  while (at !== -1) {
    const next = body.indexOf(boundary, at + boundary.length)
    if (next === -1) break
    const part = body.subarray(at + boundary.length, next)
    const headEnd = part.indexOf('\r\n\r\n')
    const head = part.subarray(0, headEnd).toString()
    if (/filename=/.test(head)) return { name: decodeURIComponent(/filename="([^"]*)"/.exec(head)?.[1] || 'file'), bytes: part.subarray(headEnd + 4, part.length - 2) }
    at = next
  }
  return null
}

// the cid like Ipfs.js computes it (cid v0, no raw leaves), with DCN's own importer in that page
function cidOf (page, bytes) {
  return page.evaluate(async base64 => {
    const content = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
    // @ts-ignore
    for await (const result of IpfsUnixfsImporter.importer([{ path: 'f', content: new Blob([content]).stream() }], new BlockstoreCore.MemoryBlockstore(), { cidVersion: 0, rawLeaves: false, wrapWithDirectory: false })) {
      if (result.path) return result.cid.toString()
    }
  }, Buffer.from(bytes).toString('base64'))
}

// gateway mock on a context: every non-local /ipfs/ or /api/v0/ request, logged per host
function gatewayRoute (mode, log, store, cidPage) {
  const hanging = []
  return {
    hanging,
    beforeEnter: async context => {
      await context.route(url => isGateway(url), async route => {
        const request = route.request()
        const url = new URL(request.url())
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
        log.push({ t: Date.now(), host: url.host, path: url.pathname.slice(0, 40), range: request.headers().range || '' })
        if (mode === 'neterr') return route.abort('connectionrefused')
        if (mode === 'hang') return hanging.push(route)
        // catonly: like serve, but dcn-web lacks the content (no web seed delivers): only ipfs cat of the add gateway can
        if (mode === 'serve' || mode === 'catonly') {
          if (url.host === 'ipfs.peerweb.site' && url.pathname === '/api/v0/add' && cidPage) {
            const file = multipartFile(request.postDataBuffer(), request.headers()['content-type'])
            if (file) {
              const cid = await cidPage(file.bytes)
              store.set(cid, file.bytes)
              return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: `${JSON.stringify({ Name: file.name, Hash: cid, Size: String(file.bytes.length) })}\n` })
            }
          }
          if (url.host === 'ipfs.peerweb.site' && url.pathname === '/api/v0/cat' && store.has(url.searchParams.get('arg'))) {
            return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/plain' }, body: store.get(url.searchParams.get('arg')) })
          }
          const cid = /^\/ipfs\/([a-zA-Z0-9]+)$/.exec(url.pathname)?.[1]
          if (mode === 'serve' && url.host === 'dcn-web.peerweb.site' && store.has(cid)) {
            const bytes = store.get(cid)
            const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers().range || '')
            if (!range) return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/octet-stream' }, body: bytes })
            const start = Number(range[1])
            const end = range[2] === '' ? bytes.length - 1 : Math.min(Number(range[2]), bytes.length - 1)
            return route.fulfill({ status: 206, headers: { ...CORS, 'content-type': 'application/octet-stream', 'content-range': `bytes ${start}-${end}/${bytes.length}` }, body: bytes.subarray(start, end + 1) })
          }
        }
        return route.fulfill({ status: 404, body: 'not found', headers: CORS })
      })
    }
  }
}

// in bob's page: event times (capture on window) + view/torrent milestones; resolves with the times once rendered or at the deadline
function watch (page, deadline) {
  return page.evaluate(({ deadline }) => new Promise(resolve => {
    const t0 = performance.now()
    const times = {}
    const mark = (name) => { if (times[name] === undefined) times[name] = Math.round(performance.now() - t0) }
    for (const name of ['ipfs-get-torrent-file', 'ipfs-add-web-seed', 'ipfs-cat', 'webtorrent-view-is-stalled', 'webtorrent-seeded', 'webtorrent-load']) {
      window.addEventListener(name, () => mark(name), { capture: true })
    }
    const find = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT') return el; if (el.shadowRoot) { const f = find(el.shadowRoot); if (f) return f } } return null }
    let hooked = null
    const finish = () => {
      clearInterval(id)
      const view = find(document)
      const imgs = view ? [...view.querySelectorAll('img'), ...(view.root?.querySelectorAll('img') || [])] : []
      const last = imgs.filter(img => img.src).pop()
      // does the stream url answer at all (5 s)?
      // a fresh img with the same src: loads (then the old request hangs) or not (then the stream itself is stuck)
      const freshImg = last ? new Promise(resolve => { const img = new Image(); img.onload = () => resolve(`loaded ${img.naturalWidth}`); img.onerror = () => resolve('error'); setTimeout(() => resolve('pending 5 s'), 5000); img.src = last.src }) : Promise.resolve('no img')
      // same stream, other url (the server reads only the pathname): loads → the stream works, only the old url's request hangs
      const bustImg = last ? new Promise(resolve => { const img = new Image(); img.onload = () => resolve(`loaded ${img.naturalWidth}`); img.onerror = () => resolve('error'); setTimeout(() => resolve('pending 5 s'), 5000); img.src = `${last.src}?r=${Date.now()}` }) : Promise.resolve('no img')
      const probe = last ? Promise.all([freshImg, bustImg]).then(([fresh, bust]) => `${fresh}, bust img ${bust}`).then(fresh => Promise.race([fetch(last.src).then(response => response.arrayBuffer().then(body => `${response.status} ${response.headers.get('content-length')} body ${body.byteLength}`), error => `error ${error}`), new Promise(resolve => setTimeout(() => resolve('pending 5 s'), 5000))]).then(fetched => `fresh img ${fresh}, fetch ${fetched}`)) : Promise.resolve('no img')
      // the client's torrents (what the stream server's client.get picks from)
      const controller = (() => { const f = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'C-WEBTORRENT') return el; if (el.shadowRoot) { const r = f(el.shadowRoot); if (r) return r } } return null }; return f(document) })()
      const clientTorrents = controller?.clientPromise ? controller.clientPromise.then(client => client.torrents.map(t => ({ same: t === view?.torrent, done: t.done, destroyed: t.destroyed, progress: Math.round(t.progress * 100), ready: t.ready, files: t.files.map(file => `${file.name} ${file.done} ${file.progress}`) }))) : Promise.resolve('no controller')
      Promise.all([probe, clientTorrents]).then(([srcFetch, clientTorrents]) => resolve({ srcFetch, clientTorrents, times, numPeers: view?.torrent?.numPeers ?? null, wires: view?.torrent?.wires?.map(w => w.type) ?? [], done: !!view?.torrent?.done, destroyed: !!view?.torrent?.destroyed, intersecting: !!view?.hasAttribute('intersecting'), imgs: imgs.map(img => ({ src: img.src.slice(0, 60), complete: img.complete, w: img.naturalWidth })), viewAttrs: view ? [...view.attributes].map(a => a.name).join(' ') : '' }))
    }
    // probe polling (100 ms) only for the view appearing and its torrent handle (a reset gives a new one); the rest are events
    const id = setInterval(() => {
      const view = find(document)
      if (view && times.view === undefined) {
        times.infoHashEvents = []
        window.addEventListener(`webtorrent-${view.infoHash?.toLowerCase()}`, () => times.infoHashEvents.push(Math.round(performance.now() - t0)), { capture: true })
      }
      if (view) mark('view')
      const torrent = view?.torrent
      if (torrent && torrent !== hooked) {
        if (hooked) mark('torrentReplaced')
        hooked = torrent
        mark('torrent')
        if (torrent.metadata) mark('metadata'); else torrent.once('metadata', () => mark('metadata'))
        torrent.once('download', () => mark('firstByte'))
        // what the torrent emits (download counts wire bytes; the view's stall check only counts growth of torrent.downloaded)
        times.activity = times.activity || []
        for (const name of ['download', 'upload', 'wire']) torrent.on(name, (arg) => { if (times.activity.length < 40) times.activity.push(`${Math.round(performance.now() - t0)} ${name}${name === 'wire' ? ` ${arg?.type}` : name === 'download' ? ` ${arg}` : ''}`) })
      }
      if (times['webtorrent-load'] !== undefined || performance.now() - t0 > deadline) finish()
    }, 100)
  }), { deadline })
}

async function run (mode, { alicePresent = true, deadline = 45000 } = {}) {
  const room = randomRoom('fast')
  const log = []
  const store = new Map()
  let alice
  const aliceRoute = gatewayRoute(mode, [], store, bytes => cidOf(alice.page, bytes))
  alice = await dcn.open(room, mode === 'serve' || mode === 'catonly' ? { beforeEnter: aliceRoute.beforeEnter } : {})
  const route = gatewayRoute(mode, log, store, null)
  const bob = alicePresent ? await dcn.open(room, { beforeEnter: route.beforeEnter }) : null
  const content = png()
  const { cid } = await uploadFiles(alice.page, [{ name: 'noise.png', type: 'image/png', content }], { encrypt: false, webtorrentTrackers: [dcn.trackerUrl] })
  let receiver = bob
  if (!alicePresent) {
    // alice's ipfs upload (files, torrent, fileList.json) is through: the gateway holds the magnet's cid
    if (mode === 'serve' || mode === 'catonly') {
      const end = Date.now() + 30000
      while (!store.has(cid) && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 200))
      assert.ok(store.has(cid), 'alice added fileList.json')
    }
    await alice.context.close()
    // bob comes later: the message is there on enter
    receiver = await dcn.open(room, { beforeEnter: route.beforeEnter })
  }
  if (MOBILE) {
    const cdp = await receiver.context.newCDPSession(receiver.page)
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  }
  const consoleLines = []
  receiver.page.on('console', message => { if (['warning', 'error'].includes(message.type()) && /torrent|ipfs|stream|seed/i.test(message.text())) consoleLines.push(message.text().slice(0, 160)) })
  const result = await watch(receiver.page, deadline)
  if (consoleLines.length) console.log(JSON.stringify({ console: consoleLines.slice(0, 15) }))
  const hosts = {}
  for (const entry of log) hosts[entry.host] = (hosts[entry.host] || 0) + 1
  const render = result.times['webtorrent-load'] !== undefined && result.times.view !== undefined ? result.times['webtorrent-load'] - result.times.view : null
  console.log(JSON.stringify({ mode, mobile: MOBILE, alicePresent, renderMs: render, ...result, gatewayHosts: hosts, ranges: log.filter(entry => entry.range).length, stored: store.size, hanging: route.hanging.length }))
  if (alicePresent) await alice.context.close()
  await receiver.context.close()
  return { result, render, log }
}

test('neterr: gateways refuse fast', { timeout: 120000, ...only('neterr') }, async () => {
  const { render } = await run('neterr')
  assert.ok(render !== null, 'rendered')
})

test('404: gateways answer fast without content', { timeout: 120000, ...only('notfound') }, async () => {
  const { render } = await run('404')
  assert.ok(render !== null, 'rendered')
})

test('hang: gateways never answer, the magnet starts without waiting for ipfs', { timeout: 120000, ...only('hang') }, async () => {
  const { render, result } = await run('hang')
  assert.ok(render !== null, 'rendered')
  // the transfer itself depends on the network (mobile ~6 s); client.add may not wait for the torrent file from ipfs (was up to 10 s)
  const addMs = result.times.torrent - result.times.view
  assert.ok(addMs < 2000, `client.add without waiting for ipfs (${addMs} ms)`)
})

test('serve: gateways like prod, alice there (the late ipfs re-add must not slow it)', { timeout: 120000, ...only('serve') }, async () => {
  const { render } = await run('serve')
  assert.ok(render !== null, 'rendered')
})

test('serve, uploader gone: only ipfs can deliver (web seeds through the service worker)', { timeout: 120000, ...only('servegone') }, async () => {
  const { render, result, log } = await run('serve', { alicePresent: false, deadline: 60000 })
  console.log(JSON.stringify({ requests: log.slice(0, 40).map(entry => `${entry.t - log[0].t} ${entry.host}${entry.path} ${entry.range}`) }))
  assert.ok(render !== null, `rendered from ipfs (${JSON.stringify(result.times)})`)
})

test('cat only, uploader gone: stall → ipfs cat → re-seed renders on the stream path (?render)', { timeout: 120000, ...only('catgone') }, async () => {
  const { render, result, log } = await run('catonly', { alicePresent: false, deadline: 60000 })
  console.log(JSON.stringify({ requests: log.slice(0, 40).map(entry => `${entry.t - log[0].t} ${entry.host}${entry.path} ${entry.range}`) }))
  assert.ok(render !== null, `rendered from the ipfs cat re-seed (${JSON.stringify(result.times)})`)
  // the re-render after the re-seed needs its own url: a blob src means the stream path was not tested (service worker off)
  assert.ok(!result.imgs.at(-1)?.src.startsWith('blob:'), 'stream path (service worker on), not the blob fallback')
  // stall after stallTimeout 10 s + one 2 s check (~12.4 s); ~22 s = a failed web seed's retry 'have' counted as data (v-webtorrent.md)
  assert.ok(render < 15000, `stall fallback within one stall window (${render} ms)`)
})

test('hang, uploader gone: the ipfs fallback starts without peers', { timeout: 120000, ...only('hanggone') }, async () => {
  const { result } = await run('hang', { alicePresent: false, deadline: 30000 })
  const stalled = result.times['webtorrent-view-is-stalled'] !== undefined
  console.log(JSON.stringify({ hanggone: { stalledFired: stalled, ipfsCat: result.times['ipfs-cat'] !== undefined, numPeers: result.numPeers } }))
  assert.ok(stalled && result.times['ipfs-cat'] !== undefined, 'view-is-stalled → ipfs-cat without peers')
})
