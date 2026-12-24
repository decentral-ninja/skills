// Basic file sharing, local only (infra.mjs): Alice uploads 2 unencrypted files with chat-input-upload, Bob (other context,
// same room) gets the message, v-webtorrent downloads over WebTorrent; byte check, magnet params, fileList.json on Kubo,
// early CID (resolveCid, computed locally) vs uploaded CID.
// usage: node files-basic.mjs [headed]
import crypto from 'node:crypto'
import { startAll, openUser, upload, file, randomBytes, viewState, GATEWAY, TRACKER, sleep } from './infra.mjs'

const env = await startAll()
let failures = 0
const check = (label, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`) }
try {
  const room = `chat-files-${crypto.randomUUID()}`
  const alice = await openUser(env.browser, room, 'alice')
  const bob = await openUser(env.browser, room, 'bob')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64')
  const bin = randomBytes(300 * 1024)
  const sha = buffer => crypto.createHash('sha256').update(buffer).digest('hex')
  const started = Date.now()
  const message = await upload(alice, [file('noise.bin', 'application/octet-stream', bin), file('pixel.png', 'image/png', png)], { text: 'basic check' })
  const magnet = new URL(message.trim().split(' ')[0])
  const infoHash = magnet.searchParams.get('xt').replace('urn:btih:', '').toLowerCase()
  const cid = magnet.searchParams.get('cid')
  check('magnet has tr = local tracker', magnet.searchParams.getAll('tr').includes(TRACKER), magnet.searchParams.getAll('tr').join(','))
  check('magnet has tri = local gateway', magnet.searchParams.getAll('tri').includes(GATEWAY))
  check('magnet has cid (v0)', /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(cid || ''), cid)
  console.log('     upload log:', JSON.stringify(await alice.page.evaluate(() => self.__uploadLog)))

  // Bob: message arrives via the local y-websocket, v-webtorrent downloads
  let state = []
  for (let i = 0; i < 60 && !state.some(s => s.done); i++) { await sleep(1000); state = await viewState(bob, infoHash) }
  check('bob: v-webtorrent done (WebTorrent)', state.some(s => s.done), `${Math.round((Date.now() - started) / 1000)} s, ${JSON.stringify(state[0] || {})}`)
  const hashes = await bob.page.evaluate(async infoHash => {
    const find = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT' && el.infoHash === infoHash && el.torrent) return el; if (el.shadowRoot) { const f = find(el.shadowRoot); if (f) return f } } }
    const view = find(document)
    if (!view) return null
    return Promise.all(view.torrent.files.map(async f => [f.name, Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await (await f.blob()).arrayBuffer()))).map(b => b.toString(16).padStart(2, '0')).join('')]))
  }, infoHash)
  const got = Object.fromEntries(hashes || [])
  check('bob: noise.bin bytes equal', got['noise.bin'] === sha(bin))
  check('bob: pixel.png bytes equal', got['pixel.png'] === sha(png))
  check('bob: rendered img + link', JSON.stringify(state[0]?.rendered || []).includes('img'), JSON.stringify(state[0]?.rendered))

  // IPFS: fileList.json on Kubo through the gateway (Alice's upload)
  await sleep(3000)
  const listResponse = await fetch(`${GATEWAY}/ipfs/${cid}`)
  const list = await listResponse.json().catch(() => null)
  check('fileList.json on Kubo', Array.isArray(list), `status ${listResponse.status}`)
  if (Array.isArray(list)) {
    console.log('     fileList.json:', JSON.stringify(list))
    check('fileList: 2 files + torrent', list.length === 3 && list.some(e => e.type === 'application/x-bittorrent'))
    for (const entry of list.filter(e => e.type !== 'application/x-bittorrent')) {
      const bytes = Buffer.from(await (await fetch(`${GATEWAY}/ipfs/${entry.cid}`)).arrayBuffer())
      check(`Kubo has ${entry.name}, bytes equal`, sha(bytes) === sha(entry.name === 'noise.bin' ? bin : png))
    }
  }
  check('no "Error while creating cids" (early CID = uploaded CID)', !alice.console.some(line => line.includes('Error while creating cids')), alice.console.filter(l => l.includes('cids')).join(' | '))
  check('no page errors', !alice.errors.length && !bob.errors.length, [...alice.errors, ...bob.errors].join(' | '))
  console.log('     gateway requests:', env.gateway.log.length, 'tracker announces:', env.tracker.announces.length)
  if (failures || process.argv.includes('verbose')) {
    env.gateway.log.forEach(e => console.log('     gw', e.method, e.status ?? '', e.injected ?? '', e.path))
    alice.console.slice(0, 15).forEach(line => console.log('     alice', line))
    bob.console.slice(0, 15).forEach(line => console.log('     bob', line))
  }
} catch (error) {
  failures++
  console.log('FAIL exception', error.message.split('\n')[0])
} finally {
  await env.close()
}
console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
