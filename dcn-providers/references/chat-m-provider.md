# chat-m-provider

| Key | Value |
|---|---|
| Tag | `chat-m-provider` (registered by `chat-m-providers`) |
| File | `src/es/chat/es/components/molecules/Provider.js` (submodule `chat`) |
| Class | `export default class Provider extends Intersection()` |
| Typedefs | `Provider` (`molecules/Providers.js`, `import('./Providers.js').Provider`) for `data`; `separator` from yjs `controllers/Users.js` (`// @ts-check`) |
| In the DOM | one card per provider (host) in the providers dialog: `chat-m-providers` → `wct-load-template-tag[id]` → `chat-m-provider` → `section#grid` (icons, `wct-details` with title and info table, `chat-m-notifications`, share icon, URL editor, keep-alive slider, buttons) |
| Listens on | itself (`connect`, `disconnect`, `undo`, `open`, `close`, `wct-details-animationend`), its inputs (`change`), title / icons (`click`), `self` (`online`, `offline`, `resize`) |
| Dispatches from | itself |
| Needs | `c-providers` (`yjs-get-providers-event-detail`: `getData`, `pingProvider`, `getWebsocketInfo`), `chat-m-providers` (`connect-provider`, `disconnect-provider`), `c-notifications` (`yjs-request-notifications`) |
| Lifecycle | constructor: reads the data (template or arguments), sets `id`. connectedCallback: `hidden`, renders CSS and HTML (first time), then shows; the listeners. disconnectedCallback: removes them. Observes `class` (`active` opens the details) |

A provider (websocket / WebRTC server, or `webrtc-trystero`) of the room: connection and ping state, the provider's answer, its fallbacks, origins and status, notifications for it, and an editor to change name, protocol, port and keep-alive, then connect or disconnect.

**Data** (constructor, `:26`): `{ id, name, data, order, roomName, providerHasPerformanceIssues }` from the `template` (JSON with `jsonParseMapUrlReviver`, URLs revived, `:30`), as `chat-m-providers` renders it (`Providers.js:730`); else the constructor arguments. `data` = `Provider`: `urls` (Map origin → `{ name, url, status }`), `status[]`, `origins[]`, `providerFallbacks` (Map).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `id` | itself (from the data) | `p_` + host with `-` for `.`; `webrtc-trystero` hides the editor |
| `class="active"` | `chat-m-providers` | Opens the details |
| `connected`, `default` | itself | Status contains `connected` / `active`, `default` (CSS, icons) |
| `touched` | itself | An input changed: shows "save changes", stops updates of the inputs |
| `updating` | itself | Connect / disconnect sent; removed on the next `update()` (then `yjs-request-notifications` `{ force: true }`) |
| `intersecting`, `has-height` | itself | In view (`Intersection`); keeps the height while not in view (like `chat-m-user`) |

**Renders** (`renderHTML`, `:468`): icons (default provider, ping state, connection state: connected / connecting / disconnected / offline / performance issue), `wct-details` (title = hostname, or "BitTorrent - Nostr - MQTT - IPFS" for `webrtc-trystero`; table: provider response, fallbacks, origins, status), `chat-m-notifications` (`room`, `hostname`), share icon, URL editor (`select#name`, `select#protocol`, hostname, `input#port`, keep-alive counter), keep-alive range (0–10 days, step 1 h, default `Environment.keepAlive` or 1 day), buttons connect / disconnect / save changes & connect / save changes / undo.

**Update** (`update(data, order, …)`, `:668`, called by `chat-m-providers`): state attributes and icons; unless `touched`: fills the selects with the URLs' names and protocols, port and keep-alive of the selected URL (active, else connected / disconnected, else once-established / default). Waits for the card to be in view.

**Provider info** (`renderProviderInfo`, `:795`, in view, on open, online): title, origins (rooms as `chat-a-room-name`), status. Websocket: `getWebsocketInfo` (`GET <https origin>/get-info` of the provider) → "Provider response" (`customMessage`, as text) and fallbacks (`providerFallbacks` `[name, hrefs[]][]`, else the room's stored fallbacks); else `pingProvider`. Fallbacks render as `chat-a-provider-name` + `(name)`, except the card's own host.

**Connect / disconnect** (`connect` / `disconnect` from the buttons): `connect-provider` / `disconnect-provider` `{ urlHrefObj: { url, href, name } }` (URL with the edited protocol, port and, for websocket, `keep-alive`). **Share:** `chat-m-share-dialog` with `<name><><origin>` (`chat-add-type="share-provider"`, `chat-add-id` = `id`).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): providers come from peers (CRDT `connectedUsers` keys) and from the provider servers' `/get-info` answers (any host a peer names). Escaped: room name and `hostname` (`:592`), share value (`:126`, `:127`), `chat-add-id` (`:129`), origins (`:812`, `:815`), fallback `id`, name and origin (`:844`). As text: provider response, title. Selectors with `CSS.escape`: the fallback `#id` (`:845`), `option[value="…"]` (`:766`). Guarded: a fallback entry whose value is no array is skipped (`:833`), and so is an invalid fallback `href` (`new URL` in `try`, `:838`); the other fallbacks still render.

Probe `probes/provider-check.mjs <engine> <case>` (Chromium, Firefox, 2026-12-16; card built like `Providers.js:730` next to `chat-a-input` for host `evil.test`, its `/get-info` stubbed, service worker blocked; cases `fallbackName`, `fallbackHost`, `fallbackHref`, `hostname`, `hostnameHandler`): peer markup in a fallback name shows as text, no `<img>` loaded, no marker ran; a fallback host with `"` renders; a junk `href` is skipped; a host with `"` stays one `hostname` attribute. No page errors. Case `fallbackHrefsString` (2026-12-17): a fallback entry with a string value is skipped, the next one (`after.test`) renders, no error. (Firefox logs a CORS error for the `/get-info` of the quoted test host: the probe's stub doesn't catch that URL, not the app.)

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `connect` / `disconnect` | itself (`wct-button`) | | `connect-provider` / `disconnect-provider` |
| `ui` | `undo` | itself (`wct-button`) | | Drops the edits, `update()` |
| `ui` | `open` / `close` | itself (`wct-details`) | | Provider info (forced) and scroll / clears the height |
| `ui` | `wct-details-animationend` | itself | | Saves the height |
| – | `change` | name, protocol, port, keep-alive | | `touched`; keep-alive text |
| – | `click` | title (`h2`) | | Removes `active` |
| – | `click` | ping state / default icon | | Toggles the details |
| – | `click` | share icon | | Share dialog |
| – | `online` / `offline`, `resize` | `self` | | Provider info / offline state; height |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `ui` | `connect-provider` | Connect / save buttons | `{ urlHrefObj }` |
| `ui` | `disconnect-provider` | Disconnect button | `{ urlHrefObj }` |
| `user` | `yjs-request-notifications` | First `update()` after connect / disconnect | `{ force: true }` |
| `user` | `yjs-get-providers-event-detail` | Provider info (cached) | `{ resolve }` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| See a provider's state, answer, fallbacks, origins | Providers dialog → card → open the title | `Provider.js:795` |
| Connect / disconnect a provider | "connect" / "disconnect" | `Provider.js:61`, `:75` |
| Change protocol, port, keep-alive and connect | Edit, then "save changes & connect" or "save changes"; "undo" drops the edits | `Provider.js:907` |
| Share a provider in the chat | Share icon | `Provider.js:107` |
| Open a fallback provider | Click its name (see `chat-a-provider-name`) | `Provider.js:844` |

**Mismatches / TODOs in the code**

- None open.
