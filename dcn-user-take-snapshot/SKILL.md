---
name: dcn-user-take-snapshot
description: Take a snapshot of the active decentral.ninja (DCN) room, like chat-m-share-dialog before it shows a link, by dispatching `yjs-take-snapshot`; returns the room's `magnet`, `cid` and the new page URL. Use when a script, test or agent wants a link that also carries the room's history.
---

# Take a snapshot

| | |
|---|---|
| Dispatch | `yjs-take-snapshot` { resolve } on `chat-a-input` (`molecules/dialogs/ShareDialog.js:243`; c-event-driven-yjs `EventDrivenYjs.js:531`) |
| Listen | the `resolve`, then reads `magnet` / `cid` from `location.href` |
| Result | `{ magnet, cid, locationHref }` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { takeSnapshot } from './scripts/take-snapshot.mjs'

const { locationHref } = await takeSnapshot(page)   // the room link with magnet + cid
```

## Notes

- c-event-driven-yjs encodes the room's Yjs doc as `<room>.yjs`, seeds it over WebTorrent and IPFS (`webtorrent-seed`, `ipfs-seed`) and writes `magnet` and `cid` into the URL (`EventDrivenYjs.js:1085-1119`). The same Yjs state gives the same file, so an unchanged room gives the same `cid`.
- It calls `resolve` also when IPFS answered with an error (`:1112`); the skill then throws (no `magnet` / `cid` in the URL). Intended (Weedshaker 2026-12-23): no error detail, no waiting on IPFS retries.
- No keys inside: encrypted messages stay encrypted in the snapshot.
- To post the link: `dcn-user-share-room` (takes the snapshot itself for the active room).
- Test: `tests/take-snapshot.test.mjs`.
