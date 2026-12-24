// Probe: chat-m-nick-name-dialog (NickNameDialog.js). New room: auto open with the random nickname, set a nickname with
// HTML special chars and "default" checked, check c-users + localStorage, reopen via open-nickname, empty set, and the
// default nickname proposed in a second new room (same context = same localStorage). Page errors.
// Usage: node nick-name-dialog-check.mjs [chromium|firefox] [base url, default http://localhost:4200]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const context = await browser.newContext()
const errors = []
const openRoom = async (room = `chat-random-room-${randomUUID()}`) => {
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
  await page.goto(`${base}/?page=/chat&room=${room}`)
  await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
  await page.waitForTimeout(8000)
  return page
}
const page = await openRoom()
const ask = (name, detail = {}) => page.locator('chat-a-input').evaluate((el, { name, detail }) => new Promise(resolve => el.dispatchEvent(new CustomEvent(name, { detail: { resolve, ...detail }, bubbles: true, cancelable: true, composed: true }))), { name, detail })
const dialog = page.locator('chat-m-nick-name-dialog').first()
const input = dialog.locator('wct-input input').first()
const checkbox = dialog.locator('#set-default-nickname')
const state = async () => ({ open: await dialog.locator('dialog[open]').count(), value: await input.inputValue(), placeholder: await input.getAttribute('placeholder'), checked: await checkbox.isChecked(), random: await dialog.evaluate(el => el.hasAttribute('nickname-is-random')) })
const before = await ask('yjs-get-nickname')
console.log('c-users nickname:', JSON.stringify(before))
console.log('first load state:', JSON.stringify(await state()))
console.log('one random nickname (dialog = c-users):', (await input.inputValue()) === before.nickname, '| isRandom:', before.isRandom)
// reload the same room without setting a nickname: still random
await page.reload()
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
const reloaded = await ask('yjs-get-nickname')
console.log('reload: same nickname:', reloaded.nickname === before.nickname, '| isRandom:', reloaded.isRandom, '| isNewlyGenerated:', reloaded.isNewlyGenerated, '| state:', JSON.stringify(await state()))
await page.locator('chat-a-input').evaluate(el => el.dispatchEvent(new CustomEvent('open-nickname', { detail: { command: 'show-modal' }, bubbles: true, cancelable: true, composed: true })))
await dialog.locator('dialog[open]').waitFor({ timeout: 10000 })
const crafted = `nick & <b>"x'</b>`
await input.fill(crafted)
if (!(await checkbox.isChecked())) await checkbox.check()
await dialog.locator('wct-button').first().click()
await page.waitForTimeout(1500)
const afterSet = await ask('yjs-get-nickname')
console.log('c-users nickname exact:', afterSet.nickname === crafted, '| isRandom:', afterSet.isRandom)
console.log('localStorage default exact:', (await page.evaluate(() => localStorage.getItem(`${self.Environment?.roomNamePrefix || 'chat-'}default-nickname`))) === crafted)
console.log('after set state:', JSON.stringify(await state()))
console.log('injected <b> in dialog:', await dialog.locator('b').count())
await page.locator('chat-a-input').evaluate(el => el.dispatchEvent(new CustomEvent('open-nickname', { detail: { command: 'show-modal' }, bubbles: true, cancelable: true, composed: true })))
await dialog.locator('dialog[open]').waitFor({ timeout: 10000 })
console.log('reopen state (value/placeholder exact):', (await input.inputValue()) === crafted, (await input.getAttribute('placeholder')) === crafted, JSON.stringify(await state()))
await input.fill('')
if (!(await checkbox.isChecked())) await checkbox.check()
await input.press('Enter')
await page.waitForTimeout(1500)
console.log('empty set: c-users nickname kept:', (await ask('yjs-get-nickname')).nickname === crafted, '| localStorage default now:', JSON.stringify(await page.evaluate(() => localStorage.getItem(`${self.Environment?.roomNamePrefix || 'chat-'}default-nickname`))), '| state:', JSON.stringify(await state()))
// put the default back, then a second new room proposes it
await page.evaluate(value => localStorage.setItem(`${self.Environment?.roomNamePrefix || 'chat-'}default-nickname`, value), crafted)
const page2 = await openRoom()
const dialog2 = page2.locator('chat-m-nick-name-dialog').first()
const input2 = dialog2.locator('wct-input input').first()
console.log('second room: open', await dialog2.locator('dialog[open]').count(), '| proposed default exact:', (await input2.inputValue()) === crafted, '| random:', await dialog2.evaluate(el => el.hasAttribute('nickname-is-random')))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
