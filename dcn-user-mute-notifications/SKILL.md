---
name: dcn-user-mute-notifications
description: Mute or unmute push notifications of a decentral.ninja (DCN) room or provider hostname as a user, like chat-m-notifications' bell (`yjs-mute-notifications` / `yjs-unmute-notifications`). Use when a script, test or agent should silence or restore notifications.
---

# Mute notifications

| | |
|---|---|
| Dispatch | `yjs-mute-notifications` or `yjs-unmute-notifications` { roomName } or { hostname }, with `resolve`, on `chat-m-notifications` (`molecules/Notifications.js:94`, `:108`; c-notifications `controllers/Notifications.js:284`, `:327`) |
| Result | `{ roomNames, hostnames }`: all mutes after the change (`notificationMutes`) |
| Options | `mute` (default `true`; `false` = unmute), one of `roomName` / `hostname` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { muteNotifications } from './scripts/mute-notifications.mjs'

await muteNotifications(page, { roomName: 'chat-noisy-room' })
await muteNotifications(page, { roomName: 'chat-noisy-room', mute: false })
```

## Notes

- Unmuting a hostname also fetches its notifications again.
- Test: `tests/mute-notifications.test.mjs`.
