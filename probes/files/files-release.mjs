// Checks the 5.0.0 file changes end to end: displayed peer count (web seeds only once they delivered), web seed requests served by
// the service worker (IpfsServiceWorker: gateway sees /ipfs/<cid> with 206, never the files-metadata url), reset keeps the magnet's tri.
// usage: node files-release.mjs [headed]
import crypto from 'node:crypto'
import { startAll, openUser, upload, file, randomBytes, viewState, sleep, GATEWAY } from './infra.mjs'

const env = await startAll()
let failures = 0
const check = (label, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`) }
const FIND = `self.__findView = (root, infoHash) => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT' && el.infoHash === infoHash && el.root?.querySelector) return el; if (el.shadowRoot) { const f = self.__findView(el.shadowRoot, infoHash); if (f) return f } } }`
const peers = (user, infoHash) => user.page.evaluate(({ infoHash, FIND }) => {
  (0, eval)(FIND) // eslint-disable-line no-eval
  const view = self.__findView(document, infoHash)
  const t = view?.torrent
  return {
    text: view?.root.querySelector('#torrent-peers')?.textContent,
    numPeers: t?.numPeers,
    wires: (t?.wires || []).map(w => `${w.type}:${w.downloaded}`),
    swControlled: !!navigator.serviceWorker?.controller
  }
}, { infoHash, FIND })
const waitDone = async (user, infoHash, seconds = 60) => {
  let state = []
  for (let i = 0; i < seconds && !state.some(s => s.done); i++) { await sleep(1000); state = await viewState(user, infoHash) }
  return state
}
try {
  const room = `chat-files-${crypto.randomUUID()}`
  const alice = await openUser(env.browser, room, 'alice')
  const bob = await openUser(env.browser, room, 'bob')
  const gatewayLogStart = env.gateway.log.length
  const message = await upload(alice, [file('release.bin', 'application/octet-stream', randomBytes(200 * 1024))], { text: 'release' })
  const magnet = new URL(message.trim().split(' ')[0])
  const infoHash = magnet.searchParams.get('xt').replace('urn:btih:', '').toLowerCase()
  const trs = magnet.searchParams.getAll('tr')
  console.log('     magnet tr:', JSON.stringify(trs), 'tri:', JSON.stringify(magnet.searchParams.getAll('tri')))
  // known, accepted (dcn-chat chat-a-input.md: Mismatches): Input.js:717 appends the user trackers again
  if (new Set(trs).size !== trs.length) console.log('     note: duplicate tr in the magnet (accepted mismatch)')
  check('bob done', (await waitDone(bob, infoHash)).some(s => s.done))
  await sleep(3000)

  // peer count: text = wires without web seeds that delivered nothing
  const p = await peers(bob, infoHash)
  console.log('     bob peers:', JSON.stringify(p))
  const expected = p.wires.filter(w => !w.startsWith('webSeed:') || Number(w.split(':')[1]) > 0).length
  check('peer count text skips silent web seeds', p.text === `${expected} peer${expected === 1 ? '' : 's'}`, `text "${p.text}", expected ${expected}, numPeers ${p.numPeers}`)
  check('peer count text below raw numPeers (dead public web seeds exist)', p.numPeers > expected, `numPeers ${p.numPeers}`)

  // web seed through the service worker
  const ipfsGets = env.gateway.log.slice(gatewayLogStart).filter(e => e.method === 'GET' && e.path.startsWith('/ipfs/'))
  const metadataLeaks = ipfsGets.filter(e => e.path.includes('files-metadata'))
  const ranged = ipfsGets.filter(e => e.status === 206)
  console.log('     gateway /ipfs/ GETs:', ipfsGets.length, 'with 206:', ranged.length, 'statuses:', JSON.stringify([...new Set(ipfsGets.map(e => e.status))]))
  check('bob page controlled by the service worker', p.swControlled)
  check('web seed: gateway never sees the files-metadata url (served by the service worker)', metadataLeaks.length === 0, metadataLeaks.slice(0, 2).map(e => e.path).join(' '))
  check('web seed: range requests answered 206 by the gateway', ranged.length > 0)

  // reset keeps tri: pin (reset only re-adds pinned / resetResume), wrap the controller's add, reset
  await bob.page.evaluate(({ infoHash, FIND }) => {
    (0, eval)(FIND) // eslint-disable-line no-eval
    self.__findView(document, infoHash).root.querySelector('#pin-link').dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }))
  }, { infoHash, FIND })
  await sleep(1500)
  const resetIds = await bob.page.evaluate(() => new Promise(resolve => {
    const controller = document.querySelector('c-webtorrent') || Array.from(document.querySelectorAll('*')).find(el => el.tagName.toLowerCase().endsWith('webtorrent') && el.webtorrentAddEventListener)
    const ids = []
    const original = controller.webtorrentAddEventListener
    controller.webtorrentAddEventListener = event => { ids.push(event.detail.torrentId); return original(event) }
    document.body.addEventListener('webtorrent-did-reset', () => setTimeout(() => resolve(ids), 500), { once: true })
    document.body.dispatchEvent(new CustomEvent('webtorrent-reset', { detail: {}, bubbles: true, composed: true }))
    setTimeout(() => resolve(ids), 30000)
  }))
  const resumed = resetIds.map(id => { try { return new URL(id) } catch { return null } }).filter(url => url?.searchParams.get('xt')?.toLowerCase().includes(infoHash))
  console.log('     re-added after reset:', JSON.stringify(resetIds.map(id => id.replace(/^magnet:\?xt=urn:btih:\w+/, '…').slice(0, 300))))
  check('reset re-adds the pinned torrent', resumed.length > 0)
  check('reset keeps the magnet\'s tri', resumed.some(url => url.searchParams.getAll('tri').includes(GATEWAY)), JSON.stringify(resumed.map(url => url.searchParams.getAll('tri'))))
  check('reset keeps the cid', resumed.some(url => url.searchParams.get('cid') === magnet.searchParams.get('cid')))
  check('after reset: bob done again', (await waitDone(bob, infoHash, 60)).some(s => s.done))
  check('no page errors', !alice.errors.length && !bob.errors.length, [...alice.errors, ...bob.errors].join(' | '))
} catch (error) {
  failures++
  console.log('FAIL exception', error.message.split('\n')[0])
} finally {
  await env.close()
}
console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
