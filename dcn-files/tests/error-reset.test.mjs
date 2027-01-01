// v-webtorrent error handling (references/v-webtorrent.md: Errors): file and torrent errors heal in the view without a client
// reset, re-renders don't stack torrent listeners, the reset link still resets once, and without a service worker (no stream server)
// every file renders as blob. Bob gets 3 image torrents from alice (one upload each), then each test breaks something.
// Local only: y-websocket + tracker from startLocalDcn; every IPFS gateway request is aborted (no public host).
// Errors are caused the way the browser / webtorrent cause them: an `error` event on the view's img, `torrent._destroy(err)`.
// DCN_ONLY=<key>: run one test (fileerror, listeners, hardreload, resetlink, nosw, ready).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { deflateSync, crc32 } from 'node:zlib'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { uploadFiles } from '../../dcn-user-upload-files/scripts/upload-files.mjs'

const only = key => ({ skip: !!process.env.DCN_ONLY && process.env.DCN_ONLY !== key })
const TORRENTS = 3
let dcn
before(async () => { dcn = await startLocalDcn({ tracker: true }) })
after(async () => { await dcn?.close() })

// a valid noisy RGB png (noise does not compress: several torrent pieces)
function png (size = 256) {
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

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
const isGateway = url => url.hostname !== 'localhost' && url.hostname !== '127.0.0.1' && /^\/(ipfs|api\/v0)\//.test(url.pathname)
const noGateways = async context => {
  await context.route(url => isGateway(url), route => route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS }) : route.abort('connectionrefused'))
}
// a browser without service worker support: navigator.serviceWorker is undefined (init script)
const noServiceWorker = async context => {
  await noGateways(context)
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => undefined, configurable: true }))
}

// bob's page: counters on window (events, capture), c-webtorrent's reset wrapped to count calls
function install (page) {
  return page.evaluate(() => {
    const deep = (root, tag, out = []) => { for (const el of root.querySelectorAll('*')) { if (el.tagName === tag) out.push(el); if (el.shadowRoot) deep(el.shadowRoot, tag, out) } return out }
    const p = window.__probe = { loads: 0, didReset: 0, resetCalls: 0, fileErrors: 0, torrentErrors: 0 }
    p.views = () => deep(document, 'V-WEBTORRENT')
    p.imgs = view => [...view.querySelectorAll('img'), ...(view.root?.querySelectorAll('img') || [])].filter(img => img.src)
    window.addEventListener('webtorrent-load', () => p.loads++, { capture: true })
    document.body.addEventListener('webtorrent-did-reset', () => p.didReset++)
    window.addEventListener('webtorrent-view-file-error', () => p.fileErrors++, { capture: true })
    window.addEventListener('webtorrent-view-torrent-error', () => p.torrentErrors++, { capture: true })
    const controller = deep(document, 'C-WEBTORRENT')[0]
    const reset = controller.reset.bind(controller)
    controller.reset = checkIfStalled => { p.resetCalls++; return reset(checkIfStalled) }
  })
}

// per view: torrent listener counts and the last img as "<src or blob> <naturalWidth>"
const state = page => page.evaluate(() => {
  const p = window.__probe
  return {
    loads: p.loads,
    didReset: p.didReset,
    resetCalls: p.resetCalls,
    fileErrors: p.fileErrors,
    torrentErrors: p.torrentErrors,
    views: p.views().map(view => ({
      errorListeners: view.torrent?.listenerCount('error') ?? null,
      downloadListeners: view.torrent?.listenerCount('download') ?? null,
      img: p.imgs(view).map(img => `${img.src.startsWith('blob:') ? 'blob' : img.src.replace(/^.*\//, '').slice(0, 30)} ${img.naturalWidth}`).pop() || 'none'
    }))
  }
})
const allShow = views => views.length === TORRENTS && views.every(view => view.img !== 'none' && !view.img.endsWith(' 0'))

