// User skill: share files in the room (WebTorrent + IPFS), unencrypted or encrypted with a key. Dispatches `chat-input-upload` on
// chat-a-input as chat-m-upload-dialog does (molecules/dialogs/UploadDialog.js:142; atoms/Input.js:70 → uploadFiles :567), with a resolve
// (gets the result string: magnet link + text) and a callback (upload states). With `send` (default) the link goes out as a message
// (room's default key for the message text) and the skill resolves once c-chat's `yjs-chat-update` holds it.
// The uploading page must stay open: it seeds the files until others have them.

/**
 * Runs inside DCN (page context, no imports). Files come in as JSON ({ name, type, base64 }) and are turned into File objects here.
 * @param {HTMLElement} input the chat-a-input element
 * @param {{ files: { name: string, type?: string, base64: string }[], encrypt?: boolean|string, text?: string, send?: boolean, pause?: boolean, webtorrentTrackers?: string[], ipfsTrackers?: string[], timeout?: number }} options
 *   encrypt: true = the room's default key (none set = unencrypted), a key epoch = that key, false = unencrypted (DCN's default is true)
 * @return {Promise<{ magnet: string, infoHash: string, cid: string|null, keyEpoch: string|null, timestamp: number|null, states: string[] }>}
 */
export function uploadFilesInDcn (input, { files, encrypt = true, text = '', send = true, pause = false, webtorrentTrackers = [], ipfsTrackers = [], timeout = 120000 }) {
  if (!Array.isArray(files) || !files.length) return Promise.reject(new Error('upload-files: files required'))
  const fileObjects = files.map(({ name, type, base64 }) => new File([Uint8Array.from(atob(base64), char => char.charCodeAt(0))], name, { type: type || 'application/octet-stream' }))
  const states = []
  const globalEventTarget = self.Environment?.activeRoute || document.body
  const startedAt = Date.now()
  let listener = null
  const message = send
    ? new Promise(resolve => {
      listener = async event => {
        if (!event.detail?.added) return
        const added = (await event.detail.getAdded()).find(added => added.isSelf && added.includesMagnet && added.timestamp >= startedAt)
        if (added) resolve(added.timestamp)
      }
      globalEventTarget.addEventListener('yjs-chat-update', listener)
    })
    : Promise.resolve(null)
  const result = new Promise((resolve, reject) => {
    input.dispatchEvent(new CustomEvent('chat-input-upload', {
      detail: {
        files: fileObjects,
        encrypt,
        pause,
        text,
        send,
        webtorrentTrackers,
        ipfsTrackers,
        callback: (state, detail) => states.push(state + (detail?.cid ? ` ${detail.cid}` : '') + (detail?.error ? ` ${detail.error}` : '')),
        resolve: promise => Promise.resolve(promise).then(resolve, reject)
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  let timer
  return Promise.race([
    // no result (e.g. error-encryption, atoms/Input.js:670-671) = no message will come: don't wait for it
    Promise.all([result, result.then(resultString => resultString ? message : null)]),
    new Promise((resolve, reject) => (timer = setTimeout(() => reject(new Error(`upload-files: not done within ${timeout} ms (states: ${states.join(', ')})`)), timeout)))
  ]).then(([resultString, timestamp]) => {
    clearTimeout(timer)
    if (listener) globalEventTarget.removeEventListener('yjs-chat-update', listener)
    if (!resultString) throw new Error(`upload-files: no result (states: ${states.join(', ')})`)
    const magnet = String(resultString).trim().split(' ')[0]
    const url = new URL(magnet)
    return {
      magnet,
      infoHash: url.searchParams.get('xt').replace('urn:btih:', '').toLowerCase(),
      cid: url.searchParams.get('cid'),
      keyEpoch: url.searchParams.get('key-epoch'),
      timestamp,
      states
    }
  }, error => {
    if (listener) globalEventTarget.removeEventListener('yjs-chat-update', listener)
    throw error
  })
}

/**
 * Playwright runtime. Files from Node: { name, type, content: Buffer|Uint8Array|string }.
 * @param {import('playwright').Page} page
 * @param {{ name: string, type?: string, content: Buffer|Uint8Array|string }[]} files
 * @param {{ encrypt?: boolean|string, text?: string, send?: boolean, pause?: boolean, webtorrentTrackers?: string[], ipfsTrackers?: string[], timeout?: number }} [options]
 */
export function uploadFiles (page, files, options = {}) {
  const jsonFiles = files.map(({ name, type, content }) => ({ name, type, base64: Buffer.from(content).toString('base64') }))
  return page.locator('chat-a-input').evaluate(uploadFilesInDcn, { files: jsonFiles, ...options })
}
