// User skill: set how long a websocket provider keeps the room after the last client left (`?keep-alive=<ms>` on the provider URL).
// Same as the provider card (molecules/Provider.js:908 getUrlHrefObj → "save changes & connect"): the provider URL gets the new
// search param and is connected again. c-event-driven-yjs keys providers by the full href (EventDrivenYjs.js:677, :690), so the old
// socket disconnects and a new one opens with the new param; the server reads it on connect (servers/y-websocket/bin/utils.js:421-427).
import { changeProviders, changeProvidersInDcn } from '../../dcn-user-change-providers/scripts/change-providers.mjs'

/**
 * The provider URL with the new keep-alive, from the current websocket list (pure, no DCN).
 * @param {string} websocketUrl current list, comma separated (`yjs-get-providers` → websocketUrl)
 * @param {{ provider: string, keepAlive: number|string }} options provider: URL or hostname; keepAlive: ms (0 = delete when empty), or a non number (forever, only with ALLOW_KEEP_ALIVE_FOREVER on the server)
 * @return {string} the href to connect
 */
export function keepAliveHref (websocketUrl, { provider, keepAlive }) {
  const hostname = /^[a-z]+:\/\//i.test(provider) ? new URL(provider).hostname : provider
  const current = (websocketUrl || '').split(',').find(urlStr => {
    try {
      return new URL(urlStr).hostname === hostname
    } catch (error) {
      return false
    }
  })
  if (!current) throw new Error(`set-keep-alive: ${hostname} is not a connected websocket provider of this room`)
  const url = new URL(current)
  url.searchParams.set('keep-alive', String(keepAlive))
  return url.href
}

/**
 * Runs inside DCN (iframe / module runtime; imports allowed).
 * @param {HTMLElement} node a view below c-event-driven-yjs (chat-m-providers)
 * @param {{ provider: string, keepAlive: number|string, timeout?: number }} options
 * @return {Promise<{ websocketUrl: string, webrtcUrl: string, href: string }>}
 */
export async function setKeepAliveInDcn (node, { provider, keepAlive, timeout = 30000 }) {
  const current = await new Promise(resolve => node.dispatchEvent(new CustomEvent('yjs-get-providers', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
  const href = keepAliveHref(current?.websocketUrl, { provider, keepAlive })
  return { ...await changeProvidersInDcn(node, { type: 'websocket', connect: href, timeout }), href }
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {{ provider: string, keepAlive: number|string, timeout?: number }} options
 * @return {Promise<{ websocketUrl: string, webrtcUrl: string, href: string }>}
 */
export async function setKeepAlive (page, { provider, keepAlive, timeout = 30000 }) {
  const current = await page.locator('chat-m-providers').evaluate(node => new Promise(resolve => node.dispatchEvent(new CustomEvent('yjs-get-providers', { detail: { resolve }, bubbles: true, cancelable: true, composed: true }))))
  const href = keepAliveHref(current?.websocketUrl, { provider, keepAlive })
  return { ...await changeProviders(page, { type: 'websocket', connect: href, timeout }), href }
}
