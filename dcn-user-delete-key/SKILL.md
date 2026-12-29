---
name: dcn-user-delete-key
description: Delete encryption keys in decentral.ninja (DCN) as a user, by dispatching `yjs-delete-key` like chat-m-keys-dialog. Messages and files encrypted with them become unreadable for this user until the key comes back. Use when a script, test or agent should drop keys.
---

# Delete keys

## Card

**Does:** deletes keys from this user's browser.
**Use when:** a script, test or agent should drop keys it no longer needs.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Delete: `const { deleted } = await deleteKey(page, [epoch])` from `scripts/delete-key.mjs`.

**Expect:** `{ deleted }`, the epochs that were deleted.

**Warning:** you can't undo this on this device. Messages and files encrypted with the key become unreadable for this user. The key comes back only by a key request or a key file. A deleted default key leaves the room without a default key.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-delete-key/tests/delete-key.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `yjs-delete-key` { epochs, dispatch: true, resolve } on `chat-m-keys-dialog` (`molecules/dialogs/KeysDialog.js:67`; `controllers/Keys.js:200`) |
| Result | `{ deleted }`: the epochs c-keys deleted |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b), with user confirmation |

## Example (Playwright)

```js
import { deleteKey } from './scripts/delete-key.mjs'

const { deleted } = await deleteKey(page, [epoch])
```

## Notes

- Not undoable on this device: the key comes back only by a key request or a key file.
- A deleted default key leaves the room without a default key.
- Test: `tests/delete-key.test.mjs`.
