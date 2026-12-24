# chat-m-share-dialog

| Key | Value |
|---|---|
| Tag | `chat-m-share-dialog` (registered by `chat-m-message-dialog`, `chat-m-rooms`, `chat-m-provider` when they need it) |
| File | `src/es/chat/es/components/molecules/dialogs/ShareDialog.js` (submodule `chat`) |
| Class | `export default class ShareDialog extends Dialog` (`web-components-toolbox/src/es/components/molecules/dialog/Dialog.js`, see `references/chat-m-message-dialog.md`: Base `Dialog`) |
| Typedefs | none (`// @ts-check`) |
| In the DOM | inside its opener's shadow root: `chat-m-message-dialog` (`MessageDialog.js:176`, with its own `#show-modal` icon as child), `chat-m-rooms` (`Rooms.js:85`, one per room, kept in `shareDialogMap`), `chat-m-provider` (`Provider.js:123`, one, reused with new `href`) → `chat-m-share-dialog` → `dialog` |
| Listens on | its own elements (`input`, `click`); base `Dialog` |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-chat` (`chat-add`), `c-rooms` (`yjs-get-rooms`, `yjs-merge-active-room`), `c-event-driven-yjs` (`yjs-take-snapshot`) |
| Lifecycle | connectedCallback: renders its HTML (first time; the listeners after the render), base `Dialog` connectedCallback (opens with `open`). disconnectedCallback: removes the listeners, `close()`. `observedAttributes`: `href`, `href-title` |

Shares a link: as QR code, editable text, copy button, "share in this chat" and the system share sheet (`navigator.share`). The link is a room (with an optional snapshot and message anchor) or a provider.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace="dialog-top-slide-in-"` | all openers | Base `Dialog` CSS |
| `open="show-modal"` | `chat-m-rooms`, `chat-m-provider` | Opens as modal on connect (base `Dialog`) |
| `href` | `chat-m-provider` (`<name><><origin>`) | The link to share; else `location.href`. Changes later update QR code, copy text and textarea (`attributeChangedCallback`, `:96`) |
| `href-title` | `chat-m-provider` (`provider - <href>`) | Title in the `h4` (after `room-name`); changes update it |
| `room-name` | `chat-m-rooms` (the room), `chat-m-message-dialog` (empty) | Title in the `h4`; with a value and without `is-active-room`: the link is that room's stored `locationHref` (`yjs-get-rooms`); with `is-active-room`: allows the snapshot |
| `is-active-room` | `chat-m-rooms` (the current room), `chat-m-message-dialog` | The link is the current page (`location.href`); hides "share in this chat" |
| `take-snapshot-on-show` | `chat-m-rooms`, `chat-m-message-dialog` | With `is-active-room` and `room-name`: every `show()` takes a snapshot first, see Link |
| `take-snapshot-on-render`, `take-snapshot` | nobody yet (for future use) | Same for the first render / as default of `getLocationHref` |
| `hash` | `chat-m-message-dialog` (`#t_<ms>`) | Appended to the link (anchor to a message, see `references/m-chat.md`: Scroll position) |
| `title-append` | `chat-m-message-dialog` (" with anchor to this message") | Appended to the `h4` |
| `no-share-in-chat` | `chat-m-message-dialog`, `chat-m-rooms` (room not known yet) | Hides "share in this chat" |
| `chat-add-type`, `chat-add-id` | `chat-m-provider` (`share-provider`, its `id`) | `type` / `id` of the `chat-add` from "share in this chat" |
| `no-navigator-share` | `chat-m-provider` | Hides the system share icon |

**Renders** (`renderCustomHTML`, `ShareDialog.js:173`): `dialog` → `wct-menu-icon#close`, `h4` `Share: "<span#title-value>"` + `title-append`; when the link is known: `p` → `wct-qr-code-svg` (`data` = link), `textarea` (the link, editable), `div#controls` → `wct-dialog-clipboard#clipboard` (`#show-modal` copy icon, link in a `template`), `wct-icon-mdx#share-chat` (unless `is-active-room` / `no-share-in-chat`), `wct-icon-mdx#share-api` (if `navigator.share` exists and no `no-navigator-share`).

**Link** (`getLocationHref(takeSnapshot)`, `:243`), on render and on every `show()` (`:27`; then textarea, QR code and copy text get it):

