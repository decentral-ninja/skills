// "Open in new tab" on a shared file: does a file link or frame URL run the file as a page in DCN's origin?
// v-webtorrent links point to a blob: URL (origin = DCN, type = the file's type) or the service worker's streamURL
// (WebTorrent answers top-level documents with an attachment). The iframe for .html is sandboxed, but its blob URL is not.
// For every a[href] / iframe[src] / embed[src] of Bob's view, open the URL in a new tab of Bob's context and check
// whether the file's script ran there with DCN's origin and localStorage. A download = safe.
// usage: node files-tab.mjs [headed]
import crypto from 'node:crypto'
import { startAll, openUser, upload, file, viewState, sleep } from './infra.mjs'

const env = await startAll()
let failures = 0
const check = (label, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`) }
const FIND = `self.__findView = (root, infoHash) => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT' && el.infoHash === infoHash && el.root?.querySelector) return el; if (el.shadowRoot) { const f = self.__findView(el.shadowRoot, infoHash); if (f) return f } } }`
const marker = name => `try { self.__tabXss = { name: '${name}', origin: location.origin, href: location.href, localStorageKeys: Object.keys(localStorage).length, canReadKeys: Object.keys(localStorage).some(key => key.includes('keys')) } } catch (error) { self.__tabXssError = String(error) }`
const html = name => `<!doctype html><html><body><p>hello</p><script>${marker(name)}</script></body></html>`
const cases = [
  file('page.html', 'text/html', html('page.html')), // iframe (sandboxed) + link above it
  file('page.shtml', 'text/html', html('page.shtml')), // unknown extension → a link only
  file('page.xht', 'application/xhtml+xml', `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body><script>${marker('page.xht')}</script></body></html>`),
  file('pic.svg', 'image/svg+xml', `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>${marker('pic.svg')}</script><rect width="10" height="10"/></svg>`), // img + link above it
  // encrypted: rendered from a decrypted blob; viewed by Alice (she has the room key)
  Object.assign(file('enc.svg', 'image/svg+xml', `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>${marker('enc.svg')}</script><rect width="10" height="10"/></svg>`), { encrypt: true }),
  Object.assign(file('enc.html', 'text/html', html('enc.html')), { encrypt: true })
]
try {
  for (const entry of cases) {
    const room = `chat-files-${crypto.randomUUID()}`
    const alice = await openUser(env.browser, room, 'alice')
    const otherUser = await openUser(env.browser, room, 'bob')
    if (entry.encrypt) {
      await alice.page.locator('chat-a-input chat-a-key-status').first().dispatchEvent('click')
      await sleep(1500)
      await alice.page.locator('chat-m-keys-dialog #add-key').first().dispatchEvent('click')
      await alice.page.locator('chat-m-keys-dialog chat-m-key').first().waitFor({ timeout: 15000 })
      await alice.page.keyboard.press('Escape')
      await sleep(1000)
    }
    const message = await upload(alice, [entry], { text: entry.name, encrypt: !!entry.encrypt })
    const bob = entry.encrypt ? alice : otherUser // the viewer
    const infoHash = new URL(message.trim().split(' ')[0]).searchParams.get('xt').replace('urn:btih:', '').toLowerCase()
    let state = []
    for (let i = 0; i < 60 && !state.some(s => s.done && s.rendered.length); i++) { await sleep(1000); state = await viewState(bob, infoHash) }
    await sleep(2500)
    check(`${entry.name}: downloaded and rendered`, state.some(s => s.done && s.rendered.length), JSON.stringify(state[0]?.rendered))
    const urls = await bob.page.evaluate(({ infoHash, FIND }) => {
      (0, eval)(FIND) // eslint-disable-line no-eval
      const view = self.__findView(document, infoHash)
      return [...view.querySelectorAll('a[href], iframe[src], embed[src], img[src], video[src], audio[src]'), ...view.root.querySelectorAll('a[href], iframe[src], embed[src], img[src], video[src], audio[src]')]
        .map(el => ({ tag: el.tagName.toLowerCase(), url: el.getAttribute('href') || el.getAttribute('src'), sandbox: el.getAttribute('sandbox'), download: el.hasAttribute('download') }))
        .filter(({ url }) => url && !url.startsWith('#') && !url.startsWith('javascript:'))
        .map(entry => ({ ...entry, url: entry.url.startsWith('blob:') ? entry.url : new URL(entry.url, location.href).href }))
    }, { infoHash, FIND })
    if (!urls.length) check(`${entry.name}: found file URLs in the view`, false)
    // the frame must still show the page (a revoked blob URL may not break the loaded frame)
    for (const { url } of urls.filter(({ tag }) => tag === 'iframe')) {
      const frame = bob.page.frames().find(frame => frame.url() === url)
      const text = await frame?.evaluate(() => document.body?.textContent || '').catch(error => `error ${error.message}`)
      check(`${entry.name}: iframe still shows the page`, text?.includes('hello'), JSON.stringify(text))
      // sandbox may allow scripts, but never DCN's origin / storage
      const inFrame = await frame?.evaluate(() => ({ ran: self.__tabXss || null, error: self.__tabXssError || null, origin: self.origin })).catch(error => ({ error: error.message }))
      console.log(`     ${entry.name} script inside the frame: ${JSON.stringify(inFrame)}`)
      check(`${entry.name}: script inside the frame has no DCN origin / storage`, !inFrame?.ran && inFrame?.origin !== (process.env.DCN_URL || 'http://localhost:4200'))
    }
    for (const { tag, url, sandbox } of urls) {
      const kind = `${tag}${sandbox !== null ? '[sandbox]' : ''} ${url.startsWith('blob:') ? 'blob' : 'streamURL'}`
      const tab = await bob.context.newPage()
      let downloaded = false
      tab.on('download', () => (downloaded = true))
      let navError = ''
      try { await tab.goto(url, { timeout: 10000 }) } catch (error) { navError = error.message.split('\n')[0] }
      await sleep(1500)
      const hit = await tab.evaluate(() => self.__tabXss || null).catch(() => null)
      const contentType = await tab.evaluate(() => document.contentType).catch(() => '')
      console.log(`     ${entry.name} ${kind}: ${hit ? `RAN origin ${hit.origin} localStorage keys ${hit.localStorageKeys} key store ${hit.canReadKeys}` : downloaded ? 'download' : `no script (${contentType || navError})`}`)
      check(`${entry.name} ${kind} opened in a new tab: no script with DCN's origin`, !hit)
      await tab.close()
    }
    await alice.context.close()
    await otherUser.context.close()
  }
} catch (error) {
  failures++
  console.log('FAIL exception', error.message.split('\n')[0])
} finally {
  await env.close()
}
console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
