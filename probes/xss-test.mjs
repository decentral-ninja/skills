// XSS test (maintainer asked, 2026-12-11): does a chat message break out of the <template> in m-chat and run script despite Trusted Types?
// Plan and results: xss-todo.md (skills repo root)
// Two fresh users (A sends, B receives) in a random unknown room on localhost (public providers). A deletes its messages at the end.
// Needs the DCN dev server: npm run serve -- --no-browser (website repo).
// Usage: node xss-test.mjs [native|regex] [baseUrl]
//   native: the policy uses Sanitizer + Document.parseHTML (if the browser has them)
//   regex:  Document.parseHTML is removed before Environment.js runs, so the policy uses its regex fallback (like browsers without the Sanitizer API)
// Before the fix (2026-12-11, Chromium 159): native → no XSS, regex → xss1: 1; both: all three messages "Could not parse".
// After the fix expected: xss1: 0, xss2: 0, no iframe, no #xss3, the messages render as text.
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'

const mode = process.argv[2] || 'native'
const base = process.argv[3] || 'http://localhost:4200/'
const providers = '&websocket-url=wss%3A%2F%2Fheroku.decentral.ninja%2F%3Fkeep-alive%3D86400000%2Cwss%3A%2F%2Fwebsocket.peerweb.site%2F%3Fkeep-alive%3D864000000%2Cwss%3A%2F%2Fwebsocket-two.peerweb.site%2F%3Fkeep-alive%3D432000000&webrtc-url=wss%3A%2F%2Fwebrtc.peerweb.site%2F%2Cwss%3A%2F%2Fwebrtc-two.peerweb.site%2F'
const url = `${base}?page=/chat&room=chat-random-room-${randomUUID()}${providers}`
const payloads = [
  // P1: srcdoc is not in the policy's attribute list, inner markup is entity-encoded inside quotes
  // single quotes: JSON.stringify escapes " as \" but leaves ' alone
  "xss-test-1 </template><iframe srcdoc='&lt;svg onload=parent.__xss1=1&gt;'></iframe>",
  // P2: control, plain onerror: the policy should strip it
  'xss-test-2 </template><img src=x onerror="window.__xss2=1">',
  // P3: harmless markup, to see where broken-out markup lands
  'xss-test-3 </template><b id=xss3>bold</b>'
]
const log = (...args) => console.log(new Date().toISOString(), mode, ...args)

const browser = await chromium.launch({ channel: 'chromium' })
const open = async name => {
  const context = await browser.newContext()
  if (mode === 'regex') await context.addInitScript(() => { delete Document.parseHTML })
  const page = await context.newPage()
  page.on('dialog', dialog => { log(name, 'dialog:', dialog.message()); dialog.dismiss() })
  page.on('console', msg => { if (/refused|trusted|xss|Content Security|inline|parse message/i.test(msg.text())) log(name, 'console:', msg.type(), msg.text().slice(0, 200)) })
  page.on('pageerror', error => log(name, 'pageerror:', error.message.slice(0, 200)))
  await page.goto(url)
  await page.locator('a-icon-reload[is-connected-to-providers=true]').waitFor({ state: 'attached', timeout: 60000 })
  await page.waitForTimeout(3000)
  return page
}
log('room', url)
const a = await open('A')
const b = await open('B')
log('env', JSON.stringify(await b.evaluate(() => ({ sanitizer: typeof self.Sanitizer, parseHTML: typeof Document.parseHTML, defaultPolicy: !!self.trustedTypes?.defaultPolicy }))))

for (const value of payloads) {
  await a.locator('chat-a-input').evaluate((el, value) => el.dispatchEvent(new CustomEvent('chat-add', {
    detail: { input: { value }, replyToTextObj: null, noDefaultEncryption: true },
    bubbles: true,
    cancelable: true,
    composed: true
  })), value)
  await a.waitForTimeout(1500)
}
// scroll through the list so lazy wct-load-template-tag elements load
await b.waitForTimeout(5000)
await b.locator('m-chat chat-m-message').last().scrollIntoViewIfNeeded().catch(() => {})
await b.waitForTimeout(10000)

// deep query through open shadow roots
const check = page => page.evaluate(() => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  // template contents are not searched by querySelectorAll: look into them too
  const inTemplates = (selector) => all(document, 'template').reduce((acc, t) => acc + t.content.querySelectorAll(selector).length, 0)
  return {
    xss1: self.__xss1 || 0,
    xss2: self.__xss2 || 0,
    iframes: all(document, 'iframe').map(iframe => {
      let doc = null
      try { doc = iframe.contentDocument ? { readyState: iframe.contentDocument.readyState, body: iframe.contentDocument.body?.innerHTML?.slice(0, 120), url: iframe.contentDocument.URL } : 'no contentDocument' } catch (error) { doc = 'blocked: ' + error.message }
      const host = iframe.getRootNode()?.host
      return { srcdoc: iframe.getAttribute('srcdoc'), parentIsShadowRoot: iframe.parentNode instanceof ShadowRoot, host: host?.nodeName, hostHidden: host?.hidden, hostConnected: host?.isConnected, width: iframe.offsetWidth, doc }
    }),
    iframesInTemplates: inTemplates('iframe'),
    bold: all(document, '#xss3').map(el => el.parentNode?.nodeName || 'shadow:' + el.parentNode?.host?.nodeName),
    boldInTemplates: inTemplates('#xss3'),
    imgs: all(document, 'img').filter(img => /src="?x/.test(img.outerHTML)).map(img => img.outerHTML.slice(0, 120)),
    messages: all(document, 'm-chat chat-m-message, chat-m-message').filter(m => !m.hasAttribute('static')).map(m => (m.getAttribute('type') || '') + ' | ' + (m.shadowRoot?.querySelector('li > span.text')?.innerText || '').replace(/\s+/g, ' ').slice(0, 90))
  }
})
log('A', JSON.stringify(await check(a), null, 1))
log('B', JSON.stringify(await check(b), null, 1))

// cleanup: A deletes its own messages (chat-delete, own uid, no forceDelete)
const deleted = await a.evaluate(async () => {
  const all = (root, selector, found = []) => {
    root.querySelectorAll(selector).forEach(el => found.push(el))
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) all(el.shadowRoot, selector, found) })
    return found
  }
  const own = all(document, 'chat-m-message[self]').filter(el => el.hasAttribute('uid') && el.getAttribute('uid'))
  let count = 0
  for (const el of own) {
    const textObj = await el.textObj
    if (!textObj?.uid || !textObj?.timestamp) continue
    el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...textObj }, bubbles: true, cancelable: true, composed: true }))
    count++
  }
  return count
})
log('A deleted', deleted)
await a.waitForTimeout(8000)
await browser.close()
