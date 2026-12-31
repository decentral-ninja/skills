# c-webtorrent

| Key | Value |
|---|---|
| Tag | `c-webtorrent` |
| File | `src/es/event-driven-web-components-webtorrent/src/controllers/Webtorrent.js` |
| Class | `export default class Webtorrent extends WebWorker()` |
| Typedefs | `WEBTORRENT_CONTAINER` (OPFS entry, see below), `WEBTORRENT_ADD_SEED_RESULT` `{ torrent, streamToServerReadyPromise, uid?, room?, cid?, ipfsTrackers?, resetResume?, pinned? }` (`ipfsTrackers`: the magnet's `tri`, kept for the reset) |
| Namespace / event names | `webtorrent-` (attribute only) |
| Listens on | `globalEventTarget` (requests), itself (deletions), `self` (`online`) |
| Dispatches from | itself |
| Answers | resolve and/or dispatch, but waits for `torrent.infoHash` first |
| Needs | `c-ipfs` (`ipfs-get-torrent-file`, `ipfs-add-web-seed`, `ipfs-seed`, `ipfs-cat`), the service worker |
| Lifecycle | constructor: trackers. connectedCallback: `init()` starts the client and registers the service worker (`sw-url`, default `../../ServiceWorker.js`), then dispatches `webtorrent-ready` and re-adds pinned, not paused, not deleted torrents from OPFS. disconnectedCallback: destroys the client, dispatches `webtorrent-ready` `{ ready: false }` |

Runs one WebTorrent client: adds (downloads) and seeds torrents, streams files through the service worker and keeps torrent metadata in OPFS. Works with `c-ipfs` when a magnet URI has a `cid` search param. Torrents are created with `createdBy: 'decentral-ninja'` and `creationDate: 1`, so the same files always give the same infoHash and CID.

`torrent` in all details is a WebTorrent `Torrent` instance; `detail.opts` of `webtorrent-add` are `client.add` options. API: https://webtorrent.io/docs

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | – | Event name prefix, default `webtorrent-` |
| `preset-trackers` | – | Empty = built-in list in `Webtorrent.js`, or a comma separated list. `Environment.trackers` is added in front |
| `fetch-trackers` | – | Also loads trackers from a URL (default: ngosang/trackerslist `trackers_best.txt`) |
| `sw-url` | `index.html:39` (`./ServiceWorker.js`) | Service worker to register. Needed for streaming and web seeds |
| `client-reset-delay` | – | Delay in ms before a reset runs, default `2000` |

**Magnet URI** with extra search params:

| Param | Meaning |
|---|---|
| `xt` | `urn:btih:<infoHash>` |
| `cid` | CID of the `fileList.json` on IPFS (see `references/c-ipfs.md`) |
| `tr` | Extra trackers, added to the announce list |
| `tri` | IPFS gateways, passed to `c-ipfs` as `detail.gateways` |
| `key-epoch`, `iv` | Decryption (read by `v-webtorrent`) |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer (default name) |
|---|---|---|---|---|---|
| `user` | `webtorrent-add` | `globalEventTarget` | `torrentId`, `torrentFile?`, `destroyOpts?`, `force?`, `uid?`, `room?`, `timestamp?`, `isSelf?`, `resetResume?`, `opts?` | Adds the torrent (source order below). `destroyOpts`: destroy an existing torrent first. `force`: add even if marked deleted | `webtorrent-added` (`WEBTORRENT_ADD_SEED_RESULT`, `existingResult: true` if already added), or `webtorrent-not-added` `{ error: 'deleted', torrentContainer }` |
| `user` | `webtorrent-seed` | `globalEventTarget` | `input` (files, sorted by name), `webtorrentTrackers?` | Seeds. A single `.torrent` file is added instead. Announces to the preset trackers (`addOpts`, cloned) plus `webtorrentTrackers`, in the same order as `webtorrent-add`, so uploader and downloader build the same torrent file and the same `fileList.json` CID (`Webtorrent.js:345`). Does not send `ipfs-seed` | `webtorrent-seeded` `{ torrent, streamToServerReadyPromise }` |
| `user` | `webtorrent-reset` | `globalEventTarget` | `checkIfStalled?` | Destroys and restarts the client after `client-reset-delay`. Re-adds torrents with `resetResume` or `pinned`, as `magnetURI` + `&cid=` + the magnet's `&tri=` gateways. `checkIfStalled`: skip if any torrent is still moving data | `webtorrent-did-reset` |
| `user` | `webtorrent-pause` | `globalEventTarget` | `torrent`, `pause`, `resolve?` | Pauses / resumes, saved. Resuming a finished torrent with a `cid` sends `ipfs-seed` | `resolve(container)` once saved (`:391`, `:394`) |
| `user` | `webtorrent-pin` | `globalEventTarget` | `torrent`, `pinned`, `resolve?` | Pins / unpins, saved. Pinned torrents survive cleanup and resets, and are resumed on start | `resolve(container)` once saved (`:413`, `:419`) |
| `user` | `webtorrent-view-is-stalled` | `globalEventTarget` | `torrent`, … | Only for a torrent that is not done, not paused and has a `cid`: `ipfs-cat`, then seeds the files it got; if not all files came back and the torrent has peers, reset (`Webtorrent.js:468`: a reset only helps with peers to reconnect to). Without a `cid` nothing happens | none |
| `user` | `webtorrent-view-reset-link-click` | `globalEventTarget` | | Every 3rd click: reset. Every 5th: dispatches `hint-reload` | none |
| `user` | `webtorrent-get-all-torrent-containers` | `globalEventTarget` | `resolve?`, `dispatch?`, `name?` | Reads all OPFS containers (`loadTorrentContainers` in the web worker, `Webtorrent.js:441`). Unfiltered: also `deleted` and `paused` ones, and `{}` for an unreadable file; filter like the start does (`:655`) | `webtorrent-all-torrent-containers` (`WEBTORRENT_CONTAINER[]`) |
| `dev` | `chat-deleted` | itself (bubbles up from children) | `infoHash` or `timestamp`, `deleted?` | Deletes the torrent's files and its OPFS container, or only removes the matching `added` entry if other messages or rooms still use the torrent. A pinned container keeps its files on `chat-deleted` (message delete, also from peers: only its `added` entry goes); the trash link (`webtorrent-deleted`) deletes it too. A container that can't be added is skipped, the rest are still handled. Adds the torrent first to get a handle (`:505`) | none |
| `user` | `webtorrent-deleted` | itself (bubbles up from children) | `infoHash` or `timestamp`, `deleted?`, `resolve?` | Same as `chat-deleted`. With `deleted: true` (trash link in `v-webtorrent`) the container is kept and only marked `deleted` | `resolve(container)` once saved, per handled container (`:518`, `:520`; `null` when the container file was removed) |
| `dev` | `yjs-deleted-room` | itself (bubbles up from children) | `rooms` | Deletes the files and OPFS container of every torrent whose `added` entries are all in the deleted rooms (`:537`); a torrent also used in another room, or `pinned` (since webtorrent `e322fa7`), only loses those rooms' entries (`:541`), like `chat-deleted` | none |
| – | `online` | `self` | – | Reset with `checkIfStalled` | none |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `dev` | `webtorrent-ready` | Client started / destroyed. Also sets / removes attribute `webtorrent-ready="true"` on `globalEventTarget` | `{ ready }` |
| `answer` | `webtorrent-<infoHash>` | A torrent got its infoHash | `{ infoHash }` |
| `dev` | `ipfs-get-torrent-file` | `webtorrent-add` with a `cid` and no torrent file | |
| `dev` | `ipfs-add-web-seed` | After adding a torrent with a `cid` | |
| `user` | `ipfs-seed` | Download done (and not paused), or resume of a finished torrent | |
| `dev` | `ipfs-cat` | `webtorrent-view-is-stalled` with a `cid` | |
| `answer` | `hint-reload` | Every 5th `webtorrent-view-reset-link-click` | |

**Where `webtorrent-add` gets the torrent from**, first match wins:

1. `detail.torrentFile`
2. the `torrentFile` saved in OPFS (unless `destroyOpts` is set)
3. IPFS via `ipfs-get-torrent-file`, if there is a `cid`. Does not wait (hanging gateways took up to 10 s): the magnet starts at once, peers send the metadata. When IPFS answers later with a torrent file whose infoHash matches and the torrent still has no metadata, it re-adds with `destroyOpts` and answers on `webtorrent-<infoHash>`, so the view renders the new torrent at once (`:276`)
4. `detail.torrentId` as is

The upload → view flow is in `../SKILL.md`.

## OPFS

One JSON file per torrent: `torrents/<infoHash>`, typedef `WEBTORRENT_CONTAINER`: `isSelf`, `pinned` (do not delete), `paused` (load but pause), `deleted` (do not load, show a hint to start the download; only set by the storage cleanup or the trash link), `room`, `cid`, `infoHash`, `magnetURI`, `name`, `progress`, `fileTypes`, `length` (bytes), `torrentFile`, `added` (list of `{ timestamp, href, uid, room }`). Read and written in a web worker (`this.webWorker(...)`), because `createSyncAccessHandle` only works there.

Cleanup: 5 s after a seed or a finished download, if storage use is above the quota (80% of `navigator.storage.estimate()`, capped by `Environment.opfsMobileQuota` / `opfsDesktopQuota`), the oldest unpinned torrents are deleted and marked `deleted`. Deleted torrents are only added again with `detail.force`.

**Mismatches / TODOs in the code**

- **Errors:** the only automatic client reset on an error is `client.on('error')` (`:533`). File and torrent errors heal in `v-webtorrent` (`references/v-webtorrent.md`: Errors); the user can still force a reset with the reset link (every 3rd click).
- **Hard reload (Shift+F5):** the page comes up not controlled by the service worker, but `navigator.serviceWorker.ready` resolves, so `createServer` runs and `streamToServerReadyPromise.done` is true (`:545`–`:549`). Stream URLs then go to the network and 404, every file falls back to blob for the whole page life (videos don't stream). A client reset doesn't take the page back. Probe: `dcn-files/tests/error-reset.test.mjs` (hardreload). Fix idea: check `navigator.serviceWorker.controller` before marking the stream server ready.
- `tr` works for the uploader too (probes `probes/files/files-tracker.mjs`: uploader and downloader meet over a local tracker without IPFS; `files-cid.mjs`: the downloader's re-seed has the magnet's `cid`; 2026-12-20).
- Add and seed path match a `tr` exactly against the announce list (trailing slash ignored).
- Delete with `destroyStore` (`saveTorrentContainer`, `Webtorrent.js:876-882`): `removeEntry` runs outside the per-file lock (`navigator.locks`, `:885`), so a save running at that moment makes it throw and the container stays as a `deleted: true` tombstone instead of going. Same effect for the user (every reader filters `!deleted`), but the OPFS file stays. Minor; seen in `dcn-user-delete-room/tests` (1 of 3 runs, 2026-12-26), which accepts both. Fix idea: `removeEntry` inside the lock.
- Room delete, torrent still used in another room (`:541`): `existingResult` is passed in the `paused` slot of `saveTorrentContainer`, so a torrent that was running is saved `paused: true` and starts paused next time.
- An `added` entry is only written with a message context (uid, room or timestamp; `:232`, `:784`): the delete listeners add with only `torrentId` to get a handle (`:507`, `:529`) and leave no entry.
- The whole flow works between two local browser contexts (2026-12-20 on 5.0.0 / 5.0.1, Chromium: `probes/files/files-basic.mjs`, `files-actions.mjs` (pinned container survives a peer's message delete, its entry goes, no `href`-only entry; trash deletes it), `files-sequence.mjs`, `files-release.mjs` (reset re-adds with `cid` and `tri`)). WebRTC between two contexts on localhost sometimes stalls one torrent; the stalled → `ipfs-cat` path then recovers it.
