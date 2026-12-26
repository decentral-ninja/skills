# c-event-driven-yjs

| Key | Value |
|---|---|
| Tag | `c-event-driven-yjs` |
| File | `src/es/event-driven-web-components-yjs/src/es/EventDrivenYjs.js` |
| Class | mixin `EventDrivenYjs(ChosenHTMLElement = HTMLElement)` |
| Typedefs | `options` `{ namespace?, room?, websocketUrl?, webrtcUrl? }`, `YJS`, `Providers` (`Map<ProviderNames, Map<url, ProviderTypes>>`), `ProviderTypes`, `ProviderNames` (`'websocket' \| 'webrtc'`), `ProviderAttributeNames`, `InitialUserValue`, `AwarenessUpdateChangeEventDetail`, and one per event (`DocEventDetail`, `DocResultEventDetail`, `NewTypeEventDetail`, `NewTypeResultEventDetail`, `ObserveEventDetail`, `GetProvidersEventDetail`, `ProvidersUpdateEventDetail`, `UpdateProvidersEventDetail`, `LoadIndexeddbEventDetail`, `IndexeddbSyncedEventDetail`, `SetLocalStateEventDetail`, `SetLocalStateFieldEventDetail`, `GetRoomEventDetail`, `SetRoomEventDetail`, `RequestRoomEventDetail`, `LoadEventDetail`) |
| Namespace / event names | `yjs-` |
| Listens on | itself; `self` (`visibilitychange`, `blur`, `beforeunload`, `popstate`) |
| Dispatches from | itself; from `globalEventTarget` when disconnected |
| Answers | resolve or dispatch |
| Needs | `c-webtorrent` / `c-ipfs` (only for snapshots) |
| Lifecycle | constructor: room and provider URLs. connectedCallback: listeners, dispatches `yjs-load` (and `yjs-request-room` if no room), reconnects all providers. disconnectedCallback: local state `null`, disconnects providers unless `keep-alive` |

