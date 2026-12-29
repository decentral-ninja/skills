---
name: dcn-providers
description: decentral.ninja (DCN) providers of a room (websocket / WebRTC servers). c-providers (yjs-providers-data, getCompleteProviders, status per hostname, /get-info, fallbacks), keep-alive and room lifetime, y-websocket and y-webrtc server forks. Use for provider lists, status, fallbacks, or the servers.
metadata:
  dcn-version: 2.5.14
---

# DCN providers: c-providers

## Card

**Does:** documents a room's providers (y-websocket, y-webrtc servers): the controller `c-providers`, the providers dialog and cards, the servers.
**Use when:** you change or need to understand which servers a room uses, their status, fallbacks, or how long a server keeps a room.

**Find:**
- Provider data, status, `/get-info`, servers, keep-alive defaults: `references/c-providers.md`.
- Dialog and cards: `references/chat-m-providers.md`, `references/chat-m-provider.md`.

**Key facts:**
- Listen to `yjs-providers-data`, then `await detail.getData()`.
- Room lifetime: a y-websocket server keeps a room for `?keep-alive=<ms>` after the last user left. The last connection sets the value.
- Each server names fallbacks in `/get-info`. DCN never connects a fallback by itself.

**Agents:** a connected server performs badly (CPU or memory load ≥ 99 %, more than one reading)? Connect a fallback (`dcn-user-change-providers`), then post it (`dcn-user-share-provider`).
**Check:** claims against the code.
**More:** the details below.

## Details

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-providers` | `p-chat` | Turns every `yjs-users` event into `yjs-providers-data`: the providers of the room, seen from the users' `connectedUsers` | `references/c-providers.md` |
| `chat-m-providers` | header (`p-chat`) | Providers icon with counter and the providers dialog: graph, one card per host, manual URL input, performance check | `references/chat-m-providers.md` |
| `chat-m-provider` | `chat-m-providers` | A provider card: state, `/get-info` answer, fallbacks, origins, notifications, URL / keep-alive editor, connect / disconnect | `references/chat-m-provider.md` |
| `chat-a-provider-name` | connected users, fallbacks, shared provider messages | Provider link with avatar, connected mark; click → `provider-dialog-show-event` | `references/chat-a-provider-name.md` |

Key facts:

- Listen to `yjs-providers-data` (on `globalEventTarget` / `document.body`), then `await detail.getData()` (cached once per event).
- A provider key in the CRDT and in room storage is `<provider name><><url>` (separator `'<>'` from `Users.js`); webrtc URLs are one string, joined with `,`.
- `getCompleteProviders()` groups by **hostname** and merges every source (CRDT, rooms, notifications settings, `Environment`, current session), sorted by status.
- Servers: websocket = y-websocket fork (doc sync + HTTP `/get-info`, notifications; `?keep-alive=` decides how long a room lives), webrtc = y-webrtc signaling fork (topic relay only), `webrtc-trystero` = no server, Nostr relays. See `references/c-providers.md`: Provider servers.
- **Room lifetime (keep-alive):** a y-websocket server keeps a room's doc (and its push notifications) for `?keep-alive=<ms>` after the **last client left**; that's what delivers a message to someone who comes back days later while no peer is online. By design the most recent connection sets the value for the room (each connect overwrites it, `servers/y-websocket/bin/utils.js:421-427`), and it counts from the moment the room is empty; any new connection stops the countdown (`:421`). Values per provider URL, so each server can differ (e.g. one room URL with three servers at 1, 10 and 5 days: staggered copies). Set it: provider card slider (`chat-m-provider`, 0 to 10 days) or `dcn-user-set-keep-alive` (a disconnect / connect with the new search param); defaults, `0`, forever and persistence: `references/c-providers.md`. Not the `keep-alive` attribute of `c-event-driven-yjs` (keeps the providers connected while off the DOM, `dcn-yjs`): provider vs controller.
- **Provider fallbacks:** each y-websocket server names its fallbacks (env `PROVIDER_FALLBACKS`, default the three public websockets + `webrtc-two`), answered in `GET /get-info` as `providerFallbacks` (`[name, urls[]][]`). `c-providers` `getWebsocketInfo` saves them per hostname into the active room (`yjs-merge-unique-active-room`, untrusted server data that gets persisted, `maintenance.md` Learnings). `chat-m-provider` shows them in its card ("fallbacks", from room storage first, then the fresh `/get-info`, `molecules/Provider.js:853`, `:880`), each as a `chat-a-provider-name` link; a fallback that has no card yet gets one with status `fallback` and origin `get-info` (`molecules/Providers.js:641`). A provider with performance issues shows "Switch to a fallback provider!!!" (`Provider.js:489`). DCN never connects a fallback by itself. Details: `references/c-providers.md` (`getWebsocketInfo`, `/get-info`, env).
- **An agent may switch:** when a connected websocket provider performs badly, the agent connects a fallback (`dcn-user-change-providers`) and then posts the newly connected provider into the room (`dcn-user-share-provider`), so the users on the other side get a hint to switch too (they click it, `chat-a-provider-name` opens its card). "Bad" like DCN's own check: `chat-m-providers` fetches `/get-info` for every connected websocket every `updateProviderPerformanceAfter` ms (default 120000) and flags a provider at CPU or memory load ≥ 99 % (`molecules/Providers.js:89-91`; the CPU load is the difference to the previous fetch, `:767`; memory load is the used share, `:765`, chat `1fe5f80`). Don't switch on one bad reading (a fresh fetch has no previous value, so its CPU load is the average since the server booted), and keep a provider the room relies on when no fallback is reachable.
- Reads users from `c-users` (see `dcn-users`), current providers from `c-event-driven-yjs` (see `dcn-yjs`), writes to the active room in `c-rooms` (`dcn-rooms`).

## Further docs

- Source repo: https://github.com/Weedshaker/event-driven-web-components-yjs
- y-websocket: https://github.com/yjs/y-websocket, fork (server): https://github.com/Weedshaker/y-websocket
- y-webrtc: https://github.com/yjs/y-webrtc, fork (signaling server): https://github.com/decentral-ninja/y-webrtc
- y-webrtc-trystero: https://github.com/WinstonFassett/y-webrtc-trystero, Trystero: https://github.com/dmotz/trystero
- `fetch`: https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API
- `HTMLImageElement` (ping by image load): https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement
- `URL` (`hostname`, `origin`): https://developer.mozilla.org/en-US/docs/Web/API/URL
