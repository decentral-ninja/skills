// User skill: pin / unpin, pause / resume, delete or re-add a shared file (torrent) on this device. Dispatches, from the file's v-webtorrent,
// the event its controls dispatch (views/Webtorrent.js): `webtorrent-pin` { pinned, torrent } (pin link :152), `webtorrent-pause` { pause,
// torrent } (pause checkbox :138), `webtorrent-deleted` { infoHash, deleted: true } (trash link :213), `webtorrent-add` { torrentId, force,
// uid, timestamp, room, isSelf, destroyOpts } (click on a deleted file :232 → renderTorrent :787). `torrent` is the view's WebTorrent object
// (`view.torrent`), as the view passes it. Resolves with the stored container: c-webtorrent's answer to `resolve` in the detail once
// saved (pin, pause, delete), restore after the torrent's `ready` and one read. Event driven, no polling.
// Events, no clicks: the view doesn't see them, so its own controls show the new state only on its next render (pin icon, `deleting`,
// the deleted hint); c-webtorrent's state and the pause checkbox (polled, :876) are right at once.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-webtorrent (m-chat); the v-webtorrent with this infoHash is searched below the document
 * @param {{ infoHash: string, action: 'pin'|'unpin'|'pause'|'resume'|'delete'|'restore', timeout?: number }} options
 * @return {Promise<{ infoHash: string, pinned: boolean, paused: boolean, deleted: boolean }>} the stored state afterwards
 */
export function fileActionInDcn (node, { infoHash, action, timeout = 30000 }) {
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
  // the containers are OPFS files behind a lock per file (controllers/Webtorrent.js:885, :970): a read waits for a running save
  const container = () => new Promise(resolve => node.dispatchEvent(new CustomEvent('webtorrent-get-all-torrent-containers', {
    detail: { resolve: all => Promise.resolve(all).then(all => resolve((all || []).find(container => container.infoHash === infoHash.toLowerCase()) || null), () => resolve(undefined)) },
    bubbles: true,
    cancelable: true,
    composed: true
  })))
  const expected = { pin: { pinned: true }, unpin: { pinned: false }, pause: { paused: true }, resume: { paused: false }, delete: { deleted: true }, restore: { deleted: false } }[action]
  if (!expected) return Promise.reject(new Error('file-actions: action is pin, unpin, pause, resume, delete or restore'))
  const view = findView(document)
  if (!view) return Promise.reject(new Error(`file-actions: no file view for ${infoHash} (scroll it into the chat first)`))
  if ((action === 'pin' || action === 'unpin' || action === 'pause' || action === 'resume') && !view.torrent?.infoHash) return Promise.reject(new Error(`file-actions: ${action} needs the file loaded in its view (not deleted, key present)`))
  const matches = current => Object.entries(expected).every(([key, value]) => !!current?.[key] === value)
  const result = current => ({ infoHash: infoHash.toLowerCase(), pinned: !!current?.pinned, paused: !!current?.paused, deleted: !!current?.deleted })
  // dispatch with `resolve`: c-webtorrent answers with the container once it is saved (pin :413/:419, pause :391/:394, deleted :518)
  const ask = (name, detail) => new Promise(resolve => view.dispatchEvent(new CustomEvent(name, { detail: { ...detail, resolve }, bubbles: true, cancelable: true, composed: true })))
  return container().then(before => {
    if (before === undefined) throw new Error('file-actions: could not read the file state')
    if (matches(before)) return result(before)
    let saved
    if (action === 'pin' || action === 'unpin') saved = ask('webtorrent-pin', { pinned: action === 'pin', torrent: view.torrent })
    if (action === 'pause' || action === 'resume') saved = ask('webtorrent-pause', { pause: action === 'pause', torrent: view.torrent })
    if (action === 'delete') saved = ask('webtorrent-deleted', { infoHash: infoHash.toLowerCase(), deleted: true })
    // as renderTorrent(true, false, true): force re-adds a deleted torrent; the answer goes to this skill, not to the view. Its answer
    // comes with the torrent; `deleted: false` is saved on the torrent's `ready` (onReady :784), without an answer: wait for `ready`,
    // then read (the lock queues the read behind a running save)
    if (action === 'restore') {
      saved = ask('webtorrent-add', {
        uid: view.getAttribute('uid'),
        timestamp: view.getAttribute('timestamp'),
        room: view.getAttribute('room'),
        isSelf: view.hasAttribute('self'),
        torrentId: view.getAttribute('torrent-id') || before?.magnetURI,
        destroyOpts: { destroyStore: false },
        force: true
      }).then(added => {
        if (!added?.torrent) throw new Error(`file-actions: restore failed (${added?.error || 'no torrent'})`)
        return added.torrent.ready ? null : new Promise(resolve => added.torrent.once('ready', resolve))
      }).then(container)
    }
    let timer
    return Promise.race([
      saved,
      new Promise((resolve, reject) => (timer = setTimeout(() => reject(new Error(`file-actions: ${action} not stored within ${timeout} ms`)), timeout)))
    ]).then(current => {
      clearTimeout(timer)
      if (!matches(current)) throw new Error(`file-actions: ${action} stored as ${JSON.stringify(result(current))}`)
      return result(current)
    })
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {string} infoHash
 * @param {'pin'|'unpin'|'pause'|'resume'|'delete'|'restore'} action
 * @param {{ timeout?: number }} [options]
 */
export function fileAction (page, infoHash, action, options = {}) {
  return page.locator('m-chat').evaluate(fileActionInDcn, { infoHash, action, ...options })
}

/**
 * Waits until the file view with this infoHash is done (all pieces there) and returns what it rendered (e.g. img for an image it could
 * decrypt), or `needsKey: true` if the user lacks the file's key. Polling; a Playwright helper for checks, not a user action.
 * @param {import('playwright').Page} page
 * @param {string} infoHash
 * @param {{ timeout?: number }} [options]
 */
export async function waitFileDone (page, infoHash, { timeout = 90000 } = {}) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const state = await page.locator('m-chat').evaluate((node, infoHash) => {
      const find = root => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT' && el.infoHash?.toLowerCase() === infoHash && el.root?.querySelector) return el; if (el.shadowRoot) { const f = find(el.shadowRoot); if (f) return f } } return null }
      const view = find(document)
      // without the file's key the view shows "request key" and does not load the torrent at all (views/Webtorrent.js:818, :1412)
      if (view?.hasAttribute('request-key')) return { done: false, rendered: [], needsKey: true }
      if (!view?.torrent?.done) return null
      return {
        done: true,
        rendered: Array.from(view.querySelectorAll('[is-clone]')).map(el => el.tagName.toLowerCase()).concat(Array.from(view.root.querySelectorAll('summary > figure > *, summary > a')).map(el => el.tagName.toLowerCase())),
        needsKey: false
      }
    }, infoHash.toLowerCase())
    if (state) return state
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  throw new Error(`file view ${infoHash} not done within ${timeout} ms`)
}
