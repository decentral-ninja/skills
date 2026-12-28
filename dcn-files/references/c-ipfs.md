# c-ipfs

| Key | Value |
|---|---|
| Tag | `c-ipfs` |
| File | `src/es/event-driven-web-components-webtorrent/src/controllers/Ipfs.js` |
| Class | `export default class Ipfs extends HTMLElement` |
| Typedefs | `GATEWAY` `{ origin, originated?, supports, hasError?, hasAddError?, client? }`, `FILE_METADATA` `{ cid, name, type, size?, offset?, length? }` |
| Namespace / event names | `ipfs-` (attribute only) |
| Listens on | `globalEventTarget` (`document.body`), `self` (`online`) |
| Dispatches from | itself |
| Answers | resolve and/or dispatch |
| Needs | `c-storage` (`storage-get`, `storage-set`, key `ipfs-gateways`) |
| Lifecycle | constructor: gateways from attribute. connectedCallback / disconnectedCallback: add / remove listeners |

Uploads files to IPFS and downloads them, through public gateways (Kubo RPC client). Built to pair with `c-webtorrent`: every upload is one torrent. The handle is a `fileList.json`: one `FILE_METADATA` per file plus the `.torrent` file (`type: 'application/x-bittorrent'`). Its CID identifies the whole upload. CIDs are v0.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | – | Event name prefix |
| `preset-gateways` | `index.html:38` (empty) | Empty = built-in list in `Ipfs.js`, or a JSON array of `GATEWAY` |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer (default name) |
|---|---|---|---|---|---|
| `user` | `ipfs-seed` | `globalEventTarget` | `input` or `torrent.files`, `torrent`, `gateways?`, `resolveCid?`, `dispatchCid?`, `noUpload?` | Uploads the files, the `.torrent` and `fileList.json`. Waits for `torrent.ready`. `resolveCid` (a resolve function): gets the CID first, computed locally. `noUpload`: only computes the CID | `ipfs-cid-seeded` `{ cid }` (early CID or `noUpload`), `ipfs-seeded` `{ cid, torrent, error, status }` |
| `dev` | `ipfs-cat` | `globalEventTarget` | `cid`, `torrent?`, `room?` | Fallback when the web seed fails (e.g. no service worker). Loads `fileList.json`, then all files except the `.torrent`. Takes no `gateways`: they were already added by `ipfs-add-web-seed` or `ipfs-get-torrent-file` | `ipfs-catted` `{ files }` |
| `dev` | `ipfs-get-torrent-file` | `globalEventTarget` | `cid`, `gateways?` | Loads `fileList.json`, then only the `.torrent` | `ipfs-torrent-file` `{ cid, torrentFile }` |
| `dev` | `ipfs-add-web-seed` | `globalEventTarget` | `torrent`, `cid`, `gateways?` | Adds every `web-seed` gateway to the torrent as a web seed. The service worker answers the web seed requests with torrent chunks from IPFS. If `fileList.json` is not on IPFS yet, builds and uploads it | none |
| `ui` | `online` | `self` | – | Resets gateway error flags | none |

**Dispatches on its own** (from itself, per torrent during upload; each also sets `torrent.ipfsStatus` to the `status` value)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `answer` | `ipfs-progress-<infoHash>` | A file upload starts (`Ipfs.js:785`), then on each upload progress callback (`:807`) | `{ status: 'progress', file, torrent, bytesUploaded, path? (progress only), gateway }` |
| `answer` | `ipfs-done-<infoHash>` | A file is uploaded (`:825`) | `{ status: 'done', file, torrent, gateway }` |
| `answer` | `ipfs-error-<infoHash>` | A file upload fails (`:842`), any file of the torrent failed (`:312`), or `fileList.json` failed (`:328`) | `{ status: 'error', file?, torrent, error? , gateway?, bytesUploaded? }` |

## Gateways

`supports` lists what a gateway is used for:

| Usage | How |
|---|---|
| `add` | upload via Kubo RPC client (`<origin>/api/v0`) |
| `cat` | download via Kubo RPC client |
| `fetch` | download via `fetch('<origin>/ipfs/<cid>')` |
| `web-seed` | given to WebTorrent as a web seed URL |

Where gateways come from (the first in the list is tried first):

1. `detail.gateways` (array of URLs) on `ipfs-seed`, `ipfs-add-web-seed`, `ipfs-get-torrent-file`. Added at the front with all usages, `originated` set (`'seed'`, `'web-seed'` or `'cat'`), and saved.
2. Gateways saved in storage that are in no other source.
3. `Environment.ipfsGateways`.
4. `preset-gateways` attribute.

Downloads race `cat` against `fetch` and take the first useful answer. A failing gateway gets `hasError` (or `hasAddError` for `add`) and is skipped. When none is left, all flags are reset after 1 second. Going online also resets them. All requests wait for `navigator.onLine`.

**Mismatches / TODOs in the code**

