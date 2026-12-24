# chat-m-users

| Key | Value |
|---|---|
| Tag | `chat-m-users` (registered by `p-chat`, website `src/es/components/pages/Chat.js:175`) |
| File | `src/es/chat/es/components/molecules/Users.js` (submodule `chat`) |
| Class | `export default class Users extends Shadow()` |
| Typedefs | none of its own; the data is `GetDataResult` / `UsersContainer` from `c-users` (yjs `controllers/Users.js:41`–`52`) (`// @ts-check`) |
| In the DOM | in the header: `p-chat` → `o-header` → `chat-m-users` → `a-icon-states` (the users icon) + `wct-dialog` (the users dialog) + `chat-m-nick-name-dialog` |
| Listens on | `globalEventTarget` (`yjs-users`, `user-dialog-show-event`), itself (`p2p-graph-click`, `nickname-click`), the graph container (`p2p-graph-load`), the icon and the dialog (`click`), `self` (`online`, `offline`, `resize`, `tab-active`) |
| Dispatches from | itself (`yjs-get-nickname`, `yjs-get-chat-event-detail`) |
| Needs | `c-users` (`yjs-users`, `yjs-get-nickname`), `c-chat` (`yjs-get-chat-event-detail`) |
| Lifecycle | connectedCallback: renders CSS and HTML (first time), the listeners, sets `online` from `navigator.onLine`. disconnectedCallback: removes the listeners, closes the dialog |

The users icon in the header with a counter of connected users, and the users dialog: a graph of the users and their providers (tabs "Active connected users" / "Historically connected users"), then the cards of all users in two lists, "Connected Users" and "Not Connected Users". It also renders the own nickname dialog.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `separator` | page (optional) | Provider key separator until the first `yjs-users` brings `detail.separator` (default `<>`, `:20`) |
| `online` | itself | Online / offline (`online` / `offline` events, `navigator.onLine`); copied to the dialog, hides "You are offline!" |
| `active` | itself (`setActive`, `:425`) | `uid` of the selected user card; passed to the graph as `active` |

**Renders** (`renderHTML`, `:206`)

1. `a-icon-states` with the states `default`, `connected` (green, counter), `disconnected`, `offline` (`updateIconStatesEl`, `:446`): `connected` when online and `usersConnectedWithSelf.size > 1`, counter `size - 1` (without self).
2. `wct-dialog` (`dialog-top-slide-in-`): `wct-m-tabs` with `#users-graph` (`usersConnectedWithSelf`, mutually connected) and `#users-graph-history` (`allUsers`, `connected-users`: all connections), each a `chat-a-p2p-graph` in a `wct-load-template-tag` (`renderP2pGraph`, `:462`); then `ol#users` and `ol#all-users` with their counters.
3. `chat-m-nick-name-dialog` (`:352`), after `yjs-get-nickname` answers: `open` if the nickname was just generated, `nickname-is-random` if it is random (see `chat-m-nick-name-dialog`).

**Data flow** (`yjs-users`, `:24`): marks the icon `updating`, then waits `Environment.awarenessEventListenerDelay` (default 1000 ms; the timer restarts on each event, but every 5th event doesn't clear it, so a stream of events still renders). Dialog closed: only the icon. Dialog open: `renderData` (`:402`). Opening the dialog renders the last data at once (`openDialog`, `:42`).

`renderData`: icon; graph of the active tab (re-rendered only if its JSON changed, `:464`); the newest message (`yjs-get-chat-event-detail` → `getAll()`, highest `timestamp`); then the cards (`renderUserTableList`, `:480`):

- "Connected Users": `usersConnectedWithSelf`, all marked `is-up-to-date`.
- "Not Connected Users": the rest of `allUsers`, newest first (`awarenessEpoch`, else `epoch`, via `parseEpoch`). `is-up-to-date` if the user wrote the newest message or was seen after it (`:484`).

Each card is a `chat-m-user` in a `wct-load-template-tag[uid]` (rendered when in view), CSS `order` = position. An existing card is moved between the lists and updated (`update(user, allUsers, isUpToDate, order)`), or re-rendered if not loaded yet. Cards are never removed (`allUsers` keeps everyone).

**Selection** (`setActive`, `:425`): one card at a time gets `class="active"` and the host `active`; it scrolls into view. Set by a click on a nickname (`nickname-click`), a user node in the graph (`p2p-graph-click`), or `user-dialog-show-event` with `detail.uid` (reopens the dialog). A click on the active card clears it. Each selection re-renders the graph with the `active` user; a provider node finds no card and clears the selection.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): `uid` and the user fields come from the peer. Escaped: `uid` in the single-quoted attributes (`:487`, `:489`), the active `uid` (`:470`), the nickname (`:352`); the JSON templates (`:471` light, `:481`, `:490`). Selectors from a `uid` use `CSS.escape` (`:430`, `:497`, `:499`). `hex-color` is a SHA-256 hex or a CSS fallback (website `src/es/Helpers.js:4`). `separator` (`:470`) is not escaped; it comes from `c-users` (constant `<>`) or the attribute.

**Render guards:** epochs go through `parseEpoch` (website `src/es/Helpers.js:50`, broken JSON → 0) in the sort (`:421`) and in `isUpToDate` (`:484`).

Probe `probes/users-check.mjs` (Chromium, Firefox, 2026-12-15; calls `renderUserTableList`, `renderP2pGraph` and `setActive` next to `chat-a-input`): a `uid` breaking out of the attribute, a `uid` with `'` next to a good user, markup as active `uid`, `setActive` with `'`: both users listed, nothing injected, no throw, no page errors. Broken epochs: `user-check.mjs` (list case).

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-users` | `globalEventTarget` | `UsersEventDetail` `{ getData, separator, … }` | Icon, and the dialog if open (debounced, see Data flow) |
| `ui` | `user-dialog-show-event` | `globalEventTarget` | `{ uid? }` | Closes and reopens the dialog, selects the card |
| `ui` | `p2p-graph-click` | itself | `{ graphUserObj, isActive }` | Selects / clears the card of `graphUserObj.id` |
| `ui` | `p2p-graph-load` | the graph container `div#users-graph` (`once`, per re-render) | | Next frame: removes the fixed `height` it set to avoid a jump while the new graph loads (`Users.js:466`, `:476`) |
| `ui` | `nickname-click` | itself | `{ uid }` | Selects the card, re-renders the graph |
| – | `click` | `a-icon-states` | | Opens the dialog |
| – | `click` | `wct-dialog` | | Click on the active card: clears it, graph without selection. Tab click: graph of that tab |
| – | `online` / `offline` | `self` | | `online` attribute, icon |
| – / `ui` | `resize` / `tab-active` | `self` | | Graph of the active tab (200 ms debounce) |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-nickname` | First render, for the nickname dialog | `{ resolve }` → `{ nickname, isNewlyGenerated, isRandom }` |
| `user` | `yjs-get-chat-event-detail` | Every `renderData`, for the newest message | `{ resolve }` → chat event detail (`getAll()`) |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| See how many users are connected | Header users icon, counter | `Users.js:446` |
| Open the users dialog | Click the users icon; or `user-dialog-show-event` `{ uid }` on `globalEventTarget` | `Users.js:42`, `:59` |
| See the users graph, active or historical | Dialog → tab "Active connected users" / "Historically connected users" | `Users.js:312` |
| Select a user | Click a nickname or a user node in the graph; click the card again to clear | `Users.js:96`, `:92`, `:67` |
| See who is up to date | Dialog → "Not Connected Users", red / green cards (see `chat-m-user`) | `Users.js:484` |

**Mismatches / TODOs in the code**

- None open.
