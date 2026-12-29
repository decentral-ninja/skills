---
name: dcn-user-enter-room
description: Go to another decentral.ninja (DCN) room as a user, by name or share link, like chat-m-rooms' "enter": `yjs-set-room` for the first room, later rooms through the URL (history.pushState); waits until the room is loaded. Use when a script, test or agent should switch rooms without a page reload.
---

# Enter a room

## Card

**Does:** switches to another room, by name or share link, without a page reload. Waits until the room is loaded.
**Use when:** a script, test or agent should go to another room in the same page.

**Run:**
1. Open a room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Switch: `await enterRoom(page, 'my-other-room')` from `scripts/enter-room.mjs`. A share link from `dcn-user-share-room` works too.

**Expect:** `{ room, locationHref, how }`. `how` is `'already'` (you are in that room), `'set-room'` or `'url'`.

**After the switch:** the chat views may be new elements. Find them again before the next step (the skill wrappers do this).

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-enter-room/tests/enter-room.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Check | `yjs-get-room` first: the room of a page session is set once, then read only |
| Dispatch | No room set yet (`room.done` false) and a name: `yjs-set-room` { room } (`molecules/Rooms.js:181`). Else: `history.pushState` (`Rooms.js:167`, `:178`), which the router proxies (`Router.js:167`); a name gets the `chat-` prefix and replaces the `room` param (drops `magnet` / `cid`), a share link is pushed with the origin replaced |
| Listen | `yjs-load` with this room on `document` (url: the page's new `c-event-driven-yjs`, `EventDrivenYjs.js:1015`), or the room Promise resolving (set-room, same element) |
| Result | `{ room, locationHref, how }`, `how`: `'already'` (that room is set), `'set-room'`, `'url'` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b), with user confirmation |

## Example (Playwright)

```js
import { enterRoom } from './scripts/enter-room.mjs'

await enterRoom(page, 'my-other-room')   // or a share link from dcn-user-share-room
```

## The room is set once per page session

`c-event-driven-yjs` takes the room once and keeps it read only (`EventDrivenYjs.js:288`). Usually it comes from the URL `room` param at start (`:293`), else from the `room` option / attribute (`:294`, `:296`), else it waits for `yjs-set-room` (`:512`) or a pushed URL with a `room` param (`:397`). So:
- `yjs-set-room` only works while no room is set (a page opened without `room`); after that it changes nothing.
- Another room = another URL: `history.pushState` like chat-m-rooms; the router re-creates the chat route with the new room.

The skill checks `yjs-get-room` first and picks the way (see `how`). It never clicks and never fills chat-m-rooms' input (its `submit-room-name` reads the name from an input element, `Rooms.js:161`).

## Notes

- The chat views may be re-created on the change: locate them again after it (the Playwright wrappers do).
- The share link's origin is replaced by the current one, so a link from decentral.ninja opens on a local DCN too.
- Test: `tests/enter-room.test.mjs` (by name through the URL, `already` for the same room; a page opened without a room: first room by `yjs-set-room`, written into the URL, the next one through the URL). Share links: `dcn-user-share-room`'s test.
