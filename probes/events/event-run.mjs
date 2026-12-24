// Todo item 5: records every addEventListener / removeEventListener / dispatchEvent while DCN runs through its views.
// Chromium only. Needs the dev server (serve-start.sh). Output: <DCN_PROBE_OUT>/events/run.json (compare with event-compare.mjs).
// usage: node event-run.mjs [base url] [headed]
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

const base = process.argv.slice(2).find(arg => arg.startsWith('http')) || (process.env.DCN_URL || 'http://localhost:4200')
const out = (process.env.DCN_PROBE_OUT || '/tmp/dcn-probes') + '/events'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', headless: !process.argv.includes('headed') })
const context = await browser.newContext()
await context.addInitScript({ content: readFileSync(new URL('./recorder.js', import.meta.url), 'utf8') })
const page = await context.newPage()
const errors = []
const actions = []
page.on('pageerror', error => errors.push(`${phase}: ${error.message.slice(0, 200)}`))
let phase = 'boot'
const setPhase = async name => {
  phase = name
  await page.evaluate(name => { self.__ev.phase = name }, name).catch(() => {})
}
const step = async (name, fn, settle = 1500) => {
  await setPhase(name)
  try {
    await fn()
    await page.waitForTimeout(settle)
    actions.push({ name, ok: true })
  } catch (error) {
    actions.push({ name, ok: false, error: error.message.split('\n')[0].slice(0, 160) })
  }
  console.log(name, actions.at(-1).ok ? 'ok' : `FAIL ${actions.at(-1).error}`)
}
const click = (selector, timeout = 8000) => page.locator(selector).first().dispatchEvent('click', {}, { timeout })
const escape = () => page.keyboard.press('Escape')
const text = `event check ${Date.now()}`
const room = `chat-events-${randomUUID()}`

