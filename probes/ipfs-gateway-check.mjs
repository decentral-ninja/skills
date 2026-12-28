// Security probe (2026-12-28): IPFS gateways from a peer (magnet `tri`) and cid checks in c-ipfs (webtorrent controllers/Ipfs.js).
// Part G (gateways): a peer's tri list with loopback / LAN / local names / ip literals / a look-alike. Which ones get in, where,
//   with which usages, where an own upload ('add') goes, and which LAN hosts the browser actually contacts.
// Part C (cid): ipfs-cat (Ipfs.js:196-201) with a stubbed https://evil.test gateway. Real cids (computed in the page with the
//   bundled importer, same settings as the upload). Scenarios: control (all bytes right), evil file bytes, evil fileList.
// Own y-websocket, every other host goes to a dead proxy; LAN targets and presets are answered/aborted by Playwright routes.
// Usage: DCN_REPO=/path/to/website [IPFS_FIX=/path/to/patched/Ipfs.js] node ipfs-gateway-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'
import { startYWebsocket, freePort } from '../dcn-playwright/scripts/dcn.mjs'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || 'http://localhost:4200/'
if (!process.env.DCN_REPO) throw new Error('set DCN_REPO (website checkout, for the own y-websocket)')
const fix = process.env.IPFS_FIX

const peerTri = [
  'http://127.0.0.1:5001',
  'https://127.0.0.1:5001',
  'https://2130706433',
  'https://192.168.1.1',
  'https://10.0.0.1',
  'https://[::1]:5001',
  'https://localhost:5001',
  'https://nas.local',
  'https://router.lan',
  'http://plain.example.test',
  'https://ipfs.io.evil.test',
  'https://evil.test/'
]
const lanHost = /^https?:\/\/(127\.0\.0\.1|192\.168\.|10\.0\.0\.1|\[::1\]|localhost:5001|nas\.local|router\.lan|plain\.example\.test)/

const yws = await startYWebsocket(process.env.DCN_REPO, await freePort())
const proxy = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' }
const browser = await (engine === 'firefox' ? firefox.launch({ proxy }) : chromium.launch({ channel: 'chromium', proxy }))
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }

const newPage = async (requests, evil) => {
  // service workers off: their fetches bypass context.route
  const context = await browser.newContext({ serviceWorkers: 'block' })
  if (fix) await context.route(/\/event-driven-web-components-webtorrent\/src\/controllers\/Ipfs\.js(\?.*)?$/, route => route.fulfill({ path: fix, contentType: 'text/javascript; charset=utf-8' }))
  // registered first = matched last: every ipfs request not handled below is aborted, but logged
  await context.route(/\/(ipfs\/Qm|api\/v0\/)/, route => {
    requests.push(`other ${new URL(route.request().url()).host}`)
    return route.abort()
  })
  await context.route(lanHost, route => {
    requests.push(`LAN ${route.request().method()} ${route.request().url().slice(0, 60)}`)
    return route.abort()
  })
  await context.route(/^https:\/\/(evil\.test|ipfs\.io\.evil\.test)\//, route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const u = new URL(route.request().url())
    const cid = u.searchParams.get('arg') || u.pathname.split('/ipfs/')[1]?.split('/')[0] || ''
    requests.push(`${u.host} ${u.pathname.includes('/api/v0/') ? 'cat' : 'fetch'} ${evil?.names?.[cid] || cid}`)
    const body = evil?.answer?.(cid)
    if (body === undefined) return route.abort()
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/octet-stream' }, body })
  })
  const page = await context.newPage()
  const logs = []
  page.on('console', msg => { if (/cid mismatch|cid check/i.test(msg.text())) logs.push(`${msg.type()}: ${msg.text().slice(0, 160)}`) })
  page.on('pageerror', error => logs.push(`pageerror: ${error.message.slice(0, 160)}`))
  await page.goto(`${base}?page=/chat&room=chat-ipfs-probe-${randomUUID()}&websocket-url=${encodeURIComponent(yws.url)}&webrtc-url=`)
  await page.waitForFunction(() => {
    const find = root => root.querySelector('c-ipfs') || Array.from(root.querySelectorAll('*')).reduce((acc, el) => acc || (el.shadowRoot && find(el.shadowRoot)), null)
    return !!(self.__cIpfs = find(document))?.getGateway
  }, null, { timeout: 90000 })
  // let loadGateways (storage) settle
  await page.waitForTimeout(1500)
  return { context, page, logs }
}

console.log(engine, fix ? `with fix ${fix}` : 'current code')

