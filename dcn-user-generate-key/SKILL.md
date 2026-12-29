---
name: dcn-user-generate-key
description: Generate a new encryption key in decentral.ninja (DCN) as a user, optionally as the room's default key, by dispatching `yjs-set-new-key` like chat-m-keys-dialog's "add key". Returns only epoch and names, never the key. Use when a script, test or agent needs a key to encrypt messages or files.
---

# Generate a key

## Card

**Does:** makes a new encryption key, optionally as the room's default key.
**Use when:** a script, test or agent needs a key to encrypt messages or files.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Make it: `const { epoch } = await generateKey(page, { setActiveRoomDefaultKey: true })` from `scripts/generate-key.mjs`.
3. With `setActiveRoomDefaultKey: true`, new messages and uploads in this room are encrypted with it.

**Expect:** `{ epoch, publicName, privateName, isDefault }`. Never the key itself.

**Share it:** others get the key only by a key request (`dcn-user-request-key`, then `dcn-user-answer-key-request`).
**Names:** an agent's keys start with its nickname, e.g. `🤖{AI}-Bob-handover` (`dcn-user-rename-key`).

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-generate-key/tests/generate-key.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `yjs-set-new-key` { setActiveRoomDefaultKey, acceptAnyKey: true, dispatch: true, resolve } on `chat-m-keys-dialog` (`molecules/dialogs/KeysDialog.js:85`; c-keys `controllers/Keys.js:133`) |
| Result | `{ epoch, publicName, privateName, isDefault }` |
| Options | `setActiveRoomDefaultKey`: new messages and uploads in this room are encrypted with it |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b), with user confirmation |

## Example (Playwright)

```js
import { generateKey } from './scripts/generate-key.mjs'

const { epoch } = await generateKey(page, { setActiveRoomDefaultKey: true })
// now sendMessage / uploadFiles encrypt with it
```

## Notes

- `dispatch: true`: c-keys resolves and still broadcasts `yjs-new-key`, so the open views (keys dialog, messages, files) learn the key.
- The key container holds the private JWK; it stays in DCN (`dcn-core`: Core rule).
- Others get the key only through a key request (`dcn-user-request-key`, `dcn-user-answer-key-request`).
- Test: `tests/generate-key.test.mjs`.
