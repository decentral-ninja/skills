---
name: dcn-user-share-provider
description: Share a provider (y-websocket / y-webrtc server) in a decentral.ninja (DCN) chat as a user, so others add it with one click, like chat-m-provider's "share in this chat" (`chat-add` type share-provider). Use when a script, test or agent should recommend a server to the room.
---

# Share a provider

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
