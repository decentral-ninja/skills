// Multi-file uploads, local tracker, bob downloads and renders every file. One room per case (from about the 5th file message in a
// room, bob's DOM lacks the newer messages: dcn-chat chat-a-input.md, Mismatches).
// Encrypted: bob has alice's key (key file, dcn-user-download-key / dcn-user-upload-key).
// The multi-file encrypted PDF case failed before the chat-a-input fix (seeder destroyed while loading, dcn-chat chat-a-input.md: Mismatches);
// run it against a checkout with the fix, or with DCN_OVERRIDES pointing to the fixed Input.js.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { downloadKey } from '../../dcn-user-download-key/scripts/download-key.mjs'
import { uploadKey } from '../../dcn-user-upload-key/scripts/upload-key.mjs'
import { waitFileDone } from '../../dcn-user-file-actions/scripts/file-actions.mjs'
import { uploadFiles } from '../scripts/upload-files.mjs'
import { pdfFile, pngFile } from './files.mjs'

const MB = 1024 * 1024

let dcn
let dir
before(async () => {
  dcn = await startLocalDcn({ tracker: true })
  dir = await mkdtemp(join(tmpdir(), 'dcn-multi-file-'))
})
after(async () => {
  await dcn?.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})

/**
 * What the file view with this infoHash shows per file: img → naturalWidth; embed → size and head of its blob (decrypted content).
 * A Playwright check helper, not a user action.
 */
function renderedFiles (page, infoHash) {
  return page.locator('m-chat').evaluate(async (node, infoHash) => {
    const find = root => {
      for (const el of root.querySelectorAll('*')) {
        if (el.tagName === 'V-WEBTORRENT' && el.infoHash?.toLowerCase() === infoHash && el.root?.querySelector) return el
        if (el.shadowRoot) { const found = find(el.shadowRoot); if (found) return found }
      }
      return null
    }
    const view = find(document)
    if (!view) return []
    const targets = Array.from(view.querySelectorAll('[is-clone]')).concat(Array.from(view.root.querySelectorAll('summary > figure > *'))).filter(el => ['IMG', 'EMBED'].includes(el.tagName))
    return Promise.all(targets.map(async el => {
      if (el.tagName === 'IMG') return { tag: 'img', width: el.naturalWidth }
      const src = el.getAttribute('src') || ''
      if (!src.startsWith('blob:')) return { tag: 'embed', src: src.slice(0, 10) }
      const buffer = new Uint8Array(await (await fetch(src)).arrayBuffer())
      return { tag: 'embed', size: buffer.length, head: String.fromCharCode(...buffer.slice(0, 5)) }
    }))
  }, infoHash.toLowerCase())
}

/** waits (up to timeout) until bob's view shows every file, then returns what it shows */
async function waitRendered (page, infoHash, count, { timeout = 30000 } = {}) {
  const until = Date.now() + timeout
  let files = []
  while (Date.now() < until) {
    files = await renderedFiles(page, infoHash)
    if (files.length === count && files.every(file => file.width > 0 || file.size > 0)) return files
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  return files
}

/** alice uploads, bob (with alice's key when encrypted) downloads; asserts every file arrives intact */
async function uploadAndCheck (name, items, { encrypt }) {
  const room = randomRoom(name)
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  try {
    if (encrypt) {
      const key = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
      const { files } = await downloadKey(alice.page, key.epoch, { dir })
      await uploadKey(bob.page, files[0].path)
    }
    const upload = await uploadFiles(alice.page, items, { encrypt, webtorrentTrackers: [dcn.trackerUrl] })
    assert.equal(upload.keyEpoch !== null, encrypt, 'keyEpoch set only when encrypted')
    const state = await waitFileDone(bob.page, upload.infoHash, { timeout: 120000 })
    assert.equal(state.done, true, 'bob has all pieces')
    const files = await waitRendered(bob.page, upload.infoHash, items.length)
    assert.equal(files.length, items.length, `bob renders every file: ${JSON.stringify(files)}`)
    const expected = items.filter(item => item.type === 'application/pdf').map(item => item.content.length).sort((a, b) => a - b)
    const pdfs = files.filter(file => file.tag === 'embed')
    assert.deepEqual(pdfs.map(file => file.size).sort((a, b) => a - b), expected, 'pdf sizes after download (and decrypt)')
    assert.equal(pdfs.every(file => file.head === '%PDF-'), true, 'pdf content after download (and decrypt)')
    assert.equal(files.filter(file => file.tag === 'img').every(file => file.width > 0), true, 'images decode')
    // the failed IPFS add (no gateway here) leaves an unhandled 'network error' (dcn-files c-ipfs.md: Mismatches)
    assert.deepEqual(alice.errors.filter(error => error !== 'network error'), [], 'alice page errors')
    assert.deepEqual(bob.errors, [], 'bob page errors')
  } finally {
    await alice.close?.()
    await bob.close?.()
  }
}

test('multiple plain pdfs (3 × 2 MB)', { timeout: 300000 }, async () => {
  await uploadAndCheck('multi-plain', [1, 2, 3].map(i => pdfFile(`plain-${i}.pdf`, 2 * MB)), { encrypt: false })
})

test('single encrypted pdf (2 MB)', { timeout: 300000 }, async () => {
  await uploadAndCheck('single-enc', [pdfFile('secret.pdf', 2 * MB)], { encrypt: true })
})

test('multiple encrypted images (3 × 300 kB)', { timeout: 300000 }, async () => {
  await uploadAndCheck('multi-enc-img', [1, 2, 3].map(i => pngFile(`secret-${i}.png`, 300 * 1024)), { encrypt: true })
})

test('multiple encrypted pdfs (3 × 2 MB)', { timeout: 300000 }, async () => {
  await uploadAndCheck('multi-enc-pdf', [1, 2, 3].map(i => pdfFile(`secret-${i}.pdf`, 2 * MB)), { encrypt: true })
})
