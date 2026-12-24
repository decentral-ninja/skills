// Probe: chat-m-user (User.js). Builds cards like Users.js:487 (escaped JSON in <template user> / <template all-users>)
// next to chat-a-input, one crafted peer user per suspected sink. Payloads only push a marker into self.__xss.
// Checks: which markers ran, injected elements / attributes in the card, page errors per card.
// Usage: node user-check.mjs [chromium|firefox] [base url]
import { chromium, firefox } from 'playwright'
import { randomUUID } from 'node:crypto'

const engine = process.argv[2] || 'chromium'
const base = process.argv[3] || (process.env.DCN_URL || 'http://localhost:4200')
const browser = engine === 'firefox' ? await firefox.launch() : await chromium.launch({ channel: 'chromium' })
const page = await (await browser.newContext()).newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message.slice(0, 200)))
await page.goto(`${base}/?page=/chat&room=chat-random-room-${randomUUID()}`)
await page.waitForFunction(() => !!self.Environment, null, { timeout: 90000 })
await page.waitForTimeout(8000)
await page.keyboard.press('Escape')
await page.evaluate(async () => {
  self.__xss = []
  if (customElements.get('chat-m-user')) return
  const url = new URL('./src/es/chat/es/components/molecules/User.js', location.href).href
  customElements.define('chat-m-user', (await import(url)).default)
})

const img = marker => `<img src=x onerror="self.__xss.push('${marker}')">`
const epoch = JSON.stringify({ epoch: Date.now() })
const baseUser = uid => ({ uid, nickname: 'probe', epoch, awarenessEpoch: epoch, localEpoch: epoch, connectedUsers: {}, mutuallyConnectedUsers: {}, isSelf: false })
const cases = {
  locationOrigin: { ...baseUser('u-origin'), locationOrigin: `x" data-probe="origin">${img('locationOrigin')}<a href="x` },
  locationOriginJs: { ...baseUser('u-origin-js'), locationOrigin: 'javascript:self.__xss.push(\'href\')' },
  // control (chat bf9cb3a scheme check, User.js:500): an https origin still gets its link
  locationOriginHttps: { ...baseUser('u-origin-https'), locationOrigin: 'https://example.com' },
  objectValue: { ...baseUser('u-object'), extra: { a: img('objectValue') } },
  keyName: { ...baseUser('u-key'), [img('keyName')]: 'v' },
  uidQuote: { ...baseUser('u\' data-probe=\'uid'), nickname: 'probe' },
  uidFallback: { ...baseUser(img('uidFallback')), nickname: '' },
  epochParse: { ...baseUser('u-epoch'), ninjaVersion: 'no-epoch-json' }
}

for (const [name, user] of Object.entries(cases)) {
  const before = errors.length
  const result = await page.locator('chat-a-input').evaluate((input, { name, user }) => new Promise(resolve => {
    const esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
    const allUsers = { allUsers: { dataType: 'Map', value: [[user.uid, user]] } }
    const div = document.createElement('div')
    div.innerHTML = `<chat-m-user uid="${esc(user.uid)}" data-case="${name}"><template user>${esc(JSON.stringify({ user, order: 0 }))}</template><template all-users>${esc(JSON.stringify(allUsers))}</template></chat-m-user>`
    input.before(div)
    const el = div.firstElementChild
    el.scrollIntoView()
    setTimeout(() => {
      const root = el.shadowRoot || el
      resolve({
        rendered: !!root.querySelector('li'),
        imgs: Array.from(root.querySelectorAll('img')).map(n => n.outerHTML.slice(0, 120)),
        probeAttr: Array.from(root.querySelectorAll('[data-probe]')).map(n => `${n.tagName.toLowerCase()}[data-probe=${n.getAttribute('data-probe')}]`),
        href: root.querySelector('td#locationOrigin a')?.getAttribute('href') || null
      })
    }, 3000)
  }), { name, user })
  console.log(name, JSON.stringify(result), '| new page errors:', JSON.stringify(errors.slice(before)))
}
// list level (Users.js:484 isUpToDate): one peer with a broken awarenessEpoch next to a good one, both cards must render
const list = await page.locator('chat-a-input').evaluate(async input => {
  const Users = (await import(new URL('./src/es/chat/es/components/molecules/Users.js', location.href).href)).default
  const epoch = JSON.stringify({ epoch: Date.now() })
  const good = { uid: 'u-good', nickname: 'good', epoch, awarenessEpoch: epoch, localEpoch: epoch, connectedUsers: {}, mutuallyConnectedUsers: {}, isSelf: false }
  const broken = { ...good, uid: 'u-broken', nickname: 'broken', awarenessEpoch: 'no-epoch-json' }
  const users = new Map([[good.uid, good], [broken.uid, broken]])
  const target = document.createElement('ol')
  const other = document.createElement('ol')
  input.before(target)
  try {
    await Users.renderUserTableList(target, other, undefined, users, users, { timestamp: Date.now() - 1000, uid: 'nobody' }, false, null, false)
  } catch (error) {
    return { error: error.message.slice(0, 200) }
  }
  await new Promise(resolve => setTimeout(resolve, 3000))
  return { cards: Array.from(target.children).map(node => { const card = node.matches('chat-m-user') ? node : node.querySelector('chat-m-user'); return `${node.tagName.toLowerCase()}[uid=${node.getAttribute('uid')}]${card?.hasAttribute('is-up-to-date') ? ' up-to-date' : ''}${(card?.shadowRoot || card)?.querySelector?.('li') ? ' rendered' : ''}` }) }
})
console.log('list with broken epoch:', JSON.stringify(list))
await page.waitForTimeout(1000)
console.log('markers run:', JSON.stringify(await page.evaluate(() => self.__xss)))
await browser.close()