await step('root', async () => {
  await page.goto(`${base}/?page=/`)
  await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
}, 5000)
// a new room only gets providers through Environment.providerQuery (added when a room is opened from the home page)
const providerQuery = await page.evaluate(() => self.Environment?.providerQuery || '')
await step('chat-load', async () => {
  await page.goto(`${base}/?page=/chat&room=${room}&${providerQuery}`)
  await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
  await page.locator('a-icon-reload[is-connected-to-providers=true]').waitFor({ state: 'attached', timeout: 60000 })
}, 6000)
await escape()
await step('send', async () => {
  await page.locator('chat-a-input textarea:not(#textarea)').fill(text)
  await click('chat-a-input wct-button#send')
  await page.locator('m-chat chat-m-message', { hasText: text }).first().waitFor({ timeout: 20000 })
})
await step('message-dialog-reply', async () => {
  await click(`m-chat chat-m-message:has-text("${text}") wct-icon-mdx#show-modal`)
  await page.waitForTimeout(1000)
  await click('chat-m-message-dialog #reply')
  await page.waitForTimeout(500)
  await page.locator('chat-a-input textarea:not(#textarea)').fill(`${text} reply`)
  await click('chat-a-input wct-button#send')
  await page.locator('m-chat chat-m-message', { hasText: `${text} reply` }).first().waitFor({ timeout: 20000 })
})
await step('message-dialog-delete', async () => {
  // scoped: the original message's dialog from the reply step is still in the DOM
  const reply = page.locator('m-chat chat-m-message', { hasText: `${text} reply` }).first()
  await reply.locator('wct-icon-mdx#show-modal').first().dispatchEvent('click')
  await page.waitForTimeout(1000)
  await reply.locator('chat-m-message-dialog #delete').first().dispatchEvent('click')
  // #delete only marks it; closing the dialog dispatches chat-delete (MessageDialog.js:25)
  await page.waitForTimeout(300)
  await escape()
  await page.waitForTimeout(5000)
  const left = await page.locator('m-chat chat-m-message', { hasText: `${text} reply` }).evaluateAll(els => els.map(el => {
    const chain = []
    for (let node = el; node && chain.length < 6; node = node.parentNode || node.host) chain.push(node.tagName?.toLowerCase() || (node.host ? '#shadow' : node.nodeName))
    return `${el.getAttribute('timestamp')} deleted-class=${el.classList.contains('deleted')} in ${chain.join(' < ')}`
  }))
  if (left.length) throw new Error(`still there: ${left.join(' | ')}`)
}, 1000)
// openers: the icon states element, chat-m-rooms the host itself (Rooms.js:217)
for (const opener of ['chat-m-users a-icon-states', 'chat-m-rooms', 'chat-m-providers a-icon-states', 'chat-m-notifications a-icon-states']) {
  await step(`dialog-${opener.split(' ')[0]}`, async () => {
    await click(opener)
    await page.waitForTimeout(2500)
    await escape()
  })
}
await step('dialog-keys', async () => { await click('chat-a-input chat-a-key-status'); await page.waitForTimeout(2500); await escape() })
// a key renders chat-m-key / chat-a-key-name and makes the next message encrypted (yjs-get-key / yjs-decrypt)
await step('keys-add', async () => {
  await click('chat-a-input chat-a-key-status')
  await page.waitForTimeout(1500)
  await click('chat-m-keys-dialog #add-key')
  await page.locator('chat-m-keys-dialog chat-m-key').first().waitFor({ timeout: 15000 })
}, 2000)
await step('dialog-key-name', async () => {
  await click('chat-m-keys-dialog chat-m-key chat-a-key-name')
  await page.waitForTimeout(2000)
  await escape()
  await page.waitForTimeout(500)
  await escape()
})
await step('send-encrypted', async () => {
  await page.locator('chat-a-input textarea:not(#textarea)').fill(`${text} encrypted`)
  await click('chat-a-input wct-button#send')
  await page.locator('m-chat chat-m-message', { hasText: `${text} encrypted` }).first().waitFor({ timeout: 20000 })
})
await step('dialog-room-aka', async () => {
  await click('chat-m-rooms')
  await page.waitForTimeout(2000)
  await click('chat-m-rooms wct-icon-mdx[edit]')
  await page.waitForTimeout(2000)
  await escape()
  await page.waitForTimeout(500)
  await escape()
})
await step('dialog-nickname', async () => { await click(`m-chat chat-m-message:has-text("${text}") chat-a-nick-name`); await page.waitForTimeout(2500); await escape() })
await step('dialog-room-title', async () => { await click('chat-a-room-title'); await page.waitForTimeout(2500); await escape() })
await step('dialog-jitsi', async () => { await click('chat-a-input #jitsi'); await page.waitForTimeout(2500); await escape() })
await step('emoji', async () => {
  await click('chat-a-input button#emojiPickerToggler')
  await page.waitForTimeout(1500)
  await escape()
})
await step('dialog-upload', async () => { await click('chat-a-input #wormhole'); await page.waitForTimeout(2500); await escape() })
await step('upload', async () => {
  await page.locator('chat-a-input').evaluate((el, text) => el.dispatchEvent(new CustomEvent('chat-input-upload', {
    detail: { files: [new File([`hello ${text}`], 'event-check.txt', { type: 'text/plain' })], encrypt: false, pause: false, text: `${text} upload`, send: true },
    bubbles: true,
    cancelable: true,
    composed: true
  })), text)
  await page.locator('m-chat chat-m-message', { hasText: `${text} upload` }).first().waitFor({ timeout: 60000 })
}, 10000)
await step('scroll', async () => {
  await page.mouse.move(640, 300)
  await page.mouse.wheel(0, -600)
  await page.waitForTimeout(800)
  await page.mouse.wheel(0, 600)
})

// lifecycle: route home and back twice; listeners on window / document / body / pages must not grow
const live = {}
await setPhase('lifecycle')
live.before = await page.evaluate(() => self.__evLive())
for (const round of [1, 2]) {
  await step(`route-away-${round}`, () => click('o-header a[route]'), 4000)
  live[`away${round}`] = await page.evaluate(() => self.__evLive())
  await step(`route-back-${round}`, () => page.goBack(), 8000)
  live[`back${round}`] = await page.evaluate(() => self.__evLive())
}

const dump = await page.evaluate(() => self.__evDump())
writeFileSync(`${out}/run.json`, JSON.stringify({ base, room, actions, errors, live, ...dump }, null, 2))
console.log(`adds ${dump.adds.length}, removes ${dump.removes.length}, dispatches ${dump.dispatches.length} (distinct), page errors ${errors.length}`)
errors.slice(0, 10).forEach(error => console.log('  error', error))
await browser.close()
