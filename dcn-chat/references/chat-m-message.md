# chat-m-message

| Key | Value |
|---|---|
| Tag | `chat-m-message` |
| File | `src/es/chat/es/components/molecules/message/Message.js` (submodule `chat`) |
| Class | `export default class Message extends WebWorker(Intersection())` |
| Typedefs | `TextObjDeleted` (`Message.js:12`); uses `TextObj` (`controllers/Chat.js:7`, see `references/c-chat.md`), `ENCRYPTED` (`event-driven-web-components-prototypes/src/controllers/Crypto.js:13`), `KEY_CONTAINER` (`event-driven-web-components-yjs/src/es/controllers/Keys.js:55`) |
| In the DOM | `m-chat` → `ul` → `wct-load-template-tag` → `chat-m-message`; also: `m-chat` `section#empty` (static), `chat-a-input` `section#reply-to`, `chat-m-message-dialog`, and nested in itself as reply-to (`part="reply-to-li"`) |
| Listens on | its own elements (`click`, `dblclick`), itself (`webtorrent-load`), `globalEventTarget` (`chat-remove-${timestamp}`, `yjs-new-key`, `yjs-key-deleted`, `yjs-received-key`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-chat` (`chat-get-text-obj`), `c-event-driven-yjs` (`yjs-get-room`), `c-keys` (`yjs-get-key`, `yjs-decrypt`), `m-chat` (`chat-scroll`, `chat-scroll-once`, `message-intersection`, `chat-remove-${timestamp}`) |
| Lifecycle | connectedCallbackOnce: parses the `TextObj` from the `template`, sets `type` / `encrypted`, `yjs-get-room`. connectedCallback: renders (first time) or, with `update-on-connected-callback`, updates on the first intersection, listeners, then `message-rendered`. disconnectedCallback: removes the listeners |

One chat message: nickname, text (links, file, video call, key request / answer, shared provider), timestamp, the message it replies to, and the icon that opens `chat-m-message-dialog`. Decrypts encrypted messages itself.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `timestamp`, `uid` | creator | Identify the message (`timestamp` with the `t_` prefix, `Environment.timestampNamespace`). Used by `getUpdatedTextObj` when the `template` has no `TextObj` |
| `self` | creator | My own message: green, right aligned |
| `no-dialog` | creator | No `#show-modal` icon, no dialog; `v-webtorrent` is not rendered for magnet links (`processText` `isInsideDialog`) |
| `show-reply-to` | creator | Renders the message replied to (`renderReplyTo`) |
| `next-show-reply-to="true"` | creator | The reply-to message shows its own reply-to too (chain) |
| `reply-to-max-height` | creator | `max-height` of the reply-to text (default `6em`) |
| `update-on-connected-callback` | creator | On the first intersection: `update()` (fetch the latest synced `TextObj`), then `message-rendered` |
| `update-on-intersection` | creator | `update()` on every intersection |
| `static` | creator | No update on connectedCallback |
| `no-update` | creator | `update()` does nothing |
| `intersection-event-name` | creator | Dispatches this event (empty = `message-intersection`) on every intersection change |
| `width`, `box-shadow` | creator | CSS of the `li` (default `80%`, `none`) |
| `part="reply-to-li"` | `renderReplyTo` | Marks the nested reply-to message (clickable, scrollable text) |
| `scroll-target` | `m-chat` (the remembered scroll message, `molecules/Chat.js:523`) | On `webtorrent-load`: dispatches `chat-scroll-once` with its own timestamp, so `m-chat` scrolls it into view again after its media grew |
| `from-load-template-tag="lazy"` | `wct-load-template-tag` | On `webtorrent-load`: no scroll (code commented out) |
| `deleted` | `chat-m-message-dialog` (its copy, on `#delete`); `m-chat` intends to on delete but misses, see `references/m-chat.md` Mismatches | Line-through |
| `type` | itself | `TextObj.type`, else `encrypted` or `default`; `error` if the `template` could not be parsed |
| `encrypted`, `decrypted`, `intersecting` | itself | State |

`m-chat` also sets `includes-magnet`, `was-last-message`, `first-render`; `Message.js` does not read them.

**Renders** (`renderList`, `Message.js:621`): `li[part=li]` (`deleted`) → `div` → (`chat-a-key-status` if encrypted, `chat-a-nick-name.user` unless deleted) + `wct-icon-mdx#show-modal` (unless `no-dialog`); `span.text` ("Loading..." / "Decrypting..." / "Message got deleted!"); `time.timestamp`. `span.text` is then filled by `processText` (`Message.js:643`, in a web worker, through `Shadow.htmlPurify`):

| `TextObj` | Text becomes |
|---|---|
| encrypted, not decrypted | `chat-a-key-request-button` (request the key) |
| `type: 'jitsi-video-started'` | "just entered the video conference room: `src`" + `wct-button#send` (`request-event-name="jitsi-dialog-show-event"`) |
| `type: 'jitsi-video-stopped'` | "just left the video conference room: `src`" + icon |
| `type: 'share-provider'` | "shared the following provider:" + `chat-a-provider-name` (`id`, `provider-dialog-show-event`) |
| `type: 'key-request'` | `chat-a-key-request-message` (`unknown`, `answered`); hidden for others while `unknown` (CSS) |
| `type: 'key-answer'` | text + `chat-a-key-name` (`keyName`, `keyEpoch`) |
| default | URLs → `a` (IPFS links with `room=` are rewritten to the own origin; own host + `room=` gets `route`, `_self`); `magnet:` → `v-webtorrent` (pin, download, reset, trash, key status, request key; see `dcn-files/references/v-webtorrent.md`), unless `no-dialog`. Text with `<` gets no links |

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): every `TextObj` field comes from a peer.

