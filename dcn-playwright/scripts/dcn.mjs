// Shared Playwright helpers for the DCN user skills: launch a browser, open a room, wait until DCN is ready, start a local y-websocket.
// User skills only dispatch view events and listen to answers (see dcn-core: events.md, category `user`); nothing here goes below that.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { chromium } from 'playwright'

export const DCN_URL = process.env.DCN_URL || 'https://decentral.ninja'

/** Page errors that are known, documented mismatches in DCN (not caused by a skill); openRoom does not collect them. Remove an entry once fixed. */
export const KNOWN_PAGE_ERRORS = [
  /Transition was skipped/, // Router.js doesn't catch a skipped view transition's `ready` (dcn-router-pages c-router.md: Mismatches)
  /reading 'hasAttribute'\)[\s\S]*KeysDialog\.isDialogOpen/, // key change before the keys dialog was opened (dcn-crypto-keys chat-m-keys-dialog.md: Mismatches)
  /Content was invalid[\s\S]*ipfs-unixfs-importer/ // downloader without IPFS access (dcn-files c-ipfs.md: Mismatches)
]

/**
 * DCN_OVERRIDES=<dir>: serve DCN files from `dir` instead of the server, to test a fix proposal without touching the checkout. `dir` mirrors the
 * repo paths (e.g. `<dir>/src/es/chat/es/components/atoms/Input.js`). Service workers are blocked then (they would serve cached files).
 * @return {Map<string, string>} URL pathname → local file
 */
export function overrideFiles (dir = process.env.DCN_OVERRIDES) {
  const files = new Map()
  if (!dir) return files
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    files.set(`/${relative(dir, path).split(sep).join('/')}`, path)
  }
  return files
}

async function routeOverrides (context, overrides) {
  if (!overrides.size) return
  const base = new URL(DCN_URL).origin
  await context.route(url => url.origin === base && overrides.has(url.pathname), (route, request) => route.fulfill({
    path: overrides.get(new URL(request.url()).pathname),
    contentType: 'text/javascript; charset=utf-8'
  }))
}

/**
 * @param {{ headless?: boolean, localOnly?: boolean }} [options] localOnly: every host but localhost / 127.0.0.1 / *.local is unresolvable (no public providers, trackers, gateways)
 */
export function launch ({ headless = true, localOnly = false } = {}) {
  return chromium.launch({
    channel: 'chromium', // full Chromium: the headless shell crashed on DCN
    headless,
    args: localOnly ? ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE *.local'] : []
  })
}

/**
 * @param {{ base?: string, room: string, websocketUrl?: string }} options room: `chat-…` (Environment.roomNamePrefix), websocketUrl: only this y-websocket provider
 */
export function roomUrl ({ base = DCN_URL, room, websocketUrl }) {
  const url = new URL(base)
  url.searchParams.set('page', '/chat')
  url.searchParams.set('room', room)
  if (websocketUrl) url.searchParams.set('websocket-url', websocketUrl)
  return url.href
}

/**
 * One DCN user = one browser context (own localStorage, keys, uid). Resolves when c-event-driven-yjs loaded the room and chat-a-input exists.
 * @param {import('playwright').Browser} browser
 * `beforeEnter(context)` runs before the page loads, e.g. to install `context.routeWebSocket` (dcn-playwright references/probe-techniques.md).
 * @param {{ base?: string, room: string, websocketUrl?: string, timeout?: number, beforeEnter?: (context: import('playwright').BrowserContext) => Promise<void> | void }} options
 */
export async function openRoom (browser, { timeout = 90000, beforeEnter, ...options }) {
  const overrides = overrideFiles()
  // DCN_OVERRIDES_SW=1 keeps the service worker (its first fetch of each file goes through the route; later loads may come from its cache)
  const context = await browser.newContext(overrides.size && !process.env.DCN_OVERRIDES_SW ? { serviceWorkers: 'block' } : {})
  await routeOverrides(context, overrides)
  if (beforeEnter) await beforeEnter(context)
  const page = await context.newPage()
  return { context, page, errors: await enterPage(page, { timeout, ...options }) }
}

