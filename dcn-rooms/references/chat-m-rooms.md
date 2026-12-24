# chat-m-rooms

| Key | Value |
|---|---|
| Tag | `chat-m-rooms` (registered by `p-chat`, website `src/es/components/pages/Chat.js:155`) |
| File | `src/es/chat/es/components/molecules/Rooms.js` (submodule `chat`) |
| Class | `export default class Rooms extends Shadow()` |
| Typedefs | none of its own; JSDoc `roomPromise` `{ locationHref, room: Promise<string> & { done } }` (`:210`), `renderRoomList` `rooms` `{ value: {string: any} }` (`:459`) (`// @ts-check`) |
| In the DOM | in the header: `p-chat` → `o-header` → `chat-m-rooms` → `wct-dialog` (the rooms dialog) → `ul` → one `wct-load-template-tag` → `li` per room; plus a `chat-m-share-dialog` / `chat-m-room-name-aka-dialog` per room once opened |
| Listens on | itself (`click`, `submit-room-name`, `room-dialog-closed`), `globalEventTarget` (`open-room`), the generate link (`click`) |
| Dispatches from | itself |
| Needs | `c-event-driven-yjs` (`yjs-get-room`, `yjs-set-room`), `c-rooms` (`yjs-get-rooms`, `yjs-delete-room`), `c-notifications` (`yjs-unsubscribe-notifications`, `yjs-request-notifications`) |
| Lifecycle | connectedCallback: `document.title` = room, renders CSS, the listeners; once `yjs-get-room` and, if no room is set yet, renders the first-room dialog. disconnectedCallback: removes the listeners, closes the dialog |

The rooms dialog: enter a room name or a room link, generate a random room name, and the list of all rooms this browser has visited (from `c-rooms`), each with notifications, share, aka name and delete. Without a room yet (`room.done` false) it is the modal start dialog of the chat page.

**Attributes:** none read by the host. `no-delete` on the first-room `wct-dialog` hides delete / undo (CSS, `:520`).

**Renders** (`renderHTML`, `:319`, on every `open-room` and after `yjs-set-room`): starts over (`this.html = ''`, new share / aka dialog maps).