- **Security, fixed 2026-12-28** (webtorrent `da7765d` + `92f650a`, website `25e984b`). Re-run after changes: `probes/torrent-swap-check.mjs`, `probes/ipfs-gateway-check.mjs` (Chromium + Firefox).
  - **Torrent swap:** `c-webtorrent` only takes a torrent file from IPFS whose infoHash (SHA-1 of the bencoded `info` dict, `Webtorrent.infoHashOf`) equals the magnet's `xt`; else null → rejected. It covers v1 `btih` only; v2 `btmh` is not covered (DCN makes none).
  - **Peer `tri` gateways** (`setGateways`, `gatewayKey`, `isPublicHttpsGateway`): https and a host name only (no IP literal, localhost or local names), never `add`, appended after the presets, exact origin compare. Old saved ones are filtered in `loadGateways`. Own upload gateways (`'seed'`) are unchanged.
  - **CID check:** every `cat` / `fetch` result is hashed again (`isCidOf`, bundled importer, `cidVersion 0`, `rawLeaves false`), and a mismatch is dropped and marks a gateway error. This covers `ipfs-cat`, `getTorrentFile` and the room `cid` that `EventDrivenYjs.js:603-616` applies as a Yjs update. A cid made with other settings (v1, raw leaves) no longer loads, which is the safe side.
  - **Still open:** DNS rebinding (a public name pointing to a LAN IP) can't be caught in page JS. A peer's https gateway sees viewer IPs and cids. Multi-chunk files (over 256 KiB) through the CID check are untested against a real Kubo.
- History of the above (proved end to end: `probes/torrent-swap-check.mjs`; was "low severity, accepted" on 2026-12-20, but a swapped plain file under an encrypted message is trusted content, and the viewer announces to the gateway's tracker): a `tri` gateway from someone else's magnet is saved first, with all usages including `add`, and stays first after a reload (`Ipfs.js:141`, `:158`, `:231`, `:883`). Own uploads then go to it, and it answers `cid` lookups for other people's magnets. `cat` / `fetch` don't verify the CID, and `c-webtorrent` takes the torrent file without comparing it with the magnet's `xt` (`Webtorrent.js:275`), so the gateway can swap the torrent behind any message. Probe `probes/ipfs-tri-check.mjs` (Chromium, Firefox, 2026-12-17).
- `ipfs-cat` (stalled fallback) shows the files from `fileList.json` without verifying their CIDs, so any gateway can swap them. The same goes for the room URL `cid` that `EventDrivenYjs.js:603-616` applies as a Yjs update. Proved 2026-12-28 (`probes/ipfs-gateway-check.mjs`), fixed the same day (see above).
- Gateway failures are handled (`probes/files/files-ipfs.mjs`, a local proxy in front of Kubo injects the faults, 2026-12-20): a failed `add` ends the upload with `error`; a fast 404 on one side of the `cat` / `fetch` race still resolves with the other; an error page is not taken as the file; `ipfs-cat` answers `files: []` without `fileList.json`; going online sends no old requests again.
- `setGateways` (`:883`) accepts any URL, also `http://127.0.0.1` or LAN addresses, so a magnet's `tri` makes every viewer's browser send requests into their own machine or network. It matches existing entries by substring. Proved 2026-12-28 (`probes/ipfs-gateway-check.mjs`: 11 of 12 LAN, loopback and look-alike URLs accepted, first, with `add`). Fixed the same day (see above).
- Every `add` gateway failing (uploader and downloader): the local fallback `createFileCid` (`_add`, `:760`) passes a `File` as `content` (`:769`); the unixfs importer takes no Blob and throws `InvalidContentError: Content was invalid`. Only `fileList.json` is a `File` there (the other entries are `{ path, content: stream }`). It surfaces as uncaught because `add` (`:742`) hangs a `.finally()` on the result without a `catch`. Found with labeled warnings in an override copy (2026-12-21); `dcn-playwright` lists it in `KNOWN_PAGE_ERRORS`. Fix proposal (posted for review): `content: file.stream()` (like `createFileListCid`), and `.catch(() => {})` after the cleanup `.finally()`. With it, `dcn-user-upload-files` and `dcn-user-file-actions` pass with `DCN_STRICT=1` without the error.
- Encrypted upload, every `add` gateway unreachable: twice an uncaught `network error` (Kubo client `fetch`). Cause: `chat-a-input` removes the encrypted OPFS temp files as soon as the early local CID is there (`Input.js:724`, `resolveCid`), while `add` still streams them. Fix proposal (posted for review): remove them in the `resolve` callback of `ipfs-seed` (after the upload's result, `Input.js:690`) once the torrent is `done`; it also fixes encrypted multi-file torrents (`dcn-chat` chat-a-input.md: Mismatches). With it the error is gone (`dcn-user-upload-files`, `DCN_OVERRIDES`); without it it shows twice. The test still filters it until the fix lands.
- Web seeds go through the service worker (`ipfs/IpfsServiceWorker.js`): one gateway range request per web seed request, body piped through; only a 206 is accepted (else 502), the `cid` must be alphanumeric. Probes: `probes/ipfs-sw/test.mjs` (Node, fake gateway), `probes/files/files-release.mjs` (browser: the gateway only sees `/ipfs/<cid>` with 206, never the `files-metadata` URL; 2026-12-20). WebTorrent checks each piece's hash, so a gateway can't inject data.