// alice shares TORRENTS images, bob waits until every view shows a loaded img, then the counters start
async function setup ({ bobEnter = noGateways } = {}) {
  const room = randomRoom('errreset')
  const alice = await dcn.open(room, { beforeEnter: noGateways })
  const bob = await dcn.open(room, { beforeEnter: bobEnter })
  for (let i = 0; i < TORRENTS; i++) {
    await uploadFiles(alice.page, [{ name: `noise-${i}.png`, type: 'image/png', content: png() }], { encrypt: false, webtorrentTrackers: [dcn.trackerUrl] })
  }
  await bob.page.waitForFunction(n => {
    const deep = (root, out = []) => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT') out.push(el); if (el.shadowRoot) deep(el.shadowRoot, out) } return out }
    const views = deep(document)
    return views.length >= n && views.every(view => [...view.querySelectorAll('img'), ...(view.root?.querySelectorAll('img') || [])].some(img => img.src && img.naturalWidth))
  }, TORRENTS, { timeout: 90000, polling: 500 })
  await install(bob.page)
  return { alice, bob }
}
const close = async (...users) => { for (const user of users) await user.context.close() }
const settle = ms => new Promise(resolve => setTimeout(resolve, ms))

test('file error on one img: no client reset, the view heals as blob, the others stay', { timeout: 240000, ...only('fileerror') }, async () => {
  const { alice, bob } = await setup()
  await bob.page.evaluate(() => {
    const p = window.__probe
    p.imgs(p.views()[0]).pop().dispatchEvent(new Event('error'))
  })
  // 200 ms view debounce + the 2 s client-reset-delay a reset would take + re-render
  await settle(20000)
  const after = await state(bob.page)
  console.log(JSON.stringify({ test: 'fileerror', after }))
  await close(alice, bob)
  assert.equal(after.fileErrors, 1, 'the view saw the file error')
  assert.equal(after.didReset, 0, 'no client reset for a file error')
  assert.ok(after.views[0].img.startsWith('blob '), 'the broken view heals as blob (hadFileError)')
  assert.ok(allShow(after.views), 'every image shows')
})

test('re-renders do not stack torrent listeners; one torrent error = one view-torrent-error', { timeout: 240000, ...only('listeners') }, async () => {
  const { alice, bob } = await setup()
  const start = await state(bob.page)
  // 3 re-renders of view 0 through its own event (webtorrent-<infoHash>, sent by c-webtorrent after a late IPFS torrent file)
  for (let i = 0; i < 3; i++) {
    const loads = (await state(bob.page)).loads
    await bob.page.evaluate(() => {
      const view = window.__probe.views()[0]
      document.body.dispatchEvent(new CustomEvent(`webtorrent-${view.infoHash}`, { detail: {} }))
    })
    await bob.page.waitForFunction(n => window.__probe.loads > n, loads, { timeout: 30000, polling: 200 })
  }
  const rendered = await state(bob.page)
  // webtorrent's own error path: _destroy(err) removes the peers, then emits 'error' (lib/torrent.js:973, :1018)
  await bob.page.evaluate(() => window.__probe.views()[0].torrent._destroy(new Error('test')))
  await settle(15000)
  const after = await state(bob.page)
  console.log(JSON.stringify({ test: 'listeners', start: start.views[0], rendered: rendered.views[0], after }))
  await close(alice, bob)
  // the torrent has one 'error' listener besides the view's: compare with the start, not with 1
  assert.equal(rendered.views[0].errorListeners, start.views[0].errorListeners, 'no extra error listener after 3 re-renders')
  assert.equal(rendered.views[0].downloadListeners, start.views[0].downloadListeners, 'no extra download listener after 3 re-renders')
  assert.equal(after.torrentErrors, 1, 'one view-torrent-error per torrent error')
  assert.equal(after.resetCalls, 0, 'no client reset for a torrent error')
  assert.ok(allShow(after.views), 'every image shows, the errored one re-added by the view')
})

test('hard reload (Shift+F5, page not controlled by the service worker): the worker claims it back, every image streams', { timeout: 240000, ...only('hardreload') }, async () => {
  const { alice, bob } = await setup()
  const cdp = await bob.context.newCDPSession(bob.page)
  const loaded = bob.page.waitForEvent('load')
  await cdp.send('Page.reload', { ignoreCache: true })
  await loaded
  await settle(40000)
  const result = await bob.page.evaluate(() => {
    const deep = (root, tag, out = []) => { for (const el of root.querySelectorAll('*')) { if (el.tagName === tag) out.push(el); if (el.shadowRoot) deep(el.shadowRoot, tag, out) } return out }
    return {
      controlled: !!navigator.serviceWorker.controller,
      views: deep(document, 'V-WEBTORRENT').map(view => {
        const img = [...view.querySelectorAll('img'), ...(view.root?.querySelectorAll('img') || [])].filter(img => img.src).pop()
        return { img: img ? `${img.src.startsWith('blob:') ? 'blob' : img.src.replace(/^.*\//, '').slice(0, 30)} ${img.naturalWidth}` : 'none' }
      })
    }
  })
  // c-webtorrent posts 'claim', the root ServiceWorker.js claims (c-webtorrent.md: Lifecycle); before: uncontrolled, blob for the page life
  console.log(JSON.stringify({ test: 'hardreload', ...result }))
  await close(alice, bob)
  assert.ok(allShow(result.views), 'every image shows')
  assert.ok(result.controlled, 'the service worker claimed the page')
  assert.ok(result.views.every(view => !view.img.startsWith('blob ')), 'every image streams, no blob fallback')
})

