# chat-a-input

| Key | Value |
|---|---|
| Tag | `chat-a-input` |
| File | `src/es/chat/es/components/atoms/Input.js` (submodule `chat`) |
| Class | `export default class Input extends Shadow()` |
| Typedefs | none |
| In the DOM | `p-chat` → `c-chat` → `o-footer` → `chat-a-input` |
| Listens on | itself, its shadow root and own elements; `globalEventTarget` (`jitsi-video-*`, `reply-to-message`, `yjs-users`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-chat` (`chat-add`), `c-event-driven-yjs` (`yjs-get-room`), `c-users` (`yjs-users`), `c-keys` (`yjs-get-active-room-default-key`, `yjs-set-active-room-default-key`, `yjs-get-key`, `yjs-encrypt`), `c-webtorrent` (`webtorrent-seed`, `webtorrent-pause`), `c-ipfs` (`ipfs-seed`) |
| Lifecycle | connectedCallback: renders, listeners. connectedCallbackOnce: `yjs-get-room`. disconnectedCallback: removes the listeners |

The message input field at the bottom of the chat: sends text messages, replies, files (upload) and starts the Jitsi video call.

**Attributes:** none.

**Renders:** `section#reply-to` (the message replied to), `emoji-button`, `chat-a-key-status checkbox` (key for the next message), `textarea`, `wct-button#send`, `wct-icon-mdx#wormhole` (opens the upload dialog), `wct-icon-mdx#jitsi`, `chat-m-upload-dialog` (`encryption-checked`, `not-pause-checked`).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the reply-to `chat-m-message` gets the replied `TextObj` (peer data) as `escapeHTML(JSON.stringify(textObj))` in a `template` (`Input.js:196`). The tracker inputs of the upload dialog are `encodeURIComponent`-ed and escaped again into the re-rendered `chat-m-upload-dialog`'s attributes (`:766`, `:776`, `:777`). The text you type is not escaped here; `chat-m-message` escapes it before rendering.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `user` | `chat-input-upload` | itself | `files`, `encrypt?`, `pause?`, `text?`, `send?`, `callback?`, `webtorrentTrackers?`, `ipfsTrackers?`, `resolve?` | `uploadFiles()`, see Upload; `resolve` gets its Promise (the result string) |
| `ui` | `chat-input-upload-next` | itself | `target`, `open?` | Only if `target` is its upload dialog: replaces the dialog with a fresh one (keeps the checkboxes and tracker inputs), opened unless `open === false` |
| `ui` | `emoji-clicked` | itself | `clickedEmoji` | Inserts it at the cursor |
| `ui` | `jitsi-video-started` / `jitsi-video-stopped` | `globalEventTarget` | `iframeSrc` | Sets / removes `custom-notification` on the Jitsi icon, dispatches `chat-add` with `type` = the event name and `iframeSrc` |
| `ui` | `reply-to-message` | `globalEventTarget` | `textObj`, `messageClone` | Shows the message in `#reply-to`, see Reply |
| `answer` | `yjs-users` | `globalEventTarget` | `UsersEventDetail` | Takes `selfUser.uid` (needed for uploads), then stops listening |
| – | `click` | `wct-button#send`, `#jitsi` | | `#send`: send. `#jitsi`: `jitsi-dialog-show-event` |
| – | `click` | `#wormhole` | | Copies the textarea text into the dialog's textarea (if empty there), opens the upload dialog |
| – | `keyup` | shadow root | | `Enter` without `Shift` sends (not on touch screens with mobile width: there Enter is a new line). `Escape` blurs |
| – | `input` / `focus` / `blur` | `textarea` | | Grows the textarea. Focus: pastes a wormhole link from the clipboard, see Wormhole |
| – | `click` | itself | | A click on the `https://wormhole.app/` link: closes the upload dialog, remembers it for the next focus |
| – | `dragover` / `drop` / `paste` | itself | | Hands the event to the upload dialog's `dropEventListener` / `pasteEventListener`; if it takes it, copies the text over and opens the dialog |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `chat-add` | Send (button, Enter, after an upload with `send`) | `input` (the textarea), `replyToTextObj` (or `null`) |
| `user` | `chat-add` | `jitsi-video-started` / `-stopped` | `type`, `iframeSrc` |
| `user` | `yjs-get-room` | connectedCallbackOnce | `resolve` |
| `user` | `yjs-get-active-room-default-key` / `yjs-set-active-room-default-key` | Reply to an encrypted message, and when the reply is cleared | `resolve` / `epoch` |
| `user` | `yjs-get-active-room-default-key` or `yjs-get-key`, `yjs-encrypt` | Upload with encryption | see Upload |
| `user` | `webtorrent-seed`, `webtorrent-pause`, `ipfs-seed` | Upload | see Upload |
| `ui` | `jitsi-dialog-show-event` | Click on `#jitsi` | `{ command: 'show-modal' }` |
| `ui` | `chat-scroll` | Click on the message in `#reply-to` | `{ scrollEl: <timestamp> }` |

**Sending:** `chat-add` with the textarea as `input`; `c-chat` reads and empties it (see `references/c-chat.md`). With a reply open, `replyToTextObj` is the replied message's `textObj`, and the reply is cleared afterwards.

**Reply** (`reply-to-message`, sent by `chat-m-message-dialog`): renders `wct-menu-icon#reply-close` and a `chat-m-message` (`no-dialog`) with the message into `#reply-to`, focuses the textarea. If the message is encrypted, it saves the room's current default key and sets the message's key as default (`yjs-set-active-room-default-key`), so the reply is encrypted with the same key. Close or send clears the reply and sets the saved default key back.

**Upload** (`uploadFiles(files, encrypt = true, pause = false, text = '', send = true, callback, webtorrentTrackers = [], ipfsTrackers = [])`, run by `chat-input-upload`, which `chat-m-upload-dialog` dispatches):

1. Waits for the own `uid` (`yjs-users`) and the room (`yjs-get-room`).
2. Key (file encryption): `encrypt === true` → the room's default key, a string → `yjs-get-key` with that epoch, else none. This only encrypts the files; the message with the link is encrypted separately by `c-chat` (see `dcn-files`: Two encryption layers).
3. With a key: encrypts each file as a stream and its name (`yjs-encrypt`, one `iv` for all). The encrypted stream goes to a temporary OPFS file (WebTorrent does not take a `ReadableStream`), deleted after seeding. New file name: the encrypted name, base64url (`Input.encodeFileName`, no dash: it would break the IPFS path), plus the original extension. On an encryption error: the error goes into the textarea, nothing is seeded.
4. `webtorrent-seed` `{ uid, room, input: files }`. With `pause`: `webtorrent-pause`.
5. `ipfs-seed` `{ torrent, noUpload: pause, gateways: ipfsTrackers, input: files, … }`.
6. Appends the link to the textarea's `value`: `<magnetURI>&tr=…&cid=…&tri=…&key-epoch=…&iv=… <text>`. `send` (default): sends it with the normal send (`chat-add` without key options → message encrypted with the room's default key); `send: false`: the string just stays in the textarea, focused.

