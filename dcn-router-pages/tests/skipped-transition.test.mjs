// todo 17: a new route while a view transition runs skips the old one (Router.js:277). Its `ready` rejects ("Transition was skipped"),
// nobody handles it → unhandled rejection = pageerror on every quick room switch (chromium).
// Two room switches back to back (history.pushState, as enter-room does), then: no pageerror about a skipped transition, last room rendered.
// Local only: startLocalDcn.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom, roomUrl } from '../../dcn-playwright/scripts/dcn.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('quick room switches: no unhandled skipped view transition', { timeout: 180000 }, async () => {
  const user = await dcn.open(randomRoom('vt-a'))
  const pageErrors = []
  user.page.on('pageerror', error => pageErrors.push(error.message))
  const rooms = [randomRoom('vt-b'), randomRoom('vt-c')]
  const urls = rooms.map(room => roomUrl({ room, websocketUrl: dcn.websocketUrl }))
  for (let round = 0; round < 3; round++) {
    // second switch right after the first: the first transition is still running
    await user.page.evaluate(urls => urls.forEach(url => self.history.pushState({ ...self.history.state }, '', url)), urls)
    await user.page.waitForTimeout(3000)
  }
  const room = new URL(await user.page.evaluate(() => location.href)).searchParams.get('room')
  const skipped = pageErrors.filter(message => /skipped|ViewTransition/i.test(message))
  console.log(JSON.stringify({ room, pageErrors: pageErrors.map(message => message.slice(0, 120)) }))
  await user.context.close()
  assert.equal(room, rooms[1], 'last room is the active one')
  assert.deepEqual(skipped, [], 'no unhandled skipped transition')
})
