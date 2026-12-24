// User skill: get a room's share link (the link others open to join), optionally post it into the current chat. Same as chat-m-share-dialog
// (molecules/dialogs/ShareDialog.js:243): the active room takes a snapshot first (`yjs-take-snapshot`, then `yjs-merge-active-room`
// { locationHref }), so the link carries the current state; another room's link is its stored locationHref (`yjs-get-rooms`).
// Posting (#share-chat, ShareDialog.js:53) is `chat-add` { input, clear: false }; like the dialog, only for another room's link.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-chat and c-rooms (chat-a-input)
 * @param {{ roomName?: string, takeSnapshot?: boolean, postToChat?: boolean, timeout?: number }} [options] roomName: default the active room
 * @return {Promise<{ roomName: string, link: string, posted: boolean }>}
 */
export function shareRoomInDcn (node, { roomName, takeSnapshot = true, postToChat = false, timeout = 30000 } = {}) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`share-room: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  return ask('yjs-get-room').then(async ({ room }) => {
    const activeRoom = await room
    const key = roomName || activeRoom
    let link
    if (key === activeRoom) {
      if (postToChat) throw new Error('share-room: the active room\'s link is not posted into its own chat (as chat-m-share-dialog)')
      if (takeSnapshot) {
        await ask('yjs-take-snapshot')
        await ask('yjs-merge-active-room', { locationHref: location.href })
      }
      link = location.href
    } else {
      link = (await ask('yjs-get-rooms'))?.value?.[key]?.locationHref
      if (!link) throw new Error(`share-room: unknown room ${key}`)
    }
    if (postToChat) {
      node.dispatchEvent(new CustomEvent('chat-add', {
        detail: { input: { value: link }, clear: false, type: null, id: null },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }
    return { roomName: key, link, posted: postToChat }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {{ roomName?: string, takeSnapshot?: boolean, postToChat?: boolean, timeout?: number }} [options]
 */
export function shareRoom (page, options = {}) {
  return page.locator('chat-a-input').evaluate(shareRoomInDcn, options)
}
