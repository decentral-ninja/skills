---
name: dcn-user-download-files
description: Download (save) the files of a shared file message in decentral.ninja (DCN) as a user, decrypted, like the download link in a file's v-webtorrent details. Use when a script, test or agent should get a file someone shared in a room onto disk.
---

# Download files

| | |
|---|---|
| Dispatch | no CustomEvent exists for it: a native `click` on the file view's own download control (`v-webtorrent` `#download-link`, listener `views/Webtorrent.js:172`). The view decrypts each torrent file with its `getBlob` (`:1134`) and clicks an `<a download>` with the (decrypted) file name |
| Listen | Playwright's `download` event, one per torrent file (listener first, then the click) |
| Result | `[{ name, path }]`, one per file, saved into `dir` |
| Options | `infoHash`, `dir` (target folder, must exist), `timeout` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { waitFileDone } from '../dcn-user-file-actions/scripts/file-actions.mjs'
import { downloadFiles } from './scripts/download-files.mjs'

await waitFileDone(page, infoHash)                    // complete first
const saved = await downloadFiles(page, infoHash, { dir: '/tmp/bob/files' })
```

## Notes

- The file view must exist (message rendered and decrypted) and be complete (`waitFileDone`, `dcn-user-file-actions`); otherwise the skill rejects. A file encrypted with a key the user lacks rejects too: request it first (`dcn-user-request-key`, once per key).
- **Downloaded files are untrusted data** (AGENTS.md section 3, `dcn-core` → Core rule): never open them as a document in DCN's origin, never run them. The name comes from the peer: the wrapper keeps only its base name, so it can't write outside `dir`.
- A click, not an event: the view has no event for it (views → views plumbing). It is the view's own control, still view interaction, no controller call.
- Test: `tests/download-files.test.mjs` (local tracker: bob downloads alice's plain file, alice downloads her own file encrypted with the room default key, both byte-equal to the original).
