---
name: dcn-notifications
description: decentral.ninja (DCN) push notifications. c-notifications (yjs-subscribe-notifications, yjs-unsubscribe-notifications, yjs-send-notification, yjs-request-notifications, yjs-notifications, yjs-mute-notifications, yjs-unmute-notifications, muted / amplified hostnames, chat-notifications storage, VAPID key, service worker messages, y-websocket server /subscribe, /unsubscribe, /get-notifications). Use for notification counts per room, muting, or push setup in DCN.
metadata:
  dcn-version: 2.5.14
---

# DCN notifications: c-notifications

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
