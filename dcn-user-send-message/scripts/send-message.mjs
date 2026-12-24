// User skill: send a chat message (also a reply). Dispatches `chat-add` on chat-a-input (the view that sends, Input.js:19) and listens on the
// globalEventTarget for c-chat's answer `yjs-chat-update` (controllers/Chat.js:284) until the own new message is in it.

/**
 * Runs inside DCN (page context, no imports: Playwright serializes it; later also the iframe runtime).
 * @param {HTMLElement} input the chat-a-input element
 * @param {{ text: string, replyTo?: { timestamp: number, uid: string }, encrypt?: string, key?: { epoch: string }, noDefaultEncryption?: boolean, noDeleteAnimation?: boolean, sendNotifications?: false, timeout?: number }} options
 *   replyTo: the message to reply to (c-chat only reads its timestamp and uid, Chat.js:141)
 *   key choice as in c-chat (chat-add): nothing = the room's default key, `encrypt` / `key` = that key epoch, `noDefaultEncryption` = unencrypted
 *   noDeleteAnimation: removed at once when deleted, no 3 s animation (controllers/Chat.js:148, molecules/Chat.js:135), e.g. a progress
 *   message that gets replaced
 *   sendNotifications: false = no push notification for this message (server utils.js:217, NotificationServiceWorker.js:116 skip it),
 *   e.g. a progress message (controllers/Chat.js:149; default true at :83)
 * @return {Promise<{ timestamp: number, uid: string, encrypted: boolean, keyEpoch: string|null }>}
 */
export function sendMessageInDcn (input, { text, replyTo, encrypt, key, noDefaultEncryption, noDeleteAnimation, sendNotifications, timeout = 30000 }) {
  return new Promise((resolve, reject) => {
    if (!text) return reject(new Error('send-message: empty text is not sent (c-chat ignores it)'))
    // same target the DCN views listen on (molecules/Chat.js:665)
    const globalEventTarget = self.Environment?.activeRoute || document.body
    const sentAt = Date.now()
    const listener = async event => {
      if (!event.detail?.added) return // the first dispatch (array arrived) has no `added`
      const textObj = (await event.detail.getAdded()).find(textObj => textObj.isSelf && textObj.timestamp >= sentAt && (textObj.encrypted || textObj.text === text))
      if (!textObj) return
      clearTimeout(timer)
      globalEventTarget.removeEventListener('yjs-chat-update', listener)
      resolve({ timestamp: textObj.timestamp, uid: textObj.uid, encrypted: !!textObj.encrypted, keyEpoch: textObj.encrypted?.key?.epoch || null })
    }
    const timer = setTimeout(() => {
      globalEventTarget.removeEventListener('yjs-chat-update', listener)
      reject(new Error(`send-message: own message not in yjs-chat-update within ${timeout} ms`))
    }, timeout)
    globalEventTarget.addEventListener('yjs-chat-update', listener)
    input.dispatchEvent(new CustomEvent('chat-add', {
      detail: {
        input: { value: text }, // c-chat reads and empties `value`, like the textarea
        replyToTextObj: replyTo ? { timestamp: replyTo.timestamp, uid: replyTo.uid } : null,
        ...(encrypt ? { encrypt } : {}),
        ...(key ? { key } : {}),
        ...(noDefaultEncryption ? { noDefaultEncryption } : {}),
        ...(noDeleteAnimation ? { noDeleteAnimation } : {}),
        ...(sendNotifications === false ? { sendNotifications } : {})
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page a DCN chat page (see dcn-playwright: openRoom)
 * @param {string} text
 * @param {{ replyTo?: { timestamp: number, uid: string }, encrypt?: string, key?: { epoch: string }, noDefaultEncryption?: boolean, noDeleteAnimation?: boolean, sendNotifications?: false, timeout?: number }} [options]
 */
export function sendMessage (page, text, options = {}) {
  return page.locator('chat-a-input').evaluate(sendMessageInDcn, { text, ...options })
}
