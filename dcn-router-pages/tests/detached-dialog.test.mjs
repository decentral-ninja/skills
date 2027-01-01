// todo 17b: a quick room switch detaches a dialog with [open] before its async show() runs (Dialog.js connectedCallback → show →
// await dialogPromise → dialog.showModal()). showModal on a detached dialog throws ("The element is not in a Document"),
// show() is async, nobody catches → pageerror.
// Two room switches back to back (history.pushState, as enter-room does), 3 rounds, then: no pageerror about showModal.
// Local only: startLocalDcn.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom, roomUrl } from '../../dcn-playwright/scripts/dcn.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('quick room switches: no showModal on a detached dialog', { timeout: 180000 }, async () => {
  const user = await dcn.open(randomRoom('dlg-a'))
  const pageErrors = []
  user.page.on('pageerror', error => pageErrors.push(error.message))
  const rooms = [randomRoom('dlg-b'), randomRoom('dlg-c')]
  const urls = rooms.map(room => roomUrl({ room, websocketUrl: dcn.websocketUrl }))
  for (let round = 0; round < 3; round++) {
    await user.page.evaluate(urls => urls.forEach(url => self.history.pushState({ ...self.history.state }, '', url)), urls)
    await user.page.waitForTimeout(3000)
  }
  const detached = pageErrors.filter(message => /showModal|not in a Document/i.test(message))
  console.log(JSON.stringify({ pageErrors: pageErrors.map(message => message.slice(0, 120)) }))
  await user.context.close()
  assert.deepEqual(detached, [], 'no showModal on a detached dialog')
})
