# c-notifications

| Key | Value |
|---|---|
| Tag | `c-notifications` |
| File | `src/es/event-driven-web-components-yjs/src/es/controllers/Notifications.js` |
| Class | mixin `Notifications(ChosenHTMLElement = WebWorker())` |
| Typedefs | `options` `{ namespace? }`, `SubscribeNotificationsEventDetail`, `UnsubscribeNotificationsEventDetail`, `SendNotificationEventDetail`; `ProvidersUpdateEventDetail`, `ProviderTypes` from `EventDrivenYjs.js` |
| Namespace / event names | `yjs-` |
| Listens on | `globalEventTarget` (its `p-chat` page); `navigator.serviceWorker` (`message`); `self` (`visibilitychange`); `document.body` (first `click`) |
| Dispatches from | itself |
| Answers | mostly resolve or dispatch, varies per event (table) |
| Needs | `c-storage` (key `chat-notifications`), `c-event-driven-yjs` (`yjs-get-room`, `yjs-get-providers`), `c-rooms` (`yjs-get-rooms`), `c-users` (`yjs-users`), `c-chat` (`yjs-get-timestamps-of-messages`), the y-websocket server |
| Lifecycle | constructor: registers the service worker. connectedCallback: listeners, interval (dispatch `yjs-notifications` every 10 × `updateNotificationsAfter`), clear-failed interval (50 ×), asks the service worker to clear the room's notifications after `updateNotificationsAfter`. connectedCallbackOnce: first-click listener, `yjs-get-room`, `yjs-get-providers` |

Push notifications from the websocket servers: subscribes to them, fetches missed ones and counts them per room.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | – | Event name prefix |
| `sw-url` | `pages/Chat.js:44` (`./ServiceWorker.js`) | Service worker, default `../serviceWorkers/NotificationServiceWorker.js` |
| `sw-scope` | – | Default `./` |
| `application-server-key` | – | VAPID key, after `Environment.notificationPublicKey`, before a built-in default |

**Server:** the y-websocket server (`src/es/event-driven-web-components-yjs/servers/y-websocket/bin/server.js`). A message is pushed only when it has `sendNotifications: true` (`c-chat` sets it).

| Endpoint (POST, JSON) | Body | Answer |
|---|---|---|
| `<origin>/subscribe` / `/unsubscribe` | The `PushSubscription` plus `room` | `201` `/subscribedone` / `/unsubscribedone`. `400` without body or `room`. Same `keys` = same subscription (no duplicates) |
| `<origin>/get-notifications` | Array of room names | `201` `{ [room]: notification[] }` (`[]` for unknown rooms; `[]` as text if the body is no array). `400` without body |

All with `Access-Control-Allow-Origin: *`; the server parses the body after replacing `'` with `"`.

**Room names are secret:** `/get-notifications` answers only the rooms named in the body, and each notification carries only its own `room`. There is no endpoint that lists rooms. Knowing the name is the access, the same as for the websocket (`wss://<host>/<room>`). The server does not rate-limit, so anyone can guess names: a guessed room with notifications answers non-empty. Server operators see room names (websocket path, notifications), which cannot be avoided; message content is protected by the optional end-to-end encryption. Other endpoints (`/get-info`, keep-alive, env variables): `dcn-providers` → `references/c-providers.md`: Provider servers.

