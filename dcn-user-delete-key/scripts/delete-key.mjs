// User skill: delete keys. Dispatches `yjs-delete-key` { epochs, dispatch: true } with a resolve, as chat-m-keys-dialog does on close
// (molecules/dialogs/KeysDialog.js:67; c-keys: yjs controllers/Keys.js:200). Messages and files encrypted with a deleted key can't be read
// any more until the key comes back (a key request or a key file).

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below p-chat (chat-m-keys-dialog)
 * @param {{ epochs: string[], timeout?: number }} options
 * @return {Promise<{ deleted: string[] }>} the epochs c-keys reported as deleted
 */
export function deleteKeyInDcn (node, { epochs, timeout = 30000 }) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`delete-key: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  if (!Array.isArray(epochs) || !epochs.length) return Promise.reject(new Error('delete-key: epochs required'))
  return ask('yjs-delete-key', { epochs, dispatch: true }).then(async result => {
    if (result?.error) throw new Error(`delete-key: ${result.error}`)
    const left = await Promise.all(epochs.map(epoch => ask('yjs-get-key', { epoch })))
    if (left.some(Boolean)) throw new Error('delete-key: key still there after the delete')
    return { deleted: (result?.deleted || []).map(keyContainer => keyContainer.key.epoch) }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {string[]} epochs
 * @param {{ timeout?: number }} [options]
 */
export function deleteKey (page, epochs, options = {}) {
  return page.locator('chat-m-keys-dialog').evaluate(deleteKeyInDcn, { epochs, ...options })
}
