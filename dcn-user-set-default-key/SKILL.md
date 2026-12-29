---
name: dcn-user-set-default-key
description: Change or unset the default key of a decentral.ninja (DCN) room as a user (the key new messages and uploads are encrypted with), by dispatching `yjs-set-active-room-default-key` like chat-m-keys-dialog. Use when a script, test or agent should switch encryption on, off or to another key.
---

# Set the room's default key

## Card

**Does:** sets or unsets the room's default key. New messages and uploads are encrypted with it.
**Use when:** a script, test or agent should switch encryption on, off or to another key.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Set: `await setDefaultKey(page, epoch)` from `scripts/set-default-key.mjs`. You must hold the key.
3. Unset (send plain): `await setDefaultKey(page, '')`.

**Expect:** `{ epoch }`. `null` means no default key: messages go out plain.

**Warning:** the default key is per room. A room you just opened has none, even if you hold keys. Everything goes out plain until you set it. Set it right after you open a room that should be encrypted.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-set-default-key/tests/set-default-key.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `yjs-get-key` { epoch } (the user must hold it), then `yjs-set-active-room-default-key` { epoch, dispatch: true, resolve } on `chat-m-keys-dialog` (`molecules/dialogs/KeysDialog.js:148`; `controllers/Keys.js:130`) |
| Listen | reads back with `yjs-get-active-room-default-key` |
| Result | `{ epoch }`; `null` = no default key (messages go out unencrypted) |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b), with user confirmation |

## Example (Playwright)

```js
import { setDefaultKey } from './scripts/set-default-key.mjs'

await setDefaultKey(page, epoch) // encrypt with this key
await setDefaultKey(page, '')    // unencrypted
```

## Notes

- `dispatch: true` keeps the `yjs-default-key` broadcast for the other views (c-keys `respond` only resolves without it, `Keys.js:279`).
- **The default key is per room:** it is stored on the room's entry (`merge-active-room` { `defaultKey` }, yjs `controllers/Keys.js:370-381`), while the keys themselves are per origin (`chat-keys`). So a room you just opened or joined has none, even if you hold keys, and everything goes out plain. Set it right after opening a room that should be encrypted; then messages and uploads are encrypted without naming a key each time (seen 2026-12-26: posts in a new admin room would have gone out plain).
- One message can still pick its own key: `dcn-user-send-message` `encrypt` / `noDefaultEncryption`.
- Test: `tests/set-default-key.test.mjs`.
