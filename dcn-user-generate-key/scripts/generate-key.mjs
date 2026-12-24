// User skill: generate a new encryption key. Dispatches `yjs-set-new-key` with a resolve, as chat-m-keys-dialog's "add key" does
// (molecules/dialogs/KeysDialog.js:85); c-keys answers through `respond` (yjs controllers/Keys.js:133).
// Returns only the epoch and names, never the key container: it holds the private JWK (dcn-core: Core rule).

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below p-chat (chat-m-keys-dialog)
 * @param {{ setActiveRoomDefaultKey?: boolean, timeout?: number }} [options] setActiveRoomDefaultKey: the new key encrypts the room's new messages
 * @return {Promise<{ epoch: string, publicName: string, privateName: string, isDefault: boolean }>}
 */
export function generateKeyInDcn (node, { setActiveRoomDefaultKey = false, timeout = 30000 } = {}) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`generate-key: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  return ask('yjs-set-new-key', { setActiveRoomDefaultKey, acceptAnyKey: true, dispatch: true }).then(async result => {
    if (result?.error || !result?.newKey?.key?.epoch) throw new Error(`generate-key: ${result?.error || 'no new key'}`)
    const defaultKey = await ask('yjs-get-active-room-default-key')
    return {
      epoch: result.newKey.key.epoch,
      publicName: result.newKey.public?.name,
      privateName: result.newKey.private?.name,
      isDefault: defaultKey?.key?.epoch === result.newKey.key.epoch
    }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {{ setActiveRoomDefaultKey?: boolean, timeout?: number }} [options]
 */
export function generateKey (page, options = {}) {
  return page.locator('chat-m-keys-dialog').evaluate(generateKeyInDcn, options)
}
