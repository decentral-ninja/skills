# chat-a-room-name

| Key | Value |
|---|---|
| Tag | `chat-a-room-name` (registered by `chat-m-rooms` `molecules/Rooms.js:374`, `chat-m-key` `Key.js:456`, `chat-m-provider` `Provider.js:654`) |
| File | `src/es/chat/es/components/atoms/roomName/RoomName.js` (submodule `chat`) |
| Class | `export default class RoomName extends Shadow()` |
| Typedefs | none; JSDoc `roomPromise` `{ room, isActiveRoom }` (`:31`) (`// @ts-check`) |
| In the DOM | rooms list (`chat-m-rooms` → `li` → `div`), key cards (origin room, shared / received rooms), provider cards (origins that are rooms) → `a` → `div` (name) + `div.aka` |
| Listens on | `globalEventTarget` (`room-name-aka`) |
| Dispatches from | itself (`yjs-get-specific-room`) |
| Needs | `c-rooms` (`yjs-get-specific-room`, when no `room` is given) |
| Lifecycle | constructor: reads the data (template or arguments); renders again once the room is known. connectedCallback: renders CSS and HTML (first time, "Loading..." without a name), the listener; once: the room (given, else `yjs-get-specific-room`). disconnectedCallback: removes the listener |

A room name as link, with its aka name below it (`chat-m-room-name-aka-dialog`).

**Data** (constructor, `:16`): `{ roomName, room?, isActiveRoom? }` from the `template` (JSON, escaped by the producers), else the constructor arguments `(roomName, room, isActiveRoom)`. `room` is the room object of `chat-rooms` (see `c-rooms`); without it, `yjs-get-specific-room` `{ roomName }` resolves `{ room, isActiveRoom }`.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `route` | `chat-m-rooms` (`room-key-index-<i>`) | Copied to the link; `chat-m-rooms` builds the `href` on click |
| `mode=false` | `chat-m-rooms` | Shadow mode of `Shadow` |
| `title` | itself | The room name; `currently active room` for the active room |
| `is-active-room` | itself | Active room: disabled colors, link not clickable (CSS) |

**Renders** (`renderHTML`, `:155`): `a` with one of, first match: `route` (the host's), `route href` = `room.locationHref`, nothing while loading, else `route href="?page=/chat&room=<encodeURIComponent(name)>&<Environment.providerQuery>"`. Inside: `div` the name, `div.aka` the aka name (hidden when empty).

`room-name-aka` (`:24`, from `chat-m-room-name-aka-dialog`): if `detail.key` is this room, sets the aka text (`textContent`).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): room names come from links and from keys / providers of other users. Escaped: the name (`:157`) in the text; the link's room parameter (`:161`) is the raw name, `encodeURIComponent`, then escaped; the aka (`:163`). `title` (`:158`) gets the raw name via `setAttribute` (no entities shown). Not escaped: `route` (`:161`, set by `chat-m-rooms` to `room-key-index-<i>`, read back with `getAttribute`) and `room.locationHref` (`:161`, the browser's own `location.href`, see `chat-m-rooms`).

Probe `probes/room-name-check.mjs` (Chromium, Firefox, 2026-12-16; built like `Rooms.js:552` next to `chat-a-input`, room name `chat-a&b=1#c+d"<i data-probe=1>`, no `locationHref`): nothing injected, name shown as text, `title` is the plain name, the link's `room` parameter decodes to the exact name, no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `room-name-aka` | `globalEventTarget` | `{ key, aka, liCount }` | Sets the aka text if `key` is this room |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-specific-room` | First connect, when no `room` was given | `{ roomName, resolve }` → `{ room, isActiveRoom }` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Go to a room | Click its name (rooms list, key card, provider card) | `RoomName.js:161` |

**Mismatches / TODOs in the code**

- None open.
