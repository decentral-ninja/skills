// dcn-new-controller: the template scripts/Skeleton.js works as a DCN controller in a real room.
// Served into the page by a route (same origin), defined like FetchModules.js:39-40 (no default export → first export called),
// put inside c-chat (so c-event-driven-yjs answers its yjs-get-room), asked by events from a descendant of p-chat (globalEventTarget).
// Checks: resolve answer with the room, answer event without resolve, detach + reattach leaves no old and no double listener,
// namespace attribute, and why the template doesn't setAttribute in its constructor (createElement reports an error and returns
// an HTMLUnknownElement).
// Local only: startLocalDcn.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'

const SKELETON = fileURLToPath(new URL('../scripts/Skeleton.js', import.meta.url))
const PATH = '/dcn-new-controller-test/Skeleton.js'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('Skeleton: answers, reattaches cleanly, honours the namespace attribute', { timeout: 120000 }, async () => {
  const room = randomRoom('new-controller')
  const user = await dcn.open(room, {
    beforeEnter: context => context.route(url => url.pathname === PATH, route => route.fulfill({
      body: readFileSync(SKELETON, 'utf8'),
      contentType: 'text/javascript; charset=utf-8'
    }))
  })
  const pageErrors = []
  user.page.on('pageerror', error => pageErrors.push(error.message))
  const result = await user.page.locator('c-chat').evaluate(async (cChat, path) => {
    const module = await import(path)
    // FetchModules.js:39-40
    let constructorClass = module.default || module
    if (typeof constructorClass === 'object') constructorClass = constructorClass[Object.keys(constructorClass)[0]]()
    customElements.define('c-skeleton', constructorClass)
    const ask = (name, detail = {}) => new Promise(resolve => cChat.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve }, bubbles: true, cancelable: true, composed: true
    })))
    const fire = name => cChat.dispatchEvent(new CustomEvent(name, { bubbles: true, cancelable: true, composed: true }))
    const out = {}
    const skeleton = document.createElement('c-skeleton')
    cChat.appendChild(skeleton)
    out.first = await ask('skeleton-get-count')
    await ask('skeleton-add')
    out.afterTwo = await ask('skeleton-add')
    // no resolve: the answer event bubbles from the controller
    out.event = await new Promise(resolve => {
      document.body.addEventListener('skeleton-count', event => resolve(event.detail), { once: true })
      fire('skeleton-get-count')
    })
    // detached: nobody listens, then reattached: connectedCallback runs again, one add must count once
    skeleton.remove()
    fire('skeleton-add')
    fire('skeleton-add')
    fire('skeleton-add')
    cChat.appendChild(skeleton)
    out.afterReattach = await ask('skeleton-add')
    // namespace attribute (set before the element connects)
    const other = document.createElement('c-skeleton')
    other.setAttribute('namespace', 'other-')
    cChat.appendChild(other)
    out.other = await ask('other-get-count')
    skeleton.remove()
    other.remove()
    // the trap the template avoids: setAttribute in the constructor
    customElements.define('c-skeleton-attr-trap', class extends HTMLElement {
      constructor () { super(); this.setAttribute('namespace', 'x-') }
    })
    // createElement does not throw: it reports the error (pageerror) and returns an HTMLUnknownElement instead of the class
    out.trap = document.createElement('c-skeleton-attr-trap').constructor.name
    return out
  }, PATH)
  console.log(JSON.stringify({ result, pageErrors }))
  await user.context.close()
  assert.deepEqual(result.first, { count: 0, room }, 'resolve answer: count and the room from c-event-driven-yjs')
  assert.equal(result.afterTwo.count, 2, 'two adds')
  assert.equal(result.event.count, 2, 'answer event without resolve')
  assert.equal(result.afterReattach.count, 3, 'no listener while detached, no double listener after reattach')
  assert.equal(result.other.count, 0, 'namespace attribute: own events, own count')
  const trapError = /must not have attributes/
  assert.equal(result.trap, 'HTMLUnknownElement', 'setAttribute in the constructor: createElement gives no custom element')
  assert.equal(pageErrors.filter(message => trapError.test(message)).length, 1, 'the trap is reported once')
  assert.deepEqual(pageErrors.filter(message => !trapError.test(message)), [], 'no other page errors')
})
