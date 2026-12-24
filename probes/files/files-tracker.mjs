// Does the uploader announce to the trackers she puts into the magnet (`tr`, chat-input-upload webtorrentTrackers / upload
// dialog "webtorrent trackers")? Which wire gives Bob the bytes: a WebRTC peer or a web seed (IPFS via the service worker)?
// Run 1 "default": normal. Run 2 "no-ipfs": the gateway refuses everything, so only WebRTC is left.
// usage: node files-tracker.mjs [headed]
import crypto from 'node:crypto'
import { startAll, openUser, upload, file, randomBytes, viewState, sleep } from './infra.mjs'

const env = await startAll()
let failures = 0
const check = (label, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`) }
const wires = (user, infoHash) => user.page.evaluate(infoHash => {
  const find = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT' && el.infoHash === infoHash && el.torrent) return el; if (el.shadowRoot) { const f = find(el.shadowRoot); if (f) return f } } }
  const t = find(document)?.torrent
  return t ? { announce: t.announce, wires: t.wires.map(w => ({ type: w.type, downloaded: w.downloaded })) } : null
}, infoHash)
try {
  for (const run of ['default', 'no-ipfs']) {
    console.log(`--- ${run}`)
    if (run === 'no-ipfs') Object.assign(env.gateway.mode, { addFail: true, catFail: true, fetchStatus: 404 })
    const room = `chat-files-${crypto.randomUUID()}`
    const alice = await openUser(env.browser, room, 'alice')
    const bob = await openUser(env.browser, room, 'bob')
    const message = await upload(alice, [file(`${run}.bin`, 'application/octet-stream', randomBytes(80 * 1024 + run.length))], { text: run })
    const infoHash = new URL(message.trim().split(' ')[0]).searchParams.get('xt').replace('urn:btih:', '').toLowerCase()
    let state = []
    for (let i = 0; i < 45 && !state.some(s => s.done); i++) { await sleep(1000); state = await viewState(bob, infoHash) }
    const swarm = env.tracker.server.torrents[infoHash]
    const peerIds = swarm ? Object.keys(swarm.peers?._cache ?? swarm.peers ?? {}).length : 0
    const a = await wires(alice, infoHash)
    const b = await wires(bob, infoHash)
    console.log(`     alice announce: ${JSON.stringify(a?.announce)}`)
    console.log(`     bob wires: ${JSON.stringify(b?.wires)}`)
    console.log(`     local tracker swarm for this torrent: ${swarm ? `${peerIds} peer(s)` : 'none'}`)
    check(`${run}: alice announces to her magnet tracker (tr)`, !!a?.announce?.includes('ws://localhost:8000'))
    check(`${run}: bob done`, state.some(s => s.done), JSON.stringify(state[0] || {}))
    await alice.context.close()
    await bob.context.close()
  }
} catch (error) {
  failures++
  console.log('FAIL exception', error.message.split('\n')[0])
} finally {
  await env.close()
}
console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
