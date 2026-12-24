// Probe: o-footer (Footer.js:106). Off decentral.ninja the footer link is built from location.href inside innerHTML.
// Loads the chat with quotes / angle brackets in query and hash, then lists the anchor's attributes and href.
// Usage: node footer-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const page = await (await browser.newContext()).newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
await page.goto(`${base}/?page=/chat&room=chat-probe"q'x<b>#h"data-probe=1 x='y'<i>`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
const result = await page.evaluate(() => {
  const footer = document.querySelector('o-footer') || self.Environment?.activeRoute?.shadowRoot?.querySelector('o-footer')
  const anchor = footer?.shadowRoot?.querySelector('footer > a')
  return { href: location.href, found: !!anchor, attributes: anchor ? Array.from(anchor.attributes).map(attr => attr.name) : null, anchorHref: anchor?.getAttribute('href') }
})
console.log(engine, JSON.stringify(result, null, 1))
console.log('page errors:', JSON.stringify(errors))
await browser.close()
