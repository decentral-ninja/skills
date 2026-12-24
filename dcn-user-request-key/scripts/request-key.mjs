// User skill: request the key of an encrypted message from its sender. Does what chat-a-key-request-button's click does
// (atoms/keyRequestButton/KeyRequestButton.js:27): `chat-add` { type: 'key-request', noDefaultEncryption: true, key, replyToTextObj } and
// `yjs-accept-key-from` { command: 'set', keyEpochs: [[epoch, sample]] }, so c-keys accepts this key when the answer comes (whitelist).
// Resolves once c-chat's `yjs-chat-update` holds the own key-request message. m-chat digests the answer by itself (the key arrives).

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement & { textObj: Promise<any> }} messageEl the chat-m-message of the encrypted message
 * @param {{ timeout?: number }} [options]
 * @return {Promise<{ timestamp: number, uid: string, keyEpoch: string }>} the key-request message
 */
export function requestKeyInDcn (messageEl, { timeout = 30000 } = {}) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`request-key: no answer to ${name} within ${timeout} ms`)), timeout)
    messageEl.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  return messageEl.textObj.then(async textObj => {
    const encrypted = textObj?.encrypted
    if (!encrypted?.key?.epoch) throw new Error('request-key: the message is not encrypted')
    if (textObj.isSelf) throw new Error('request-key: own message, the key is the user\'s own')
    if (await ask('yjs-get-key', { epoch: encrypted.key.epoch })) throw new Error('request-key: the user holds this key already')
    const globalEventTarget = self.Environment?.activeRoute || document.body
    const sentAt = Date.now()
    const sent = new Promise((resolve, reject) => {
      const listener = async event => {
        if (!event.detail?.added) return
        const request = (await event.detail.getAdded()).find(added => added.isSelf && added.type === 'key-request' && added.timestamp >= sentAt && added.key?.epoch === encrypted.key.epoch)
        if (!request) return
        clearTimeout(timer)
        globalEventTarget.removeEventListener('yjs-chat-update', listener)
        resolve({ timestamp: request.timestamp, uid: request.uid, keyEpoch: encrypted.key.epoch })
      }
      const timer = setTimeout(() => {
        globalEventTarget.removeEventListener('yjs-chat-update', listener)
        reject(new Error(`request-key: own key-request not in yjs-chat-update within ${timeout} ms`))
      }, timeout)
      globalEventTarget.addEventListener('yjs-chat-update', listener)
    })
    // whitelist first, so an answer that comes fast is accepted
    await ask('yjs-accept-key-from', { command: 'set', keyEpochs: [[encrypted.key.epoch, JSON.stringify(encrypted)]] })
    messageEl.dispatchEvent(new CustomEvent('chat-add', {
      detail: {
        type: 'key-request',
        noDefaultEncryption: true,
        key: { public: encrypted.public, ...encrypted.key },
        replyToTextObj: textObj
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    return sent
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {number} timestamp the encrypted message's timestamp
 * @param {{ timeout?: number }} [options]
 */
export function requestKey (page, timestamp, options = {}) {
  return page.locator(`m-chat chat-m-message[timestamp="t_${Number(timestamp)}"]`).first().evaluate(requestKeyInDcn, options)
}