**On the server:** it observes the Y.Array `<room>-chat-test-1` (old name, kept for older chats). It reads the last added message during the change event (`servers/y-websocket/bin/utils.js:159`; later Yjs merges a user's consecutive messages into one item), and 1 s after the last added message (only with `sendNotifications: true`) it builds

`{ room, type: 'update', hostAndPort, ...message }` (`text` cut to 10 characters + `...`, all other message fields as they are; `hostAndPort` = `ws://` or `wss://` from the `Origin` header plus `Host` of the server's latest connection, any room; see `dcn-providers` → `references/c-providers.md`: Possible bugs)

and sends it with `web-push` to every subscription of the room (`404` / `410` drop the subscription). It also keeps max. 10 per room, newest first; only the newest is complete, older ones shrink to `{ timestamp }`. Everything is in memory: subscriptions are lost on restart; notifications go with the doc (keep-alive). Deleted messages leave the list right away (`:160`, matched on `timestamp` + `uid`, older entries on `timestamp`); an event that only deletes doesn't reset the 1 s timer, so a message deleted within 1 s is still pushed. Probe `probes/notif-yjs/real-check.mjs [yjs module]` (2026-12-17, yjs 13.5.50 and 13.6; runs the real observer block, web-push stubbed): the same user's three messages in a row are all pushed, deleting two leaves one.

**Escaping (XSS):** before the POST, the room names are escaped with `escapeHTML` (full) and sent as a JSON array in the body (`Notifications.js:595`, `:609`, `:626`). The muted-room filter runs before, on the raw names (`:594`).

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer |
|---|---|---|---|---|---|
| `dev` / `user` | `yjs-subscribe-notifications` / `yjs-unsubscribe-notifications` | `globalEventTarget` | `url?`, `locationHref?`, `room?` | Asks for Notification permission (subscribe only), then POSTs to `/subscribe` / `/unsubscribe`. Server: `url`, else the `websocket-url` param of `locationHref`, else all current websocket providers. Room: `room` or the current one | subscribe: resolves `true`/`false` |
| `dev` | `yjs-send-notification` | `globalEventTarget` | `data?` `{ room, nickname, body }` | Posts `data` with room, uid, `location`, `visibilityState` to the service worker | resolves `true`/`false` |
| `user` | `yjs-request-notifications` | `globalEventTarget` | `force?` | `updateNotifications` (`force` skips the throttle) | resolve, else `yjs-notifications` (debounced 50 ms) |
| `user` | `yjs-mute-notifications` / `yjs-unmute-notifications` | `globalEventTarget` | `hostname` or `roomName` | Updates storage, tells the service worker (push follows the mute). Unmuting a hostname also amplifies it | resolve **and** `yjs-notifications` |
| `dev` | `yjs-get-notifications-settings` | `globalEventTarget` | | Reads the storage | resolve, else `yjs-notifications-settings` |
| `user` | `yjs-delay-notification-fetching` | `globalEventTarget` | `origin`, `error?` | Stops fetching from `origin` until the next clear (about 4 min) | none |
| `dev` | `yjs-providers-update` | `globalEventTarget` | `ProvidersUpdateEventDetail` | Keeps the providers. After the first body click: subscribes again, unless `message` is `reconnectAllProviders` | none |
| `answer` | `yjs-users` | `globalEventTarget` | `UsersEventDetail` | Takes the own uid from `selfUser.uid`, then stops listening | none |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `dev` | `yjs-subscribe-notifications` | First click on `document.body` (`Notifications.js:480`); every `yjs-providers-update` after that (`:230`) | none (all current websocket providers, current room) |
| `answer` | `yjs-notifications` | Interval (`:466`); service worker message `notifications` (`:254`) | the Answer shape below |
| `user` | `yjs-request-notifications` | Page becomes visible and the active room has no notifications (`:412`) | none |
| `dev` / `user` | `storage-get` / `storage-set`, `yjs-get-rooms`, `yjs-get-timestamps-of-messages` | During `updateNotifications` and mute / unmute | requests with `resolve`, see Needs |

**Service worker messages:** `notifications` → `yjs-notifications`. `click` → `history.pushState` to `?page=/chat&websocket-url=<hostAndPort>?keep-alive=…&room=<room>`. Page becomes visible and the active room has notifications → posts `requestClearNotifications` to the service worker.

**Storage:** `chat-notifications`: `{ mutes: { hostnames, roomNames }, amplified: { hostnames } }`. A hostname in neither list is handled automatically. In `mutes` it is never fetched; in `amplified` it is always fetched. Muting removes it from `amplified`, unmuting moves it there, so a hostname is in one list at most. Rooms can only be muted.

**Mutes and push** (yjs `bc49ae8`, 2026-12-28; before, a mute only stopped the fetch and push kept coming): after every mute / unmute and once on the first subscribe of a page session, `postMutes` sends `{ key: 'mutes', value: { roomNames, hostnames } }` to the service worker. `setNotification(…, 'subscribe', …)` skips the server POST for a muted room or host (`isMuted`: room name, else the server's hostname), but still tells the worker the entry, so unmute can subscribe it. The worker stores `mutes` (a reserved localforage key), POSTs `/unsubscribe` for entries that became muted and `/subscribe` for entries that became unmuted, `resubscribeAll` skips muted entries, and a push of a muted room / host that still arrives shows only the silent notification. Probe: `probes/unsubscribe-push-check.mjs`. The real unsubscribe (`yjs-unsubscribe-notifications`: room deleted, provider removed) is a different path and removes the subscription.

**Fetching:** `updateNotifications` POSTs to `/get-notifications` on every websocket origin of all rooms (`yjs-get-rooms`), the current providers and amplified hostnames. Muted hostnames and rooms, and `Environment.replaceHosts`, are left out. A web worker then keeps only notifications newer than the room's `entered` (or `enteredProviders[hostname]`), and drops messages already in `messagesTimestamps` or in the active room. No new fetch within `updateNotificationsAfter` unless forced.

**Render guards:** the answer comes from any provider server. `_fetchNotifications` sets `origin` after the server's JSON, so the server can't replace it (`Notifications.js:640`); the worker skips notifications that are no object (`:716`), so one bad answer can't stop the update for every room. Probe `probes/notifications-fetch-check.mjs <engine>` (Chromium, Firefox, 2026-12-17; stubbed `/get-notifications`, the live element's `_fetchNotifications` + `_updateNotifications`): a `null` entry and `origin: 42` leave the good notification.

**Answer shape** (`yjs-notifications`): `{ notifications: { [roomName]: [{ timestamp, host, hostname, … }] }, rooms, activeRoom, notificationMutes, origins }`, newest first.

**Mismatches / TODOs in the code**

- **Chrome: "Update available" right after the user's own messages** (Weedshaker 2026-12-22). A server older than y-websocket `54cfcf5` (2026-12-19) pushes every message to every subscriber, the sender too; at least one live provider still does (`/get-info` has no version yet: `maintenance.md` Future updates). The worker recognizes the own uid and answers with `showSilent` (`NotificationServiceWorker.js:113`): show "Update available", close at once, which still shows or flashes on Chrome. The current server doesn't push own messages: end-to-end probe `probes/dcn-fixes/notif-e2e-probe.mjs` (real local y-websocket, fake HTTPS push service that decrypts, 2026-12-22): own messages only go to others, also after a room switch. Fix: redeploy every provider with the current y-websocket. Fix proposal for the worker (posted for review): while a DCN window is visible, Chrome / Firefox show nothing for a push to skip (own uid, `sendNotifications` false, room already visible); Chrome needs no notification while a tab of the origin is visible. Safari and declarative pushes unchanged. Logic test `probes/dcn-fixes/notif-worker-logic-test.mjs` (worker in a Node vm with stubs): own message with the room visible → current "Update available (closed at once)", with the change nothing; strangers in other rooms and every Safari case unchanged. Not verified on a real Chrome: that it then shows no "This site has been updated in the background" (headless Chromium has no push service).
- The round 2 review (`notifications-review.md`, 2026-12-18) is in the code (yjs `215c0fe`, y-websocket `cb95b9b`, checked against the diffs 2026-12-19; probes as baseline). On purpose: the default-key fallback in y-websocket `bin/utils.js` stays. Open outside the code: VAPID key rotation (env on all servers + `Environment.js` public key) and a real iPhone check.
