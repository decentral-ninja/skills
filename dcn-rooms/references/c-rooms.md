# c-rooms

| Key | Value |
|---|---|
| Tag | `c-rooms` |
| File | `src/es/event-driven-web-components-yjs/src/es/controllers/Rooms.js` |
| Class | mixin `Rooms(ChosenHTMLElement = HTMLElement)` (no web worker) |
| Typedefs | `options` `{ namespace? }`; `ProvidersUpdateEventDetail` from `EventDrivenYjs.js` (type of `providersPromise`) |
| Namespace / event names | `yjs-` (not for `yjs-chat-update`, which is fixed) |
| Listens on | `globalEventTarget` (its `p-chat` page); `self` (`visibilitychange`) |
| Dispatches from | itself; `saveRoom` from `Environment.router` (else itself) |
| Answers | resolve or dispatch (getters); resolve passed on to `c-storage` (merge, delete) |
| Needs | `c-storage` (`storage-get`, `storage-merge`, `storage-set`, key `<roomNamePrefix>rooms` = `chat-rooms`), `c-event-driven-yjs` (`yjs-get-room`, `yjs-get-providers`, `yjs-providers-update`), `c-chat` (`yjs-chat-update`, `yjs-get-timestamps-of-messages`) |
| Lifecycle | connectedCallback: listeners, `saveRoom()`. connectedCallbackOnce: `yjs-get-providers`, `yjs-get-room` (both resolve promises the rest waits for). disconnectedCallback: removes the listeners |

Keeps the list of all visited rooms with data per room in `localStorage` and answers reads and merges of it.

**Owner of `chat-rooms`:** only `c-rooms` sends `storage-*` events for the key `<roomNamePrefix>rooms`. Every other component goes through the `yjs-*-room(s)` events below. Keep it that way: never touch `chat-rooms` with `storage-*` or `localStorage` directly.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | – | Event name prefix |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer |
|---|---|---|---|---|---|
| – | `visibilitychange` | `self` | | `saveRoom()` | none |
| `answer` | `yjs-chat-update` | `globalEventTarget` | `ChatEventDetail` | Awaits `getAll()`, then `saveRoom()` | none |
| `dev` | `yjs-providers-update` | `globalEventTarget` | `ProvidersUpdateEventDetail` | Keeps the providers for `saveRoom`; merges `{ locationHref }` into the active room | none |
| `user` | `yjs-get-rooms` | `globalEventTarget` | `resolve?` | Reads `chat-rooms` | resolve, else `yjs-rooms`: the `c-storage` answer `{ key, value, … }`, rooms in `value` |
| `user` | `yjs-get-active-room` | `globalEventTarget` | `resolve?` | | resolve, else `yjs-active-room`: the active room object |
| `user` | `yjs-get-specific-room` | `globalEventTarget` | `roomName`, `resolve?` | | resolve, else `yjs-specific-room`: `{ room, isActiveRoom }` |
| `user` | `yjs-merge-active-room` | `globalEventTarget` | fields to merge, `resolve?` | `storage-merge` into the active room (arrays get appended) | via `c-storage` (`resolve`) |
| `dev` | `yjs-merge-unique-active-room` | `globalEventTarget` | fields to merge, `resolve?` | Same, with `uniqueArray` and `uniqueMap` | via `c-storage` (`resolve`) |
| `user` | `yjs-merge-room` | `globalEventTarget` | `key` (room name), `value`, `resolve?` | `storage-merge` into any room | via `c-storage` (`resolve`) |
| `user` | `yjs-delete-room` | `globalEventTarget` | `name` or `names[]`, `resolve?` | Removes the rooms from `chat-rooms` (`storage-set`) and deletes their IndexedDB databases (named like the room). For `name` not found, it retries with `'` replaced by `"` (old bug fix, "can be removed after a while") | via `c-storage` (`resolve`); then `yjs-deleted-room` |

The merge listeners remove `resolve` from the event's `detail` before passing it on, so it does not end up in storage.

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `dev` | `yjs-deleted-room` | After `yjs-delete-room` | `{ rooms: string[] }` |
| `dev` | `storage-merge` | `saveRoom()`, `yjs-providers-update` | see below |
| `dev` | `yjs-get-timestamps-of-messages` | In `saveRoom()` | `{ resolve }` |

**`saveRoom()`** (on connect, every `visibilitychange`, every `yjs-chat-update`): waits for room and providers, then merges into the active room with `concat: 'unshift'`, `maxLength: 20`:

| Field | Value |
|---|---|
| `entered` | `[Date.now()]`, so the list holds the last 20 visits, newest first |
| `enteredProviders` | `{ [hostname]: [Date.now()] }` for each **connected** websocket provider (left out if none) |
| `messagesTimestamps` | The room's message timestamps from `c-chat`, newest first; max. 20 after the merge |

It dispatches from `Environment.router` when there is one: `c-storage` is above `c-router`, so the merge still reaches it after `p-chat` has left the DOM.

**Room object** (`chat-rooms` → `value[room]`), as written across the code:

| Field | Written by | Via |
|---|---|---|
| `entered`, `enteredProviders`, `messagesTimestamps` | `c-rooms` `saveRoom` | `storage-merge` |
| `locationHref` | `c-rooms` (`yjs-providers-update`), `chat-m-share-dialog` | `storage-merge`, `yjs-merge-active-room` |
| `allProviders`, `providers`, `connectedProviders`, `providerFallbacks` | `c-providers` (see `dcn-providers`) | `yjs-merge-unique-active-room` |
| `randomNickname` | `c-users` | `yjs-merge-active-room` |
| `keyPair` (`keyPair384`, …), `defaultKey` | `c-keys` (see `dcn-crypto-keys`) | `yjs-merge-active-room` |
| `scrollEl` | `m-chat` | `yjs-merge-active-room` |
| `aka` | `chat-m-room-name-aka-dialog` | `yjs-merge-room` |

Readers: `c-notifications` (`entered`, `enteredProviders`, `messagesTimestamps`, providers), `c-providers` (`getProvidersFromRooms`), `chat-m-rooms` (room list, delete), `chat-a-room-name` / `chat-a-room-title` and others.

`yjs-delete-room` clears only the `chat-rooms` entry and the IndexedDB database. On purpose, other per-room storage stays: `yjs-<room>-local-epoch` (= `uid`), so deleting a room does not make the client a new user, and the notification mutes. For a clean slate, use a private window.

Possible bugs (as is, not fixed):

- `saveRoom` merges without `uniqueArray`: when a room has fewer than 20 messages, `messagesTimestamps` can hold the same timestamp more than once.

**Mismatches / TODOs in the code**

- The `namespace` attribute is ignored. `Rooms.js:33-34` sets `this.namespace` as a plain property (no getter / setter on the attribute, unlike `c-users`), so only the constructor option changes the prefix. No DCN markup sets the attribute.
