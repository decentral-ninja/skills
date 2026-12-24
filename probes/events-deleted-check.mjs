// Does a deleted message get the `deleted` attribute (molecules/Chat.js:138) and the `deleted` class (:137)? Chromium.
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'

const browser = await chromium.launch({ channel: 'chromium' })
const context = await browser.newContext()
await context.addInitScript({ path: new URL('./events/recorder.js', import.meta.url).pathname })
const page = await context.newPage()
await page.goto(`http://localhost:4200/?page=/chat&room=chat-events-${randomUUID()}`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(6000)
await page.keyboard.press('Escape')
const text = `delete check ${Date.now()}`
await page.locator('chat-a-input textarea:not(#textarea)').fill(text)
await page.locator('chat-a-input wct-button#send').first().dispatchEvent('click')
const message = page.locator('m-chat chat-m-message', { hasText: text }).first()
await message.waitFor({ timeout: 20000 })
await page.waitForTimeout(1500)
console.log('deleted message timestamp:', await message.getAttribute('timestamp'))
// watch the element that holds [timestamp][uid] while it gets deleted
await message.evaluate(el => {
  self.__seen = []
  new MutationObserver(records => records.forEach(r => self.__seen.push(`${r.target.tagName.toLowerCase()} ${r.attributeName}=${r.target.getAttribute(r.attributeName)}`))).observe(el, { attributes: true, attributeFilter: ['class', 'deleted'] })
})
await message.locator('wct-icon-mdx#show-modal').first().dispatchEvent('click')
await page.waitForTimeout(1000)
await page.locator('chat-m-message-dialog #delete').first().dispatchEvent('click')
// #delete only marks it; closing the dialog dispatches chat-delete (MessageDialog.js:25)
await page.waitForTimeout(300)
await page.keyboard.press('Escape')
await page.waitForTimeout(1200)
console.log('host tag:', await message.evaluate(el => el.tagName.toLowerCase()).catch(() => 'gone'))
console.log('mutations:', JSON.stringify(await page.evaluate(() => self.__seen)))
console.log('dialog #delete buttons:', await page.locator('chat-m-message-dialog #delete').count())
await page.waitForTimeout(4000)
console.log('messages with the text after 5 s:', await page.locator('m-chat chat-m-message', { hasText: text }).count())
console.log('live chat-remove-* listeners on the page:', JSON.stringify(await page.evaluate(() => self.__evLive().filter(entry => entry.type.startsWith('chat-remove-')))))
console.log('chat-remove-* removes:', JSON.stringify(await page.evaluate(() => self.__evDump().removes.filter(entry => entry.type.startsWith('chat-remove-')).map(entry => `${entry.type} ×${entry.count}`))))
await browser.close()
