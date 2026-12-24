// User skill: change the connection providers (y-websocket / y-webrtc servers) the room syncs over: connect or disconnect one, or set the
// whole list. Same as chat-m-providers (molecules/Providers.js): connect / disconnect (:174, :198) drop the URL with the same hostname from
// the current list and (connect) append it; "set manually" (:141, :157) replaces the list. All end in `yjs-update-providers`
// { websocketUrl } or { webrtcUrl } (comma separated); c-event-driven-yjs answers `yjs-providers`. Reads the result with `yjs-get-providers`.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-event-driven-yjs (chat-m-providers)
 * @param {{ type: 'websocket'|'webrtc', connect?: string, disconnect?: string, set?: string[], timeout?: number }} options exactly one of connect / disconnect / set
 * @return {Promise<{ websocketUrl: string, webrtcUrl: string }>}
 */
export function changeProvidersInDcn (node, { type, connect, disconnect, set, timeout = 30000 }) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`change-providers: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  if (type !== 'websocket' && type !== 'webrtc') return Promise.reject(new Error('change-providers: type is \'websocket\' or \'webrtc\''))
  if ([connect, disconnect, set].filter(value => value !== undefined).length !== 1) return Promise.reject(new Error('change-providers: exactly one of connect, disconnect, set'))
  const prop = type === 'websocket' ? 'websocketUrl' : 'webrtcUrl'
  return ask('yjs-get-providers').then(async current => {
    let urls
    if (set) {
      // c-event-driven-yjs drops an invalid URL silently (EventDrivenYjs.js:658): throw here instead, so the caller learns it
      set.forEach(urlStr => new URL(urlStr)) // eslint-disable-line no-new
      urls = set
    } else {
      const changed = new URL(connect || disconnect) // throws on an invalid URL
      urls = (current?.[prop] || '').split(',').filter(urlStr => {
        try {
          return new URL(urlStr).hostname !== changed.hostname
        } catch (error) {
          return false
        }
      })
      if (connect) urls.push(changed.href)
    }
    const answer = new Promise(resolve => {
      const globalEventTarget = self.Environment?.activeRoute || document.body
      const listener = () => {
        globalEventTarget.removeEventListener('yjs-providers', listener)
        resolve()
      }
      globalEventTarget.addEventListener('yjs-providers', listener)
      setTimeout(listener, timeout)
    })
    node.dispatchEvent(new CustomEvent('yjs-update-providers', {
      detail: { [prop]: urls.join(',') },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    await answer
    const after = await ask('yjs-get-providers')
    return { websocketUrl: after?.websocketUrl || '', webrtcUrl: after?.webrtcUrl || '' }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {{ type: 'websocket'|'webrtc', connect?: string, disconnect?: string, set?: string[], timeout?: number }} options
 */
export function changeProviders (page, options) {
  return page.locator('chat-m-providers').evaluate(changeProvidersInDcn, options)
}
