// c-ipfs under faults (gateway.mode in infra.mjs). Probe-level dispatch of ipfs-* events (developer view) on a fresh user:
//   add-fail     every /api/v0/add fails: does chat-input-upload finish with an error, or crash (createFileMetadata, Ipfs.js:440)?
//   fast-404     /ipfs/ answers 404 at once, /api/v0/cat answers after 1.5 s: ipfs-get-torrent-file must still resolve
//                (catCidToText sets didResolve on the first, empty answer, Ipfs.js:505)
//   error-page   only the .torrent CID answers 404 on /ipfs/, cat is slow: does catCidToFile take the HTML error page as file (:609)?
//   cat-missing  fileList.json unreachable: does ipfs-cat answer at all (:197 returns without respond)?
//   online       offline → online: are old requests sent again (resolveWhenOnline adds an online listener per request, :988)?
// usage: node files-ipfs.mjs [headed]
import crypto from 'node:crypto'
import { startAll, openUser, upload, file, randomBytes, sleep, GATEWAY } from './infra.mjs'

const env = await startAll()
const mode = env.gateway.mode
let failures = 0
const check = (label, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`) }
const reset = () => { for (const key of Object.keys(mode)) delete mode[key] }
// dispatch an ipfs-* event with resolve on document.body, wait max ms
const ask = (user, name, detail, ms = 12000) => user.page.evaluate(({ name, detail, ms }) => new Promise(resolve => {
  const timer = setTimeout(() => resolve({ resolved: false }), ms)
  document.body.dispatchEvent(new CustomEvent(name, {
    detail: { ...detail, resolve: async value => {
      clearTimeout(timer)
      const torrentFile = value?.torrentFile
      const files = value?.files
      resolve({
        resolved: true,
        torrentFile: torrentFile ? { size: torrentFile.size, head: (await torrentFile.text()).slice(0, 60) } : torrentFile,
        files: files ? await Promise.all(files.map(async f => f ? { name: f.name, size: f.size, head: (await f.text()).slice(0, 40) } : f)) : files
      })
    } },
    bubbles: true,
    composed: true
  }))
}), { name, detail, ms })

try {
  // a real upload first (clean gateway): its CIDs are the test data
  const room = `chat-files-${crypto.randomUUID()}`
  const alice = await openUser(env.browser, room, 'alice')
  const message = await upload(alice, [file('data.bin', 'application/octet-stream', randomBytes(50 * 1024))], { text: 'ipfs data' })
  const cid = new URL(message.trim().split(' ')[0]).searchParams.get('cid')
  await sleep(3000)
  const list = await (await fetch(`${GATEWAY}/ipfs/${cid}`)).json()
  const torrentCid = list.find(e => e.type === 'application/x-bittorrent').cid
  console.log(`     test data: fileList ${cid}, torrent ${torrentCid}`)

  // --- add-fail
  {
    mode.addFail = true
    const user = await openUser(env.browser, `chat-files-${crypto.randomUUID()}`, 'carol')
    const result = await user.page.locator('chat-a-input').evaluate(el => new Promise(resolve => {
      const log = []
      const timer = setTimeout(() => resolve({ log, timeout: true }), 25000)
      el.dispatchEvent(new CustomEvent('chat-input-upload', {
        detail: { files: [new File(['add fail test'], 'fail.bin', { type: 'application/octet-stream' })], encrypt: false, send: false, ipfsTrackers: ['http://127.0.0.1:5101'], callback: (status, detail) => { log.push(status); if (['error', 'ipfs-seed-done'].includes(status)) { clearTimeout(timer); resolve({ log, timeout: false }) } } },
        bubbles: true,
        composed: true
      }))
    }))
    await sleep(1000)
    console.log(`     add-fail: callback ${JSON.stringify(result.log)}, page errors ${JSON.stringify(user.errors)}`)
    check('add-fail: upload ends with callback "error" (no hang)', !result.timeout && result.log.includes('error'))
    check('add-fail: no TypeError in createFileMetadata', !user.errors.some(e => e.includes("reading 'name'")), user.errors.join(' | '))
    await user.context.close()
    reset()
  }

  // --- fast-404 (control first)
  for (const faulty of [false, true]) {
    if (faulty) Object.assign(mode, { fetchStatus: 404, catDelay: 1500 })
    const user = await openUser(env.browser, `chat-files-${crypto.randomUUID()}`, faulty ? 'dave' : 'erin')
    const result = await ask(user, 'ipfs-get-torrent-file', { cid, gateways: [GATEWAY] })
    const label = faulty ? 'fast-404: ipfs-get-torrent-file resolves although /ipfs/ 404s fast (cat works, 1.5 s)' : 'control: ipfs-get-torrent-file resolves'
    check(label, result.resolved && result.torrentFile?.size > 0, JSON.stringify(result))
    await user.context.close()
    reset()
  }

  // --- error-page
  {
    Object.assign(mode, { fetchStatus: 404, fetchStatusFor: [torrentCid], catDelay: 1500 })
    const user = await openUser(env.browser, `chat-files-${crypto.randomUUID()}`, 'frank')
    const result = await ask(user, 'ipfs-get-torrent-file', { cid, gateways: [GATEWAY] })
    check('error-page: a 404 HTML page is not taken as the .torrent file', !(result.torrentFile?.head || '').includes('<html>'), JSON.stringify(result.torrentFile))
    await user.context.close()
    reset()
  }

  // --- cat-missing
  {
    Object.assign(mode, { fetchStatus: 404, catFail: true })
    const user = await openUser(env.browser, `chat-files-${crypto.randomUUID()}`, 'grace')
    const result = await ask(user, 'ipfs-cat', { cid, gateways: [GATEWAY] }, 15000)
    check('cat-missing: ipfs-cat answers (empty) when fileList.json is unreachable', result.resolved, JSON.stringify(result))
    await user.context.close()
    reset()
  }

  // --- online: 3 lookups, then offline → online, count requests to the gateway afterwards
  {
    const user = await openUser(env.browser, `chat-files-${crypto.randomUUID()}`, 'heidi')
    for (let i = 0; i < 3; i++) await ask(user, 'ipfs-get-torrent-file', { cid, gateways: [GATEWAY] })
    await sleep(1500)
    const before = env.gateway.log.length
    await user.context.setOffline(true)
    await sleep(1000)
    await user.context.setOffline(false)
    await sleep(4000)
    const replayed = env.gateway.log.slice(before).filter(e => e.method !== 'OPTIONS')
    check('online: going online sends no old requests again', replayed.length === 0, `${replayed.length} requests after online: ${[...new Set(replayed.map(e => `${e.method} ${e.path.split('?')[0]}`))].join(', ')}`)
    await user.context.close()
  }
} catch (error) {
  failures++
  console.log('FAIL exception', error.message.split('\n')[0])
} finally {
  await env.close()
}
console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
