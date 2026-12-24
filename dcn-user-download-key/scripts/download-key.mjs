// User skill: download a key as a key file (to give to someone or as a backup), like the download icon on a key card in chat-m-keys-dialog
// (molecules/Key.js:28). DCN has no download event (the icon's listener builds the files itself), so the skill gets the key by event
// (`yjs-get-key`) and builds the same files in the page the same way (Key.js:29-41: text/plain blob, anchor with `download`):
// one file: `decentral-ninja-key_<private name>` (`private: null`, to give to others), or with `privateData` only `…_incl-private-data`
// (the whole container with its history, a backup). No dialog, no click on DCN's UI.
// Both files hold the key itself (`key.jsonWebKey`): whoever has either one reads everything encrypted with it.
// The key goes from the browser to disk only: the Playwright runtime saves the browser's downloads and returns file paths, never their content
// (dcn-core: Core rule). Playwright only; never in the iframe runtime (a foreign page must not get keys out).

/**
 * Runs inside DCN (page context, no imports): triggers the download(s).
 * @param {HTMLElement} node a view below c-keys
 * @param {{ epoch: string, privateData?: boolean, timeout?: number }} options
 * @return {Promise<{ epoch: string, privateName: string, count: number }>}
 */
export function downloadKeyInDcn (node, { epoch, privateData = false, timeout = 30000 }) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`download-key: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  if (!epoch) return Promise.reject(new Error('download-key: epoch required'))
  return ask('yjs-get-key', { epoch }).then(keyContainer => {
    if (!keyContainer) throw new Error(`download-key: no key with epoch ${epoch}`)
    const privateName = keyContainer.private?.name || ''
    // same as Key.js:29-38; the anchor is the skill's own, not part of DCN's UI
    const save = (suffix, container) => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(container)], { type: 'text/plain' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `decentral-ninja-key_${privateName}${suffix ? `_${suffix}` : ''}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    // one file: the backup with private data, or the one to give away
    if (privateData) save('incl-private-data', keyContainer)
    else save('', { ...keyContainer, private: null })
    return { epoch, privateName, count: 1 }
  })
}

/**
 * Playwright runtime: saves the key file(s) into `dir` and returns the paths.
 * @param {import('playwright').Page} page
 * @param {string} epoch
 * @param {{ dir: string, privateData?: boolean, timeout?: number }} options privateData: write the `_incl-private-data` backup instead (default false)
 * @return {Promise<{ epoch: string, files: { path: string, privateData: boolean }[] }>}
 */
export async function downloadKey (page, epoch, { dir, privateData = false, timeout = 30000 } = {}) {
  if (!dir) throw new Error('download-key: dir required')
  const { join, basename } = await import('node:path')
  const downloads = []
  const listener = download => downloads.push(download)
  page.on('download', listener)
  try {
    const { count } = await page.locator('chat-m-keys-dialog').evaluate(downloadKeyInDcn, { epoch, privateData, timeout })
    const end = Date.now() + timeout
    while (downloads.length < count && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 100))
    if (downloads.length < count) throw new Error(`download-key: ${downloads.length} of ${count} key files within ${timeout} ms`)
  } finally {
    page.off('download', listener)
  }
  const files = []
  for (const download of downloads) {
    // the browser may add an extension (text/plain blob: `.txt`)
    const isPrivate = /_incl-private-data(\.\w+)?$/.test(download.suggestedFilename())
    const path = join(dir, basename(download.suggestedFilename()))
    await download.saveAs(path)
    await download.delete() // the browser's temp copy
    files.push({ path, privateData: isPrivate })
  }
  return { epoch, files }
}
