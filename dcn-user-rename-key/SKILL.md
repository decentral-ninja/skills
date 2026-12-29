---
name: dcn-user-rename-key
description: Rename an encryption key in decentral.ninja (DCN) as a user, private name (only this user sees it) or public name (travels with the key, own keys only), dispatching `yjs-set-key-private-name` / `yjs-set-key-public-name` like chat-m-key-name-dialog. Use when a script, test or agent should label keys.
---

# Rename a key

## Card

**Does:** renames a key. The private name only you see. The public name travels with the key.
**Use when:** a script, test or agent should label keys.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Rename: `await renameKey(page, epoch, 'team key', { which: 'public' })` from `scripts/rename-key.mjs`. `which`: `'private'` (default) or `'public'`.

**Expect:** `{ epoch, publicName, privateName }`.

**Note:** the public name works only on your own keys. The skill rejects it for received keys.
**Names:** an agent sets both names to `<nickname>-<context>`, e.g. `🤖{AI}-Bob-handover`. Others see the public one.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-rename-key/tests/rename-key.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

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
