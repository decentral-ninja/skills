---
name: dcn-user-rename-key
description: Rename an encryption key in decentral.ninja (DCN) as a user, private name (only this user sees it) or public name (travels with the key, own keys only), by dispatching `yjs-set-key-private-name` / `yjs-set-key-public-name` like chat-m-key-name-dialog. Use when a script, test or agent should label keys.
---

# Rename a key

| | |
|---|---|
| Dispatch | `yjs-set-key-private-name` or `yjs-set-key-public-name` { epoch, propertyValue, adjustRandomNames: true, dispatch: true, resolve } on `chat-m-keys-dialog` (`molecules/dialogs/KeyNameDialog.js:24`; `controllers/Keys.js:187`, `:188`) |
| Result | `{ epoch, publicName, privateName }` |
| Options | `which`: `'private'` (default) or `'public'` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { renameKey } from './scripts/rename-key.mjs'

await renameKey(page, epoch, 'team key', { which: 'public' })
```

## Notes

- `dispatch: true` keeps the `yjs-key-property-modified` broadcast, so the keys dialog and the messages show the new name.
- The public name is editable only on own keys (`private.origin.self`), like in the UI (`atoms/keyName/Key.js:336`); the skill rejects it for received keys. c-keys itself doesn't check.
- Test: `tests/rename-key.test.mjs`.
