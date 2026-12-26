# c-providers

| Key | Value |
|---|---|
| Tag | `c-providers` |
| File | `src/es/event-driven-web-components-yjs/src/es/controllers/Providers.js` |
| Class | mixin `Providers(ChosenHTMLElement = WebWorker())` |
| Typedefs | `options` `{ namespace? }`, `ProvidersContainer`, `Origin`, `Status`, `Provider`, `CompleteProvidersContainer`, `GetSessionProvidersByStatusResult`, `GetDataResult`, `ProvidersEventDetail`; `UsersEventDetail`, `UsersContainer` from `Users.js`; `ProviderNames` from `EventDrivenYjs.js` |
| Namespace / event names | `yjs-` |
| Listens on | itself (all three; `c-users` is a child, so `yjs-users` bubbles up to it) |
| Dispatches from | itself |
| Answers | resolve or dispatch (`yjs-get-providers-event-detail`) |
| Needs | `c-users` (`yjs-users`, `yjs-awareness-change-with-no-user-change`), `c-event-driven-yjs` (`yjs-get-providers`), `c-rooms` (`yjs-get-rooms`, `yjs-merge-unique-active-room`), `c-notifications` (`yjs-get-notifications-settings`), `self.Environment` (`providers`, `replaceHosts`), the y-websocket server (`/get-info`) |
| Lifecycle | connectedCallback: listeners. disconnectedCallback: removes them |

Builds the provider overview of the room from the users' `connectedUsers` and passes it on as `yjs-providers-data`.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | – | Event name prefix |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer |
|---|---|---|---|---|---|
| `answer` | `yjs-users` | itself | `UsersEventDetail` | Builds `ProvidersEventDetail` `{ getData }` | dispatches `yjs-providers-data` |
| `dev` | `yjs-awareness-change-with-no-user-change` | itself | the awareness event detail | Passes it on (`yjs-users` does not fire when nobody was connected anyway) | dispatches `yjs-providers-change` with the same detail |
| `user` | `yjs-get-providers-event-detail` | itself | `resolve?` | The last `ProvidersEventDetail` (Promise; waits for the first `yjs-users`) | resolve, else `yjs-providers-event-detail` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `answer` | `yjs-providers-data` | Every `yjs-users` | `ProvidersEventDetail` `{ getData }` |
| `answer` | `yjs-providers-change` | Every `yjs-awareness-change-with-no-user-change` | the awareness event detail (`AwarenessUpdateChangeEventDetail`), typed as `ProvidersEventDetail` in the code |
| `dev` | `yjs-merge-unique-active-room` | In `getData(addToStorage = true)`, `getSessionProvidersByStatus`, `getWebsocketInfo` | `{ allProviders, providers }` / `{ connectedProviders }` / `{ providerFallbacks }`, see below |

**`getData(addToStorage = true)`** runs once per event (cached) and resolves `GetDataResult`:

| Key | Value |
|---|---|
| `allProviders` | `ProvidersContainer` from `allUsers[].connectedUsers` (web worker): `Map<name, Map<url, users[]>>` |
| `providers` | Same from `users[].mutuallyConnectedUsers`: mutually connected only |
| `getSessionProvidersByStatus(nameUrlSeparator)` | Asks `yjs-get-providers`, splits the current session's providers into `connected` / `disconnected` (`<name><><url>` each), plus `websocketUrl`, `webrtcUrl`. Saves `connectedProviders` to the active room |
| `getProvidersFromRooms()` | Asks `yjs-get-rooms`, lists `connectedProviders` and `providers` of every room as `{ room, url, providerFallbacks, prop }` (`allProviders` left out: "delivers junk") |
| `getProvidersFromNotificationsSettings(includeMutes = false)` | Asks `yjs-get-notifications-settings`, returns `amplified.hostnames` (+ `mutes.hostnames`), `null` on error |
| `getCompleteProviders(force = false)` | `CompleteProvidersContainer`, cached per event unless `force`, see below |
| `pingProvider(url, force = false)` | Loads the URL (`ws` → `http`) as an `Image`: `load` or `error` → `success` (`offline` when `navigator.onLine` is false), 1500 ms → `timeout`. URLs with `webrtc-trystero` always `success`. Cached per URL unless `force` |
| `getWebsocketInfo(url, force = false)` | `GET <url>/get-info` (`ws` → `http`). Resolves the parsed JSON, or `{ error }`. If it has `providerFallbacks`, saves them to the active room under the hostname. Cached per URL unless `force` |
| `separator` | from `yjs-users` (`'<>'`) |

