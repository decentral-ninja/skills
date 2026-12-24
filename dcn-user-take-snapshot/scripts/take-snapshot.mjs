// User skill: take a snapshot of the active room, like chat-m-share-dialog before it shows a link (molecules/dialogs/ShareDialog.js:243).
// Dispatches `yjs-take-snapshot` { resolve } (yjs EventDrivenYjs.js:531): c-event-driven-yjs encodes the room's Yjs doc as `<room>.yjs`, seeds
// it over WebTorrent and IPFS (`webtorrent-seed`, `ipfs-seed`) and writes `magnet` and `cid` into the page URL (:1117, :1118).
// It resolves also when IPFS answered with an error (:1112: then the URL keeps the old params or none), so the skill reads `magnet` and
// `cid` from the URL afterwards and fails without them.
// No keys in it: encrypted messages stay encrypted in the snapshot.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-event-driven-yjs (chat-a-input)
 * @param {{ timeout?: number }} [options]
 * @return {Promise<{ magnet: string, cid: string, locationHref: string }>}
 */
export function takeSnapshotInDcn (node, { timeout = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`take-snapshot: no answer to yjs-take-snapshot within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent('yjs-take-snapshot', {
      detail: { resolve: () => { clearTimeout(timer); resolve() } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  }).then(() => {
    const url = new URL(location.href)
    const magnet = url.searchParams.get('magnet')
    const cid = url.searchParams.get('cid')
    if (!magnet || !cid) throw new Error('take-snapshot: no magnet / cid in the URL after the snapshot (IPFS error?)')
    return { magnet: decodeURIComponent(magnet), cid, locationHref: location.href }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {{ timeout?: number }} [options]
 */
export function takeSnapshot (page, options = {}) {
  return page.locator('chat-a-input').evaluate(takeSnapshotInDcn, options)
}
