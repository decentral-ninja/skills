# chat-m-jitsi-dialog

| Key | Value |
|---|---|
| Tag | `chat-m-jitsi-dialog` (registered by `p-chat`, `components/pages/Chat.js:160`) |
| File | `src/es/chat/es/components/molecules/dialogs/JitsiDialog.js` (submodule `chat`) |
| Class | `export default class JitsiDialog extends Dialog` (`web-components-toolbox/src/es/components/molecules/dialog/Dialog.js`, see `references/chat-m-message-dialog.md`: Base `Dialog`) |
| Typedefs | none (`// @ts-check`) |
| In the DOM | `p-chat` → `o-header` → `chat-m-jitsi-dialog` → `dialog` (`components/pages/Chat.js:60`). One per chat page, always there |
| Listens on | `document.body` (`jitsi-dialog-show-event`, through `show-event-name`), its own elements (`click`); base `Dialog` |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-event-driven-yjs` (`yjs-get-room`); `chat-a-input` listens to its `jitsi-video-*` events |
| Lifecycle | connectedCallback: renders its HTML (first time), base `Dialog` connectedCallback, once `yjs-get-room`, listeners. disconnectedCallback: removes the listeners, `stop()` (dispatches `jitsi-video-stopped`), `close()` |

The video call of the room: a Jitsi Meet room in an iframe. Opening it joins the call and announces it in the chat; others join through the button in that message.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace="dialog-top-slide-in-"` | `p-chat` | Base `Dialog` CSS |
| `show-event-name="jitsi-dialog-show-event"` | `p-chat` | Base `Dialog`: opens on that event on `document.body` |
| `started` / `stopped` | itself (`start()` / `stop()`) | CSS: shows `#stop` while started, `#start` while stopped |

**Renders** (`renderCustomHTML`, `JitsiDialog.js:118`): `dialog` → `wct-menu-icon#close`, `h4` "Video conference:", hint `("click: Join in browser")`, `wct-icon-mdx#start` ("Restart voice call"), `wct-icon-mdx#stop` ("Stop voice call"), `a[target=_blank]` "If the video call does not work 100%, click this link!" (`href` = the call URL). When the room is known (`yjs-get-room`): `wct-iframe` with a JSON `template` (`width` / `height` = the window, `src`, `allow="autoplay; display-capture; encrypted-media; picture-in-picture; web-share; clipboard-write; fullscreen; screen-wake-lock; microphone; camera; window-management;"`, `allowfullscreen`, `referrerpolicy="no-referrer-when-downgrade"`; `:130`).

**Call URL** (`iframeSrc`): `Environment.jitsis[0]` (`https://meet.mgrs.dev`, see `dcn-core/references/environment.md`) + `/` + the room name, e.g. `https://meet.mgrs.dev/chat-random-room-…` (`:137`). A `jitsi-dialog-show-event` whose `detail.this` has a `src` attribute (the join button in a `jitsi-video-started` message, `wct-button` `request-event-name`, `detail.this` = the button) replaces it: link `href`, iframe `src` and `wct-iframe` `src` (`:26`).

**Start / stop:**