With `addToStorage`, `getData` saves `allProviders` and `providers` as `<name><><url>` lists to the active room (`yjs-merge-unique-active-room`).

**`getCompleteProviders`**: one `Provider` per **hostname** `{ origins, status, statusCount, providerFallbacks?, urls }`; `urls` is `Map<origin, { name, url, status, origin }>`. Filled in this order (later, more precise sources overwrite earlier ones in `mergeProvider`):

| # | Source | `status` | `origin` |
|---|---|---|---|
| 1 | `allProviders` (CRDT) | `unknown` | `crdt` |
| 2 | Rooms (`getProvidersFromRooms`) | `once-established` for `providers`, else `unknown`; adds `providerFallbacks` | the room name |
| 3 | Notifications settings: each hostname as `wss://` and `ws://` websocket | `unknown` | `notifications` |
| 4 | `providers` (CRDT, mutually connected) | `once-established` | `crdt` |
| 5 | `self.Environment.providers` | `default` | `environment` |
| 6 | Session (`getSessionProvidersByStatus`) | `disconnected`, then `connected` | `session` |

Then: hostnames in `Environment.replaceHosts` are dropped; hostnames in the current `websocketUrl` / `webrtcUrl` get `active` (and their matching URL origins). `status` is a unique list. `statusCount` sums the priority of each status (`active` 1, `connected` 2, `disconnected` 3, `default` 4, `once-established` 5, else 6), padded to 5 entries with 6; the Map is sorted ascending, best first.

## Provider servers

`c-event-driven-yjs` creates the clients (`updateProviders`, see `dcn-yjs`). It imports the bundles in `src/es/dependencies/`, not the submodules. All paths below are relative to `src/es/event-driven-web-components-yjs/`:

