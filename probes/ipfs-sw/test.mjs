// Runs old and new IpfsServiceWorker.webSeedRespondWith against a fake gateway. Usage: node test.mjs <old.js> <new.js>
import { readFileSync } from 'node:fs'

const data = Uint8Array.from({ length: 100 }, (_, i) => i)
const fetched = []
globalThis.fetch = async (url, opts = {}) => {
  url = new URL(url).href // like the browser: ../ resolved
  fetched.push(url)
  const range = /bytes=(\d+)-(\d*)/.exec(opts.headers?.Range || '')
  if (url.endsWith('/QmFull') || !range) return new Response(data, { status: 200 })
  if (!url.endsWith('/QmA')) return new Response('nope', { status: 404 })
  const start = Number(range[1])
  const end = range[2] === '' ? 99 : Math.min(Number(range[2]), 99)
  return new Response(data.slice(start, end + 1), { status: 206 })
}

const load = file => new Function(`${readFileSync(file, 'utf8')}; return IpfsServiceWorker()`)()
const meta = files => `https://gw.example/ipfs/files-metadata/${encodeURIComponent(JSON.stringify(files))}/webtorrent-web-seed/`
const two = [{ cid: 'QmA', name: 'a.bin', length: 100 }, { cid: 'QmFull', name: 'full.bin', length: 100 }]
const cases = [
  ['bytes=10-19', meta(two) + 't/a.bin', 'bytes=10-19'],
  ['bytes=0-0 (1 byte)', meta(two) + 't/a.bin', 'bytes=0-0'],
  ['bytes=90- (open end)', meta(two) + 't/a.bin', 'bytes=90-'],
  ['gateway ignores Range (200)', meta(two) + 't/full.bin', 'bytes=10-19'],
  ['cid with ../ (from fileList.json)', meta([{ cid: '../../api/v0/x', name: 'a.bin', length: 100 }]), 'bytes=0-9'],
  ['no files-metadata in url', 'https://gw.example/x/webtorrent-web-seed/a', 'bytes=0-9']
]

for (const file of process.argv.slice(2)) {
  console.log(`--- ${file}`)
  const Sw = load(file)
  for (const [name, url, range] of cases) {
    fetched.length = 0
    let answer
    const event = { respondWith: response => { answer = response } }
    let result
    try {
      result = Sw.webSeedRespondWith(event, new Request(url, { headers: { range } }))
    } catch (error) {
      console.log(`${name}: THROWS ${error.message}`)
      continue
    }
    if (!answer) {
      console.log(`${name}: not handled (${result})`)
      continue
    }
    try {
      const response = await answer
      const body = new Uint8Array(await response.arrayBuffer())
      console.log(`${name}: ${response.status}, ${body.length} bytes [${body.slice(0, 3).join(',')}${body.length > 3 ? ',…' : ''}], Content-Range ${response.headers.get('content-range')}, Content-Length ${response.headers.get('content-length')}, gateway: ${fetched.join(' ') || '-'}`)
    } catch (error) {
      console.log(`${name}: stream error ${error.message}, gateway: ${fetched.join(' ')}`)
    }
  }
}
