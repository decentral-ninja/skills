---
name: dcn-user-delete-room
description: Delete visited decentral.ninja (DCN) rooms from this device as a user (room list entry and local data), like chat-m-rooms' dialog: unsubscribe notifications, `yjs-delete-room`, request notifications. Not the active room. Use when a script, test or agent should clean up rooms.
---

# Delete rooms

## Card

**Does:** deletes visited rooms from this device: the room list entry and the local data.
**Use when:** a script, test or agent should clean up old rooms.

**Run:**
1. Open a room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Delete: `await deleteRoom(page, ['chat-old-room'])` from `scripts/delete-room.mjs`.

**Expect:** `{ deleted }`, the rooms that were deleted.

**Note:** only this device. Other users keep the room. The skill rejects the active room and unknown rooms. The room's files go too, except pinned files and files used in another room.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-delete-room/tests/delete-room.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | per room `yjs-unsubscribe-notifications` { room, locationHref }, then `yjs-delete-room` { names } (c-rooms removes them from `chat-rooms`, deletes their IndexedDB), then `yjs-request-notifications`, on `chat-m-rooms` (`molecules/Rooms.js:576`) |
| Result | `{ deleted }` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b), with user confirmation |

## Example (Playwright)

```js
import { deleteRoom } from './scripts/delete-room.mjs'

await deleteRoom(page, ['chat-old-room'])
```

## Notes

- Rejects the active room (its entry is disabled in the dialog) and unknown rooms.
- Only this device: other users keep the room. Its files go too, unless a file is pinned or also used in another room: then only that room's `added` entries go and a running torrent is saved paused (`webtorrent` `src/controllers/Webtorrent.js:537`, since `e322fa7`; `dcn-files` c-webtorrent.md). Test: `tests/delete-room.test.mjs` (active / unknown room rejected; a pinned file survives the delete of its only room, an unpinned one goes).
- Test: `tests/delete-room.test.mjs`.
