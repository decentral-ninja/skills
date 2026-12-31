// Streamed files get src = streamURL?render=<n> (views/Webtorrent.js:1146, references/v-webtorrent.md). This keeps the decrypt
// iterator (file.on('iterator'), :1047) working for video, audio and image: metadata, seek to the middle (range request), playback.
// Encrypted video, audio, image and one unencrypted video; one JSON line with every result.
// Local only: startLocalDcn({ tracker: true }); keys browser → disk (temp dir) → browser, never read.
// Media: wav built here, webm video recorded from a canvas in alice's page (MediaRecorder), png built here.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync, crc32 } from 'node:zlib'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { downloadKey } from '../../dcn-user-download-key/scripts/download-key.mjs'
import { uploadKey } from '../../dcn-user-upload-key/scripts/upload-key.mjs'
import { uploadFiles } from '../../dcn-user-upload-files/scripts/upload-files.mjs'

let dcn
let dir
before(async () => {
  dcn = await startLocalDcn({ tracker: true })
  dir = await mkdtemp(join(tmpdir(), 'dcn-key-'))
})
after(async () => {
  await dcn?.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})

// 4 s mono 16 bit 22050 Hz sine sweep (~176 KB: several torrent pieces, seeking needs ranges)
function wav (seconds = 4, rate = 22050) {
  const samples = seconds * rate
  const data = Buffer.alloc(samples * 2)
  for (let i = 0; i < samples; i++) data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * (220 + i / samples * 440) * i / rate) * 12000), i * 2)
  const head = Buffer.alloc(44)
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8); head.write('fmt ', 12)
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24)
  head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40)
  return Buffer.concat([head, data])
}

function png (size = 64) {
  const chunk = (type, body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length)
    const all = Buffer.concat([Buffer.from(type), body])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(all))
    return Buffer.concat([len, all, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, Buffer.from([40, 120, 220]))])
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(Array(size).fill(row)))), chunk('IEND', Buffer.alloc(0))])
}

// 3 s webm (vp8/vp9) from a canvas in the page
async function webm (page) {
  const base64 = await page.evaluate(() => new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = 320; canvas.height = 240
    const ctx = canvas.getContext('2d')
    let frame = 0
    const draw = setInterval(() => { ctx.fillStyle = `hsl(${frame++ * 7 % 360} 70% 50%)`; ctx.fillRect(0, 0, 320, 240); ctx.fillStyle = '#fff'; ctx.font = '40px sans-serif'; ctx.fillText(String(frame), 20, 120) }, 33)
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: 'video/webm', videoBitsPerSecond: 800000 })
    const chunks = []
    recorder.ondataavailable = event => chunks.push(event.data)
    recorder.onerror = reject
    recorder.onstop = async () => {
      clearInterval(draw)
      const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer())
      let binary = ''
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      resolve(btoa(binary))
    }
    recorder.start(250)
    setTimeout(() => recorder.stop(), 3000)
  }))
  return Buffer.from(base64, 'base64')
}

