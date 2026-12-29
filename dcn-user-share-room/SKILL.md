---
name: dcn-user-share-room
description: Get the share link of a decentral.ninja (DCN) room as a user, optionally posting another room's link into the current chat, like chat-m-share-dialog (snapshot of the active room first). Use when a script, test or agent should invite someone to a room.
---

# Share a room

## Card

**Does:** gets the share link of a room. It can also post another room's link into the current chat.
**Use when:** a script, test or agent should invite someone to a room.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Get the link: `const { link } = await shareRoom(page)` from `scripts/share-room.mjs`.
3. Another room's link, posted here: `shareRoom(page, { roomName, postToChat: true })`.

**Expect:** `{ roomName, link, posted }`.

**Warning:** anyone with the link can join the room and write into it, without a key (AGENTS.md section 3b → Bad actors). Encrypted messages stay unreadable to them.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-share-room/tests/share-room.test.mjs` → `ℹ fail 0`.
**More:** the details below. Open a link: `dcn-user-enter-room`.

## Details

| | |
|---|---|
| Dispatch | active room: `yjs-take-snapshot`, then `yjs-merge-active-room` { locationHref }, link = `location.href`; another room: its stored `locationHref` (`yjs-get-rooms`) (`molecules/dialogs/ShareDialog.js:243`). Posting: `chat-add` { input: { value: link }, clear: false } (`:53`). All on `chat-a-input` |
| Result | `{ roomName, link, posted }` |
| Options | `roomName` (default: the active room), `takeSnapshot` (default `true`), `postToChat` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { shareRoom } from './scripts/share-room.mjs'
import { enterRoom } from '../dcn-user-enter-room/scripts/enter-room.mjs'

const { link } = await shareRoom(alice.page)
await enterRoom(bob.page, link)
```

## Notes

- `postToChat` rejects for the active room, like the dialog (its link is the room itself).
- The snapshot (`yjs-take-snapshot`) puts the room's `magnet` and `cid` into the link; a new one is only taken when the room changed. No keys: encrypted messages stay encrypted in the snapshot and unreadable until a key request (`dcn-chat` chat-m-share-dialog.md).
- Test: `tests/share-room.test.mjs`.
