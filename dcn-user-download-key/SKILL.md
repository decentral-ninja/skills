---
name: dcn-user-download-key
description: Download a decentral.ninja (DCN) key as a key file, like the download icon on a key card in chat-m-keys-dialog, saved straight from the browser to disk (Node never reads it). The file to give to others by default, the backup with private data on request. Use when a script, test or agent should hand a key over outside DCN or back it up.
---

# Download a key file

| | |
|---|---|
| Dispatch | `yjs-get-key` { epoch }; then the skill offers the received key container (JSON string) as download, like `molecules/Key.js:29-41` |
| Listen | Playwright's `download` events |
| Result | `{ epoch, files: [{ path, privateData }] }`: paths only, never the content |
| Options | `dir` (required), `privateData`: write `…_incl-private-data` instead (default `false`) |
| Runtimes | Playwright only (browser downloads). Iframe: never (a foreign page must not get keys out) |

## Example (Playwright)

```js
import { downloadKey } from './scripts/download-key.mjs'

const { files } = await downloadKey(page, epoch, { dir: '/home/me/keys' })
// files[0].path: decentral-ninja-key_<private name>, to give to someone (dcn-user-upload-key on their side)
```

## Notes

- **Both files hold the key itself** (`key.jsonWebKey`): whoever has either one reads everything encrypted with it, past and future. Hand it over only on a trusted path; a key request (`dcn-user-request-key`) encrypts the key for one receiver instead.
- `decentral-ninja-key_<private name>`: `private: null`, to give away (`Key.js:41`). `…_incl-private-data`: the whole container with its history (origin, shared with / received from: uids, nicknames, rooms), a backup for yourself (`Key.js:39`). The browser may add `.txt`.
- One file per call: `privateData: true` writes only `…_incl-private-data`, else only the one to give away (DCN's icon always writes both; Weedshaker 2026-12-23).
- **Event based (Weedshaker 2026-12-22):** the key comes from `yjs-get-key`; the download is the skill's own (blob, anchor with `download`), the same as the card's `#download-icon` listener (`Key.js:28-42`). No dialog, no click. If DCN's file format or name changes, the skill must follow.
- The test never reads the files' content (`dcn-core`: Core rule); `dcn-user-upload-key`'s test proves a file works.
- Test: `tests/download-key.test.mjs`.