- `text`: light `escapeHTML(text, true)` (`<` `>`) before `processText` (`Message.js:516`); the worker's result goes into `span.text` through `Message.htmlPurify` (`:520`). Quotes stay raw, so the URL and magnet matches stop at `"` and `'` (`:682`, `:697`) before they go into `href="…"` / `torrent-id="…"`; the rest stays text. Probe `probes/message-attr-check.mjs` (Chromium native + regex, Firefox, 2026-12-16): a link / magnet with `"style=… probe=…` gets no extra attribute, `onmouseover` neither.
- `processText` escapes `src`, `id`, `keyName`, `keyEpoch` first (`:644`); the worker gets `escapeHTML` through the `//import` string (`:520`, see `WebWorker`). It works on the worker's copy, so `m-chat` still compares the raw `keyEpoch` (`molecules/Chat.js:631`). Probe `probes/escape-fixes-check.mjs`: a crafted `keyEpoch` with `'` arrives exact in `chat-a-key-name epoch='…'` (`:672`).
- Attributes in `renderList`: `epoch`, `public-name`, `uid`, `nickname` escaped (`:628`, `:629`); `type` on the dialog (`:74`); `replyTo.timestamp` → `Number()` (`:584`). The room name passed to the worker is escaped (`:520`).
- `<template>` transport: `escapeHTML(JSON.stringify(…))` for the dialog (`:79`), its message copy (`:83`), the reply-to message (`:585`), `chat-a-key-request-button` (`:649`), `chat-a-key-request-message` (`:667`).
- `uid` and `timestamp` are validated before by `m-chat` (`Chat.isValidTextObj`, see `references/m-chat.md`).

**Decryption** (`renderHTML`, `Message.js:474`): `yjs-get-key` `{ epoch }` → key container. With a key: `yjs-decrypt` `{ encrypted, key, uid }`; the decrypted text is JSON `{ text, id, src }` (else plain text). It keeps the decrypted text for the dialog only; `textObj` stays encrypted. Then it listens to `yjs-key-deleted`. Without a key: listens to `yjs-new-key` and `yjs-received-key`. A matching `epoch` in one of them removes those listeners and re-renders (`update`).

**Update** (`update`, `Message.js:591`): `chat-get-text-obj` → the latest `TextObj` from `c-chat` (missing = `{ deleted: true }`). Re-renders only if it differs (encrypted: or the key container changed).

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | `wct-icon-mdx#show-modal` | | Opens `chat-m-message-dialog` (loads it once with the `TextObj` and decrypted text; a copy of the message with `show-reply-to` goes after its `h4`) |
| – | `dblclick` | `li` (only with `#show-modal`) | | Same as `click` |
| – | `click` | reply-to `chat-m-message` | | `chat-scroll` `{ scrollEl: replyTo.timestamp }` |
| `ui` | `webtorrent-load` | itself | | With `scroll-target`: `chat-scroll-once` `{ scrollEl: <own timestamp> }` (`Message.js:105`) |
| `ui` | `chat-remove-${timestamp}` | `globalEventTarget` | `{ textObj }` | Same `timestamp` and `uid`: `update()` |
| `answer` | `yjs-new-key`, `yjs-received-key`, `yjs-key-deleted` | `globalEventTarget` | `newKey` / `decrypted` / `deleted[]` | See Decryption |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-room` | connectedCallbackOnce | `resolve` (room name for `v-webtorrent`) |
| `user` | `chat-get-text-obj` | `update()`, `renderReplyTo` | `{ textObj, resolve }` |
| `user` | `yjs-get-key` | Encrypted message, before decrypting | `{ resolve, epoch }` |
| `user` | `yjs-decrypt` | Encrypted message with a key | `{ resolve, encrypted, key, uid }` |
| `ui` | `message-rendered` | Rendered / updated, visible | `{ message: this }` |
| `ui` | `message-intersection` (or `intersection-event-name`) | Intersection change, with `intersection-event-name` | `{ scrollEl, entry, target }` |
| `ui` | `chat-scroll` | Reply-to click | `{ scrollEl: replyTo.timestamp }` |
| `ui` | `chat-scroll-once` | `webtorrent-load` with `scroll-target` | `{ scrollEl: <own timestamp> }` |
| `ui` | `jitsi-dialog-show-event` | Click on `wct-button#send` in a `jitsi-video-started` message (dispatched by `wct-button`) | `Button.getEventDetail` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Find a message | `m-chat chat-m-message` with the text in `shadowRoot.querySelector('li').innerText`; or by attribute `[timestamp="t_<ms>"][uid="<uid>"]` | `Message.js:621` |
| Read a message | `await el.textObj` (the `TextObj`; encrypted messages stay encrypted here), the readable text in `li span.text` | `Message.js:769`, `:520` |
| Open the message dialog (delete, reply, …) | Click `wct-icon-mdx#show-modal` or double-click the `li`; then see `chat-m-message-dialog` | `Message.js:57` |
| Jump to the message replied to | Click the reply-to message (`[part=reply-to-li]`), or dispatch `chat-scroll` `{ scrollEl }` | `Message.js:115` |
| Join a video call | Click `wct-button#send` in a `jitsi-video-started` message (`jitsi-dialog-show-event`) | `Message.js:655` |
| Request the key of an encrypted message | `chat-a-key-request-button` in `span.text`, see `dcn-crypto-keys` | `Message.js:648` |
| Open the sender's user dialog | Click `chat-a-nick-name`, see `dcn-users` | `Message.js:629` |
| File actions (pin, download, reset, delete) | Icons in `v-webtorrent` (magnet messages), see `dcn-files/references/v-webtorrent.md` | `Message.js:692` |

**Mismatches / TODOs in the code**

- Listener names are kept on the element (`chatRemoveEventName`, `keysEventNames`): removed on disconnect, the key listeners added again on connect. Checked 2026-12-20 (`probes/events-deleted-check.mjs`: the deleted message's `chat-remove-<ts>` is gone; `event-run.mjs` + `probes/files/live-keys.mjs`: key listeners 0 while routed away, back after each return, no growth). One `chat-remove-` with an empty timestamp stays live on `p-chat` after the delete run, from an element without a timestamp (source not traced).
