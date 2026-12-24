// Does escapeHTML at write time + template.content.textContent at read time give back the exact original string?
// Also: nested templates (wct-load-template-tag), and a serialize/re-parse step (innerHTML of the outer template).
// Result 2026-12-11 (Chromium 159): all true, 0 elements created. See vm_work/skills/xss-todo.md.
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chromium' })
const page = await browser.newPage()
await page.setContent('<!doctype html><body></body>')
const result = await page.evaluate(() => {
  // same as event-driven-web-components-prototypes/src/helpers/Helpers.js escapeHTML (full)
  const escapeHTML = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\//g, '&#x2F;')
  const samples = [
    { text: 'a & b < c > d " e \' f / g', nickname: "O'Neil \"x\"" },
    { text: 'magnet:?xt=urn:btih:abc&dn=file.jpg&tr=wss%3A%2F%2Fx&key-epoch=1' },
    { text: 'already &amp; &lt;b&gt; &#39; &quot; entities' },
    { text: "</template><iframe srcdoc='&lt;svg onload=alert(1)&gt;'></iframe>" },
    { text: '<template>nested</template> and <script>x</script> and \\" backslash' },
    { text: 'emoji 😃 umlaut äöü newline\nline2 tab\tend' }
  ]
  return samples.map(sample => {
    const json = JSON.stringify(sample)
    // 1. single template, like <chat-m-message><template>…</template></chat-m-message>
    const div = document.createElement('div')
    div.innerHTML = `<x-el><template>${escapeHTML(json)}</template></x-el>`
    const single = div.querySelector('template').content.textContent
    // 2. nested, like wct-load-template-tag > template > chat-m-message > template, read after cloning the outer content
    const div2 = document.createElement('div')
    div2.innerHTML = `<x-load><template><x-el><template>${escapeHTML(json)}</template></x-el></template></x-load>`
    const clone = div2.querySelector('template').content.cloneNode(true)
    const nested = clone.querySelector('template').content.textContent
    // 3. nested, outer template serialized (innerHTML) and re-parsed
    const div3 = document.createElement('div')
    div3.innerHTML = div2.querySelector('template').innerHTML
    const reparsed = div3.querySelector('template').content.textContent
    return {
      single: single === json,
      nested: nested === json,
      reparsed: reparsed === json,
      parsed: JSON.stringify(JSON.parse(single)) === json,
      elementsCreated: div.querySelector('template').content.querySelectorAll('*').length
    }
  })
})
console.log(JSON.stringify(result, null, 1))
await browser.close()
