// User skill: change the own nickname in the room. Dispatches `yjs-set-nickname` { nickname } as chat-m-nick-name-dialog does
// (molecules/dialogs/NickNameDialog.js:29), WITHOUT a resolve: c-users then answers with the `yjs-nickname` event, which c-chat needs for the
// nickname of the next messages (controllers/Chat.js:320). With a resolve, c-users only resolves and nobody else learns the new nickname
// (yjs controllers/Users.js:326). Listens for `yjs-nickname` on the globalEventTarget.
// c-users only stores the nickname when the own user entry exists already (Users.js:324), but answers `yjs-nickname` either way: right
// after the page load (slow under load) the nickname got lost silently. So after `yjs-nickname` the skill checks `yjs-get-nickname`
// (with resolve: no event to others) and sets it again until it is stored (dcn-users c-users.md: Mismatches).
// Not covered: "Set as default proposed nickname?" is a direct localStorage write in the dialog (NickNameDialog.js:38), no event.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-users (chat-m-nick-name-dialog)
 * @param {{ nickname: string, timeout?: number }} options
 * @return {Promise<{ nickname: string, attempts: number }>}
 */
export function setNicknameInDcn (node, { nickname, timeout = 30000 }) {
  if (!nickname) return Promise.reject(new Error('set-nickname: empty nickname'))
  const globalEventTarget = self.Environment?.activeRoute || document.body
  const until = Date.now() + timeout
  const dispatch = (name, detail) => node.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, cancelable: true, composed: true }))
  // one set: resolves on the matching yjs-nickname
  const setOnce = () => new Promise((resolve, reject) => {
    const listener = event => {
      if (event.detail?.nickname !== nickname) return
      clearTimeout(timer)
      globalEventTarget.removeEventListener('yjs-nickname', listener)
      resolve()
    }
    const timer = setTimeout(() => {
      globalEventTarget.removeEventListener('yjs-nickname', listener)
      reject(new Error(`set-nickname: no yjs-nickname "${nickname}" within ${timeout} ms`))
    }, Math.max(0, until - Date.now()))
    globalEventTarget.addEventListener('yjs-nickname', listener)
    dispatch('yjs-set-nickname', { nickname })
  })
  const stored = () => new Promise(resolve => dispatch('yjs-get-nickname', { resolve })).then(result => result?.nickname === nickname && !result.isRandom)
  return (async () => {
    for (let attempts = 1; ; attempts++) {
      await setOnce()
      if (await stored()) return { nickname, attempts }
      if (Date.now() > until) throw new Error(`set-nickname: "${nickname}" not stored within ${timeout} ms (own user entry missing?)`)
      await new Promise(resolve => setTimeout(resolve, 300))
    }
  })()
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {string} nickname
 * @param {{ timeout?: number }} [options]
 */
export function setNickname (page, nickname, options = {}) {
  return page.locator('chat-m-nick-name-dialog').evaluate(setNicknameInDcn, { nickname, ...options })
}
