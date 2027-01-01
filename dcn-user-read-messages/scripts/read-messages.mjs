// User skill: read the room's messages, decrypted where the user holds the key. Asks c-chat for the last chat event detail
// (`yjs-get-chat-event-detail`, controllers/Chat.js:292) and calls its getAll(); encrypted messages are decrypted the way chat-m-message
// does it (`yjs-get-key`, then `yjs-decrypt`, molecules/message/Message.js:818, :487).

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-chat and c-keys (m-chat)
 * @param {{ since?: number, decrypt?: boolean, timeout?: number }} [options] since: only messages with a newer timestamp; decrypt (default true)
 * @return {Promise<{ timestamp: number, uid: string, nickname: string, isSelf: boolean, type: string|null, text: string, encrypted: boolean, decrypted: boolean, copied: boolean, keyEpoch: string|null, replyTo: { timestamp: number, uid: string }|null }[]>}
 */
export function readMessagesInDcn (node, { since = 0, decrypt = true, timeout = 30000 } = {}) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`read-messages: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  return ask('yjs-get-chat-event-detail').then(detail => detail.getAll()).then(textObjs => Promise.all(textObjs
    .filter(textObj => textObj.timestamp > since)
    .sort((a, b) => a.timestamp - b.timestamp)
    .map(async textObj => {
      const message = {
        timestamp: textObj.timestamp,
        uid: textObj.uid,
        nickname: textObj.updatedNickname || textObj.nickname, // what the UI shows: the sender's current nickname (Chat.js:442)
        isSelf: !!textObj.isSelf,
        type: textObj.type || null,
        text: textObj.text,
        encrypted: !!textObj.encrypted,
        decrypted: false,
        copied: false,
        keyEpoch: textObj.encrypted?.key?.epoch || null,
        replyTo: textObj.replyTo ? { timestamp: textObj.replyTo.timestamp, uid: textObj.replyTo.uid } : null
      }
      if (!decrypt || !message.keyEpoch) return message
      const keyContainer = await ask('yjs-get-key', { epoch: message.keyEpoch })
      if (!keyContainer) return message // no key: request it (dcn-user-request-key)
      const { decrypted } = await ask('yjs-decrypt', { encrypted: textObj.encrypted, key: keyContainer, uid: textObj.uid })
      if (decrypted?.error) return message
      message.decrypted = true
      try {
        // c-chat encrypts { text, id, src, uid, timestamp } as JSON (Chat.js:187); older messages carry no uid / timestamp inside
        const inner = JSON.parse(decrypted.text)
        message.text = inner.text
        // copied: same ciphertext under another uid / timestamp, as chat-m-message's [copied] (Message.isCopied, Message.js:479)
        message.copied = inner.uid !== undefined && (inner.uid !== textObj.uid || inner.timestamp !== textObj.timestamp)
      } catch (error) {
        message.text = decrypted.text
      }
      return message
    })))
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {{ since?: number, decrypt?: boolean, timeout?: number }} [options]
 */
export function readMessages (page, options = {}) {
  return page.locator('m-chat').evaluate(readMessagesInDcn, options)
}

/**
 * Runs inside DCN (page context): waits until a message matching `match` is in the room. No polling: listeners first, then one check of
 * the current state, then a check on each event that can change the answer: `yjs-chat-update` (messages added / changed, Chat.js:284),
 * `yjs-new-key` / `yjs-received-key` (a message becomes decryptable), `yjs-nickname` (updatedNickname).
 * @param {HTMLElement} node a view below c-chat and c-keys (m-chat)
 * @param {{ match: object, timeout?: number }} options
 * @param {typeof readMessagesInDcn} read readMessagesInDcn, handed in by the runtime (the page has no imports)
 */
export function waitForMessageInDcn (node, { match, timeout = 60000 }, read) {
  const globalEventTarget = self.Environment?.activeRoute || document.body
  const events = ['yjs-chat-update', 'yjs-new-key', 'yjs-received-key', 'yjs-nickname']
  // text: substring; an object (e.g. replyTo): its given fields equal; anything else: equal
  const matches = message => Object.entries(match).every(([key, value]) => key === 'text'
    ? message.text?.includes(value)
    : value && typeof value === 'object'
      ? Object.entries(value).every(([field, fieldValue]) => message[key]?.[field] === fieldValue)
      : message[key] === value)
  return new Promise((resolve, reject) => {
    let done = false
    let running = false
    let again = false
    const finish = (error, message) => {
      if (done) return
      done = true
      clearTimeout(timer)
      events.forEach(name => globalEventTarget.removeEventListener(name, check))
      error ? reject(error) : resolve(message)
    }
    // one check at a time; an event during a check runs one more check after it
    const check = async () => {
      if (done) return
      if (running) return (again = true)
      running = true
      try {
        const found = (await read(node)).find(matches)
        if (found) finish(null, found)
      } catch (error) {} // a failed read (e.g. no answer yet) waits for the next event
      running = false
      if (again && !done) { again = false; check() }
    }
    const timer = setTimeout(() => finish(new Error(`read-messages: no message ${JSON.stringify(match)} within ${timeout} ms`)), timeout)
    events.forEach(name => globalEventTarget.addEventListener(name, check))
    check()
  })
}

/**
 * Playwright runtime: waits until a message matching `match` (all given fields equal, `text` may be a substring, an object such as
 * `replyTo` matches when its given fields are equal) is in the room.
 * @param {import('playwright').Page} page
 * @param {{ timestamp?: number, uid?: string, text?: string, decrypted?: boolean, encrypted?: boolean, nickname?: string, type?: string|null, replyTo?: { timestamp?: number, uid?: string } }} match
 * @param {{ timeout?: number }} [options]
 */
export function waitForMessage (page, match, { timeout = 60000 } = {}) {
  return page.locator('m-chat').evaluate(waitForMessageWithRead, { match, timeout })
}

// one page function made of our own two (Playwright sends a function as its source): hands readMessagesInDcn into waitForMessageInDcn
const waitForMessageWithRead = new Function('node', 'options', `return (${waitForMessageInDcn})(node, options, ${readMessagesInDcn})`) // eslint-disable-line no-new-func
