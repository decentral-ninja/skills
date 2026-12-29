---
name: dcn-user-set-room-aka
description: Set or clear the aka name of a decentral.ninja (DCN) room as a user (a local alias shown instead of the room name), like chat-m-room-name-aka-dialog: `yjs-merge-room` plus `room-name-aka`. Use when a script, test or agent should label a room on this device.
---

# Set a room's aka name

## Card

**Does:** sets or clears a room's aka name: a local label shown instead of the room name.
**Use when:** a script, test or agent should label a room on this device.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Set: `await setRoomAka(page, 'Team chat')` from `scripts/set-room-aka.mjs`. Another room: give `roomName`. Clear: `''`.

**Expect:** `{ roomName, aka }`.

**Note:** only on this device. Other users don't see the aka. The skill rejects unknown rooms.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-set-room-aka/tests/set-room-aka.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `yjs-merge-room` { key: roomName, value: { aka } } (c-rooms stores it) and `room-name-aka` { key, aka } (room title and names update) on `chat-m-rooms` (`molecules/dialogs/RoomNameAkaDialog.js:19`) |
| Listen | reads back with `yjs-get-specific-room` |
| Result | `{ roomName, aka }` |
| Options | `roomName` (default: the active room); `aka: ''` clears it |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { setRoomAka } from './scripts/set-room-aka.mjs'

await setRoomAka(page, 'Team chat')
```

## Notes

- Local only: other users don't see the aka.
- Rejects an unknown room. A fresh room is stored a moment after `yjs-load`; `openRoom` waits for it (`waitRoomStored`).
- Test: `tests/set-room-aka.test.mjs`.
