// User skill: rename a key. Private name (only this user sees it) or public name (travels with the key when shared; own keys only).
// Dispatches `yjs-set-key-private-name` / `yjs-set-key-public-name` { epoch, propertyValue, adjustRandomNames: true } as
// chat-m-key-name-dialog does (molecules/dialogs/KeyNameDialog.js:24), with a resolve and `dispatch: true` (yjs controllers/Keys.js:187,
// :188, :279: resolves and still sends `yjs-key-property-modified` to the other views).

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below p-chat (chat-m-keys-dialog)
 * @param {{ epoch: string, name: string, which?: 'private'|'public', timeout?: number }} options
 * @return {Promise<{ epoch: string, publicName: string, privateName: string }>}
 */
export function renameKeyInDcn (node, { epoch, name, which = 'private', timeout = 30000 }) {
  const ask = (eventName, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`rename-key: no answer to ${eventName} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(eventName, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  if (!name) return Promise.reject(new Error('rename-key: empty name'))
  if (which !== 'private' && which !== 'public') return Promise.reject(new Error('rename-key: which is \'private\' or \'public\''))
  return ask('yjs-get-key', { epoch }).then(before => {
    if (!before) throw new Error(`rename-key: no key with epoch ${epoch}`)
    // like the UI: the public name is editable only on own keys (chat-a-key-name, atoms/keyName/Key.js:336); c-keys itself doesn't check
    if (which === 'public' && !before.private?.origin?.self) throw new Error('rename-key: the public name belongs to the key\'s creator, rename the private name')
    // dispatch: true, so c-keys also sends `yjs-key-property-modified` to the other views (respond, Keys.js:279), as without a resolve
    return ask(`yjs-set-key-${which}-name`, { epoch, propertyValue: name, adjustRandomNames: true, dispatch: true })
  }).then(async result => {
    if (result?.error) throw new Error(`rename-key: ${result.error}`)
    const keyContainer = await ask('yjs-get-key', { epoch })
    if (!keyContainer) throw new Error(`rename-key: no key with epoch ${epoch}`)
    return { epoch, publicName: keyContainer.public?.name, privateName: keyContainer.private?.name }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {string} epoch
 * @param {string} name
 * @param {{ which?: 'private'|'public', timeout?: number }} [options]
 */
export function renameKey (page, epoch, name, options = {}) {
  return page.locator('chat-m-keys-dialog').evaluate(renameKeyInDcn, { epoch, name, ...options })
}
