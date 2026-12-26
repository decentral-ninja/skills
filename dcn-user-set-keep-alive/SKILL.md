---
name: dcn-user-set-keep-alive
description: Set how long a websocket provider (y-websocket server) keeps a decentral.ninja (DCN) room after the last client left, as a user: `?keep-alive=<ms>` on the provider URL, connected again like the provider card's "save changes & connect". Use when a script, test or agent should make a room live longer (offline delivery), shorter, or vanish from a server once everybody left.
---

# Set keep-alive

| | |
|---|---|
| Does | provider URL from `yjs-get-providers` + `?keep-alive=<ms>` → `dcn-user-change-providers` `connect` → `yjs-update-providers`. Same as `chat-m-provider` (`molecules/Provider.js:908`, slider 0 to 10 days, step 1 h) |
| Result | `{ websocketUrl, webrtcUrl, href }` (`href` = the connected URL with the new param) |
| Options | `provider`: URL or hostname of a connected websocket provider; `keepAlive`: ms, `0`, or a non number (forever) |
| Runtimes | Playwright: yes (`setKeepAlive`). Iframe / module: `setKeepAliveInDcn` (imports `changeProvidersInDcn`) |

## Example (Playwright)

```js
import { setKeepAlive } from './scripts/set-keep-alive.mjs'

await setKeepAlive(page, { provider: 'websocket.peerweb.site', keepAlive: 10 * 24 * 3600000 }) // 10 days
```

## Notes

- Why it works with one `connect`: c-event-driven-yjs keys websocket providers by the full href (`EventDrivenYjs.js:677`, `:690`). A changed search param = a new href: the old socket disconnects, a new one opens with `<room>?keep-alive=…`, and the server reads the param on connect (`servers/y-websocket/bin/utils.js:421-427`). DCN keeps one URL per hostname, so the old URL leaves the list.
- What the value means (the whole picture: `dcn-providers` → Room lifetime): the last connection to the server sets it for the room; the countdown starts when the room is empty and any new connection stops it. So setting it as the last one to connect decides for everybody, until someone connects after you.
- Each provider has its own value: set it per server. A room that should survive many days offline needs at least one server with a long value (and a server that doesn't restart, `dcn-providers`).
- Forever (`keepAlive: 'forever'`, any non number) only works on servers with `ALLOW_KEEP_ALIVE_FOREVER`; elsewhere the room is deleted as soon as it's empty.
- Push notifications survive: the old socket's disconnect dispatches `yjs-unsubscribe-notifications` for that server (`EventDrivenYjs.js:680`), then the debounced `providers-update` (50 ms, `:918-931`) subscribes again (`controllers/Notifications.js:229`, only after a body click or with permission granted at connect, `:488-494`). Probed 2026-12-26 (push subscription stubbed, 6 of 6 runs): `/unsubscribe` sent at ~+25 ms, `/subscribe` at ~+74 ms, twice (the old, disconnected provider is still in the map with the same origin; the server replaces an entry with the same keys, `servers/y-websocket/bin/server.js:115-121`). Only a network that delivers two requests 50 ms apart out of order would leave the room unsubscribed on that server.
- Not the `keep-alive` attribute of `c-event-driven-yjs` (that keeps the providers connected while the component is off the DOM, `dcn-yjs`).
- Test: `tests/set-keep-alive.test.mjs`: the URL helper; one URL per host with the new param, messages still sync; room lifetime against DCN's own y-websocket: with `0` (set after the other user joined) the room is gone for a fresh user once both left, with the default it is still there.
