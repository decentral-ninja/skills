// User skill: share a provider in the chat, so others can add it with one click. Same as chat-m-provider's share icon with
// "share in this chat" (molecules/Provider.js:107 → ShareDialog.js:53): `chat-add` { type: 'share-provider', id, input: { value }, clear: false }
// with value `<type><><origin>` (separator from yjs controllers/Users.js:77) and id `p_<hostname with - for .>` (Providers.js:690).
// Resolves once c-chat's `yjs-chat-update` holds the own share-provider message.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-chat (chat-a-input)
 * @param {{ type: 'websocket'|'webrtc', url: string, timeout?: number }} options
 * @return {Promise<{ timestamp: number, text: string, id: string }>}
 */
export function shareProviderInDcn (node, { type, url, timeout = 30000 }) {
  if (type !== 'websocket' && type !== 'webrtc') return Promise.reject(new Error('share-provider: type is \'websocket\' or \'webrtc\''))
  let provider
  try {
    provider = new URL(url)
  } catch (error) {
    return Promise.reject(new Error(`share-provider: invalid url ${url}`))
  }
  const text = `${type}<>${provider.origin}`
  const id = `${self.Environment?.providerNamespace || 'p_'}${provider.hostname.replaceAll('.', '-')}`
  return new Promise((resolve, reject) => {
    const globalEventTarget = self.Environment?.activeRoute || document.body
    const sentAt = Date.now()
    const listener = async event => {
      if (!event.detail?.added) return
      const shared = (await event.detail.getAdded()).find(added => added.isSelf && added.type === 'share-provider' && added.timestamp >= sentAt && added.text === text)
      if (!shared) return
      clearTimeout(timer)
      globalEventTarget.removeEventListener('yjs-chat-update', listener)
      resolve({ timestamp: shared.timestamp, text, id })
    }
    const timer = setTimeout(() => {
      globalEventTarget.removeEventListener('yjs-chat-update', listener)
      reject(new Error(`share-provider: own share-provider message not in yjs-chat-update within ${timeout} ms`))
    }, timeout)
    globalEventTarget.addEventListener('yjs-chat-update', listener)
    node.dispatchEvent(new CustomEvent('chat-add', {
      detail: { input: { value: text }, clear: false, type: 'share-provider', id },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {{ type: 'websocket'|'webrtc', url: string, timeout?: number }} options
 */
export function shareProvider (page, options) {
  return page.locator('chat-a-input').evaluate(shareProviderInDcn, options)
}
