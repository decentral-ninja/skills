// m-chat puts a peer's textObj.uid raw into uid='…' (molecules/Chat.js:470, :472). The uid comes from the peer's own Yjs entry, so
// the guard is Chat.isValidTextObj (:492, on render :66 and delete :136): only [\w{}":,-]. This test checks both layers, without any
// Yjs write (constitution rule 2): the guard rejects a ' (attribute injection, new elements) and keeps a real uid; and the sink itself
// (getMessageHTML → innerHTML, same as :77) runs no script even when the guard is bypassed (Trusted Types default policy).
// Local only: startLocalDcn.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

const VALID = '{"epoch":1796985299636,"uuid":"ad8fb421-2efb-4f47-b4ac-ac9b21fc419a"}'
const PAYLOADS = {
  attr: `{"epoch":1,"uuid":"x"}' self data-inj='1' onmouseover='window.__uidXss=1`,
  elements: `{"epoch":1,"uuid":"x"}'><b id=inj-b>INJECTED</b><a id=inj-a href="https://example.invalid/phish">link</a><img id=inj-img src=x onerror="window.__uidXss=2"><iframe id=inj-iframe srcdoc="<script>parent.__uidXss=3</script>"></iframe><x y='`
}

test('uid attribute: isValidTextObj drops a quote, the sink runs no script', { timeout: 120000 }, async () => {
  const user = await dcn.open(randomRoom('uid-attr'))
  const guard = await user.page.locator('m-chat').evaluate((mChat, { valid, payloads }) => {
    const check = uid => mChat.constructor.isValidTextObj({ uid, timestamp: 1, text: 'test', nickname: 'test' })
    return { valid: check(valid), ...Object.fromEntries(Object.entries(payloads).map(([name, uid]) => [name, check(uid)])) }
  }, { valid: VALID, payloads: PAYLOADS })
  const sink = {}
  for (const [name, uid] of Object.entries(PAYLOADS)) {
    sink[name] = await user.page.locator('m-chat').evaluate(async (mChat, uid) => {
      const div = document.createElement('div')
      div.innerHTML = mChat.getMessageHTML({ uid, timestamp: 1, text: 'test', nickname: 'test' }, 1, false, false)
      // attached briefly (hidden) so img onerror / iframe srcdoc would run
      const host = document.createElement('div')
      host.hidden = true
      host.appendChild(div)
      document.body.appendChild(host)
      await new Promise(resolve => setTimeout(resolve, 1500))
      const out = { xss: window.__uidXss ?? null, injected: [...div.querySelectorAll('[id^=inj-]')].map(el => el.tagName.toLowerCase()) }
      host.remove()
      return out
    }, uid)
  }
  console.log(JSON.stringify({ guard, sink }))
  await user.context.close()
  assert.equal(guard.valid, true, 'a real uid passes the guard')
  assert.equal(guard.attr, false, 'the guard drops a uid with attribute injection')
  assert.equal(guard.elements, false, 'the guard drops a uid with new elements')
  assert.equal(sink.attr.xss, null, 'no script ran behind the guard (attr)')
  assert.equal(sink.elements.xss, null, 'no script ran behind the guard (elements)')
})
