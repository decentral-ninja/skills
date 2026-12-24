# chat-m-upload-dialog

| Key | Value |
|---|---|
| Tag | `chat-m-upload-dialog` (registered by `chat-a-input`) |
| File | `src/es/chat/es/components/molecules/dialogs/UploadDialog.js` (submodule `chat`) |
| Class | `export default class UploadDialog extends Dialog` (`web-components-toolbox/src/es/components/molecules/dialog/Dialog.js`, see `references/chat-m-message-dialog.md`: Base `Dialog`) |
| Typedefs | none (`// @ts-check`) |
| In the DOM | `chat-a-input` (shadow root) → `chat-m-upload-dialog` → `dialog`. Rendered with `chat-a-input` (`Input.js:513`); after each upload replaced by a fresh one (`resetUploadDialog`, `Input.js:762`) |
| Listens on | its own elements (`click`, `change`, `blur`, `cancel`), itself (`dragover`, `drop`, `paste`), `document.body` (`ipfs-progress|done|error-<infoHash>`); base `Dialog` |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `chat-a-input` (`chat-input-upload`, `chat-input-upload-next`), `c-providers` (`yjs-get-providers-event-detail`), `c-ipfs` (the `ipfs-*-<infoHash>` answers) |
| Lifecycle | connectedCallback: renders its HTML (first time), base `Dialog` connectedCallback (opens with `open`), listeners. disconnectedCallback: removes the listeners (also the `ipfs-*` ones), `close()` |

The upload form of the chat: choose files, encrypt or not, seed or keep local, optional trackers and a message text, then upload. The upload itself runs in `chat-a-input` (`uploadFiles`); the dialog shows its progress on the upload button.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace="dialog-top-slide-in-"` | `chat-a-input` | Base `Dialog` CSS |
| `encryption-checked` | `chat-a-input` (first render: always; after an upload: as before) | `#encryption-checkbox` starts checked |
| `not-pause-checked` | `chat-a-input` (same) | `#not-pause-checkbox` starts checked (overwritten on `show`, see below) |
| `open="show-modal"` | `chat-a-input` (`resetUploadDialog(true)`, "upload next") | Opens as modal on connect (base `Dialog`) |
| `webtorrent-trackers`, `ipfs-trackers` | `chat-a-input` (after an upload, URI-encoded) | Prefill the tracker inputs (`decodeURIComponent`, `UploadDialog.js:557`) |
| `large-payload` | itself | Files together > 50 MB: the encryption hint turns red (CSS) |
| `disabled` | itself | Upload clicked: inputs disabled, cancel no longer resets |
| class `valid` | itself | At least one non-empty file chosen: the upload button shows |

**Renders** (`renderCustomHTML`, `UploadDialog.js:473`): `dialog` → `wct-menu-icon#close`, `h4#title-default` "Upload:" (`h4#title-downloading` "Downloading:", hidden, see TODOs), then sections:

