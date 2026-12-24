// User skill: delete visited rooms from this device (room list entry and the room's local data). Does what chat-m-rooms does when its dialog
// closes with rooms marked deleted (molecules/Rooms.js:576): `yjs-unsubscribe-notifications` { room, locationHref } per room, one
// `yjs-delete-room` { names } (c-rooms removes them from `chat-rooms` and deletes their IndexedDB), then `yjs-request-notifications`.
// Not the active room (its list entry is disabled in the dialog). Other users keep their copy of the room.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-rooms and c-notifications (chat-m-rooms)
 * @param {{ names: string[], timeout?: number }} options
 * @return {Promise<{ deleted: string[] }>}
 */
export function deleteRoomInDcn (node, { names, timeout = 30000 }) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`delete-room: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  const dispatch = (name, detail) => node.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, cancelable: true, composed: true }))
  if (!Array.isArray(names) || !names.length) return Promise.reject(new Error('delete-room: names required'))
  return Promise.all([ask('yjs-get-room'), ask('yjs-get-rooms')]).then(async ([{ room }, rooms]) => {
    const activeRoom = await room
    if (names.includes(activeRoom)) throw new Error('delete-room: not the active room, enter another room first')
    const unknown = names.filter(name => !rooms?.value?.[name])
    if (unknown.length) throw new Error(`delete-room: unknown rooms ${unknown.join(', ')}`)
    names.forEach(name => dispatch('yjs-unsubscribe-notifications', { room: name, locationHref: rooms.value[name].locationHref }))
    await ask('yjs-delete-room', { names })
    dispatch('yjs-request-notifications', { force: true })
    const after = await ask('yjs-get-rooms')
    const left = names.filter(name => after?.value?.[name])
    if (left.length) throw new Error(`delete-room: still listed ${left.join(', ')}`)
    return { deleted: names }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {string[]} names
 * @param {{ timeout?: number }} [options]
 */
export function deleteRoom (page, names, options = {}) {
  return page.locator('chat-m-rooms').evaluate(deleteRoomInDcn, { names, ...options })
}
