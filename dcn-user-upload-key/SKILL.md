---
name: dcn-user-upload-key
description: Add a key to decentral.ninja (DCN) from a key file, like "Upload key textfile" in chat-m-keys-dialog, read from disk straight into the browser (the skill never holds the file text in Node). Use when a script, test or agent got a key file and should read the messages and files encrypted with it.
---

# Upload a key file

## Card

**Does:** adds a key from a key file, straight from disk into the browser. Your Node code never holds the file text.
**Use when:** you got a key file and should read the messages and files encrypted with it.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Upload: `const { epoch, isDefault } = await uploadKey(page, '/path/to/key-file')` from `scripts/upload-key.mjs`.

**Expect:** `{ epoch, publicName, privateName, isDefault }`. A broken file gives an error message.

**Warning:** upload only key files you trust. The skill skips the key whitelist and keeps what the file claims about the key.
**Note:** in a room without a default key, the uploaded key becomes the default. Unset it with `dcn-user-set-default-key`.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-upload-key/tests/upload-key.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `yjs-get-active-room-default-key`, then `yjs-set-key` { keyContainer: <file text>, dispatch: true, acceptAnyKey: true, setActiveRoomDefaultKey: <room has no default key> }, the same detail as `molecules/dialogs/KeysDialog.js:109` |
| Listen | `yjs-new-key` on the `globalEventTarget` (c-keys, `controllers/Keys.js:134`) |
| Result | `{ epoch, publicName, privateName, isDefault }`; an error message on a broken file, never the container |
| Runtimes | Playwright only (file from disk). Iframe: never (a foreign page must not slip keys in) |

## Example (Playwright)

```js
import { uploadKey } from './scripts/upload-key.mjs'

const { epoch, isDefault } = await uploadKey(page, '/home/me/keys/decentral-ninja-key_team')
```

## Notes

- **Only upload files you trust**: `acceptAnyKey: true` skips the key whitelist (an upload is the user's own choice), and c-keys keeps the `private` part the file brings, e.g. a claimed `origin.self` (`dcn-crypto-keys` chat-m-key.md: Trust in `private`).
- In a room without a default key, the uploaded key becomes the default (like `KeysDialog.js:114`): new messages are then encrypted with it. Unset with `dcn-user-set-default-key`.
- How the file gets in: the skill makes its own detached `<input type=file>` (never added to DCN's DOM), Playwright's `setInputFiles` puts the file in, the in-page part reads it with `file.text()`. The Playwright driver reads the file from disk (as it did with the dialog's file chooser); the skill's Node code never holds the text.
- No dialog, no click: the keys dialog stays closed; DCN's dialog only updates its cards the next time it opens.
- DCN's dialog decides "no default key" from its rendered cards (`KeysDialog.js:114`); the skill asks c-keys (`yjs-get-active-room-default-key`), same answer without the dialog.
- Test: `tests/upload-key.test.mjs` (alice downloads her key file, bob uploads it and decrypts her message; a broken file is refused).
