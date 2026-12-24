// User skill: change the room's default key (the key new messages and uploads are encrypted with), or unset it (send unencrypted).
// Dispatches `yjs-set-active-room-default-key` { epoch } as chat-m-keys-dialog's set / unset does (molecules/dialogs/KeysDialog.js:148),
// with a resolve and `dispatch: true` (c-keys `respond`, yjs controllers/Keys.js:130, :279: resolves and still sends `yjs-default-key`
// to the other views), then reads it back with `yjs-get-active-room-default-key`.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below p-chat (chat-m-keys-dialog)
 * @param {{ epoch: string, timeout?: number }} options epoch: a key the user holds; '' = no default key (unencrypted)
 * @return {Promise<{ epoch: string|null }>} the room's default key epoch after the change
 */
export function setDefaultKeyInDcn (node, { epoch, timeout = 30000 }) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`set-default-key: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  if (typeof epoch !== 'string') return Promise.reject(new Error('set-default-key: epoch must be a string (\'\' to unset)'))
  return (epoch ? ask('yjs-get-key', { epoch }) : Promise.resolve(true)).then(async keyContainer => {
    if (!keyContainer) throw new Error(`set-default-key: no key with epoch ${epoch}`)
    // dispatch: true, so c-keys also sends `yjs-default-key` to the other views (respond, Keys.js:279), as without a resolve
    await ask('yjs-set-active-room-default-key', { epoch, dispatch: true })
    const defaultKey = await ask('yjs-get-active-room-default-key')
    const result = { epoch: defaultKey?.key?.epoch || null }
    if (result.epoch !== (epoch || null)) throw new Error(`set-default-key: default key is ${result.epoch}, not ${epoch || 'none'}`)
    return result
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {string} epoch '' to unset
 * @param {{ timeout?: number }} [options]
 */
export function setDefaultKey (page, epoch, options = {}) {
  return page.locator('chat-m-keys-dialog').evaluate(setDefaultKeyInDcn, { epoch, ...options })
}
