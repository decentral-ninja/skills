---
name: dcn-user-mute-notifications
description: Mute or unmute push notifications of a decentral.ninja (DCN) room or provider hostname as a user, like chat-m-notifications' bell (`yjs-mute-notifications` / `yjs-unmute-notifications`). Use when a script, test or agent should silence or restore notifications.
---

# Mute notifications

## Card

**Does:** mutes or unmutes push notifications of a room or of a provider hostname.
**Use when:** a script, test or agent should silence or restore notifications.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Mute: `await muteNotifications(page, { roomName: 'chat-noisy-room' })` from `scripts/mute-notifications.mjs`.
3. Unmute: add `mute: false`. For a provider, give `hostname` instead of `roomName`.

**Expect:** `{ roomNames, hostnames }`, all mutes after the change.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-mute-notifications/tests/mute-notifications.test.mjs` → `ℹ fail 0`. It checks the stored mutes, not the push.
**More:** the details below.

## Details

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
- Push follows the mute (yjs `bc49ae8`, 2026-12-28): the service worker unsubscribes the muted room / host at the servers and subscribes it again on unmute (dcn-notifications c-notifications.md, Mutes and push). With older yjs, a mute only stopped the fetch and push kept coming. The skill's test checks the stored mutes, not the push (headless has no push service): `probes/unsubscribe-push-check.mjs` covers that.
- Test: `tests/mute-notifications.test.mjs`.
