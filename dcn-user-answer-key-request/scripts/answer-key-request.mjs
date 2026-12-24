// User skill: answer a key request, i.e. send the requested key to the requester, encrypted for them only. Does the three steps of
// chat-a-key-request-message's click (atoms/keyRequestMessage/KeyRequestMessage.js:24): `yjs-get-user` { uid } (the requester's public key),
// `yjs-share-key` { key, publicKey }, `chat-add` { type: 'key-answer', … }. Resolves once c-chat's `yjs-chat-update` holds the own key-answer.
// Check who asks before answering: whoever gets the key reads everything encrypted with it (dcn-core: Scripts and AIs in the chat).

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement & { textObj: Promise<any> }} messageEl the chat-m-message of the key-request
 * @param {{ timeout?: number }} [options]
 * @return {Promise<{ timestamp: number, keyEpoch: string, receiverUid: string }>} the key-answer message
 */
export function answerKeyRequestInDcn (messageEl, { timeout = 30000 } = {}) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`answer-key-request: no answer to ${name} within ${timeout} ms`)), timeout)
    messageEl.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  return messageEl.textObj.then(async textObj => {
    if (textObj?.type !== 'key-request' || !textObj.key?.epoch) throw new Error('answer-key-request: not a key-request message')
    if (textObj.isSelf) throw new Error('answer-key-request: own request')
    const keyContainer = await ask('yjs-get-key', { epoch: textObj.key.epoch })
    if (!keyContainer) throw new Error('answer-key-request: the user does not hold the requested key')
    const { user } = await ask('yjs-get-user', { uid: textObj.uid })
    let publicKey
    // the newer publicKey384 first, as KeyRequestMessage.js:52 does
    try { publicKey = JSON.parse(user?.publicKey384 || user?.publicKey) } catch (error) {}
    if (!publicKey) throw new Error('answer-key-request: the requester has no public key')
    const shared = await ask('yjs-share-key', { key: keyContainer, publicKey })
    if (shared?.error) throw new Error(`answer-key-request: ${shared.error}`)
    const globalEventTarget = self.Environment?.activeRoute || document.body
    const sentAt = Date.now()
    return new Promise((resolve, reject) => {
      const listener = async event => {
        if (!event.detail?.added) return
        const answer = (await event.detail.getAdded()).find(added => added.isSelf && added.type === 'key-answer' && added.timestamp >= sentAt && added.keyEpoch === textObj.key.epoch)
        if (!answer) return
        clearTimeout(timer)
        globalEventTarget.removeEventListener('yjs-chat-update', listener)
        resolve({ timestamp: answer.timestamp, keyEpoch: textObj.key.epoch, receiverUid: textObj.uid })
      }
      const timer = setTimeout(() => {
        globalEventTarget.removeEventListener('yjs-chat-update', listener)
        reject(new Error(`answer-key-request: own key-answer not in yjs-chat-update within ${timeout} ms`))
      }, timeout)
      globalEventTarget.addEventListener('yjs-chat-update', listener)
      messageEl.dispatchEvent(new CustomEvent('chat-add', {
        detail: {
          type: 'key-answer',
          noDefaultEncryption: true,
          sharedEncrypted: shared.encrypted,
          keyName: keyContainer.public.name,
          keyEpoch: keyContainer.key.epoch,
          receiver: user,
          replyToTextObj: textObj
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    })
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {number} timestamp the key-request message's timestamp
 * @param {{ timeout?: number }} [options]
 */
export function answerKeyRequest (page, timestamp, options = {}) {
  return page.locator(`m-chat chat-m-message[timestamp="t_${Number(timestamp)}"]`).first().evaluate(answerKeyRequestInDcn, options)
}
