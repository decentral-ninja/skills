// User skill: set or clear a room's aka name (a local alias shown instead of the room name). Dispatches what chat-m-room-name-aka-dialog
// does on submit (molecules/dialogs/RoomNameAkaDialog.js:19): `yjs-merge-room` { key, value: { aka } } (stored by c-rooms) and
// `room-name-aka` { key, aka } (the room title and room names update from it, RoomTitle.js:52, RoomName.js:46).

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-rooms (chat-m-rooms)
 * @param {{ roomName?: string, aka: string, timeout?: number }} options roomName: default the active room; aka: '' clears it
 * @return {Promise<{ roomName: string, aka: string }>}
 */
export function setRoomAkaInDcn (node, { roomName, aka, timeout = 30000 }) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`set-room-aka: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  if (typeof aka !== 'string') return Promise.reject(new Error('set-room-aka: aka must be a string (\'\' clears it)'))
  return (roomName ? Promise.resolve(roomName) : ask('yjs-get-room').then(result => result.room)).then(async key => {
    const before = await ask('yjs-get-specific-room', { roomName: key })
    if (!before?.room) throw new Error(`set-room-aka: unknown room ${key}`)
    await ask('yjs-merge-room', { key, value: { aka } })
    node.dispatchEvent(new CustomEvent('room-name-aka', {
      detail: { key, aka },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    const after = await ask('yjs-get-specific-room', { roomName: key })
    if ((after?.room?.aka || '') !== aka) throw new Error(`set-room-aka: aka is "${after?.room?.aka}", not "${aka}"`)
    return { roomName: key, aka }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {string} aka
 * @param {{ roomName?: string, timeout?: number }} [options]
 */
export function setRoomAka (page, aka, options = {}) {
  return page.locator('chat-m-rooms').evaluate(setRoomAkaInDcn, { aka, ...options })
}