/**
 * A user who is "away" and then resyncs: pass `beforeEnter` to openRoom / open. `hold()` drops everything the server sends to this user,
 * `resync()` lets it through again and closes the websockets, so y-websocket reconnects and gets every missed change in ONE sync update
 * (`context.setOffline` does not cut an open websocket).
 * @return {{ beforeEnter: (context: import('playwright').BrowserContext) => Promise<void>, hold: () => void, resync: () => Promise<void> }}
 */
export function resyncSocket () {
  let holding = false
  const routes = []
  return {
    beforeEnter: context => context.routeWebSocket(/^wss?:\/\//, ws => {
      const server = ws.connectToServer()
      routes.push(ws)
      ws.onMessage(message => server.send(message))
      server.onMessage(message => { if (!holding) ws.send(message) })
    }),
    hold: () => { holding = true },
    resync: async () => {
      holding = false
      for (const ws of routes.splice(0)) await ws.close()
    }
  }
}

/**
 * One DCN user with a lasting identity: a persistent browser profile (uid, nickname, keys, rooms stay in `profileDir` between runs), as a
 * bot or agent needs it. Only one process may use a profile at a time (Chromium locks it). The profile holds the user's private keys:
 * never commit, log or share it (dcn-core: Core rule).
 * @param {string} profileDir
 * @param {{ base?: string, room: string, websocketUrl?: string, timeout?: number, headless?: boolean, localOnly?: boolean }} options
 * @return {Promise<{ context: import('playwright').BrowserContext, page: import('playwright').Page, errors: string[], close: () => Promise<void> }>}
 */
export async function openProfile (profileDir, { headless = true, localOnly = false, timeout = 90000, ...options }) {
  const context = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium',
    headless,
    args: localOnly ? ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE *.local'] : []
  })
  const page = context.pages()[0] || await context.newPage()
  try {
    return { context, page, errors: await enterPage(page, { timeout, ...options }), close: () => context.close() }
  } catch (error) {
    await context.close()
    throw error
  }
}

/** Opens the room in `page` and waits until DCN is ready; returns the live list of page errors (without KNOWN_PAGE_ERRORS). */
async function enterPage (page, { timeout, ...options }) {
  const errors = []
  page.on('pageerror', error => {
    // DCN_STRICT=1 collects the known ones too (to check whether a fix proposal removes them)
    if (!process.env.DCN_STRICT && KNOWN_PAGE_ERRORS.some(known => known.test(error.stack || error.message))) return
    if (process.env.DCN_DEBUG) console.error(`pageerror (${options.room}):`, error.stack || error.message)
    errors.push(error.message)
  })
  if (process.env.DCN_DEBUG) page.on('console', message => { if (message.type() === 'error' || message.type() === 'warning') console.error(`console.${message.type()} (${options.room}):`, message.text(), JSON.stringify(message.location())) })
  await page.goto(roomUrl(options))
  // yjs-load="true" is set on c-event-driven-yjs' globalEventTarget (EventDrivenYjs.js:1014)
  await page.waitForFunction(() => [self.Environment?.activeRoute, document.body].some(el => el?.getAttribute('yjs-load') === 'true'), null, { timeout })
  await page.locator('chat-a-input').waitFor({ state: 'attached', timeout })
  await waitRoomStored(page, timeout)
  return errors
}

/**
 * Waits until c-rooms stored the active room (a moment after yjs-load; room skills like set-room-aka need it). Only checks for the entry,
 * returns nothing of it: a room object holds the room's keyPair.
 */
