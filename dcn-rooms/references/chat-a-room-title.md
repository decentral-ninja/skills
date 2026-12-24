# chat-a-room-title

| Key | Value |
|---|---|
| Tag | `chat-a-room-title` (registered by `p-chat`, website `src/es/components/pages/Chat.js:200`) |
| File | `src/es/chat/es/components/atoms/roomTitle/RoomTitle.js` (submodule `chat`) |
| Class | `export default class RoomTitle extends Shadow()` |
| Typedefs | none; JSDoc `roomPromise` `{ locationHref, room: Promise<string> & { done } }` (`:33`) (`// @ts-check`) |
| In the DOM | header, first item: `p-chat` → `o-header` → `header` → `chat-a-room-title` (`Chat.js:52`) → `a` → `div.name` (`wct-icon-mdx#show-modal` + `h1`) + `div.aka` |
| Listens on | itself (`click`), `globalEventTarget` (`room-name-aka`) |
| Dispatches from | itself |
| Needs | `c-event-driven-yjs` (`yjs-get-room`), `c-rooms` (`yjs-get-active-room`), `chat-m-rooms` (`open-room`) |
| Lifecycle | connectedCallback: renders CSS and HTML ("Loading..."), the listeners; once `yjs-get-room`, then `yjs-get-active-room` and renders the name. disconnectedCallback: removes the listeners |

The current room name as page title in the header, with its aka name; a click opens the rooms dialog.

**Attributes:** none.

**Renders** (`renderHTML`, `:173`): `a href="#"` → `div.name` with the chevron icon ("open rooms") and `h1` (name, also its `title`), `div.aka` (aka of the active room).

**Click** (`:17`): `preventDefault`, `open-room` (bubbles, composed) → `chat-m-rooms` opens its dialog.

`room-name-aka` (`:26`): if `detail.key` is the current room, sets the aka text (`textContent`).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the room name comes from the URL (`?room=`, a shared link) and renders on page load. Escaped: the name in `title` and `h1` (`:174`), the aka (`:181`). Covered by `probes/rooms-check.mjs` (a room name breaking out of attributes, Chromium, Firefox, 2026-12-15): no element injected anywhere on the page.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | itself | | `open-room` |
| `ui` | `room-name-aka` | `globalEventTarget` | `{ key, aka, liCount }` | Sets the aka text if `key` is the current room |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-room` | First connect | `{ resolve }` → `{ locationHref, room }` |
| `user` | `yjs-get-active-room` | After `yjs-get-room` | `{ resolve }` → the active room object |
| `ui` | `open-room` | Click | |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| See the current room and its aka | Header title | `RoomTitle.js:173` |
| Open the rooms dialog | Click the title; or `open-room` on `globalEventTarget` | `RoomTitle.js:17` |

**Mismatches / TODOs in the code**

- None open.
