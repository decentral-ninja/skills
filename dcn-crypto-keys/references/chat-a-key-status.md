# chat-a-key-status

| Key | Value |
|---|---|
| Tag | `chat-a-key-status` (registered by `chat-a-input`, `chat-m-upload-dialog`, `chat-m-message`) |
| File | `src/es/chat/es/components/atoms/keyStatus/KeyStatus.js` (submodule `chat`) |
| Class | `export default class KeyStatus extends Shadow()` |
| Typedefs | none; uses `KEY_CONTAINER` from `Keys.js` (`// @ts-check`) |
| In the DOM | next to the input (`Input.js:504`, `checkbox`), in the upload dialog (`UploadDialog.js:510`, `checkbox`), in every encrypted message (`Message.js:633`, `epoch`, `public-name`, `is-message-child`), in a file message's `key` slot (`Message.js:710`, see Files) |
| Listens on | itself (`click`), `self.Environment.activeRoute` or `document.body` (`yjs-default-key`, `yjs-key-deleted`; only without `epoch`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-keys` (`yjs-get-key`, `yjs-get-active-room-default-key`), `chat-m-keys-dialog` (`keys-dialog-show-event`) |
| Lifecycle | connectedCallback: renders CSS and HTML (first time), `click` listener, the two key listeners without `epoch`, then once: asks `c-keys` for its key. disconnectedCallback: removes the listeners |

A lock icon with the key name. Without `epoch` it shows the room's default key (the key new messages get); with `epoch` it shows the key of one message or file. A click opens the keys dialog.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `epoch` | `chat-m-message` (`Message.js:633`) | Show this key (`yjs-get-key`) instead of the room default key; no live updates then |
| `public-name` | `chat-m-message` (`Message.js:633`) | Fallback text if the key isn't stored: `Unknown key: <public-name>` |
| `checkbox` | `chat-a-input` (`Input.js:504`), `chat-m-upload-dialog` (`UploadDialog.js:510`) | Passed on to the keys dialog: open it in pick mode (choose the room default key) |
| `is-message-child` | `chat-m-message` (`Message.js:633`, `:710`) | Icon state `decrypted` instead of `has-key` when the key is found |
| `self` | `chat-m-message` (`Message.js:633`, `:710`) | Own message: other text shadow / icon filter colors |
| `message-uid` | – | Passed on as `messageUid` (see `references/chat-m-keys-dialog.md` Mismatches) |
| `title` | `v-webtorrent` (`Webtorrent.js:1375`) | Title of the `decrypted` icon (default "Message successfully decrypted!") |
| `state` | itself | `default` (no key), `has-key`, `key-not-found` |

**States** (`keyEventListener`, `:36`)

| Situation | `state` | Icon | Text |
|---|---|---|---|
| Key found | `has-key` | `decrypted` (`is-message-child`) / `has-key` | `chat-a-key-name private` with the key's private name, `no-avatar`; color from the epoch (`--color`, `--h4-color`) |
| `epoch` set, key not stored | `key-not-found` | `has-key` | `Unknown key: <public-name>` / `Unknown key!`; `pointer-events: none` |
| No `epoch`, no default key | `default` | `default` (open lock, pulsing) | "Caution: No active key!", underlined |

Without `epoch` it follows `yjs-default-key` (default key set / unset) and, on `yjs-key-deleted`, asks for the default key again. With `epoch` it asks once on connect; the name still follows renames through `chat-a-key-name`.

**Click** (`:20`): only in `has-key` / `default`: `keys-dialog-show-event` `{ command: 'show-modal', checkbox, epoch, messageUid }` (`epoch` of the shown key, `undefined` in `default`). See `references/chat-m-keys-dialog.md`.

**Files:** `Message.js:710` slots a status without `epoch` into the file view (`v-webtorrent`). The view hides the slot until the file's key is found, then replaces the element with a copy plus `epoch`, `public-name` and `title="File successfully decrypted!"` (`Webtorrent.js:1369`).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the private name and epoch are escaped into the `chat-a-key-name` attributes (`:39`). `public-name` comes from the message (peer data) and goes in as `textContent` (`:55`). `title` goes raw into `title="…"` (`:220`); only `v-webtorrent` sets it, with a constant.

Probe `probes/key-status-check.mjs` (Chromium, Firefox, 2026-12-14): input without key `default` / "Caution: No active key!"; default key set → `has-key` with its name; click → `{ command: 'show-modal', checkbox: true, epoch }` with the right epoch; own encrypted message → `has-key` / icon `decrypted`; key deleted → input back to `default`; after reload the message shows `key-not-found` "Unknown key: <name>" with `pointer-events: none`; no page errors. Keyboard (Chromium): Tab from the input reaches the status next to it and the one in the message, outline `solid 2px`; Enter / Space do nothing (see Accessibility). Headless Firefox: Tab cycles only textarea → send button → body (todo item 9).

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-default-key` | `globalEventTarget` (no `epoch`) | key container or `null` | Shows the new default key, or `default` |
| `answer` | `yjs-key-deleted` | `globalEventTarget` (no `epoch`) | | Asks for the default key again |
| – | `click` | itself | | `keys-dialog-show-event` (not in `key-not-found`) |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-key` | Connect, with `epoch` | `{ resolve, epoch }` |
| `user` | `yjs-get-active-room-default-key` | Connect without `epoch`; after `yjs-key-deleted` | `{ resolve }` |
| `ui` | `keys-dialog-show-event` | Click in `has-key` / `default` | `{ command: 'show-modal', checkbox, epoch, messageUid }` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| See which key new messages get | The status next to the input | `Input.js:504` |
| Pick the room's default key | Click the status next to the input (or in the upload dialog) → keys dialog in pick mode | `KeyStatus.js:20`, `KeysDialog.js:141` |
| See a message's key | The status in the message; click opens the keys dialog at that key | `Message.js:633` |
| From a script | `keys-dialog-show-event` `{ command: 'show-modal', checkbox, epoch }` on `document.body` | `KeyStatus.js:22` |
| Focus it | Tab (host `tabindex="0"`, `:focus-visible` outline) | `KeyStatus.js:16` |

**Mismatches / TODOs in the code**

None open for scripts or security.

**Accessibility (nice to have, todo item 9)**

- Tab reaches the status and shows the focus outline, but Enter / Space don't open the keys dialog, and the host has no `role` (probe: no `keys-dialog-show-event` on either key, Chromium and Firefox).
- In `key-not-found` the status is still a Tab stop (`tabindex 0`) although it does nothing (`pointer-events: none`).
