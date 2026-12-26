// User skill: download (save) the files of a shared file message, decrypted, like the download link in a file's v-webtorrent details.
// There is no CustomEvent for it: the view's download control (`#download-link`, listener views/Webtorrent.js:172, bound :360) builds a
// blob per torrent file with the view's own getBlob (decrypts with the file's key, :1134) and clicks an `<a download>` with the
// (decrypted) file name. So the skill fires that control's own `click` (view interaction, no controller call), and the Playwright
// wrapper catches one browser `download` per file. Event driven: the wrapper waits on Playwright's `download` events, no polling.

/**
 * Runs inside DCN (page context, no imports). Clicks the download control of the v-webtorrent with this infoHash.
 * @param {HTMLElement} node any element of the page
 * @param {{ infoHash: string }} options
 * @return {{ files: number }} how many downloads the click starts (one per torrent file)
 */
export function downloadFilesInDcn (node, { infoHash }) {
  const findView = root => {
    for (const el of root.querySelectorAll('*')) {
      if (el.tagName === 'V-WEBTORRENT' && el.infoHash?.toLowerCase() === infoHash.toLowerCase() && el.root?.querySelector) return el
      if (el.shadowRoot) {
        const found = findView(el.shadowRoot)
        if (found) return found
      }
    }
    return null
  }
  const view = findView(document)
  if (!view) throw new Error(`download-files: no file view for ${infoHash} (scroll it into the chat first)`)
  // without the file's key the view shows "request key" and loads no torrent (views/Webtorrent.js:818)
  if (view.hasAttribute('request-key')) throw new Error('download-files: the file needs a key this user lacks (dcn-user-request-key)')
  if (!view.torrent?.done) throw new Error('download-files: the file is not complete yet (waitFileDone first)')
  const link = view.downloadLink
  if (!link) throw new Error('download-files: the view has no download control')
  link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }))
  return { files: view.torrent.files.length }
}

/**
 * Playwright runtime: saves every file of the message into `dir` and resolves with their paths.
 * @param {import('playwright').Page} page
 * @param {string} infoHash
 * @param {{ dir: string, timeout?: number }} options dir: target folder (must exist)
 * @return {Promise<{ name: string, path: string }[]>}
 */
export async function downloadFiles (page, infoHash, { dir, timeout = 60000 }) {
  if (!dir) throw new Error('download-files: dir is required')
  const { join, basename } = await import('node:path')
  const downloads = []
  // listener first, then the click: every download the click starts is caught
  const onDownload = download => downloads.push(download)
  page.on('download', onDownload)
  try {
    const { files } = await page.locator('m-chat').evaluate(downloadFilesInDcn, { infoHash })
    if (downloads.length < files) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { page.off('download', check); reject(new Error(`download-files: ${downloads.length} of ${files} downloads within ${timeout} ms`)) }, timeout)
        const check = () => {
          if (downloads.length < files) return
          clearTimeout(timer)
          page.off('download', check)
          resolve()
        }
        page.on('download', check)
      })
    }
    const saved = []
    for (const download of downloads) {
      const name = basename(download.suggestedFilename()) // file names come from peers: never a path
      const path = join(dir, name)
      await download.saveAs(path)
      saved.push({ name, path })
    }
    return saved
  } finally {
    page.off('download', onDownload)
  }
}
