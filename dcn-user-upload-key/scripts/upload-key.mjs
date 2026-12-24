// User skill: add a key from a key file (one from dcn-user-download-key or the download icon), like "Upload key textfile" in
// chat-m-keys-dialog (molecules/dialogs/KeysDialog.js:100): file → FileReader → `yjs-set-key` { keyContainer: <file text>, dispatch: true,
// acceptAnyKey: true, setActiveRoomDefaultKey: true when the room has no default key yet } (:109). c-keys answers with `yjs-new-key`
// (yjs controllers/Keys.js:134): `newKey` or an error. No dialog, no click on DCN's UI.
// The file goes from disk into the page through the skill's own detached `<input type=file>` (Playwright's setInputFiles: the Playwright
// driver reads the file, as it did with the dialog's file chooser); the skill's code never holds the file text in Node and never returns it
// (dcn-core: Core rule). Playwright only; never in the iframe runtime.
// A key file brings its own `private` part, which c-keys keeps (chat-m-key.md: Trust in `private`): only upload files you trust.

/**
 * Runs inside DCN (page context, no imports): reads the file from the given input and adds it by event.
 * @param {HTMLElement} node a view below c-keys
 * @param {{ input: HTMLInputElement, timeout?: number }} options input: the skill's own file input with the key file set
 * @return {Promise<{ epoch: string, publicName: string, privateName: string, isDefault: boolean }>}
 */
export function uploadKeyInDcn (node, { input, timeout = 30000 }) {
  const ask = (name, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`upload-key: no answer to ${name} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(name, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  const file = input?.files?.[0]
  if (!file) return Promise.reject(new Error('upload-key: no file'))
  const globalEventTarget = self.Environment?.activeRoute || document.body
  return Promise.all([file.text(), ask('yjs-get-active-room-default-key')]).then(([keyContainer, defaultKey]) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      globalEventTarget.removeEventListener('yjs-new-key', listener)
      reject(new Error(`upload-key: no key added within ${timeout} ms`))
    }, timeout)
    // listen to the broadcast (dispatch: true) instead of resolve, so other views see it too (no swallowed broadcast)
    const listener = event => {
      clearTimeout(timer)
      globalEventTarget.removeEventListener('yjs-new-key', listener)
      // never pass the container on: on an error it is the file's content
      if (event.detail?.error || !event.detail?.newKey?.key?.epoch) return reject(new Error(`upload-key: ${event.detail?.message || 'not added'}`))
      const { newKey } = event.detail
      ask('yjs-get-active-room-default-key').then(nowDefault => resolve({
        epoch: newKey.key.epoch,
        publicName: newKey.public?.name,
        privateName: newKey.private?.name,
        isDefault: nowDefault?.key?.epoch === newKey.key.epoch
      }), reject)
    }
    globalEventTarget.addEventListener('yjs-new-key', listener)
    node.dispatchEvent(new CustomEvent('yjs-set-key', {
      detail: { dispatch: true, keyContainer, setActiveRoomDefaultKey: !defaultKey, acceptAnyKey: true },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  }))
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {string} path the key file
 * @param {{ timeout?: number }} [options]
 */
export async function uploadKey (page, path, { timeout = 30000 } = {}) {
  if (!path) throw new Error('upload-key: path required')
  // the skill's own input, never attached to DCN's DOM
  const input = await page.evaluateHandle(() => Object.assign(document.createElement('input'), { type: 'file' }))
  try {
    await input.setInputFiles(path)
    return await page.locator('chat-m-keys-dialog').evaluate(uploadKeyInDcn, { input, timeout })
  } finally {
    await input.dispose()
  }
}
