// User skill: get the share link of a message (the room's link with an anchor to the message: the link opens the room and scrolls to it).
// Same as chat-m-message-dialog's share icon (molecules/dialogs/MessageDialog.js:176): chat-m-share-dialog with `is-active-room`,
// `take-snapshot-on-show` and `hash="#t_<ms>"` (ShareDialog.js:243): `yjs-take-snapshot`, then `yjs-merge-active-room` { locationHref },
// link = location.href + hash. The message must be in the active room (checked with c-chat's `yjs-get-chat-event-detail`).
// Not posted into the chat: the message dialog's share dialog has `no-share-in-chat`.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-chat and c-rooms (chat-a-input)
 * @param {{ timestamp: number, takeSnapshot?: boolean, timeout?: number }} options timestamp: the message's timestamp
 * @return {Promise<{ roomName: string, timestamp: number, link: string }>}
 */
export function shareMessageInDcn (node, { timestamp, takeSnapshot = true, timeout = 30000 }) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`share-message: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  if (!Number.isFinite(Number(timestamp))) return Promise.reject(new Error('share-message: timestamp required'))
  return ask('yjs-get-chat-event-detail').then(detail => detail.getAll()).then(async textObjs => {
    if (!textObjs.some(textObj => Number(textObj.timestamp) === Number(timestamp))) throw new Error(`share-message: no message ${timestamp} in the active room`)
    const { room } = await ask('yjs-get-room')
    const roomName = await room
    if (takeSnapshot) {
      await ask('yjs-take-snapshot')
      await ask('yjs-merge-active-room', { locationHref: location.href })
    }
    // m-chat removes a `#t_…` anchor from the URL once it scrolled to it (m-chat.md: Scroll position); split anyway, one anchor only
    return { roomName, timestamp: Number(timestamp), link: `${location.href.split('#')[0]}#t_${Number(timestamp)}` }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {number} timestamp the message's timestamp (e.g. from sendMessage / readMessages)
 * @param {{ takeSnapshot?: boolean, timeout?: number }} [options]
 */
export function shareMessage (page, timestamp, options = {}) {
  return page.locator('chat-a-input').evaluate(shareMessageInDcn, { timestamp, ...options })
}
