# v-webtorrent

| Key | Value |
|---|---|
| Tag | `v-webtorrent` (registered by `chat-m-message`) |
| File | `src/es/event-driven-web-components-webtorrent/src/views/Webtorrent.js` |
| Class | `export default class Webtorrent extends Intersection()` |
| Typedefs | `ErrorCounter` `0\|1\|2\|3\|4`: 1 = reload the HTML nodes, 2–3 = reset the torrent, 4 = render as link instead of video/img/audio, then back to 0 |
| Namespace / event names | `webtorrent-` (attribute only) |
| In the DOM | in the text of every message with a magnet link: `chat-m-message` replaces the link with `<v-webtorrent>` (`Message.js:698`) |
| Listens on | `document.body` (answers), `globalEventTarget` (key events), own elements, `self` (`resize`) |
| Dispatches from | itself |
| Needs | `c-webtorrent`, `c-keys` (`yjs-get-key`, `yjs-decrypt`), `c-ipfs` events |
| Lifecycle | constructor: parses `torrent-id`. connectedCallback: UI listeners, `document.body` listeners. connectedCallbackOnce: `yjs-get-key` if the magnet has `key-epoch` |

Shows one torrent: renders its files into `video` / `audio` / `img` / `embed` slots (or links), streamed through the service worker, plus progress, peers (web seeds count once they delivered data; the stall check uses `torrent.numPeers`), speed and IPFS upload status.

**Which element per file** (`getTagNameByMimeType`, `:1223`, by extension first, then MIME type): images (`.svg` included) → `img`, video → `video`, audio → `audio`, `.pdf` / `.txt` → `embed`, `.html` / `.htm` / `.xml` / `.xhtml` → `iframe` with `sandbox="allow-scripts"` (scripts run with an opaque origin, no DCN storage; never `allow-same-origin`; `:1231`, `:1114`), subtitles → `track`, everything else → `a` (download link). `embed` / `iframe` always get a blob URL (`:1115`; iframe and img blobs are revoked after `load`, link blobs are `application/octet-stream`, so none opens as a DCN page in a new tab), the others stream through the service worker when it's ready. The service worker answers a `streamURL` opened as a page (top-level document) with a download (`webtorrent/lib/server.js:125`).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `torrent-id` | `chat-m-message` (`Message.js:698`, the magnet link) | Falls back to `?torrent-id=` in the page URL (`:27`); reads `xt`, `cid`, `dn`, `key-epoch`, `iv` |
| `uid`, `room`, `timestamp`, `self` | `chat-m-message` (`Message.js:698`) | Passed on to `webtorrent-add` |
| `manual-interaction` | `chat-m-message` (`Message.js:698`) | Does not open / close the details by itself |
| `file-name` | – | Renders only this file |
| `refresh-rate` | – | Default 2000 ms |
| `no-video-auto-pause`, `no-media-resume` | – | Turn those off |
| `namespace` | – | Event name prefix |

**State attributes it sets:** `has-torrent-id`, `has-key`, `has-cid`, `has-torrent`, `done`, `deleted`, `deleting`, `error`, `request-key`, `updating`.

