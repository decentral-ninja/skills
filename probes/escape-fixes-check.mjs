// Probe: the three escaping points from todo item 3 (chat 340c950). Each payload tries to break out of a "…" or '…' attribute
// and add an onmouseover attribute. Pass = attribute value exact and no injected attribute anywhere.
//   keyEpoch:  own key-answer message with a crafted keyEpoch → Message.processText → chat-a-key-name epoch='…' (Message.js:672)
//   keyStatus: room default key with a crafted private name → chat-a-key-status → chat-a-key-name name="…" (KeyStatus.js:39)
//   nickname:  crafted localStorage default nickname → chat-m-nick-name-dialog → wct-input value="…" (SetStringDialog.js:97)
// Usage: node escape-fixes-check.mjs [chromium|firefox] [base url, default http://localhost:4200]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const page = await (await browser.newContext()).newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
const nickname = 'nick" onmouseover="window.pwned=3" a="'
await page.addInitScript(value => localStorage.setItem('chat-default-nickname', value), nickname)
await page.goto(`${base}/?page=/chat&room=chat-random-room-${randomUUID()}`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
const ask = (name, detail = {}) => page.locator('chat-a-input').evaluate((el, { name, detail }) => new Promise(resolve => el.dispatchEvent(new CustomEvent(name, { detail: { resolve, ...detail }, bubbles: true, cancelable: true, composed: true }))), { name, detail })
const send = (name, detail = {}) => page.locator('chat-a-input').evaluate((el, { name, detail }) => el.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, cancelable: true, composed: true })), { name, detail })
const injected = selector => page.locator(selector).evaluateAll(els => els.filter(el => el.hasAttribute('onmouseover')).length)

// nickname: a fresh client opens the dialog itself (isNewlyGenerated + nickname-is-random → localStorage default)
const nickInput = page.locator('chat-m-nick-name-dialog wct-input input').first()
await nickInput.waitFor({ state: 'attached', timeout: 15000 })
console.log('nickname: input value exact:', (await nickInput.inputValue()) === nickname, '| injected attributes:', await injected('chat-m-nick-name-dialog wct-input, chat-m-nick-name-dialog wct-input input'))
await page.keyboard.press('Escape')

// keyStatus: crafted private name on the room default key
const keyName = 'key" onmouseover="window.pwned=2" a="'
const generated = await ask('yjs-set-new-key', { acceptAnyKey: true })
const epoch = generated.newKey.key.epoch
await ask('yjs-set-key-private-name', { epoch, propertyValue: keyName })
await send('yjs-set-active-room-default-key', { epoch })
await page.waitForTimeout(1500)
const statusNames = await page.locator('chat-a-key-status chat-a-key-name').evaluateAll(els => els.map(el => el.getAttribute('name')))
console.log('keyStatus: names', statusNames.length, '| all exact:', statusNames.length > 0 && statusNames.every(name => name === keyName), '| injected attributes:', await injected('chat-a-key-status chat-a-key-name'), '|', JSON.stringify(statusNames))
console.log('keyStatus: epoch exact:', JSON.stringify(await page.locator('chat-a-key-status chat-a-key-name').evaluateAll((els, epoch) => els.map(el => el.getAttribute('epoch') === epoch), epoch)), '| stored private.name exact:', (await ask('yjs-get-key', { epoch })).private.name === keyName)
const policyCheck = await page.evaluate(() => { const div = document.createElement('div'); div.innerHTML = '<span title="a&quot;b"></span>'; return div.firstChild.getAttribute('title') })
console.log('innerHTML on a plain div, title="a&quot;b" →', JSON.stringify(policyCheck))
await send('yjs-set-active-room-default-key', { epoch: '' })
// KeyName round trip: keys dialog renders the card fresh, then the private name is clicked → name dialog input
await page.locator('chat-a-input').evaluate(el => document.body.dispatchEvent(new CustomEvent('keys-dialog-show-event', { detail: { command: 'show-modal' }, bubbles: true, cancelable: true, composed: true })))
await page.waitForTimeout(2000)
const cardName = page.locator(`chat-m-keys-dialog chat-a-key-name[private][epoch='${epoch}']`).first()
console.log('keyName: card name attr exact:', (await cardName.getAttribute('name')) === keyName, '| title exact:', (await cardName.getAttribute('title')) === keyName, '| shown text exact:', (await cardName.locator('h4').textContent()) === keyName)
await cardName.click()
const nameInput = page.locator('chat-m-key-name-dialog[private] wct-input input').first()
await nameInput.waitFor({ state: 'attached', timeout: 10000 })
console.log('keyName: name dialog input exact:', (await nameInput.inputValue()) === keyName, '|', JSON.stringify(await nameInput.inputValue()))
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')

// keyEpoch: own key-answer with a crafted keyEpoch (room without default key → sent unencrypted)
const keyEpoch = "x' onmouseover='window.pwned=1' a='"
await send('chat-add', { type: 'key-answer', noDefaultEncryption: true, sharedEncrypted: {}, keyName: 'probe-key', keyEpoch, receiver: { nickname: 'probe' }, replyToTextObj: { timestamp: Date.now(), uid: 'probe' } })
const answerName = page.locator('chat-m-message #key-answer chat-a-key-name').first()
await answerName.waitFor({ state: 'attached', timeout: 15000 })
console.log('keyEpoch: epoch exact:', (await answerName.getAttribute('epoch')) === keyEpoch, '| name exact:', (await answerName.getAttribute('name')) === 'probe-key', '| injected attributes:', await injected('chat-m-message #key-answer chat-a-key-name'))

console.log('window.pwned:', await page.evaluate(() => self.pwned ?? null), '| page errors:', JSON.stringify(errors))
await browser.close()