1. Room set (`room.done`): `wct-dialog` `dialog-left-slide-in-`, `closed-event-name="room-dialog-closed"`, with `#close`. Else the first-room dialog: `dialog-top-slide-in-`, `open=show-modal`, `open-on-every-connect`, `no-backdrop-close`, `no-delete`, no close icon.
2. "Enter room name or link:": `#generate-room-name` link, `wct-input` prefix (`Environment.roomNamePrefix`, default `chat-`, disabled), `wct-input#room-name` (`maxlength` 10000, `submit-search="submit-room-name"`, `any-key-listener`; placeholder = the current room without prefix, or a random room), `wct-button` "enter".
3. The room list (`renderRoomList`, `:464`): all rooms of `yjs-get-rooms` `value`, newest `entered[0]` first. Per room, ids are `room-key-index-<i>`, the names stay in `this.roomKeys[i]` (`:548`): `chat-a-room-name` (`route`, JSON template `{ roomName, room, isActiveRoom }`), `chat-m-notifications[room]` (not in the first-room dialog; in an `a[route]` except for the active room), icons `share`, `edit` ("edit aka", `li-count`), `delete` / `undo` (`href` = the room's `locationHref`). The active room's `li` is `disabled` and goes to the top.

**Enter a room** (`submit-room-name`, `:153`): `detail.type === 'key'` (every key, `any-key-listener`): filters the list by the room data text (`filterFunction`, `:625`, case-insensitive, class `hidden`). Else (enter / button): closes the dialog; an input that parses as URL with a `room` parameter is pushed as is, on the own origin (`history.pushState`). Otherwise the room is prefix + input (without `"` and prefix), else the URL's `room`, else a random room (`random-room-<UUID>`). Room set: `pushState` with the new `room` (drops `magnet`, `cid`). No room yet: `yjs-set-room` `{ room }` and re-render.

**Clicks** (`:26`), first match in the composed path:

| Target | Does |
|---|---|
| `[route]` without `href` | Builds the link from the stored `locationHref` (`yjs-get-rooms`, so names with special characters work): sets `room` and `page=/chat` if missing, IPFS hosts routed to the own origin and path; sets `href`, clicks it again (the router takes `route` links) |
| `[route]` with `href`, room set | Closes the dialog (entering the new room) |
| `[route][room-name]`, no room yet | `yjs-set-room` `{ room: room-name }` and re-render (`:59`). Kept on purpose for elements that set `room-name`; none in the list does, so a list click in the first-room dialog falls through to the `route` link |
| `[share]` | `chat-m-share-dialog` for that room (`take-snapshot-on-show`; `is-active-room` for the current room; `no-share-in-chat` without a room), one per room name, reused |
| `[edit]` | `chat-m-room-name-aka-dialog` for that room with all rooms as JSON template, one per room name, reused |
| `[delete]` / `[undo]` | Marks / unmarks the row `deleted` (line-through) |
| `[disabled]` (active room) | With notifications: `provider-dialog-show-event`. Closes the dialog |

**Delete** (`clearAllDeleted`, `:576`, on `room-dialog-closed`): per marked row `yjs-unsubscribe-notifications` `{ room, locationHref }` and removes it; then one `yjs-delete-room` `{ names }` (storage can't handle quick single requests), then `yjs-request-notifications` `{ force: true }`.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): room names come from the URL (`?room=`, a shared link; raw from yjs `EventDrivenYjs.js:293`) and from `chat-rooms`. Escaped: the room name in the input `placeholder` (`:415`), `room-name` of the share / aka dialogs (`:89`, `:127`), `chat-m-notifications` `room` (`:558`, `:561`), the JSON templates (`:130`, `:553`). Ids and attributes in the list are `room-key-index-<i>`, the names stay in `this.roomKeys`, so no name ends up in a selector. Not escaped: `href` of delete / undo (`:567`, `:568`), the room's `locationHref`, always the browser's own `location.href` (`c-rooms`, `ShareDialog.js:258`), which percent-encodes `"` `<` `>`.

Probe `probes/rooms-check.mjs` (Chromium, Firefox, 2026-12-15; opens DCN with a room name that breaks out of attributes, then `open-room`): no element injected anywhere on the page, no image request, the placeholder shows the name as text, no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `open-room` | `globalEventTarget` | | Renders, then opens the dialog |
| `ui` | `submit-room-name` | itself (from `wct-input` / `wct-button`) | `{ type?, value? }` | Filters (`type: 'key'`) or enters a room (see Enter a room) |
| `ui` | `room-dialog-closed` | itself (from `wct-dialog`) | | Deletes the marked rooms |
| – | `click` | itself | | See Clicks |
| – | `click` | `#generate-room-name` | | Random room name into the input, focus |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-room` | First connect | `{ resolve }` → `{ locationHref, room }` |
| `user` | `yjs-get-rooms` | Every render, route click, aka dialog | `{ resolve }` → `{ value: { [room]: roomObject } }` |
| `user` | `yjs-set-room` | First room entered (no room yet) | `{ room }` |
| `user` | `yjs-unsubscribe-notifications` | Per deleted room | `{ room, locationHref }` |
| `user` | `yjs-delete-room` | Dialog closed with marked rooms | `{ resolve, names }` |
| `user` | `yjs-request-notifications` | After the delete | `{ force: true }` |
| `ui` | `provider-dialog-show-event` | Click on the active room with notifications | |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Open the rooms dialog | Click the room title in the header (`chat-a-room-title`); or `open-room` on `globalEventTarget` | `Rooms.js:204` |
| Enter a room by name or link | Type into the input, enter or "enter" | `Rooms.js:153` |
| Generate a random room name | "Generate a random room name" | `Rooms.js:194` |
| Filter the room list | Type into the input (every key) | `Rooms.js:157` |
| Go to a visited room | Click its name or notifications | `Rooms.js:28` |
| Share a room | Share icon (see `chat-m-share-dialog`) | `Rooms.js:73` |
| Set a room's aka name | Pencil icon (see `chat-m-room-name-aka-dialog`) | `Rooms.js:102` |
| Delete rooms | Trash icon (undo possible), then close the dialog | `Rooms.js:137`, `:576` |

**Mismatches / TODOs in the code**

- None open.
