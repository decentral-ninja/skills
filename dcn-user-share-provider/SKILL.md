---
name: dcn-user-share-provider
description: Share a provider (y-websocket / y-webrtc server) in a decentral.ninja (DCN) chat as a user, so others add it with one click, like chat-m-provider's "share in this chat" (`chat-add` type share-provider). Use when a script, test or agent should recommend a server to the room.
---

# Share a provider

## Card

**Does:** posts a server (y-websocket or y-webrtc) into the chat, so others can add it with one click.
**Use when:** a script, test or agent should recommend a server to the room.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Share: `await shareProvider(page, { type: 'websocket', url: 'wss://my-yws.example' })` from `scripts/share-provider.mjs`.

**Expect:** `{ timestamp, text, id }` of your message.

**Note:** only the origin is shared, the path is dropped. The others decide. Adding it is `dcn-user-change-providers` on their side.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-share-provider/tests/share-provider.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `chat-add` { type: 'share-provider', id: `p_<hostname, . → ->`, input: { value: `<type><><origin>` }, clear: false } on `chat-a-input` (`molecules/Provider.js:107` → `ShareDialog.js:53`; separator `controllers/Users.js:77`, id `Providers.js:690`) |
| Listen | `yjs-chat-update`: the own share-provider message |
| Result | `{ timestamp, text, id }` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { shareProvider } from './scripts/share-provider.mjs'

await shareProvider(page, { type: 'websocket', url: 'wss://my-yws.example' })
```

## Notes

- Only the origin is shared (path dropped). The others decide; adding it is `dcn-user-change-providers` on their side.
- Test: `tests/share-provider.test.mjs`.
