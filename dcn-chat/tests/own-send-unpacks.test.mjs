// todo 16: the newest message stays a packed wct-load-template-tag when its IntersectionObserver never reports (seen live, root cause open).
// m-chat unpacks the newest message in its scroll timeout (molecules/Chat.js:119-121, own and others' since chat 400e821), so it must show, observer or not.
// "broken": an init script makes observe() a no-op for message tags created after the flag is set (only the new message, history stays normal).
// Fails on the current code in "broken", passes with the Chat.js fix (DCN_OVERRIDES). "normal" guards against a double render.
// "others": same for a message another user sends while the receiver sits at the bottom (seen live 2027-01-01, DCN main t_1798819757882).
// Local only: startLocalDcn.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

const breakIo = () => {
  const Real = self.IntersectionObserver
  self.IntersectionObserver = class extends Real {
    observe (target) {
      if (self.__ioBreak && target.matches?.('wct-load-template-tag[uid]')) return
      return super.observe(target)
    }
  }
}

const send = (page, value) => page.locator('chat-a-input').evaluate((el, value) => el.dispatchEvent(new CustomEvent('chat-add', {
  detail: { input: { value }, replyToTextObj: null, noDefaultEncryption: true },
  bubbles: true,
  cancelable: true,
  composed: true
})), value)

// newest ul child: tag or message, and how many children carry its timestamp (1 = no double render)
const newest = page => page.locator('m-chat').evaluate(mChat => {
  const last = mChat.ul.lastElementChild
  const timestamp = last?.getAttribute('timestamp')
  return { name: last?.localName, timestamp, sameTimestamp: timestamp ? mChat.ul.querySelectorAll(`[timestamp="${timestamp}"]`).length : 0 }
})

for (const mode of ['normal', 'broken']) {
  test(`own send unpacks (${mode} observer)`, { timeout: 180000 }, async () => {
    const user = await dcn.open(randomRoom('own-send'), { beforeEnter: context => context.addInitScript(breakIo) })
    for (let i = 1; i <= 5; i++) await send(user.page, `history ${i}`)
    await user.page.waitForTimeout(2000)
    if (mode === 'broken') await user.page.evaluate(() => { self.__ioBreak = true })
    await send(user.page, `newest ${mode}`)
    // the fix runs in the 200 ms scroll timeout, + rAF unpack; 4 s is generous
    await user.page.waitForTimeout(4000)
    const result = await newest(user.page)
    console.log(mode, JSON.stringify(result))
    await user.context.close()
    assert.equal(result.name, 'chat-m-message', `newest message unpacked (${mode})`)
    assert.equal(result.sameTimestamp, 1, `rendered once (${mode})`)
  })
}

for (const mode of ['normal', 'broken']) {
  test(`others' message unpacks (${mode} observer)`, { timeout: 180000 }, async () => {
    const room = randomRoom('others-send')
    const receiver = await dcn.open(room, { beforeEnter: context => context.addInitScript(breakIo) })
    const sender = await dcn.open(room)
    for (let i = 1; i <= 5; i++) await send(sender.page, `history ${i}`)
    await receiver.page.waitForTimeout(3000)
    if (mode === 'broken') await receiver.page.evaluate(() => { self.__ioBreak = true })
    await send(sender.page, `newest others ${mode}`)
    await receiver.page.waitForTimeout(4000)
    const result = await newest(receiver.page)
    const sent = await newest(sender.page)
    console.log('others', mode, JSON.stringify(result), 'sender', sent.timestamp)
    await sender.context.close()
    await receiver.context.close()
    assert.equal(result.timestamp, sent.timestamp, `receiver got the newest message (${mode})`)
    assert.equal(result.name, 'chat-m-message', `others' newest message unpacked (${mode})`)
    assert.equal(result.sameTimestamp, 1, `rendered once (${mode})`)
  })
}