Wraps one [Yjs](https://docs.yjs.dev) `Y.Doc` per room and syncs it through providers (websocket, WebRTC) and IndexedDB. Everything else in the chat talks to the doc through its events.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | – | Event name prefix |
| `room` | itself, once the room is known (`EventDrivenYjs.js:1265`) | The room; read only when no URL param or option gives one (`:296`) |
| `websocket-url`, `webrtc-url` | itself, on `yjs-update-providers` (`:427`, `:428`) and their setters (`:1283`, `:1300`) | Provider URLs; the URL params win unless `no-url-params` (`:304`, `:314`) |
| `indexeddb` | `pages/Chat.js:42` | Persists the doc in IndexedDB, DB name = room |
| `no-url-params` | – | Ignores URL params |
| `no-history` | – | Does not write the URL |
| `no-blur` | `pages/Chat.js:42` | Keeps the local state on blur |
| `keep-alive` | – | Keeps providers connected when disconnected from the DOM; otherwise they disconnect when you leave the page and reconnect when you come back. Not the provider URL's `?keep-alive=<ms>` (how long a y-websocket server keeps the room once empty: `dcn-providers` → Room lifetime, `dcn-user-set-keep-alive`) |

**Room**, first match wins: URL param `room`, constructor option, `room` attribute. If none: dispatches `yjs-request-room` with `{ resolve }` and waits; a later `popstate` with a `room` param also resolves it. The room is set once and never changes for this instance (hence one `p-chat` per room).

**Providers** come from the `websocket-url` and `webrtc-url` attributes (comma separated). The attributes are the source of truth:

- URL params are read once, in the constructor (they win over the attributes there).
- After that the sync is one way: attribute → URL (`history.replaceState`). Changing the URL params does not connect or disconnect anything.
- Every change to `websocket-url` or `webrtc-url` ends in `updateProviders()`, which connects/disconnects as needed. E.g. `yjs-update-providers` → sets the attribute → `attributeChangedCallback` → `updateProviders()`. Init, disconnect and reconnect call `updateProviders()` as well.

| Provider | Created as |
|---|---|
| websocket | One `WebsocketProvider` per URL. The URL's search params (e.g. `?keep-alive=…`) are appended to the room name, so the server gets them |
| webrtc | One `WebrtcProvider` with all URLs as signaling servers |
| webrtc-trystero | A `webrtc-url` containing `webrtc-trystero` becomes a `TrysteroProvider` (`appId: 'decentral.ninja'`) |

URLs are deduplicated by hostname. `Environment.replaceHosts` can rewrite them. To change providers, use `yjs-update-providers` or the attributes, never the URL.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer (default name) |
|---|---|---|---|---|---|
| `dev` | `yjs-doc` | itself | `DocEventDetail` `{ command, arguments, observe?, observeDeep?, id? }` | Runs `doc[command](...arguments)` (`command` = a `Y.Doc` method, see https://docs.yjs.dev). For `getMap` / `getArray` / `getText` / `getXmlFragment` the name is prefixed with the room: `<room>-<name>`. `observe` (true or an event name) + `observeDeep`: dispatch every change | `yjs-doc-result` (`DocResultEventDetail`). Changes: `yjs-observe` or `detail.observe` (`ObserveEventDetail` `{ yjsEvent, type, id, room }`) |
| `dev` | `yjs-api` | itself | `NewTypeEventDetail` `{ command, id? }` | `new Y[command]()`, e.g. a nested `Y.Array` (`command` = a Yjs shared type, see https://docs.yjs.dev) | `yjs-type-result` (`NewTypeResultEventDetail`) |
| `user` | `yjs-get-providers` | itself | `GetProvidersEventDetail` | Current providers | `yjs-providers` (`ProvidersUpdateEventDetail` `{ providers, isProviderConnected, websocketUrl, webrtcUrl, locationHref }`) |
| `user` | `yjs-update-providers` | itself | `UpdateProvidersEventDetail` `{ websocketUrl?, webrtcUrl?, noHistory? }` | Sets the attributes | `yjs-providers` |
| `user` | `yjs-get-room` / `yjs-set-room` | itself | `GetRoomEventDetail` / `SetRoomEventDetail` | Gets the room / sets it if not set yet | `yjs-room` `{ room, locationHref }` (`room` is a Promise) |
| `dev` | `yjs-load-indexeddb` | itself | `LoadIndexeddbEventDetail` | (Re)loads the IndexedDB persistence for the room | `yjs-indexeddb-synced` (`IndexeddbSyncedEventDetail` `{ indexeddb, indexeddbPersistence, data, room }`) |
| `dev` | `yjs-set-local-state` / `yjs-set-local-state-field` | itself | `SetLocalStateEventDetail` `{ value, overwrite? }` / `SetLocalStateFieldEventDetail` `{ key?, value, overwrite? }` | Sets the awareness state on all providers. Merges unless `overwrite`. Field default key: `user` | none |
| `user` | `yjs-take-snapshot` | itself | `resolve?` | Snapshot, see below | `detail.resolve()` when done |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `answer` | `yjs-load` | connectedCallback. Also sets attribute `yjs-load="true"` on `globalEventTarget` | `LoadEventDetail` `{ yjs, room }` |
| `answer` | `yjs-request-room` | connectedCallback without a room | `RequestRoomEventDetail` `{ resolve }` |
| `dev` | `yjs-providers-update` | Providers changed (debounced 50 ms) | `ProvidersUpdateEventDetail` + `message` saying why |
| `dev` | `yjs-websocket-awareness-update\|change`, `yjs-webrtc-awareness-update\|change` | Awareness `update` / `change` of a provider. Without any provider, one `yjs-webrtc-awareness-change` with `provider: null`, so the own user still gets known | `AwarenessUpdateChangeEventDetail` (provider, `providers`, `isProviderConnected`, `name`, `url`, `room`, `awareness`, `changes`, `stateValues`, `awarenessEpoch` + `InitialUserValue`) |
| `user` | `yjs-unsubscribe-notifications` | A websocket provider is dropped | `{ url, room }` |
| `answer` | `has-problems` | A provider can not be created | `{ type: 'websocket' \| 'webrtc' \| 'webrtc-trystero' }` |
| `user` | `webtorrent-seed`, `ipfs-seed` | `yjs-take-snapshot` | |
| `user` / `dev` | `webtorrent-add`, `ipfs-cat` | Start with a `magnet` URL param | |

**Own user:** each awareness gets the local state field `user`, typedef `InitialUserValue`. Every epoch is a JSON string `{ epoch: Date.now(), uuid }` (`EventDrivenYjs.epochDateNow`), per room.

| Field | Meaning |
|---|---|
| `epoch` | First visit in this page load (runtime) |
| `sessionEpoch` | First visit in this session, `sessionStorage` key `yjs-<room>-session-epoch` |
| `localEpoch` | First visit ever, `localStorage` key `yjs-<room>-local-epoch` |
| `uid` | Same as `localEpoch`. On purpose, the same browser gets a different `uid` in each room |
| `fingerprint` | Off (commented out at `EventDrivenYjs.js:831`, yjs `57f86dc`; typedef optional). Was the FingerprintJS `visitorId`, published to all peers; not stable enough to be the `uid`. Older clients may still send it (`maintenance.md` → Bundled libraries) |
| `userAgent` | `navigator.userAgent` |
| `awarenessEpoch` | Last awareness update / change. Not in the local state, added to the awareness event detail |

On blur (unless `no-blur`), unload and disconnect the local state is set to `null` and restored when the page is visible again.

**Snapshot:** encodes the doc as file `<room>.yjs`, sends `webtorrent-seed` and `ipfs-seed`, then writes `magnet` and `cid` into the page URL. On start with a `magnet` URL param, it waits for `webtorrent-ready` (attribute on `document.body` or the event), sends `webtorrent-add` and applies the file to the doc (via the service worker, or `ipfs-cat` if there is no service worker but a `cid`).

**Mismatches / TODOs in the code**

- None open.
