# chat-m-room-name-aka-dialog

| Key | Value |
|---|---|
| Tag | `chat-m-room-name-aka-dialog` (registered by `chat-m-rooms`, `molecules/Rooms.js:115`) |
| File | `src/es/chat/es/components/molecules/dialogs/RoomNameAkaDialog.js` (submodule `chat`) |
| Class | `export default class RoomNameAkaDialog extends SetStringDialog` (`dialogs/prototypes/SetStringDialog.js`, which extends the base `Dialog`, see `dcn-chat` → `references/chat-m-message-dialog.md`: Base `Dialog`) |
| Typedefs | none (`// @ts-check`) |
| In the DOM | one per room, created on the first pencil click: `chat-m-rooms` → `chat-m-room-name-aka-dialog` → `dialog` → `h4` + `p`, `wct-grid` → `wct-input#input` + `wct-button` |
| Listens on | itself (`submit-input`, `submit-search`); base `Dialog` |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-rooms` (`yjs-merge-room`) |
| Lifecycle | connectedCallback: `SetStringDialog` renders its HTML (first time), base `Dialog` connectedCallback, the two submit listeners. disconnectedCallback: removes them, `close()` |

Sets an aka ("also known as") name for a room: a local note, saved in `chat-rooms` only, never shared.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace="dialog-top-slide-in-"` | `chat-m-rooms`, `Rooms.js:124` | Base `Dialog` CSS |
| `open="show-modal"` | `chat-m-rooms`, `Rooms.js:124` | Opens on connect (base `Dialog`) |
| `room-name` | `chat-m-rooms`, `Rooms.js:124` | The room; key of `yjs-merge-room` and `room-name-aka` |
| `li-count` | `chat-m-rooms`, `Rooms.js:124` | The room's list index; passed on in `room-name-aka` `liCount` (no listener uses it) |

**Data:** a `template` with all rooms (`yjs-get-rooms` `value`, escaped JSON); read once and removed (`:60`). The input starts with the room's current `aka`.

**Renders** (`renderCustomHTML`, `:59`, through `SetStringDialog`): placeholder `<room name> aka. ???`, value = the current aka, `h4` "Set an aka. (also known as) room name for <room name>:", `p` "The given name is saved locally and not shared with anyone but helps you as a mental note."

**Submit** (`:15`, enter or button): closes, `yjs-merge-room` `{ key: room-name, value: { aka } }`, then `room-name-aka` `{ key, aka, liCount }` → `chat-a-room-name` and `chat-a-room-title` update their aka text. An empty input clears the aka.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the room name (`room-name`, from a link or the room list) is escaped in the `h4` (`:66`); placeholder and value are escaped by `SetStringDialog` (`SetStringDialog.js:99`). The aka is the user's own input; its readers escape it (`RoomName.js:163`, `RoomTitle.js:181`) or set `textContent`.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `submit-input` / `submit-search` | itself (from `wct-button` / `wct-input`) | | Saves the aka (see Submit) |
| – | `click`, `keyup`, `close-dialog` | base `Dialog`: itself and its show / close nodes (`click`, `close-dialog`), `document` (`keyup`) | | See Base `Dialog` |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-merge-room` | Submit | `{ key, value: { aka } }` |
| `ui` | `room-name-aka` | Submit | `{ key, aka, liCount }` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Set or clear a room's aka name | Rooms dialog → pencil icon → type, enter or the button; or `yjs-merge-room` `{ key, value: { aka } }` | `RoomNameAkaDialog.js:15` |

**Mismatches / TODOs in the code**

- None open.
