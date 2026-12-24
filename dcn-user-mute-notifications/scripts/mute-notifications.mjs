// User skill: mute or unmute push notifications of a room or of a provider (hostname). Dispatches `yjs-mute-notifications` /
// `yjs-unmute-notifications` { roomName } or { hostname } as chat-m-notifications' bell does (molecules/Notifications.js:94, :108), with a
// resolve: c-notifications stores the mutes and answers with its notifications result, incl. `notificationMutes`
// (yjs controllers/Notifications.js:284, :327, :687). Unmuting a hostname also amplifies it (fetches its notifications again).

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-notifications (chat-m-notifications)
 * @param {{ mute?: boolean, roomName?: string, hostname?: string, timeout?: number }} options mute: false = unmute; one of roomName / hostname
 * @return {Promise<{ roomNames: string[], hostnames: string[] }>} all mutes after the change
 */
export function muteNotificationsInDcn (node, { mute = true, roomName, hostname, timeout = 60000 }) {
  if (!roomName === !hostname) return Promise.reject(new Error('mute-notifications: exactly one of roomName, hostname'))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`mute-notifications: no answer within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(mute ? 'yjs-mute-notifications' : 'yjs-unmute-notifications', {
      detail: {
        ...(roomName ? { roomName } : { hostname }),
        resolve: result => {
          clearTimeout(timer)
          const mutes = result?.notificationMutes || {}
          resolve({ roomNames: mutes.roomNames || [], hostnames: mutes.hostnames || [] })
        }
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {{ mute?: boolean, roomName?: string, hostname?: string, timeout?: number }} options
 */
export function muteNotifications (page, options) {
  return page.locator('chat-m-notifications').first().evaluate(muteNotificationsInDcn, options)
}