export function waitRoomStored (page, timeout = 30000) {
  return page.locator('chat-a-input').evaluate((node, timeout) => new Promise((resolve, reject) => {
    const end = Date.now() + timeout
    const ask = (name, detail = {}) => new Promise(resolve => node.dispatchEvent(new CustomEvent(name, { detail: { ...detail, resolve }, bubbles: true, cancelable: true, composed: true })))
    const check = async () => {
      const roomName = await (await ask('yjs-get-room')).room
      if ((await ask('yjs-get-specific-room', { roomName }))?.room) return resolve(undefined)
      if (Date.now() > end) return reject(new Error(`active room not stored by c-rooms within ${timeout} ms`))
      setTimeout(check, 200)
    }
    check()
  }), timeout)
}

/** Waits until a-icon-reload reports a provider connection (IconReload.js). */
export function waitConnected (page, timeout = 60000) {
  return page.locator('a-icon-reload[is-connected-to-providers="true"]').waitFor({ state: 'attached', timeout })
}

/** A free TCP port on localhost (tests run in parallel, so no fixed ports). */
export function freePort () {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.on('error', reject)
    server.listen(0, 'localhost', () => {
      const { port } = /** @type {import('node:net').AddressInfo} */ (server.address())
      server.close(() => resolve(port))
    })
  })
}

/** Fresh room name with DCN's prefix (Environment.roomNamePrefix). */
export const randomRoom = (label = 'skill') => `chat-${label}-${randomUUID()}`

/**
 * Local WebTorrent tracker (bittorrent-tracker, WebSocket only), so file skills find peers without public trackers.
 * @return {Promise<{ url: string, close: () => Promise<void> }>}
 */
export async function startTracker (port) {
  port = port || await freePort()
  const { default: TrackerServer } = await import('bittorrent-tracker/server')
  const server = new TrackerServer({ udp: false, http: false, ws: true, stats: false })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, 'localhost', resolve)
  })
  return { url: `ws://localhost:${port}`, close: () => new Promise(resolve => server.close(resolve)) }
}

/**
 * Everything a skill test needs, local only: DCN's y-websocket (DCN_WEBSOCKET_URL or a fresh one from DCN_REPO), optional tracker,
 * a browser with public hosts blocked when DCN_URL is localhost. `open(room)` opens one more user (own context) in that room.
 * @param {{ tracker?: boolean }} [options]
 */
export async function startLocalDcn ({ tracker = false } = {}) {
  let yws = null
  let websocketUrl = process.env.DCN_WEBSOCKET_URL
  if (!websocketUrl) {
    if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for a local y-websocket) or DCN_WEBSOCKET_URL')
    yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
    websocketUrl = yws.url
  }
  let trackerServer = null
  let browser
  try {
    trackerServer = tracker ? await startTracker() : null
    browser = await launch({ localOnly: new URL(DCN_URL).hostname === 'localhost' })
  } catch (error) {
    // don't leak the servers, a hanging process hides the error
    await trackerServer?.close()
    yws?.close()
    throw error
  }
  return {
    browser,
    websocketUrl,
    trackerUrl: trackerServer?.url,
    open: (room, options = {}) => openRoom(browser, { room, websocketUrl, ...options }),
    close: async () => {
      await browser.close()
      await trackerServer?.close()
      yws?.close()
    }
  }
}

/**
 * Starts DCN's own y-websocket server (website repo: servers/y-websocket in the yjs submodule) on localhost, persistence in a temp folder.
 * @param {string} repo path of the website checkout
 */
export function startYWebsocket (repo, port = 1239) {
  const persistence = mkdtempSync(join(tmpdir(), 'dcn-yws-'))
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(repo, 'src/es/event-driven-web-components-yjs/servers/y-websocket/bin/server.js')], {
      env: { PATH: process.env.PATH, PORT: String(port), HOST: 'localhost', YPERSISTENCE: persistence },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    let out = ''
    const onData = data => {
      out += data
      if (String(data).includes('running at')) resolve({ url: `ws://localhost:${port}`, close: () => { child.kill(); rmSync(persistence, { recursive: true, force: true }) } })
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.on('exit', code => reject(new Error(`y-websocket exited ${code}\n${out}`)))
    setTimeout(() => reject(new Error(`y-websocket start timeout\n${out}`)), 15000)
  })
}