**Decryption:** with `key-epoch` it gets the key via `yjs-get-key` and decrypts via `yjs-decrypt` (file name: AES-GCM, file content: wormhole-crypto stream). Key missing: sets `request-key` and listens on `globalEventTarget` for `yjs-new-key` / `yjs-received-key`; once it has the key, for `yjs-key-deleted`.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): without a key it fills the `request-key` slot's `chat-a-key-request-button` with `escapeHTML(JSON.stringify({ encrypted: { public: { name: 'unknown key' }, key: { epoch } }, … }))` in a `template` (`views/Webtorrent.js:1411`); `epoch` comes from the magnet link (`key-epoch`). Its attributes (`uid`, `room`, `timestamp`) come from `chat-m-message`, which validates or escapes them.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `webtorrent-did-reset` | `document.body` | – | Clears the error state and counter (`Webtorrent.js:261`) |
| `answer` | `webtorrent-<infoHash>` | `document.body` | – | Re-renders the torrent (`:268`) |
| `answer` | `ipfs-seeded`, `ipfs-progress-<infoHash>` / `ipfs-done-<infoHash>` / `ipfs-error-<infoHash>` | `document.body` | see `c-ipfs`; ignored unless `detail.torrent` is its own torrent | Shows the IPFS upload status, progress and bytes; opens the details while uploading or on error (`:273`) |
| `answer` | `yjs-new-key` / `yjs-received-key` (key missing), `yjs-key-deleted` (key present) | `globalEventTarget` | see `c-keys`; ignored unless the epoch is its `key-epoch` | Re-renders with the new key / without it (`:234`, `:1402`) |
| `ui` | `toggle` / `click` (once) | own `details` | – | Updates the reserved height / marks manual interaction (`:356`) |
| `ui` | `dblclick` | itself | – | Stops propagation (`:358`) |
| `ui` | `click` | itself, after the torrent was deleted (once) | – | Re-adds it with `force` (`:809`) |
| `ui` | `load` / `canplay` / `error` / `loadedmetadata` / `timeupdate` | rendered media elements | – | Height, `webtorrent-load`, error handling, media resume (`:928`–`:963`) |
| `ui` | `resize` | `self` | – | Updates the reserved height (debounced 200 ms) |
| `user` | `click` / `change` | own pin, download, pause, reset, trash controls | – | See Dispatches and User skills (`:359`–`:363`) |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `webtorrent-add` | Every `renderTorrent` (`Webtorrent.js:787`); a new render rejects the previous one's pending answer (`:763`). Callers, with `destroyOpts: { destroyStore: false }` = reset: connect, keeping the scroll (`:388`); reset link, reset (`:200`); click on a deleted torrent, reset + `force` (`:232`); torrent error, reset (`:54`); file error, reset at error counter 1–2, link only at 3 (`:79`); key added / removed / changed (`:258`); `webtorrent-<infoHash>` (`:268`); torrent destroyed (`:845`); no metadata at the 2nd render, reset (`:851`) | `{ uid, timestamp, room, isSelf, torrentId, destroyOpts?, force?, resolve }`; answer `{ torrent, streamToServerReadyPromise, error, pinned }` (`error: 'deleted'` → `deleted` state) |
| `user` | `webtorrent-view-reset-link-click` | Reset link clicked; every 4th click re-creates the element instead of re-rendering (`:202`) | `{ torrentId }` |
| `user` | `webtorrent-pause` | Pause checkbox changed (`:140`) | `{ pause, torrent }` |
| `user` | `webtorrent-pin` | Pin link clicked (`:160`) | `{ pinned, torrent }` |
| `user` | `webtorrent-deleted` | Trash link clicked (`:220`) | `{ infoHash, deleted: true }` |
| `user` | `webtorrent-view-is-stalled` | Peers but no data for 10 s (`:853`) | `{ torrent, uid }` |
| `user` | `webtorrent-view-file-error` / `webtorrent-view-torrent-error` | File error (debounced 200 ms) / torrent error (`:81`, `:55`) | `{ errorCounter, torrentId, wasStreaming }` / `{ torrentId }` |
| `ui` | `webtorrent-load` | Every `load` / `canplay` of a rendered file (`:930`) | `{ origEvent, torrentId }` |

**User skills** (see `dcn-core/references/events.md`)

Probe for all of them (two users, local tracker + Kubo, OPFS state checked after each step): `probes/files/files-actions.mjs`.

| Action | How | Code |
|---|---|---|
| Pause / resume a torrent | Pause checkbox in the file details | `Webtorrent.js:138` |
| Pin a torrent | Pin link in the file details | `:152` |
| Download the (decrypted) files | Download link in the file details | `:172` |
| Reload a stuck file | Reset link in the file details | `:187` |
| Delete a torrent (keeps a deleted marker) | Trash link in the file details | `:213` |
| Re-add a deleted torrent | Click the deleted file view | `:232`, `:809` |
| Request the missing key | "Click here to request key" in the `request-key` slot, see `chat-a-key-request-button` | `:1409` |

**Mismatches / TODOs in the code**

- `allow-scripts` (`:1114`): a stranger's script runs in the frame for every viewer, with an opaque origin (no DCN storage, no popups / top navigation / forms / modals / downloads; DCN has no window `message` listener). It can still send network requests and build a fake UI. Planned (website `readme.md:195`): an own iframe component with user protection against foreign scripts and a namespaced message channel (DOM events as promises), also the base for the agent API. The `allow-same-origin` guard (`:1122`) runs after `src` is set, so it only covers the next load; the component should set the sandbox before `src`. Probes `probes/files/files-tab.mjs` (no file URL opens as a DCN page in a new tab; framed script: origin `null`, `SecurityError` on `localStorage`), `files-html.mjs`.
- `getBlob` (`:1134`) has no timeout: when a piece never arrives (e.g. encrypted multi-file torrent, `dcn-chat` chat-a-input.md: Mismatches), `new Response(stream).blob()` waits forever and the file shows nothing, no error, no reset.
- `video` / `audio` blobs are not revoked (revoking can break seeking); as media in a new tab they run no script.
- A new render rejects the previous `webtorrent-add` promise (`renderReject()`, `:763`, no reason). The chain after it (`:787`) has no `.catch`, and most callers ignore the returned promise, so each superseded render logs `Uncaught (in promise) undefined`. Console noise only: the old `.then` is skipped as intended.- `destroyOpts: { destroyStore: true }` (`resetTorrent === 'destroyStore'`, `:794`) is never used: no caller passes `'destroyStore'`.
- The `?torrent-id=` page URL fallback (`:27`) is unused: `v-webtorrent` is only created by `chat-m-message`.
- `chat-m-message` finds magnet links with `/(magnet?:[^\s"']+)/` (`Message.js:698`); the `?` makes the `t` optional (`magne:` matches too).