// bob: the file view's media element: src kind, iterator used (wasStreaming), metadata, seek to the middle (range request)
function mediaState (page, infoHash) {
  return page.locator('m-chat').evaluate(async (node, infoHash) => {
    const find = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT' && el.infoHash?.toLowerCase() === infoHash) return el; if (el.shadowRoot) { const f = find(el.shadowRoot); if (f) return f } } return null }
    const view = find(document)
    if (!view) return { view: false, views: (() => { const all = []; const walk = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT') all.push(el.infoHash?.slice(0, 8)); if (el.shadowRoot) walk(el.shadowRoot) } }; walk(document); return all })() }
    // views render on intersection
    if (!view.hasAttribute('intersecting')) view.scrollIntoView()
    const media = [...view.querySelectorAll('video, audio, img'), ...(view.root?.querySelectorAll('video, audio, img') || [])].filter(el => el.src || el.currentSrc).pop()
    if (!media) return { view: true, media: null, attrs: [...view.attributes].map(a => a.name).join(' ') }
    const src = media.currentSrc || media.src
    const kind = src.startsWith('blob:') ? 'blob' : /\/webtorrent\//.test(src) ? `stream${/\?render=\d+/.test(src) ? '?render' : ''}` : 'other'
    const out = { tag: media.tagName.toLowerCase(), kind, wasStreaming: !!view.wasStreaming, hadFileError: !!view.hadFileError, keyed: !!view.iv }
    if (out.tag === 'img') return { ...out, loaded: media.complete && media.naturalWidth > 0 }
    if (media.readyState < 1) await new Promise(resolve => { media.addEventListener('loadedmetadata', resolve, { once: true }); setTimeout(resolve, 8000) })
    out.readyState = media.readyState
    out.duration = Number.isFinite(media.duration) ? Math.round(media.duration * 10) / 10 : String(media.duration)
    if (media.readyState >= 1 && Number.isFinite(media.duration)) {
      const target = media.duration / 2
      out.seek = await new Promise(resolve => {
        media.addEventListener('seeked', () => resolve(`seeked ${Math.round(media.currentTime * 10) / 10}`), { once: true })
        media.addEventListener('error', () => resolve(`error ${media.error?.code}`), { once: true })
        setTimeout(() => resolve('pending 8 s'), 8000)
        media.currentTime = target
      })
      out.readyAfterSeek = media.readyState
    }
    // playback from the stream (also for MediaRecorder webm with duration Infinity): play muted until 0.5 s past the start point
    if (media.readyState >= 1) {
      media.muted = true
      const from = media.currentTime
      out.play = await new Promise(resolve => {
        const check = () => { if (media.currentTime - from > 0.5) { media.removeEventListener('timeupdate', check); media.pause(); resolve(`played ${Math.round((media.currentTime - from) * 10) / 10} s`) } }
        media.addEventListener('timeupdate', check)
        media.addEventListener('error', () => resolve(`error ${media.error?.code}`), { once: true })
        setTimeout(() => resolve(`stuck at ${Math.round(media.currentTime * 10) / 10}`), 8000)
        media.play().catch(error => resolve(`play() ${error.name}`))
      })
    }
    out.error = media.error ? media.error.code : null
    return out
  }, infoHash.toLowerCase())
}

async function waitMedia (page, infoHash, timeout = 60000) {
  const end = Date.now() + timeout
  let state = null
  while (Date.now() < end) {
    state = await mediaState(page, infoHash)
    // settle: done means loaded img or media with metadata (or a final error)
    if (state?.tag === 'img' ? state.loaded : state?.readyState >= 1 || state?.error) return state
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  return state
}

test('encrypted video, audio, image + unencrypted video: iterator, metadata, seek', { timeout: 400000 }, async () => {
  const room = randomRoom('stream-iterator')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const key = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const { files } = await downloadKey(alice.page, key.epoch, { dir })
  await uploadKey(bob.page, files[0].path)

  const video = await webm(alice.page)
  const cases = [
    { name: 'clip.webm', type: 'video/webm', content: video, encrypt: true },
    { name: 'tone.wav', type: 'audio/wav', content: wav(), encrypt: true },
    { name: 'blue.png', type: 'image/png', content: png(), encrypt: true },
    { name: 'clip-plain.webm', type: 'video/webm', content: video, encrypt: false }
  ]
  const results = {}
  for (const c of cases) {
    const upload = await uploadFiles(alice.page, [{ name: c.name, type: c.type, content: c.content }], { encrypt: c.encrypt, webtorrentTrackers: [dcn.trackerUrl] })
    results[`${c.name}${c.encrypt ? ' (enc)' : ''}`] = { bytes: c.content.length, ...(await waitMedia(bob.page, upload.infoHash)) }
  }
  console.log(JSON.stringify({ results, errors: { alice: alice.errors, bob: bob.errors } }))
  for (const [name, r] of Object.entries(results)) {
    assert.equal(r.kind, 'stream?render', `${name}: streamed with its own ?render url, not blob`)
    // wasStreaming = the decrypt iterator ran: only for encrypted files
    assert.equal(r.wasStreaming, r.keyed, `${name}: decrypt iterator ran only for the encrypted file`)
    if (r.tag === 'img') assert.ok(r.loaded, `${name}: image loaded`)
    else {
      assert.ok(r.readyState >= 1, `${name}: metadata loaded`)
      // MediaRecorder webm has no duration (Infinity): no seek target, playback proves the stream instead
      if (r.duration !== 'Infinity') assert.match(String(r.seek), /^seeked/, `${name}: seek to the middle works`)
      assert.match(String(r.play), /^played/, `${name}: plays from the stream`)
    }
  }
  assert.deepEqual([...alice.errors, ...bob.errors], [], 'no page errors')
})
