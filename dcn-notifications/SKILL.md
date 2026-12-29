---
name: dcn-notifications
description: decentral.ninja (DCN) push notifications. c-notifications (yjs-subscribe / unsubscribe / mute / unmute-notifications, yjs-notifications, muted / amplified hostnames, VAPID, service worker, y-websocket /subscribe, /get-notifications). Use for notification counts per room, muting, or push setup.
metadata:
  dcn-version: 2.5.14
---

# DCN notifications: c-notifications

## Card

**Does:** documents DCN's push notifications: the controller `c-notifications` and the bell `chat-m-notifications`.
**Use when:** you change or need to understand push, unread counts per room, or muting.

**Find:**
- Subscribe, fetch, count, mutes and push: `references/c-notifications.md`.
- The bell with counter: `references/chat-m-notifications.md`.

**Key facts:**
- It subscribes only after a user gesture: the first click on `document.body`.
- The y-websocket server pushes only messages with `sendNotifications: true`.
- Mute also stops push: the service worker unsubscribes the muted room or host at the servers.

**Do it as a user:** `dcn-user-mute-notifications`.
**Check:** claims against the code.
**More:** the details below.

## Details

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-notifications` | `p-chat` | Subscribes to push on the websocket servers, fetches missed notifications, counts them per room | `references/c-notifications.md` |
| `chat-m-notifications` | header, rooms list, provider cards | Bell with unread counter (all rooms: app badge, title), newest message, mute / unmute | `references/chat-m-notifications.md` |

Key facts:

- Needs a user gesture: subscribes on the first click on `document.body`.
- Server side: the y-websocket server in `src/es/event-driven-web-components-yjs/servers/y-websocket/bin/server.js`. Only messages with `sendNotifications: true` are pushed.
- `yjs-notifications` detail: `{ notifications: { [roomName]: [...] }, rooms, activeRoom, notificationMutes, origins }`.
- A hostname is in `mutes` (never fetched), `amplified` (always fetched) or neither (automatic).
- Mute stops push too (yjs `bc49ae8`): the service worker gets the mutes and unsubscribes muted rooms / hosts at the servers (c-notifications.md, Mutes and push).

## Further docs

- Source repo: https://github.com/Weedshaker/event-driven-web-components-yjs (controller, `NotificationServiceWorker.js`, y-websocket server)
- Push API (`pushManager.subscribe`, `PushSubscription`): https://developer.mozilla.org/en-US/docs/Web/API/Push_API
- Notifications API: https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API
- VAPID keys: https://vapidkeys.com
