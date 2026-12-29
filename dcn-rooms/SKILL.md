---
name: dcn-rooms
description: decentral.ninja (DCN) room list in localStorage. c-rooms (chat-rooms, yjs-get-rooms, yjs-get-active-room, yjs-merge-active-room, yjs-merge-room, yjs-delete-room; per room: providers, keyPair, defaultKey, aka) and the rooms dialog. Use for known rooms, data saved per room, or deleting a room.
metadata:
  dcn-version: 2.5.14
---

# DCN rooms: c-rooms

## Card

**Does:** documents DCN's room list: the controller `c-rooms` (every visited room, in `localStorage` `chat-rooms`) and the room views.
**Use when:** you change or need to understand known rooms, the data saved per room, or deleting a room.

**Find:**
- Room list, room object fields, read and merge events: `references/c-rooms.md`.
- Rooms dialog (enter, list, share, aka, delete): `references/chat-m-rooms.md`.
- Title, name, aka dialog: `references/chat-a-room-title.md`, `references/chat-a-room-name.md`, `references/chat-m-room-name-aka-dialog.md`.

**Key facts:**
- Only `c-rooms` touches `chat-rooms`. Everyone else uses the `yjs-*-room(s)` events.
- The default key and the room's key pair are saved per room.
- Room names are secret: a room name is the access to the room.

**Do it as a user:** `dcn-user-enter-room`, `dcn-user-delete-room`, `dcn-user-set-room-aka`.
**Check:** claims against the code.
**More:** the details below.

## Details

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-rooms` | `p-chat` | Keeps every room the browser has visited in `localStorage` `chat-rooms` (through `c-storage`) and lets other components read and merge into it | `references/c-rooms.md` |
| `chat-a-room-title` | header (`p-chat`) | Current room name and aka as header title; click → `open-room` | `references/chat-a-room-title.md` |
| `chat-a-room-name` | rooms list, key cards, provider cards | Room name as link, with its aka | `references/chat-a-room-name.md` |
| `chat-m-room-name-aka-dialog` | `chat-m-rooms` | Sets a room's local aka name (`yjs-merge-room`) | `references/chat-m-room-name-aka-dialog.md` |
| `chat-m-rooms` | header (`p-chat`) | Rooms dialog: enter a room by name or link, random room name, list of visited rooms with notifications, share, aka, delete; first-room dialog without a room | `references/chat-m-rooms.md` |

Key facts:

- One object per room name: `{ [room]: roomObject }`. "Active room" = the room of this `p-chat` (from `yjs-get-room`).
- Read: `yjs-get-rooms` (all, the `c-storage` answer `{ key, value, … }`), `yjs-get-active-room`, `yjs-get-specific-room`. Write: `yjs-merge-active-room`, `yjs-merge-unique-active-room` (unique arrays), `yjs-merge-room` (any room).
- Only `c-rooms` touches the storage key `chat-rooms`; everyone else uses the `yjs-*-room(s)` events.
- Room names are secret (they are the access to the room); see `dcn-notifications`.
- `yjs-delete-room` removes the entry and the room's IndexedDB database, then dispatches `yjs-deleted-room` (`c-webtorrent` cleans up the room's torrents).

## Further docs

- Source repo: https://github.com/Weedshaker/event-driven-web-components-yjs
- `localStorage`: https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage
- `IDBFactory.deleteDatabase`: https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/deleteDatabase
- `visibilitychange`: https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event