test('reset link 3x (the user forces a client reset): one reset, no follow-up reset, all images stay', { timeout: 240000, ...only('resetlink') }, async () => {
  const { alice, bob } = await setup()
  // the event the view sends per reset link click; c-webtorrent resets the client every 3rd (controllers/Webtorrent.js:425)
  for (let i = 0; i < 3; i++) {
    await bob.page.evaluate(() => {
      const view = window.__probe.views()[0]
      view.dispatchEvent(new CustomEvent('webtorrent-view-reset-link-click', { detail: { torrentId: view.torrentId }, bubbles: true, cancelable: true, composed: true }))
    })
  }
  await settle(25000)
  const after = await state(bob.page)
  console.log(JSON.stringify({ test: 'resetlink', after }))
  await close(alice, bob)
  assert.equal(after.didReset, 1, 'the forced reset runs once, no follow-up reset')
  assert.ok(allShow(after.views), 'every image shows after the reset')
})

test('no service worker support (no stream server): blob everywhere, also after a file error and a torrent error', { timeout: 240000, ...only('nosw') }, async () => {
  const { alice, bob } = await setup({ bobEnter: noServiceWorker })
  const start = await state(bob.page)
  await bob.page.evaluate(() => {
    const p = window.__probe
    p.imgs(p.views()[0]).pop().dispatchEvent(new Event('error'))
    p.views()[1].torrent._destroy(new Error('test'))
  })
  await settle(25000)
  const after = await state(bob.page)
  const sw = await bob.page.evaluate(() => typeof navigator.serviceWorker)
  console.log(JSON.stringify({ test: 'nosw', sw, start: start.views.map(view => view.img), after }))
  await close(alice, bob)
  assert.equal(sw, 'undefined', 'the page really has no service worker')
  assert.ok(allShow(start.views) && start.views.every(view => view.img.startsWith('blob ')), 'all images render as blob without a stream server')
  assert.ok(allShow(after.views) && after.views.every(view => view.img.startsWith('blob ')), 'all images still show after the errors')
  assert.equal(after.didReset, 0, 'no client reset')
})

test('a torrent that never gets ready: re-renders do not stack ready listeners', { timeout: 240000, ...only('ready') }, async () => {
  const room = randomRoom('errready')
  const alice = await dcn.open(room, { beforeEnter: noGateways })
  await uploadFiles(alice.page, [{ name: 'gone.png', type: 'image/png', content: png() }], { encrypt: false, webtorrentTrackers: [dcn.trackerUrl] })
  // the only seeder leaves, gateways are aborted: bob's torrent never gets metadata, so never ready
  await alice.context.close()
  const bob = await dcn.open(room, { beforeEnter: noGateways })
  await bob.page.waitForFunction(() => {
    const deep = (root, out = []) => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT') out.push(el); if (el.shadowRoot) deep(el.shadowRoot, out) } return out }
    return deep(document)[0]?.torrent
  }, null, { timeout: 60000, polling: 500 })
  await install(bob.page)
  const ready = () => bob.page.evaluate(() => { const t = window.__probe.views()[0].torrent; return { ready: t.ready, destroyed: t.destroyed, readyListeners: t.listenerCount('ready') } })
  const start = await ready()
  for (let i = 0; i < 3; i++) {
    await bob.page.evaluate(() => {
      const view = window.__probe.views()[0]
      document.body.dispatchEvent(new CustomEvent(`webtorrent-${view.infoHash}`, { detail: {} }))
    })
    // no load event without metadata: give each render its turn
    await settle(1000)
  }
  const after = await ready()
  console.log(JSON.stringify({ test: 'ready', start, after }))
  await close(bob)
  assert.equal(after.ready, false, 'torrent still not ready (else the test proves nothing)')
  assert.equal(after.destroyed, false, 'same torrent, not replaced')
  assert.equal(after.readyListeners, start.readyListeners, 'no extra ready listener after 3 re-renders')
})
