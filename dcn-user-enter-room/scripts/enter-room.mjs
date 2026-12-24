// User skill: go to another room (new or visited) by name or share link. Same as chat-m-rooms' "enter" (molecules/Rooms.js:153).
// The room of a page session is set once, then read only (c-event-driven-yjs, EventDrivenYjs.js:288): usually from the URL `room` param
// at start (:293). So the skill first asks `yjs-get-room`:
// - same room already set: nothing to do (`how: 'already'`)
// - no room set yet (`room.done` false, page opened without `room`): a name sets it once with `yjs-set-room` { room } like Rooms.js:181
//   (`how: 'set-room'`)
// - else (room set, or a share link): through the URL like Rooms.js:167 / :178: a share link is pushed as is (origin replaced), a name gets
//   DCN's room prefix and replaces the `room` param (dropping `magnet` / `cid`); history.pushState, which the router picks up
//   (event-driven-web-components-router Router.js:167) (`how: 'url'`)
// Resolves on the event that the room is loaded: `yjs-load` with this room (url), or the room Promise resolving (set-room). No polling.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node any DCN node below c-event-driven-yjs (the chat views may be re-created on the room change)
 * @param {{ room: string, timeout?: number }} options room: a room name (with or without the `chat-` prefix) or a share link
 * @return {Promise<{ room: string, locationHref: string, how: 'already' | 'set-room' | 'url' }>}
 */
export async function enterRoomInDcn (node, { room, timeout = 60000 }) {
  if (!room) throw new Error('enter-room: room required')
  const prefix = self.Environment?.roomNamePrefix || 'chat-'
  let url
  let isLink = true
  try {
    const link = new URL(room.replace(/"/g, ''))
    if (!link.searchParams.get('room')) throw new Error('no room param')
    url = new URL(link.href.replace(link.origin, location.origin))
  } catch (error) {
    isLink = false
    url = new URL(location.href)
    url.searchParams.delete('magnet')
    url.searchParams.delete('cid')
    url.searchParams.set('room', `${prefix}${room.replace(/"/g, '').replace(prefix, '')}`)
  }
  const roomName = url.searchParams.get('room')
  const getRoom = from => Promise.race([
    new Promise(resolve => from.dispatchEvent(new CustomEvent('yjs-get-room', { detail: { resolve }, bubbles: true, cancelable: true, composed: true }))),
    new Promise(resolve => setTimeout(() => resolve(null), 1000))
  ])
  // the room is set once per page session, then read only
  const current = await getRoom(node)
  if (current?.room?.done && await current.room === roomName) return { room: roomName, locationHref: location.href, how: 'already' }
  const how = current?.room && !current.room.done && !isLink ? 'set-room' : 'url'
  return new Promise((resolve, reject) => {
    let finished = false
    const finish = (error, result) => {
      if (finished) return
      finished = true
      document.removeEventListener('yjs-load', listener)
      clearTimeout(timer)
      error ? reject(error) : resolve(result)
    }
    const loaded = () => finish(null, { room: roomName, locationHref: location.href, how })
    // url: the router renders the page again, its new c-event-driven-yjs dispatches `yjs-load` { room } (a Promise) when connected
    // (EventDrivenYjs.js:1015; bubbles + composed, :1149, so document hears it). Listener first, then the change.
    const listener = async event => { if (await event.detail?.room === roomName) loaded() }
    const timer = setTimeout(() => finish(new Error(`enter-room: room ${roomName} not loaded within ${timeout} ms`)), timeout)
    document.addEventListener('yjs-load', listener)
    if (how === 'set-room') {
      // the same c-event-driven-yjs: no new `yjs-load`; its room Promise resolves with the name (roomResolve, :513)
      node.dispatchEvent(new CustomEvent('yjs-set-room', { detail: { room: roomName }, bubbles: true, cancelable: true, composed: true }))
      Promise.resolve(current.room).then(room => room === roomName ? loaded() : finish(new Error(`enter-room: room set to ${room}`)))
    } else {
      history.pushState({ ...history.state, pageTitle: roomName }, roomName, url.href)
    }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {string} room a room name or a share link
 * @param {{ timeout?: number }} [options]
 */
export function enterRoom (page, room, options = {}) {
  return page.locator('chat-a-input').evaluate(enterRoomInDcn, { room, ...options })
}