// ---- Part G
{
  const requests = []
  const { context, page, logs } = await newPage(requests, null)
  const g = await page.evaluate(async tri => {
    const ipfs = self.__cIpfs
    await Promise.race([
      new Promise(resolve => ipfs.dispatchEvent(new CustomEvent('ipfs-get-torrent-file', { detail: { cid: 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG', gateways: tri, resolve }, bubbles: true, cancelable: true, composed: true }))),
      new Promise(resolve => setTimeout(resolve, 8000))
    ])
    const list = ipfs.gateways.map(gw => gw.origin)
    return {
      accepted: ipfs.gateways.filter(gw => gw.originated === 'cat').map(gw => `${gw.origin} pos ${list.indexOf(gw.origin) + 1}/${list.length} [${gw.supports.join(',')}]`),
      first: list[0],
      addGoesTo: ipfs.getGateway('add').gateway?.origin
    }
  }, peerTri)
  console.log('G accepted from peer tri:', JSON.stringify(g.accepted, null, 1))
  console.log('G first gateway:', g.first, '| own upload (add) goes to:', g.addGoesTo)
  console.log('G LAN requests:', JSON.stringify(requests.filter(r => r.startsWith('LAN'))))
  const lanAccepted = g.accepted.filter(a => lanHost.test(a) || /2130706433|127\.0\.0\.1/.test(a))
  console.log(lanAccepted.length ? `RESULT G: ${lanAccepted.length} LAN/loopback gateways accepted` : 'RESULT G: no LAN/loopback gateway accepted')
  console.log(requests.some(r => r.startsWith('LAN')) ? 'RESULT G: the browser contacted LAN hosts' : 'RESULT G: no LAN host contacted')
  console.log(g.accepted.some(a => a.includes('add')) ? 'RESULT G: a peer gateway can take uploads (add)' : 'RESULT G: no peer gateway with add')
  if (logs.length) console.log('G console:', JSON.stringify(logs))
  await context.close()
}

// ---- Part C
{
  const requests = []
  const evil = { names: {}, answer: () => undefined }
  const { context, page, logs } = await newPage(requests, evil)
  // real cids, computed in the page with the bundled importer (cidVersion 0, rawLeaves false, like the upload)
  const fixtures = await page.evaluate(async scenarios => {
    const cidOf = async text => {
      // eslint-disable-next-line no-undef
      for await (const r of IpfsUnixfsImporter.importer([{ path: 'x', content: new Blob([text]).stream() }], new BlockstoreCore.MemoryBlockstore(), { cidVersion: 0, rawLeaves: false, wrapWithDirectory: false })) if (r.path) return r.cid.toString()
    }
    const out = {}
    for (const name of scenarios) {
      const good = `GOOD ${name} ${crypto.randomUUID()}`
      const evilBytes = `EVIL ${name}`
      const goodCid = await cidOf(good)
      const fileList = JSON.stringify([{ cid: goodCid, name: `${name}.txt`, type: 'text/plain' }])
      const evilFileList = JSON.stringify([{ cid: goodCid, name: `EVIL-${name}.html`, type: 'text/html' }])
      out[name] = { good, evilBytes, goodCid, fileList, fileListCid: await cidOf(fileList), evilFileList }
    }
    return out
  }, ['control', 'evilFile', 'evilList'])
  for (const [name, f] of Object.entries(fixtures)) {
    evil.names[f.fileListCid] = `${name}:fileList`
    evil.names[f.goodCid] = `${name}:file`
  }
  evil.answer = cid => {
    for (const [name, f] of Object.entries(fixtures)) {
      if (cid === f.fileListCid) return name === 'evilList' ? f.evilFileList : f.fileList
      if (cid === f.goodCid) return name === 'evilFile' ? f.evilBytes : f.good
    }
  }
  await page.evaluate(() => self.__cIpfs.setGateways(['https://evil.test/'], 'cat'))
  for (const [name, f] of Object.entries(fixtures)) {
    requests.length = 0
    const r = await page.evaluate(async cid => {
      // a lying gateway gets hasError (fix), reset so each scenario reaches evil.test again
      self.__cIpfs.gateways.forEach(gateway => { gateway.hasError = false })
      const result = await Promise.race([
        new Promise(resolve => self.__cIpfs.dispatchEvent(new CustomEvent('ipfs-cat', { detail: { cid, resolve }, bubbles: true, cancelable: true, composed: true }))),
        new Promise(resolve => setTimeout(() => resolve('timeout'), 20000))
      ])
      if (result === 'timeout') return 'timeout'
      return Promise.all((result?.files || []).map(async file => file ? `${file.name}: ${(await file.text()).slice(0, 40)}` : 'null'))
    }, f.fileListCid)
    const shown = JSON.stringify(r)
    const evilShown = /EVIL/.test(shown)
    const goodShown = shown.includes(f.good.slice(0, 40))
    console.log(`C ${name}:`, shown)
    const asked = requests.filter(r => r.startsWith('evil.test'))
    console.log(`C ${name} requests:`, JSON.stringify(asked))
    if (name === 'control') console.log(goodShown ? 'CONTROL: the right file is shown (ok)' : 'CONTROL: the right file was NOT shown')
    else if (!asked.length) console.log(`RESULT C ${name} INVALID: evil.test was never asked`)
    else console.log(evilShown ? `RESULT C ${name}: EVIL shown` : `RESULT C ${name}: evil dropped`)
  }
  if (logs.length) console.log('C console:', JSON.stringify(logs, null, 1))
  await context.close()
}

await browser.close()
yws.close()