- The first `show()` calls `start()` once, then `show` is the plain base `show` (`:19`). So the first opening joins the call; closing the dialog later does **not** leave it (the iframe stays, the call goes on in the background).
- `start()` (`:164`): dispatches `jitsi-video-started` `{ iframe, iframeSrc }`, sets `started`, appends the `wct-iframe` into the `dialog` (the iframe loads = joins). `#start` click: `start()` again (rejoin, announces again).
- `stop()` (`:181`): dispatches `jitsi-video-stopped` `{ iframe, iframeSrc }`, sets `stopped`, removes the `wct-iframe` (leaves the call). `#stop` click and `disconnectedCallback` call it.
- Link click: `stop(false)`: removes the iframe without an event (the call goes on in the new tab; no "left" message).
- `chat-a-input` listens to both events on `globalEventTarget` (`Input.js:135`, `:147`): sets / removes `custom-notification` on its `#jitsi` icon and sends a `chat-add` of `type: 'jitsi-video-started'` / `'jitsi-video-stopped'` with `iframeSrc` (stored as `src`). `chat-m-message` renders "just entered the video conference room: `src`" + join `wct-button#send` (`src`, `request-event-name="jitsi-dialog-show-event"`), or "just left …" (see `references/chat-m-message.md`).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the `src` of a peer's `jitsi-video-started` message is escaped in the message HTML (`Message.processText`), and the dialog reads it back with `getAttribute('src')` (decoded). It only takes it as iframe `src` and link `href` if `JitsiDialog.isAllowedSrc` passes (`:27`–`:31`, `:198`): `new URL(src)` must parse and its protocol must be `http(s)`, so `javascript:` and other schemes are dropped (the dialog keeps its own `iframeSrc`). Other `http(s)` hosts than `Environment.jitsis` stay allowed on purpose (other Jitsi servers): such a call loads that site into the call iframe with the `allow` list, so only join calls from peers you trust. The iframe JSON `template` (`:133`) gets only the own `iframeSrc` (window size, `Environment.jitsis`, room name). The room name comes raw from the URL (`?room=`, a shared link), so `src` is written with `JSON.stringify` + `escapeHTML` (`:137`): a `"` stays inside the JSON string and can't add keys (`wct-iframe` sets every key as an iframe attribute, `Iframe.js:35`, e.g. `onload`).

Probe `probes/jitsi-room-check.mjs <engine> <normal|onload|src|srcdoc>` (Chromium, Firefox, 2026-12-15): room names that add `onload`, a second `src` (`javascript:`) or `srcdoc` stay in the `src` string, no marker ran; `normal` loads the call URL.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `jitsi-dialog-show-event` | `document.body` (`show-event-name`) | `{ command }` (from `chat-a-input`) or the `wct-button` detail with `this` (from a message) | Takes `detail.this`'s `src` if there is one, then base `show` (first time: `start()`) |
| – | `click` | `#start` / `#stop` | | `start()` / `stop()` |
| – | `click` | `a` (the link) | | `stop(false)` |
| – | `click`, `keyup`, `close-dialog` | base `Dialog`: itself and its show / close nodes (`click`, `close-dialog`), `document` (`keyup`) | | See Base `Dialog` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-room` | First connect | `{ resolve }` → `{ locationHref, room }` |
| `ui` | `jitsi-video-started` | `start()` (first show, `#start`) | `{ iframe, iframeSrc }` |
| `ui` | `jitsi-video-stopped` | `stop()` (`#stop`, disconnect) | `{ iframe, iframeSrc }` |
| – | `no-scroll`, `backdrop-clicked` | base `Dialog` | see Base `Dialog` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Start the room's video call | Click `#jitsi` in `chat-a-input`; event: dispatch `jitsi-dialog-show-event` `{ command: 'show-modal' }` (on `document.body` or anything below it). First time: joins and announces it in the chat | `Input.js:52`, `JitsiDialog.js:19` |
| Join a call someone announced | Click the join `wct-button#send` in their "just entered the video conference room" message (uses its `src`) | `Message.js:655`, `JitsiDialog.js:26` |
| Leave the call | `#stop` (announces "just left") | `JitsiDialog.js:37` |
| Rejoin | `#start` (announces again) | `JitsiDialog.js:36` |
| Open the call in a new tab | The link in the dialog (no "left" message) | `JitsiDialog.js:38` |
| Hide the dialog, stay in the call | `#close`, Escape or backdrop | base `Dialog` |

Media (camera, microphone, screen) happen inside the cross-origin Jitsi iframe: outside of DCN's events, a script cannot drive them.

**Mismatches / TODOs in the code**

- **Security: call URL** (one-off probe, not kept; the room-name path: `probes/jitsi-room-check.mjs`). `isAllowedSrc` accepts `http(s)` only, so other schemes (e.g. `javascript:`) are dropped. By design any `https` site still loads into the call iframe with camera, microphone and display capture in `allow` (the browser's permission prompt names the iframe origin); it is re-posted by the joiner's `start()`.