**Result:** `chat-input-upload` with `detail.resolve` (a function) hands it the Promise of `uploadFiles` (`Input.js:70`). It resolves when the link is ready (CID known, before IPFS seeding is done) with the textarea's whole `value` after step 6: what was typed there before, the link and `text`. No files or an encryption error: `undefined`. With `send: false` the same string also stays in the textarea.

**Script route: file key and message key chosen freely** (see `dcn-files`: Two encryption layers; tested 2026-12-12 with two keys, neither the room default):

```js
const input = document.querySelector('…chat-a-input') // Playwright: page.locator('chat-a-input')
const link = await new Promise(resolve => input.dispatchEvent(new CustomEvent('chat-input-upload', {
  detail: { files, encrypt: fileKeyEpoch, pause: false, text: 'caption', send: false, callback: (status, detail) => {}, resolve },
  bubbles: true, cancelable: true, composed: true
})))
input.dispatchEvent(new CustomEvent('chat-add', {
  detail: { input: { value: link }, encrypt: messageKeyEpoch, replyToTextObj: null }, // or key: { epoch }, noDefaultEncryption: true, or no key option = room default
  bubbles: true, cancelable: true, composed: true
}))
input.root.querySelector('textarea').value = '' // send: false left the link there
```

`callback(status, detail)` reports the steps: `accepted`, `encrypting`, `error-encryption`, `encryption-done`, `webtorrent-seed`, `webtorrent-seed-done`, `ipfs-seed`, then `ipfs-seed-done` / `torrent-paused` / `error` (IPFS gateway answer) and `ipfs-cid-done` / `torrent-paused` (CID).

**Wormhole:** the upload dialog links to `https://wormhole.app/` as an alternative. After that link was clicked, the next focus on the textarea reads the clipboard and inserts a copied wormhole URL (each URL once).

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Send a message | UI: type into `textarea`, click `#send` or press Enter → `chat-add` (room's default key). Event (scripts / Playwright): dispatch `chat-add` on `chat-a-input` with `{ input: { value: text }, replyToTextObj: null }` plus a free key choice: `encrypt: '<epoch>'` or `key: { epoch }` (that key), `noDefaultEncryption: true` (none), nothing (default key); see `references/c-chat.md`: Encryption | `Input.js:19`, `:39`, `:48` |
| Reply to a message | `reply-to-message` from `chat-m-message-dialog`, then send | `Input.js:157` |
| Upload files | UI: `#wormhole` → `chat-m-upload-dialog`, or drop / paste files (see `references/chat-m-upload-dialog.md`). Event (most straightforward for scripts / Playwright): dispatch `chat-input-upload` on `chat-a-input`, every `detail` field free: `files`, `encrypt` (`true` default key, `'<epoch>'` that key, `false` none), `pause`, `text`, `send`, `callback`, `webtorrentTrackers`, `ipfsTrackers`, `resolve` (gets the result string). `encrypt` is the file key only; with `send: true` the link message uses the room's default key; for another message key: `send: false` + `resolve`, then own `chat-add` with the result string and the message key, see Script route | `Input.js:65`, `:229`, `:235`, `:70`, `:567`, `:719` |
| Insert an emoji | `emoji-button` → `emoji-clicked` | `Input.js:79` |
| Open the video call | `#jitsi` → `jitsi-dialog-show-event` | `Input.js:52` |

**Mismatches / TODOs in the code**

- Seeding the same files again while an older copy is still incomplete: the controller destroys the new torrent and seeds again (`controllers/Webtorrent.js:372`); its `close` removes the temp files (after the `seed` / `close` wait in `Input.js`) during the second load. Not tested.
- In one room, from about the 5th file message on, the other user's DOM lacks the newer messages (no `v-webtorrent`, the text isn't there either), with plain files on the unchanged code too. Possibly lazy rendering outside the viewport (4 PDF embeds fill Bob's window); not investigated. Tests use one room per upload.
- The upload magnet repeats the user trackers (`Input.js:717`): `torrent.magnetURI` already carries them (the seed path adds them to `announce`), then each is appended again as `&tr=`. Only a longer magnet: WebTorrent dedupes on add (`files-release.mjs`).
