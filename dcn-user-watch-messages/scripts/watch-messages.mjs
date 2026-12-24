// User skill: watch a room for new messages and get each one once, decrypted where the user holds the key. The in-DCN part waits for
// c-chat's `yjs-chat-update` (controllers/Chat.js:284, dispatched on every change of the room's messages, also for other users' messages)
// until the chat holds a message the watcher hasn't handed over yet, and returns only its key (`<timestamp>_<uid>`, as c-chat's
// allTextObjsInSync). Node then reads those messages with dcn-user-read-messages (one place that decrypts).
// No function is exposed to the page, nothing stays in it between waits: each wait is one evaluate with its own listener.
import { readMessages } from '../../dcn-user-read-messages/scripts/read-messages.mjs'

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-chat (m-chat)
 * @param {{ since: number, known?: string[], timeout?: number }} options since: only messages with a newer timestamp; known: keys already
 *   handed over; timeout: resolve with no keys after this long (the runtime simply waits again)
 * @return {Promise<{ keys: string[] }>} keys of new messages, oldest first
 */
export function watchMessagesInDcn (node, { since, known = [], timeout = 60000 }) {
  const globalEventTarget = self.Environment?.activeRoute || document.body
  const knownSet = new Set(known)
  const fresh = textObjs => textObjs
    .filter(textObj => textObj.timestamp > since && !knownSet.has(`${textObj.timestamp}_${textObj.uid}`))
    .sort((a, b) => a.timestamp - b.timestamp)
    .map(textObj => `${textObj.timestamp}_${textObj.uid}`)
  return new Promise(resolve => {
    let done = false
    const finish = keys => {
      if (done) return
      done = true
      clearTimeout(timer)
      globalEventTarget.removeEventListener('yjs-chat-update', listener)
      resolve({ keys })
    }
    const listener = async event => {
      if (!event.detail?.added) return
      const keys = fresh(await event.detail.getAll())
      if (keys.length) finish(keys)
    }
    const timer = setTimeout(() => finish([]), timeout)
    // listener first, then the current state: nothing that arrives in between is lost
    globalEventTarget.addEventListener('yjs-chat-update', listener)
    node.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', {
      detail: {
        resolve: async detail => {
          const keys = fresh(await (await detail).getAll())
          if (keys.length) finish(keys)
        }
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
}

/**
 * Playwright runtime: an async iterator over new messages (the result objects of dcn-user-read-messages).
 * `for await (const message of watchMessages(page)) { … }`; `break` stops it (the page's pending wait ends at its timeout).
 * @param {import('playwright').Page} page
 * @param {{ since?: number, lateWindow?: number, wait?: number, decrypt?: boolean, signal?: AbortSignal }} [options]
 *   since: start point (default now: only messages from now on); lateWindow: how far back a late message (sender's clock behind, peer was
 *   offline) is still handed over (default 10 min); wait: one wait in the page (default 60 s)
 */
export async function * watchMessages (page, { since = Date.now(), lateWindow = 600000, wait = 60000, decrypt = true, signal } = {}) {
  /** @type {Map<string, number>} key → timestamp of every message handed over within the late window */
  const seen = new Map()
  let latest = since
  while (!signal?.aborted) {
    const floor = Math.max(since, latest - lateWindow)
    for (const [key, timestamp] of seen) if (timestamp <= floor) seen.delete(key)
    const { keys } = await page.locator('m-chat').evaluate(watchMessagesInDcn, { since: floor, known: [...seen.keys()], timeout: wait })
    if (!keys.length || signal?.aborted) continue
    const wanted = new Set(keys)
    const messages = (await readMessages(page, { since: floor, decrypt })).filter(message => wanted.has(`${message.timestamp}_${message.uid}`))
    for (const message of messages) {
      seen.set(`${message.timestamp}_${message.uid}`, message.timestamp)
      if (message.timestamp > latest) latest = message.timestamp
      yield message
    }
  }
}
