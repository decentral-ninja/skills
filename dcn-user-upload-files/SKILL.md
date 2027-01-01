---
name: dcn-user-upload-files
description: Share files in a decentral.ninja (DCN) room as a user (WebTorrent + IPFS), encrypted with the room's default key or a chosen key, or plain, like chat-m-upload-dialog (`chat-input-upload` on chat-a-input), and send the magnet link as a message. Use when a script, test or agent should share a file.
---

# Upload files

## Card

**Does:** shares files in a room and posts their link as a message. Encrypted with the room's default key, a chosen key, or plain.
**Use when:** a script, test or agent should share a file.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Upload: `await uploadFiles(page, [{ name, type, content }], { text: 'caption' })` from `scripts/upload-files.mjs`. `content` is the file's bytes.
3. Keep the page open until others have the file.

**Expect:** `{ magnet, infoHash, cid, keyEpoch, timestamp, states }`.

**Key choice:** `encrypt: true` (default): the room's default key, plain if there is none. `encrypt: false`: plain. `encrypt: '<epoch>'`: that key.
**Warning:** a plain file is public for anyone with its link. Never upload a secret plain.
**A file for a guest without the room key:** don't give the room key. Use a new key just for that guest. See Encryption below.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-upload-files/tests/upload-files.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `chat-input-upload` { files, encrypt, text, send, pause, webtorrentTrackers, ipfsTrackers, resolve, callback } on `chat-a-input` (`molecules/dialogs/UploadDialog.js:142`; `atoms/Input.js:70` → `uploadFiles` `:567`) |
| Listen | `resolve`: the magnet link + text; `callback`: upload states; with `send`: `yjs-chat-update` holds the own message |
| Result | `{ magnet, infoHash, cid, keyEpoch, timestamp, states }`; `timestamp` `null` without `send`. No result (e.g. `error-encryption`: no OPFS in Private Browsing, `atoms/Input.js:632-639`, `:670-671`) → rejects at once with `no result (states: …)`, the error text included |
| Options | `encrypt` (default `true`: the room's default key, none = plain; `false`: plain; `'<epoch>'`: that key), `text`, `send` (default `true`), `pause`, `webtorrentTrackers`, `ipfsTrackers`, `timeout` (default 120 s) |
| Runtimes | Playwright: yes (files as `{ name, type, content }`, sent as base64). Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { readFile } from 'node:fs/promises'
import { uploadFiles } from './scripts/upload-files.mjs'

const { infoHash, keyEpoch } = await uploadFiles(page, [
  { name: 'photo.png', type: 'image/png', content: await readFile('photo.png') }
], { text: 'the photo' })
// keep the page open: it seeds until others have the file
```

## Encryption

- File content and file name use the upload's key (`keyEpoch`, in the magnet as `key-epoch` + `iv`). The message with the magnet is sent like a typed one (`atoms/Input.js:727`, `:730`), so its text uses the room's default key.
- `encrypt: true` with a default key: both use the same key. Someone without it gets the message encrypted: no magnet, no file view, until a key request (`dcn-user-request-key`).
- `encrypt: '<epoch>'` other than the default key (or no default key): the message is readable, the file view shows "request key" (`waitFileDone` → `needsKey`, `dcn-user-file-actions`).
- **One file for someone without the room's key** (e.g. a guest in a keyed room): the room key opens every message encrypted with it, past and future, and can't be taken back (AGENTS.md 3b, step 7), so handing it over for one file gives far more than the file; that stays the key holders' decision. Above all a key with a role (e.g. an agent's admin key, `dcn-workflow-agent-room`): use a new key just for the talk with that guest, or plain if the data isn't sensitive. Lighter ways, both with `send: false` and an own `chat-add` (`dcn-chat` → `references/chat-a-input.md`: Script route; with `send: true` the link message gets the room's default key, `Input.js:730`, and the guest sees nothing):
  - a new key just for this (`dcn-user-generate-key`, not as room default): upload with `encrypt: '<its epoch>'`, post the link with `chat-add` { `encrypt: '<its epoch>'` } (the guest requests the key on it) or plain, and share that key with the guest (`dcn-user-answer-key-request`). The file stays encrypted on WebTorrent / IPFS.
  - plain: `encrypt: false`, post with `chat-add` { `noDefaultEncryption: true` } (`controllers/Chat.js:164`). Simplest, but the file is public for anyone with its infoHash / CID: only for data that isn't sensitive.

## Notes

- The uploader must stay online until a peer or an IPFS gateway has the file.
- Without a reachable IPFS gateway the file goes over WebTorrent only (`cid` may still be set, computed locally). Unreachable gateways cause DCN page errors (`dcn-files` c-ipfs.md: Mismatches).
- The magnet is written into the user's textarea before sending (`Input.js:717`): text the user typed there goes out with it.
- Several bigger files (e.g. 3 × 2 MB PDFs): the uploader's torrent can get destroyed while it loads (`dcn-chat` chat-a-input.md: Mismatches). Small files and single files are not affected.
- Test: `tests/upload-files.test.mjs` (local tracker: plain upload of two files, bob downloads and renders the image; encrypted with alice's default key: alice renders it, bob can't read the message and gets no file view; no default key, file encrypted with a chosen key: bob reads the message, his file view needs the key).
- Test: `tests/multi-file.test.mjs` (local tracker, one room per case, bob has alice's key file: multiple plain PDFs, single encrypted PDF, multiple encrypted images, multiple encrypted PDFs; checks every file at bob: PDF size + `%PDF-` head from the view's blob, images decode). Both multi-PDF cases fail until the chat-a-input fix is in DCN; with the fix loaded by `DCN_OVERRIDES` 4 of 4 pass. Test files: `tests/files.mjs` (`pdfFile`, `pngFile` of a chosen size).
