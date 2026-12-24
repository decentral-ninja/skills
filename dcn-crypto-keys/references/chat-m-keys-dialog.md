# chat-m-keys-dialog

| Key | Value |
|---|---|
| Tag | `chat-m-keys-dialog` (registered by `p-chat`, `components/pages/Chat.js:165`) |
| File | `src/es/chat/es/components/molecules/dialogs/KeysDialog.js` (submodule `chat`) |
| Class | `export default class KeysDialog extends Dialog` (`web-components-toolbox/src/es/components/molecules/dialog/Dialog.js`, see `dcn-chat` → `references/chat-m-message-dialog.md`: Base `Dialog`) |
| Typedefs | none; uses `KEY_CONTAINER(S)` from `Keys.js` and `JSON_WEB_KEY_TO_CRYPTOKEY_ERROR` from `Crypto.js` (`// @ts-check`) |
| In the DOM | one, in the `p-chat` header: `o-header` → `header` → `div` → `div` → `chat-m-keys-dialog` (`Chat.js:64`) → `dialog` → `#keys` → `wct-load-template-tag` → `chat-m-key` (one per key) |
| Listens on | `document.body` (`keys-dialog-show-event`, base `Dialog`), `self.Environment.activeRoute` or `document.body` (key answers), itself (`key-checked`), its own elements (`click`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-keys` (`yjs-get-keys`, `yjs-get-active-room-default-key`, `yjs-set-active-room-default-key`, `yjs-set-new-key`, `yjs-set-key`, `yjs-delete-key`) |
| Lifecycle | connectedCallback: renders its HTML (first time), base `Dialog` connectedCallback, then the listeners. disconnectedCallback: removes the listeners, `close()` (so marked keys get deleted) |

Shows all my keys as `chat-m-key` cards: generate, upload, download, delete, rename. Opened from a `chat-a-key-status` with `checkbox`, it is also the picker for the room's default key ("Select a key:", then `set` / `unset`).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace="dialog-top-slide-in-"` | `p-chat` | Base `Dialog` CSS |
| `show-event-name="keys-dialog-show-event"` | `p-chat` | Base `Dialog` opens on this event on `document.body` |
| `checkbox` | itself, from the show `detail.checkbox` (`:31`) | Title "Select a key:", checkbox on each card, the `section[buttons]` shows |
| `has-checked` | itself (a card is checked) | Shows `#encrypt` (`set`), hides `#remove-encryption` (`unset`) |
| `touched` | itself (a user changed a checkbox; removed on close) | Without it neither `set` nor `unset` shows |
| `active` | itself (`setActive`, `:558`) | Epoch of the highlighted card |

**Renders** (`renderCustomHTML`, `:341`): `dialog` → `wct-menu-icon#close`, `h4#title-default` "Keys:" / `h4#title-checkbox` "Select a key:", a link to `?page=/encryption`, `section[controls]` → `div#add-key` ("Generate key") and `div#upload-key` ("Upload key textfile"), `div#keys`, `section[buttons]` → `wct-button#cancel` (`close`), `#encrypt` (`set`), `#remove-encryption` (`unset`).

**Show** (`:20`): base `Dialog` calls `show(command)`; before that `showEventListener` (`:58`) keeps the event `detail` `{ command, checkbox, epoch, messageUid }`. Then:

1. `yjs-get-keys` → `renderData` (`:415`): `yjs-get-active-room-default-key`, then `renderKeys` (`:440`).
2. `checkbox` attribute and card classes from `detail.checkbox`; `epoch` and `messageUid` are kept.
3. Without `checkbox`: every card gets `no-checkbox` and its checkbox is reset.
4. `setActive('epoch', epoch, …)` (`:526`): highlights the card of that epoch (class `active`), scrolls to it, and with `checkbox` checks it (waits for `loadPromise` if the card isn't loaded yet).

**Cards** (`renderKeys`, `:440`): newest activity first: the latest timestamp of `private.origin` (`timestamp`, `setTimeStamp`), `shared`, `received`, `encrypted`, `decrypted`. Each card is a `wct-load-template-tag` (`epoch`, `order`, classes `active`, `no-checkbox`, `is-default`; `copy-class-list`) holding `chat-m-key` with the JSON `{ epoch, keyContainer, order }` (`renderKey`, `:490`). A known epoch is updated in place (`key.update(…)`, `is-default` toggled), new ones are prepended. A `keyContainers.error` renders a red `Error: …` line instead.

**Live updates** (`keysEventListener`, `:171`): on `yjs-keys`, `yjs-new-key`, `yjs-key-deleted`, `yjs-encrypted`, `yjs-decrypted`, `yjs-shared-key`, `yjs-received-key`: on an error stop; else, if open, re-render with `detail.keyContainers`, or `detail` itself if it is an array (`yjs-keys` answers with the plain array, `Keys.js:132`), else `null` (`:173`). `null` (e.g. `yjs-encrypted` with a key that isn't stored, `Keys.js:731`) stops at the guards in `renderData` (`:416`) and `renderKeys` (`:441`). Probe (Chromium, Firefox): a `null` answer gives no page error; a `yjs-keys` event with the array adds the new card. `c-keys` sends these answers as events only when the request has no `resolve` or has `dispatch: true`. Today `yjs-encrypt` / `yjs-decrypt` are always called with `resolve` only (`Chat.js:184`, `Input.js:601`, `:615`, `Message.js:484`), so `yjs-encrypted` / `yjs-decrypted` don't arrive here yet. The same goes for `yjs-keys`: the only `yjs-get-keys` is this dialog's own, with `resolve` (`:21`).

**Generate** (`#add-key`, `:83`): sets `updating` (no clicks while it works), `yjs-set-new-key` `{ setActiveRoomDefaultKey, acceptAnyKey: true, dispatch: true, resolve }`, and removes `updating` once `c-keys` answers (`:96`). With `dispatch: true` the answer also goes out as `yjs-new-key`, so the dialog redraws and `chat-a-key-status` updates. `setActiveRoomDefaultKey` is `true` when no card is checked and none is the default. So the first key becomes the room's default.

**Upload** (`#upload-key`, `:100`): file picker (`text/plain`, several files). Each file: `yjs-set-key` `{ resolve, dispatch: true, keyContainer: <file text>, setActiveRoomDefaultKey (as above), acceptAnyKey: true }` (`:115`). On success the new card is highlighted (not checked). `acceptAnyKey: true` skips the whitelist: an upload is my own choice, see `references/c-keys.md`: Adding a key. The file is what a card's download icon writes (`JSON.stringify(keyContainer)`, `Key.js:29`).

**Delete:** the trash icon on a card toggles `deleted` (`Key.js:39`); nothing is sent yet. `close()` (`:65`) sends `yjs-delete-key` `{ epochs: <all chat-m-key[deleted]>, dispatch: true }` and removes those cards. So keys are deleted when the dialog closes: close icon, `close` button, `set` / `unset`, backdrop, Escape, or the element leaves the DOM. A deleted key can't decrypt its messages anymore unless it is uploaded again or requested.

**Set / unset the room key** (`#encrypt` and `#remove-encryption`, both `:141`): closes, then `yjs-set-active-room-default-key` `{ epoch }`: the checked card's epoch (`set`) or `''` (`unset` = no default key, new messages unencrypted). `set` is hidden when the checked card is already the default (`:307`). With a `messageUid` it would re-encrypt one message instead; not built, see Mismatches.

**Checkbox** (`key-checked` from a card, `:159`, stopped here): one checked → `has-checked`, all other cards get `no-checkbox` (single choice); unchecked → the checkboxes come back. A real user input (`detail.event`) sets `touched`. `close` (`#cancel`, `:129`) also unchecks all cards.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the card's `epoch` attribute and the JSON in its `template` are escaped (`escapeHTML`, `:491`). The epoch is also used raw in `querySelector('[epoch=\'…\']')` (`:460`, `:533`, `:553`). That's safe because `c-keys` only stores epochs matching `^[\w{}":,-]+$` (no `'`, see `references/c-keys.md`: Adding a key). The error line puts `JSON.stringify(keyContainers.error)` raw into `innerHTML` (`:446`). The error comes from `c-crypto` (`JSON_WEB_KEY_TO_CRYPTOKEY_ERROR`), not from other users, so there's no known injection path. Not probed.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `user` | `keys-dialog-show-event` | `document.body` (base `Dialog`, `show-event-name`) | `{ command: 'show-modal', checkbox, epoch, messageUid }` | See Show |
| `answer` | `yjs-keys`, `yjs-new-key`, `yjs-key-deleted`, `yjs-encrypted`, `yjs-decrypted`, `yjs-shared-key`, `yjs-received-key` | `activeRoute` / `document.body` | `{ keyContainers, … }` (`yjs-keys`: the array) | See Live updates |
| – | `key-checked` | itself (from `chat-m-key`) | `{ event, checked }` | See Checkbox |
| – | `click` | `#add-key`, `#upload-key`, `#cancel`, `#encrypt`, `#remove-encryption` | | See above |
| – | `click`, `keyup`, `close-dialog` | base `Dialog`: itself and its show / close nodes (`click`, `close-dialog`), `document` (`keyup`) | | See Base `Dialog` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-keys` | Show | `{ resolve }` |
| `user` | `yjs-get-active-room-default-key` | Every render | `{ resolve }` |
| `user` | `yjs-set-new-key` | `#add-key` | `{ setActiveRoomDefaultKey, acceptAnyKey: true, dispatch: true, resolve }` |
| `user` | `yjs-set-key` | `#upload-key`, per file | `{ resolve, dispatch: true, keyContainer, setActiveRoomDefaultKey, acceptAnyKey: true }` |
| `user` | `yjs-delete-key` | Close with cards marked `deleted` | `{ resolve, epochs, dispatch: true }` |
| `user` | `yjs-set-active-room-default-key` | `set` / `unset` | `{ epoch }` (`''` for unset) |
| – | `no-scroll`, `backdrop-clicked` | base `Dialog` | see Base `Dialog` |

**User skills** (see `dcn-core/references/events.md`)

The dialog is a front end for `c-keys`. Scripts use the same events directly (with `resolve`), and pass `acceptAnyKey: true` only for keys the user chose themselves.

| Action | How | Code |
|---|---|---|
| Open the keys list | Click a `chat-a-key-status` in a message (state `has-key` / `default`) | `KeyStatus.js:20` |
| Pick the room's default key | Click the `chat-a-key-status` next to the input or in the upload dialog (with `checkbox`) → check a card → `set` | `Input.js:504`, `UploadDialog.js:510`, `KeysDialog.js:141` |
| Send unencrypted from now on | Same, uncheck all → `unset` | `KeysDialog.js:141` |
| Open from a script | `document.body.dispatchEvent(new CustomEvent('keys-dialog-show-event', { detail: { command: 'show-modal', checkbox, epoch } }))` | `KeysDialog.js:58` |
| Generate a key | `#add-key` | `KeysDialog.js:83` |
| Upload a key file | `#upload-key` (`acceptAnyKey: true`) | `KeysDialog.js:100` |
| Download a key | Download icon on a card (`decentral-ninja_<name>`) | `Key.js:28` |
| Delete keys | Trash icon on cards, then close the dialog | `Key.js:39`, `KeysDialog.js:65` |

**Mismatches / TODOs in the code**

- Re-encrypting one message isn't built (`:144`–`:147`). With `messageUid` the `set` button only logs `****TODO:*****`. A second TODO there (`:145`) plans a checkbox to also make this key the room's default key. No one sets `message-uid` on a `chat-a-key-status` yet (`KeyStatus.js:27` reads it), so the branch can't be reached now.
- `isDialogOpen` (`:601`) reads `this.dialog.hasAttribute('open')`, but the dialog only exists after the first show. `keysEventListener` (`:173`) calls it on every `yjs-new-key` / `yjs-key-deleted` / … from `c-keys`, so a key change before the keys dialog was ever opened throws "Cannot read properties of undefined (reading 'hasAttribute')". Through the UI only reachable when `c-keys` reports a storage change by itself (`Keys.js:544`, e.g. a key added in another tab); every key user skill hits it (`dcn-user-generate-key` etc.). Console error only: the dialog renders fresh on show.
- The key cards come through `wct-load-template-tag` (`:491`), which inserts its template one animation frame later. When the dialog re-renders before that frame (closed and reopened at once), the tag has no parent any more and rejects with `undefined` (web-components-toolbox `LoadTemplateTag.js:129`, `:142`); nobody catches it: `Uncaught (in promise) undefined`. Console noise only. Not reachable by hand; two key file skills back to back hit it (`dcn-user-upload-key` test, CDP stack, 2026-12-21).