- Base: `href` or `location.href`, plus `hash`.
- `is-active-room`: with `room-name` and a snapshot wanted (`take-snapshot-on-show` on show): `yjs-take-snapshot` (encodes the room's Yjs doc as `<room>.yjs`, seeds it over WebTorrent and IPFS, writes `magnet` and `cid` into the page URL; see `dcn-yjs` → `references/c-event-driven-yjs.md`: Snapshot), then `yjs-merge-active-room` `{ locationHref: location.href }` (saves the new URL to the room), then `location.href` + `hash`. So every opening of a message's or the current room's share dialog asks for a snapshot (intended); a new one is only taken when the room's CRDT changed since the last, otherwise the last one is reused (messages stay encrypted in it if they were). Without snapshot: the base link.
- `room-name` (not active): the room's `locationHref` from `yjs-get-rooms`.
- Else: the base link.

Editing the textarea updates QR code and copy text (`input`, `:36`).

**Share in this chat** (`#share-chat`, `:53`): `chat-add` `{ input: <the textarea>, clear: false, type: chat-add-type, id: chat-add-id }`, then the clipboard element shows "Added to chat: " (its copy dialog). Without `chat-add-type` it is a normal text message with the link; from a provider a `share-provider` message (see `references/c-chat.md`: `chat-add` types). The message is encrypted like any `chat-add` without key options (the room's default key).

**System share** (`#share-api`, `:41`): `navigator.share({ title: room-name || document.title, url: <textarea> })`; on an error (also cancel) the icon is removed and the copy dialog opens instead.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the title (`room-name`, `href-title`, `document.title`) is escaped (`:177`), later title changes go through `textContent` (`:103`). `title-append` is raw (only a constant from `chat-m-message-dialog`). The link is fully escaped (`escapeHTML(locationHref)`) into `wct-qr-code-svg data='…'`, the `textarea` and the clipboard `template` (`:183`, `:184`, `:188`). The full check also keeps the link exact: the parser decodes `&…` in the textarea and template text, e.g. `&copy=2` would become `©=2`. Updates on show and input go through `.value` / `setAttribute` (`:29`–`:31`, `:37`–`:38`). `chat-m-provider` escapes the provider `href` / `href-title` it passes in (`Provider.js:126`–`:127`). `chat-add-id` stays raw on purpose (`:129`): it is the provider's own `id` attribute, so it is already safe. One-off probe, not kept (crafted `hash`; native and regex, Chromium and Firefox): 0 injected elements and an exact round trip in all three sinks.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `input` | `textarea` | | QR code and copy text = the textarea |
| – | `click` | `#share-chat` | | See Share in this chat |
| – | `click` | `#share-api` | | See System share |
| – | `click`, `keyup`, `close-dialog` | base `Dialog`: itself and its show / close nodes, incl. its opener's `#show-modal` child (`click`, `close-dialog`), `document` (`keyup`) | | See Base `Dialog` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-take-snapshot` | Show (or render) with `is-active-room`, `room-name` and snapshot attribute | `{ resolve }` |
| `user` | `yjs-merge-active-room` | After the snapshot | `{ locationHref }` |
| `user` | `yjs-get-rooms` | Link of a not active room (`room-name`) | `{ resolve }` |
| `user` | `chat-add` | `#share-chat` | `{ input, clear: false, type, id }` |
| – | `no-scroll`, `backdrop-clicked` | base `Dialog` | see Base `Dialog` |

**User skills** (see `dcn-core/references/events.md`)

The dialog only builds a link and shows it. Scripts can do the same with events: the room link from `yjs-get-rooms` (`value[room].locationHref`) or `location.href`, a snapshot with `yjs-take-snapshot` (then read `location.href`), and post it with `chat-add` (see `references/chat-a-input.md`: Send a message).

| Action | How | Code |
|---|---|---|
| Share a room | Share icon of a room in `chat-m-rooms` (the current room: with a new snapshot) | `Rooms.js:73` |
| Share a link to a message | `chat-m-message-dialog` → share icon (current room + snapshot + `#t_<ms>`) | `MessageDialog.js:176` |
| Share a provider | Share icon in `chat-m-provider` (`<name><><origin>`, "share in this chat" sends a `share-provider` message) | `Provider.js:107` |
| Copy the link | `#clipboard` → `#show-modal` | `ShareDialog.js:186` |
| Post the link into the current chat | `#share-chat` (not for the current room) | `ShareDialog.js:53` |
| System share sheet | `#share-api` | `ShareDialog.js:41` |
| Change the link before sharing | Edit the `textarea` (QR code and copy follow) | `ShareDialog.js:36` |
| Scan | The QR code (`wct-qr-code-svg`) | `ShareDialog.js:183` |

**Mismatches / TODOs in the code**

- An options section is prepared but commented out (`<!-- <hr> <p>Options...</p> -->`, `:193`).
