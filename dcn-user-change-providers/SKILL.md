---
name: dcn-user-change-providers
description: Change the connection providers (y-websocket / y-webrtc servers) a decentral.ninja (DCN) room syncs over as a user: connect, disconnect, or set the whole list, like chat-m-providers (`yjs-update-providers`). Use when a script, test or agent should move a room to other servers.
---

# Change providers

## Card

**Does:** changes the servers a room syncs over (y-websocket or y-webrtc): connect one, disconnect one, or set the whole list.
**Use when:** a room should move to other servers, e.g. your own.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Change: `await changeProviders(page, { type: 'websocket', connect: 'wss://my-yws.example' })` from `scripts/change-providers.mjs`. `type`: `'websocket'` or `'webrtc'`. Give exactly one of `connect: url`, `disconnect: url`, `set: [urls]`.

**Expect:** `{ websocketUrl, webrtcUrl }`, the lists after the change.

**Note:** DCN keeps one URL per hostname. `connect` replaces a URL with the same hostname.
**Never:** add a server you don't trust. A provider sees the room's traffic.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-change-providers/tests/change-providers.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `yjs-update-providers` { websocketUrl } or { webrtcUrl } (comma separated) on `chat-m-providers` (`molecules/Providers.js:141`, `:157`, `:174`, `:198`) |
| Listen | `yjs-providers` from c-event-driven-yjs; reads back with `yjs-get-providers` |
| Result | `{ websocketUrl, webrtcUrl }` |
| Options | `type`: `'websocket'` or `'webrtc'`; exactly one of `connect: url`, `disconnect: url`, `set: [urls]` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b), with user confirmation (a provider sees the room's traffic) |

## Example (Playwright)

```js
import { changeProviders } from './scripts/change-providers.mjs'

await changeProviders(page, { type: 'websocket', connect: 'wss://my-yws.example' })
await changeProviders(page, { type: 'websocket', disconnect: 'wss://my-yws.example' })
```

## Notes

- DCN keeps one URL per hostname (`controllers/Providers.js:180`): `connect` replaces a URL with the same hostname.
- Test: `tests/change-providers.test.mjs` (a second local y-websocket on 127.0.0.1, because of the hostname rule).
