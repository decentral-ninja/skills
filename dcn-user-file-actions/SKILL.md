---
name: dcn-user-file-actions
description: Pin, unpin, pause, resume, delete or restore a shared file on this device in decentral.ninja (DCN) as a user, like the controls in a file's v-webtorrent details; also waits until a file is downloaded. Use when a script, test or agent should keep, stop or drop a file.
---

# File actions

## Card

**Does:** pins, unpins, pauses, resumes, deletes or restores a shared file on this device. Also waits until a file is downloaded.
**Use when:** a script, test or agent should keep, stop or drop a file.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Wait for the file: `const { done, rendered, needsKey } = await waitFileDone(page, infoHash)` from `scripts/file-actions.mjs`.
3. Act: `await fileAction(page, infoHash, 'pin')`. Actions: `pin`, `unpin`, `pause`, `resume`, `delete`, `restore`.

**Expect:** `{ infoHash, pinned, paused, deleted }`, the state after the action.

**Fails when:** the message is not rendered and decrypted. `pin`, `unpin`, `pause`, `resume` also need the file loaded in its view.
**Note:** a pinned file stays through storage cleanups and message deletes. `restore` works right after `delete`.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-file-actions/tests/file-actions.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | from the file's `v-webtorrent` (`views/Webtorrent.js`) the same events its controls send, no clicks: `webtorrent-pin` `{ pinned, torrent }` (`:152`), `webtorrent-pause` `{ pause, torrent }` (`:138`), `webtorrent-deleted` `{ infoHash, deleted: true }` (`:213`), `webtorrent-add` `{ uid, timestamp, room, isSelf, torrentId, destroyOpts: { destroyStore: false }, force: true }` (`:232`) |
| Listen | `resolve` in the event's detail: c-webtorrent answers with the saved container (`controllers/Webtorrent.js:391`, `:394`, `:413`, `:419`, `:518`). Restore: the torrent's `ready`, then one `webtorrent-get-all-torrent-containers` |
| Result | `{ infoHash, pinned, paused, deleted }` |
| Options | `infoHash`, `action`: `pin` / `unpin` / `pause` / `resume` / `delete` / `restore` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { fileAction, waitFileDone } from './scripts/file-actions.mjs'

const { done, rendered, needsKey } = await waitFileDone(page, infoHash)
await fileAction(page, infoHash, 'pin')    // keep it through storage cleanups and message deletes
await fileAction(page, infoHash, 'delete')
```

## Notes

- The file view must exist (the message is rendered and decrypted); otherwise the skill rejects.
- `pin`, `unpin`, `pause`, `resume` need the torrent loaded in the view (`view.torrent`); otherwise the skill rejects.
- `restore` works right after `delete` (the event needs no rendered deleted state). The view renders `deleted` on its own about 1.3 s after the delete (probe 2026-12-21).
- No polling: the containers are OPFS files behind one lock per file (`controllers/Webtorrent.js:885`, `:970`); the skill reads once before and takes c-webtorrent's answer after.
- An action that is already the state does nothing and returns the state.
- `waitFileDone(page, infoHash)`: `{ done, rendered, needsKey }`; `rendered` lists the shown elements (e.g. `img`), `needsKey: true` when the view asks for the file's key.
- Test: `tests/file-actions.test.mjs` (local tracker; bob pins, pauses, resumes, unpins, deletes, restores, and after a reload the file is complete again).