| Provider | Server (submodule) | Client (submodule → bundle) | Transport |
|---|---|---|---|
| `websocket` | `servers/y-websocket/bin/server.js`, https://github.com/Weedshaker/y-websocket (fork of yjs/y-websocket, changes marked `SST:`) | `src/y-websocket` (upstream yjs/y-websocket) → `src/es/dependencies/y-websocket.js` | Yjs doc sync over one websocket per URL, plus HTTP endpoints |
| `webrtc` | `servers/y-webrtc/bin/server.js`, https://github.com/decentral-ninja/y-webrtc (fork of yjs/y-webrtc, changes marked `sst:`) | `src/y-webrtc` (upstream yjs/y-webrtc) → `src/es/dependencies/y-webrtc.js` | Signaling over websocket only; the doc syncs peer to peer |
| `webrtc` with `webrtc-trystero` in the URL | none; public Nostr relays (third party) | `src/y-webrtc-trystero` (upstream https://github.com/WinstonFassett/y-webrtc-trystero, unchanged) → `src/es/dependencies/y-webrtc-trystero.js` (relay list changed, marked `SST:`) | Trystero signaling over Nostr; the doc syncs peer to peer |

### websocket (y-websocket fork)

**Connect:** `new WebsocketProvider(origin, '<room><search>', doc)`, so the socket opens `wss://<host>/<room>?keep-alive=<ms>`. The server takes the doc name from the path (`req.url.slice(1).split('?')[0]`). Messages are binary y-protocols: `0` sync, `1` awareness. Server pings every 30 s.

**`keep-alive`** (ms, per room; the last connection sets it, by design): when the last client leaves, the server deletes the room's doc and its notifications after `keep-alive` ms. The doc is in LevelDB (`YPERSISTENCE`, default `/tmp/_leveldb`) or in memory.

- Every connect clears a pending delete and overwrites the room's value (`servers/y-websocket/bin/utils.js:421-427`); the countdown starts when the room is empty (`closeConn`, `:346`). So it means "kept for <ms> since the room was last empty", not since it was created.
- With LevelDB the doc is written to disk and dropped from memory when the room is empty (`:350`); the delete timer then only clears the LevelDB entry. Without persistence the doc stays in memory until the timer.
- Timers live in memory: a server restart loses every pending delete, so LevelDB rooms stay until someone joins and leaves again (TODO at `:414`); without LevelDB a restart loses the rooms. The default `/tmp/_leveldb` itself may not survive a reboot.
- Set by a user or agent: `chat-m-provider` slider ("save changes & connect", `molecules/Provider.js:908`) or `dcn-user-set-keep-alive`; both connect the provider URL again with the new search param (a new href = a new socket, `EventDrivenYjs.js:677`, `:690`).

| Side | Value |
|---|---|
| Client default | `Environment.keepAlive` = `432000000` (5 days). Sent in `providerQuery`, in the notification click URL (`c-notifications`, service worker), and as the default of the `chat-m-provider` slider (0 to 10 days, step 1 h) |
| Server, no `keep-alive` param | `86400000` (1 day) |
| `0` | deleted as soon as the last client leaves |
| not a number | kept forever, but only if the server runs with `ALLOW_KEEP_ALIVE_FOREVER`; otherwise deleted at once |

The comment at `chat-m-provider` `keepAliveDefaultValue` ("has to be the same as on Servers Utils.js") no longer holds: 5 days vs 1 day.

**HTTP endpoints** (all with `Access-Control-Allow-Origin: *`):

| Request | Answer | Client |
|---|---|---|
| `OPTIONS *` | `202` `go ahead` | CORS preflight |
| `GET /get-info` | `201` JSON `{ os: { cpus, freemem, totalmem, loadavg, uptime }, providerFallbacks, customMessage }` | `getWebsocketInfo`; `chat-m-providers` (load from `os`, every `updateProviderPerformanceAfter`), `chat-m-provider` (`customMessage`, fallbacks) |
| `POST /subscribe`, `/unsubscribe`, `/get-notifications` | see `dcn-notifications` → `references/c-notifications.md` | `c-notifications` |
| anything else (also `GET /`) | `200` `okay` (`text/plain`) | `pingProvider`: the `Image` fails to decode `okay` → `error` → `success` |

**`/get-info` fields** (env variables of the server):

| Field | Env | Default |
|---|---|---|
| `providerFallbacks` | `PROVIDER_FALLBACKS` (JSON) | `[["websocket", ["wss://heroku.decentral.ninja", "wss://websocket.peerweb.site", "wss://websocket-two.peerweb.site"]], ["webrtc", ["wss://webrtc-two.peerweb.site"]]]`: `[name, urls[]][]`, read with `new Map(...)` |
| `customMessage` | `CUSTOM_MESSAGE` | `This is my websocket provider.` |
| `os` | | Node `os` values; `cpus` is the `os.cpus()` array |

Other env: `PORT` (default 80; `npm run start-default` uses 1234), `HOST` (only logged), `YPERSISTENCE`, `ALLOW_KEEP_ALIVE_FOREVER`, `VAPIDDETAILS_ONE|TWO|THREE` (web push).

### webrtc (y-webrtc signaling fork)

JSON messages over websocket, the server only relays them by topic (= room name): `{ type: 'subscribe' | 'unsubscribe', topics }`, `{ type: 'publish', topic, data }` (server adds `clients`, the topic's subscriber count, and sends it to every subscriber), `{ type: 'ping' }` → `{ type: 'pong' }`. Inside `publish` the clients exchange `announce` and `signal` (WebRTC offers / answers). Fork changes: error handlers, invalid JSON closes the connection with `1003`. Port: `PORT`, default 4444. No HTTP endpoints besides `okay`.

All non-trystero webrtc URLs go into **one** `WebrtcProvider` (`signaling: [...]`), so the CRDT and storage keep them as one string joined with `,`.

### webrtc-trystero

`webrtc-trystero` in a webrtc URL (e.g. `wss://webrtc-trystero.ninja`, added to `providerQuery` only on IPFS paths) is only a switch; that URL is never opened.

- **Create:** `c-event-driven-yjs` calls `new TrysteroProvider(room, doc, { appId: 'decentral.ninja' })`. Without the `joinRoom` / `trysteroRoom` options it calls Trystero's default `joinRoom({ appId, password: undefined }, room)`, the **Nostr** strategy.
- **Signaling:** Nostr events on 5 relays (`defaultRedundancy`), picked from the bundle's `defaultRelayUrls` by a shuffle seeded with `appId`, so every DCN client gets the same 5. Topic: `sha1('Trystero@decentral.ninja@<room>')`; relays see the hash, not the room name. The offers / answers (SDP) are encrypted with a key from `password` (empty) + `appId` + room. STUN: Google and Cloudflare.
- **Data:** the Yjs sync and awareness messages travel over the WebRTC data channel (Trystero action `docdata`). Max. 20 to 34 peers (`maxConns`, random). Tabs of the same browser sync over `BroadcastChannel`.
- **Lifecycle:** one provider per room name (`openRoom` throws otherwise; `c-event-driven-yjs` then logs `Trystero overloaded!`). There is no `connect()`; to switch it off `c-event-driven-yjs` destroys it and sets `_importWebrtcTrystero = null`, so the next one is imported again and gets a new `selfId`.
- **`pingProvider`** returns `success` for it without a request.

`defaultRelayUrls` in the bundle: `[<16 public Nostr relays>].concat(Environment.trackers || []).map(url => url.includes('://') ? url : 'wss://' + url)` (the concat is the `SST:` change). `Environment.trackers` keep their `wss://`, since `c-webtorrent` uses them as announce URLs. Possible bug: see the list below.

Code vs typedefs (as is, not fixed):

- `ProvidersContainer` is typed `Map<ProviderNames, Map<string, ProvidersContainer>>`; the inner value is the users array.
- `Provider.urls` entries are typed with `origins: Origin`; the code writes `origin`.
- `getProvidersFromRooms` results also carry `providerFallbacks`, not in the type.
- `getCompleteProviders` takes `force`, typed without arguments.
- `getWebsocketInfo` is typed `Promise<Response>`, resolves the parsed JSON or `{ error }`.
- `pingProvider` timeout resolves `{ status: 'timeout' }` without `event`.
- `Status` lists `fallback`; `c-providers` never sets it and has no priority for it (counts as 6).

Possible bugs (as is, not fixed; paths relative to `src/es/event-driven-web-components-yjs/`):

- `src/es/dependencies/y-webrtc-trystero.js:3753`: `Environment.trackers` are WebTorrent trackers ([bittorrent-tracker](https://github.com/webtorrent/bittorrent-tracker)), not Nostr relays. The shuffle (seed `appId`) mixes the whole list, so the order of the concat does not matter. With today's lists it picks `wss://tracker.peerweb.site`, `wss://relay.nostraddress.com`, `wss://ftp.halifax.rwth-aachen.de/nostr`, `wss://nostr.sathoarder.com`, `wss://relay.nostromo.social`, so 1 of the 5 signaling slots is dead. Left as is for now (maintainer, 2026-12-10). A tracker as relay fits Trystero's torrent strategy (`trystero/torrent`), not the Nostr one.
- `servers/y-websocket/bin/utils.js:33`, `:345–346`, `:172`: `hostAndPort` is one object for the whole server; every connection overwrites it, so a push can carry the host of another room's last connection.
- `servers/y-websocket/bin/utils.js:23`: `ALLOW_KEEP_ALIVE_FOREVER` is on for every non-empty value, also `false`.

**Mismatches / TODOs in the code**

- keep-alive timers are only in memory (`servers/y-websocket/bin/utils.js:405`, TODO at `:414`): a server restart drops every pending delete, so LevelDB rooms outlive their keep-alive until someone joins and leaves again. Confirmed as a mismatch to fix later (Weedshaker 2026-12-26). Fix idea: store the delete time with the doc in LevelDB and check it on start.