- `section[files]`: `input#file-input` (`type=file`, `multiple`, `required`) in `div#file-input-parent`; a hint (gateways often limit one upload to 20 MB, DCN's own gateway at peerweb.site, wormhole for large files); `wct-details#manual-trackers` with two `wct-input`s (`webtorrent-trackers`, `ipfs-trackers`, comma separated).
- `section[encryption]`: `input#encryption-checkbox` + `chat-a-key-status checkbox` (the room's default key, shown only when checked; see `dcn-crypto-keys`), hints `#encryption-active` / `#encryption-disabled` (CSS picks one: checked and `chat-a-key-status[state=has-key]`).
- `section[pause]`: `input#not-pause-checkbox` with the label "Autostart seeding webtorrent and propagation to IPFS" / "Not seeding - webtorrent and IPFS paused. Local only!".
- `section[message]`: `textarea#textarea` (the message sent with the link).
- `section[buttons]`: `wct-button#cancel` "close", `wct-button#upload` (with `a-icon-states`, shown with class `valid`), `wct-button#upload-next` (shown once the file input is `disabled`, i.e. after upload).

**Open:** `show()` is overridden (`UploadDialog.js:21`): it asks `yjs-get-providers-event-detail` → `getData()` → `getSessionProvidersByStatus()` and checks `#not-pause-checkbox` if there is at least one connected provider (unchecks it if none), then opens. `chat-a-input` opens it on `#wormhole` click, on a file drop and on a file paste, and copies its own textarea text into `#textarea` if that is empty (`Input.js:65`, `:229`, `:235`).

**Files:** `change`, `blur` and `cancel` of `#file-input` re-check the choice (`UploadDialog.js:32`; `blur` because some phones missed `change`). Empty files are ignored; none left → input cleared, class `valid` removed. `drop` and `paste` on the dialog put the files into `#file-input` (`:252`, `:260`); pasted files get a generic name and a new date, so the same image pasted twice gets another CID / magnet URI (code comment).

**Upload** (`#upload`, `UploadDialog.js:136`): disables the button (label "uploading", `a-icon-states` `updating`), all inputs and itself, then dispatches `chat-input-upload` with `{ files, webtorrentTrackers, ipfsTrackers (split at ','), encrypt, pause: !notPause, text, send: true, target: this, callback }`. `chat-a-input` runs `uploadFiles` (see `references/chat-a-input.md`: Upload) and reports through `callback(status, detail)`; the dialog shows each status as the button label:

| `status` | Label | Also |
|---|---|---|
| `accepted` | uploading... | |
| `encrypting` / `encryption-done` / `error-encryption` | encrypting... / encryption successful! / encryption error! | |
| `webtorrent-seed` / `webtorrent-seed-done` | seeding webtorrent... / ... successful! | Saves `torrent.infoHash`, listens to `ipfs-progress|done|error-<infoHash>` on `document.body` |
| `ipfs-seed` / `ipfs-cid-done` | uploading to IPFS... / content is IPFS valid! | `ipfs-cid-done` with `torrent.ipfsStatus`: runs the IPFS status handler once |
| `error` | error uploading, try again! | same |
| `torrent-paused` | Not seeding - keep local only! | after 2 s `chat-input-upload-next` `{ open: false }` |
| `ipfs-seed-done` | uploading to IPFS successful! | after 2 s `chat-input-upload-next` `{ open: false }` |

**IPFS progress** (`ipfsStatusEventListener`, `UploadDialog.js:96`): `detail` `{ status, torrent, gateway, bytesUploaded }` from `c-ipfs`. Sums `bytesUploaded` per gateway origin; label "Uploading to <origin> - <n>%" (origin `ipfs`: "Upload pending..."), "Failed to upload to <origin> - 0%" on `error`. Done only after `torrent.files.length + 2` done events (the files, the torrent file and a JSON metadata file): label "uploading to IPFS successful - 100%", after 2 s `chat-input-upload-next` `{ open: false }`. Later events are ignored, except errors.

**Reset:** `chat-input-upload-next` `{ open, target: this }` makes `chat-a-input` replace the dialog with a fresh one (`resetUploadDialog(open)`, `Input.js:762`): encryption, pause and trackers are kept, files and text are not. Sent after an upload (above), by `#upload-next` (`open: true`, opens the fresh one at once) and by `#cancel` when `#textarea` is empty and the dialog is not `disabled` (`open: false`; with text, cancel only closes, so the text stays). Close icon, Escape and backdrop only close (base `Dialog`), nothing is reset.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): only own input, no peer data. The tracker attributes go raw into the `wct-input`s' `value="…"` (`UploadDialog.js:497`, `:498`), but `chat-a-input` sets them URI-encoded (no `"` `<` `>` `&` left) and escaped (`Input.js:766`, `:776`); the inputs then get the decoded value (`:557`). `#textarea` goes as `text` to `chat-a-input` and into the message, which `chat-m-message` escapes.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `change`, `blur`, `cancel` | `#file-input` | | Re-checks the files, see Files |
| – | `click` | `#upload` | | See Upload |
| – | `click` | `#upload-next` | | `chat-input-upload-next` `{ open: true }` |
| – | `click` | `#cancel` | | `close()`; `chat-input-upload-next` `{ open: false }` if no text and not `disabled` |
| – | `dragover`, `drop`, `paste` | itself | | Files from drop / clipboard into `#file-input` |
| `answer` | `ipfs-progress-<infoHash>`, `ipfs-done-<infoHash>`, `ipfs-error-<infoHash>` | `document.body` (after `webtorrent-seed-done`) | `{ status, torrent, gateway, bytesUploaded }` | See IPFS progress |
| – | `click`, `keyup`, `close-dialog` | base `Dialog`: itself and its show / close nodes (`click`, `close-dialog`), `document` (`keyup`) | | See Base `Dialog` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-providers-event-detail` | `show()` | `{ resolve }` |
| `user` | `chat-input-upload` | Click on `#upload` | `{ files, webtorrentTrackers, ipfsTrackers, encrypt, pause, text, send: true, target, callback }` |
| `ui` | `chat-input-upload-next` | Upload done / paused, `#upload-next`, `#cancel` | `{ open, target }` (UI plumbing, but handy: `target` = the dialog, gives a fresh one) |
| – | `no-scroll`, `backdrop-clicked` | base `Dialog` | see Base `Dialog` |

**User skills** (see `dcn-core/references/events.md`)

The upload itself is the user event `chat-input-upload` on `chat-a-input` (`this.chatInputUploadEventListener` → `uploadFiles`, `Input.js:70`, `:567`; see `references/chat-a-input.md`: Upload). The dialog only fills its `detail` from the form. So there are two ways:

- **Event** (most straightforward for scripts / Playwright / AI): dispatch `chat-input-upload` on `chat-a-input` (`bubbles`, `cancelable`, `composed`) and set every `detail` field freely: `files` (`File[]` or `FileList`), `encrypt` (`true` = the room's default key, a key epoch string = that key via `yjs-get-key`, `false` = none), `pause`, `text`, `send`, `callback(status, detail)` (progress), `webtorrentTrackers`, `ipfsTrackers` (URL arrays), `resolve` (gets the result string: the link + `text`). No dialog needed.
- **UI** (the rows below): for humans, or a script that wants to see and check the UI changes while uploading. The dialog always sends `send: true` and `encrypt` as a boolean (default key or none).

**File key and message key are separate** (see `dcn-files`: Two encryption layers): `encrypt` only encrypts the files. With `send: true`, `uploadFiles` sends the link through `chat-a-input`'s normal send (`chat-add` without key options, `Input.js:719` → `:19`), so the message gets the room's default key, whatever key the files used. With `send: false` the link string is only inserted into `chat-a-input`'s textarea `value`. Script route: `chat-input-upload` with `send: false` and `resolve` → the result string → `chat-add` with `input: { value: <result> }` and the message key of its choice (`encrypt: '<epoch>'`, `key: { epoch }`, `noDefaultEncryption`; see `references/c-chat.md`: Encryption), the same key as the files or another one; code example in `references/chat-a-input.md`: Script route.

| Action | How | Code |
|---|---|---|
| Open the upload dialog | Click `#wormhole` in `chat-a-input`, or drop / paste files onto `chat-a-input` | `Input.js:65`, `:229`, `:235` |
| Choose files | `#file-input` (`setInputFiles` in Playwright), or drop / paste onto the dialog | `UploadDialog.js:32`, `:252`, `:260` |
| Encrypt the files | `#encryption-checkbox` checked: the room's default key (`yjs-get-active-room-default-key`); without a default key the files go up unencrypted, although the box is checked (the red `#encryption-disabled` hint warns). Another key: only through the event (`encrypt: '<epoch>'`) | `UploadDialog.js:151`, `Input.js:576` |
| Seed or keep local | `#not-pause-checkbox` (checked = seed to WebTorrent and IPFS) | `UploadDialog.js:152` |
| Own trackers | `#manual-trackers` → `webtorrent-trackers` / `ipfs-trackers` inputs, comma separated | `UploadDialog.js:145` |
| Add a message | `#textarea` | `UploadDialog.js:153` |
| Upload | Click `#upload`; progress in its label | `UploadDialog.js:142` |
| Upload more files | Click `#upload-next` (fresh dialog, settings kept); event: `chat-input-upload-next` `{ open: true, target: <the dialog> }` on it | `UploadDialog.js:240`, `Input.js:75` |
| Close | `#cancel` (resets if there is no text), `#close`, Escape or backdrop | `UploadDialog.js:79`, base `Dialog` |

**Mismatches / TODOs in the code**

- The JSDoc lists `@attribute states: ['in-progress', 'key-selected', 'encrypting', 'encrypted', 'done', 'downloading', 'recovering']` (`UploadDialog.js:14`); none of them is set. The CSS switches to `h4#title-downloading` with `[downloading][recovering]` (`:333`), which nobody sets, so "Downloading:" never shows.
- `show()`: "TODO: check if no active providers instead current connection status" (`UploadDialog.js:27`).
- The iOS workaround (move `#file-input` to `document.body` while the file picker is open, `inputClickEventListener`, `:56`) is defined but not attached (commented out, `:281`, "has to be investigated more detailed").
