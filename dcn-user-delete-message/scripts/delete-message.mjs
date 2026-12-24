// User skill: delete an own message. Dispatches `chat-delete` with the message's TextObj on its chat-m-message, as chat-m-message-dialog does
// on close (molecules/dialogs/MessageDialog.js:25), and listens on the globalEventTarget for c-chat's `yjs-chat-update` with the message
// in getDeleted(). Own messages only, never `forceDelete` (c-chat: developer skill).

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement & { textObj: Promise<any> }} messageEl the chat-m-message to delete
 * @param {{ timeout?: number }} [options]
 * @return {Promise<{ timestamp: number, uid: string }>}
 */
export function deleteMessageInDcn (messageEl, { timeout = 30000 } = {}) {
  return messageEl.textObj.then(textObj => new Promise((resolve, reject) => {
    // c-chat would ignore it anyway (own uid or key-request only, controllers/Chat.js chat-delete); reject right away instead of timing out
    if (!textObj?.isSelf) return reject(new Error('delete-message: only own messages can be deleted'))
    const globalEventTarget = self.Environment?.activeRoute || document.body
    const listener = async event => {
      if (!event.detail?.deleted) return
      if (!(await event.detail.getDeleted()).some(deleted => deleted.timestamp === textObj.timestamp && deleted.uid === textObj.uid)) return
      clearTimeout(timer)
      globalEventTarget.removeEventListener('yjs-chat-update', listener)
      resolve({ timestamp: textObj.timestamp, uid: textObj.uid })
    }
    const timer = setTimeout(() => {
      globalEventTarget.removeEventListener('yjs-chat-update', listener)
      reject(new Error(`delete-message: message not in yjs-chat-update getDeleted() within ${timeout} ms`))
    }, timeout)
    globalEventTarget.addEventListener('yjs-chat-update', listener)
    messageEl.dispatchEvent(new CustomEvent('chat-delete', {
      detail: { ...textObj },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  }))
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {number} timestamp the message's timestamp (e.g. from sendMessage)
 * @param {{ timeout?: number }} [options]
 */
export function deleteMessage (page, timestamp, options = {}) {
  return page.locator(`m-chat chat-m-message[timestamp="t_${Number(timestamp)}"]`).first().evaluate(deleteMessageInDcn, options)
}
