# Notifications review, round 2 (2026-12-18)

Push, fetch, service worker and server, re-checked with tests against a real local server. This replaces round 1.
The diffs come as a second message ("Notifications round 2: diffs").

**Status:** all fixes are tested. Server e2e: 41/41 checks pass (HEAD fails 32). Browser: 21/21 in Chromium headless and headed.
**Before deploying:** rotate the VAPID keys (see 16). Deploy the website first, then the servers.

## Why notifications come double

- **1. Every subscribed server pushes the same message.** Fix: the SW tag is `room|uid|timestamp`, so copies replace each other without an alert. The SW stores each message once, through a write queue (3 parallel pushes used to make 3 entries). Topic header per room.
- **2. Push and fetch are counted twice.** Fix: `_updateNotifications` dedupes push and fetch by timestamp.
- **7. Old messages are pushed again.** A server restart, or the server unloading an empty room, makes reconnecting clients sync recent history back in, and the server pushed it again. Fix: only fresh messages (< 10 min), skip timestamps the server already knows, and don't push messages older than the server process (the other servers pushed them already).

## Why some never arrive

- **13. Room names with a space, umlaut or emoji never got any push or fetch at all (new).** The server watched the array `chat-with%20space-chat-test-1` (URL path encoded), while clients write to `chat-with space-chat-test-1`. Fix: decode the room for the notification part only. The doc name and persistence key stay the same.
- **3. The debounce kept only the last message, and a batch pushed only its first.** Fix: the 1 s window collects all messages and stores all. Each subscriber gets the newest message that isn't their own. Before, if Alice and Carol posted within 1 s, Carol never got Alice's message.
- **5. The same sender silently replaced their own previous notification** (`tag = uid`, `renotify: false`). Fix: one tag per message.
- **6. An empty subscription list stopped storing.** Fixed.
- **8. Subscriptions are lost on server restart** (memory only) and were renewed only after a click. Fix: with permission already granted, the client subscribes on load. The SW remembers every room/server and re-subscribes all of them on page load.
- **9. `pushsubscriptionchange` was not handled** (Firefox and Safari fire it when the push service renews). Fix: the SW subscribes again and moves every remembered room at every server to the new subscription.
- **4. The sender got their own push.** On Safari a hidden "own" push counts as silent and leads to revocation. Fix: subscribe sends the room `uid`, and the server skips the sender.
- **20. Pushes for the open room showed nothing** (Safari counts that as silent). Fix: Chrome/Firefox show a silent notification and close it. Safari keeps a real notification without sound. Invalid payloads leave a silent "Update available" on Safari.
- **10. `waitUntil` was called after `await`,** so the notification came after the push event ended. Fix: synchronous push listener.

## Click

- **11. Click bug.** `clientList.find(client => client.url.includes(…) || clientList[0])`: the `|| clientList[0]` sits inside the predicate, so the first window always matches. A click on a chat-ab notification posted the click to the chat-a window, and that window navigated away to chat-ab. Fix: exact room match first, otherwise any DCN window, otherwise a new window. Focus is no longer awaited, because a refused focus blocked the message.
- **12. Room prefix match.** `includes('room=chat-a')` also matches `room=chat-ab` (seen in the probe). Fix: compare the `?room=` value exactly, decoded (click, push and message handlers).

## Security and best practice

- **14. Unlimited body size on /subscribe, /unsubscribe and /get-notifications.** Fix: 413 over 64 KB.
- **15. Any endpoint accepted (SSRF), shown end to end.** HEAD stored invalid "subscriptions". With Bob's keys and the endpoint `http://169.254.169.254/…` (cloud metadata IP), Bob's later valid subscribe was ignored because the same keys are never replaced. All of Bob's pushes went to the metadata IP. Fix: require an https endpoint (with a path) plus both keys, store only `endpoint/keys/uid/origin`, and let the same keys replace an entry.
- **16. The VAPID private key is hardcoded as a fallback in a public repo.** Fix: keys come only from env. Without valid keys push is off, while storing and /get-notifications keep working. **Rotate:** the old private key is in the git history.
  1. Make a new key pair (`npx web-push generate-vapid-keys`).
  2. Set `VAPIDDETAILS_ONE` (subject), `VAPIDDETAILS_TWO` (public key) and `VAPIDDETAILS_THREE` (private key) on all servers.
  3. Put the new public key into `Environment.js notificationPublicKey` and into the fallback in `Notifications.js`.

  Existing subscriptions are bound to the old key. Clients re-subscribe through the existing `InvalidStateError` path.
- **17. VAPID subject.** `mailto: <…>` (with space and brackets) is reported to make Apple answer BadJwtToken. The server now refuses it (push off, with a warning). Use `mailto:name@host` or an `https://` URL.
- **18. TTL, urgency and topic.** TTL 86400 (a day), urgency high, and topic = sha256(room) cut to 32 characters, so an offline phone gets one push per room instead of a queue.
- **19. Payload size.** The whole message went into the push, including the `encrypted` blob, and the push limit is about 4 KB. Fix: only the fields the SW needs, with nickname ≤ 64 characters, plus a 3000 byte guard. A test with a 20 KB message gave a 551 byte payload.

## iOS / Safari

- Web push on iOS needs iOS/iPadOS 16.4+, a Home Screen web app, and permission from a user gesture. DCN asks on the first click, which is fine.
- **Declarative Web Push** (iOS/iPadOS 18.4, macOS Safari 18.5) is integrated. The server sends `{ web_push: 8030, notification: { title, body, navigate, tag, data }, mutable: true }`.
  - Safari 18.4+ shows `notification` itself, even if the SW fails, so it can't trigger the silent-push penalty.
  - With `mutable` the SW still runs and replaces it with the same tag.
  - All other browsers get the same JSON in the SW, which reads `notification.data`.
- `navigate` = the page origin that subscribed (from the Origin header at /subscribe), default `https://decentral.ninja`.
- **Deploy order:** website first. A new SW also understands the old flat payload (tested). An old SW with a new server shows a generic "Update available" notification until the SW updates.
- **iPhone check (Weedshaker):** Home Screen app, open a room, allow notifications, close the app, send from another device.
  - Expect 1 notification per message, not doubled.
  - Tapping it opens that room.
  - With the room open: a silent notification.
  - After a server restart: still works without a click.

## Tests (all reproducible, local)

- **Observer probe:** runs the real `chat.observe` plus payload code with web-push stubbed. 8 cases (burst, burst3, batch, own, nosubs, resync, big, off) all as expected.
- **Server e2e:** the real `server.js` process, with an https push sink that checks the VAPID JWT and the headers and decrypts aes128gcm like a push service. Yjs clients send through websocket. **41/41 pass. HEAD: 32 fail.**
  - 413 on large bodies
  - 7× 400 for bad input
  - sender skip
  - other room and unsubscribed get nothing
  - 410 pruning
  - TTL / urgency / topic
  - JWT aud / sub / exp
  - declarative shape and navigate
  - burst
  - room unload + rejoin and server restart push nothing
- **Room names:** plain, space, umlaut, emoji. HEAD: 1 of 4 rooms works. Round 2: 4 of 4.
- **Browser chain,** Chromium 159, headless and headed (Xvfb). **21/21 pass in both.**
  - The page subscribes on load without a click, and the SW remembers room, server and uid.
  - Server push → sink decrypts → payload delivered to the SW via CDP.
  - Open room: nothing left. Other room: the notification is shown and stored once.
  - Same sender twice: 2 shown.
  - 3 servers in parallel: 1 shown, 1 stored.
  - Old flat payload: shown. Invalid payload and own uid: nothing left.
  - Safari rules (user agent set in the SW): a silent notification stays.
  - Click with chat-a and chat-ab open: only chat-ab gets it (the old predicate picks chat-a).
  - `pushsubscriptionchange`: the server pushes to the new subscription only.
  - Server restart and reload in another room: the remembered room gets pushes again.
- **Firefox 159:** the SW installs. Subscribe on load, the SW registry and the dedupe all work.
- **WebKit 27.2 (Linux):** Playwright can't grant notification permission, so there is (correctly) no auto-subscribe. The dedupe works.

**Not tested:**
- Real push services. Playwright's Chromium and Firefox have none ("Registration failed"), and Linux WebKit rejects every key, although DCN's key is a valid P-256 point. So the browser chain uses a stubbed subscription that points to the sink. Everything after it is real.
- Real phones.
- A real OS notification click (the probe uses a synthetic `notificationclick`).

## Left as is (open, low)

- The server keeps only 10 characters of the text (`notificationsTextMax`). That's an existing design choice.
- `/get-notifications` answers for any room name.
- `server.js` parses bodies with `replace(/'/g, '"')`, which would break an apostrophe. Subscriptions don't contain any.

## Next

1. Weedshaker reviews, types the diffs in and commits (yjs and y-websocket, then the website submodule pointers).
2. Rotate the VAPID keys, set the env on the servers, then deploy the website first and the servers second.
3. Bob pulls and runs the same probes against the committed code.

---

# Notifications round 2: diffs

Base: event-driven-web-components-yjs `a3bcf4a`, servers/y-websocket `9fe483c`. Apply with `git apply` in each repo, or type them in.
The removed hardcoded VAPID line is shortened here on purpose (it holds the old private key).

## Server — servers/y-websocket (bin/server.js, bin/utils.js)

```diff
diff --git a/bin/server.js b/bin/server.js
index 6607d07..339a45c 100755
--- a/bin/server.js
+++ b/bin/server.js
@@ -55,8 +55,19 @@ const server = http.createServer((request, response) => {
     return
   } else if (request.url === '/subscribe' || request.url === '/unsubscribe' || request.url === '/get-notifications') {
     let body = ''
-    request.on('data', chunk => body += chunk)
+    let tooLarge = false
+    request.on('data', chunk => {
+      if (tooLarge) return
+      body += chunk
+      // subscriptions and room lists are small; stop reading anything bigger
+      if (body.length > 65536) {
+        tooLarge = true
+        response.writeHead(413, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', Connection: 'close' })
+        response.end('payload too large', () => request.destroy())
+      }
+    })
     request.on('end', () => {
+      if (tooLarge) return
       if (!body) {
         response.writeHead(400, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' })
         response.end('requires body aka payload')
@@ -79,7 +90,9 @@ const server = http.createServer((request, response) => {
         response.end(JSON.stringify(result))
         return
       } else {
-        if (!body || !body.room) {
+        // a subscription must look like a real one: https endpoint (the server POSTs to it on every message) and the two keys
+        const isSubscription = typeof body?.endpoint === 'string' && body.endpoint.length < 2048 && /^https:\/\/[^/\s]+\//.test(body.endpoint) && typeof body.keys?.p256dh === 'string' && typeof body.keys?.auth === 'string'
+        if (!body || typeof body.room !== 'string' || !body.room || (request.url === '/subscribe' && !isSubscription)) {
           response.writeHead(400, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' })
           response.end('body payload requires the property room, userVisibleOnly and applicationServerKey as string!')
           return
@@ -91,9 +104,19 @@ const server = http.createServer((request, response) => {
           ? subscription.findIndex(sub => JSON.stringify(sub.keys) === JSON.stringify(body.keys))
           : -1
         if (request.url === '/subscribe') {
-          // subscribe
+          // keep only what the push needs; origin (the DCN web app that subscribed) is the notification's navigate target
+          body = {
+            endpoint: body.endpoint,
+            expirationTime: body.expirationTime ?? null,
+            keys: { p256dh: body.keys.p256dh, auth: body.keys.auth },
+            uid: typeof body.uid === 'string' ? body.uid : undefined,
+            origin: /^https?:\/\/[^/\s]+$/.test(request.headers.origin || '') ? request.headers.origin : undefined
+          }
+          // subscribe; the same keys again replace the entry (new uid / origin)
           if (subscription) {
-            if (getIndex() === -1) subscription.push(body)
+            const index = getIndex()
+            if (index === -1) subscription.push(body)
+            else subscription[index] = body
           } else {
             subscriptions.set(room, [body])
           }
diff --git a/bin/utils.js b/bin/utils.js
index 1c35e81..10a7a3c 100644
--- a/bin/utils.js
+++ b/bin/utils.js
@@ -26,8 +26,52 @@ const allowKeepAliveForever = process.env.ALLOW_KEEP_ALIVE_FOREVER || false
 const notificationsMax = 10
 const notificationsTextMax = 10
 const webpush = require('web-push')
-// https://vapidkeys.com/
-webpush.setVapidDetails(/* hardcoded fallback subject + VAPID key pair: removed, not repeated here */)
+const crypto = require('crypto')
+// VAPID keys only from the environment: the private key must never be in the repo. All DCN servers share one key pair,
+// its public key is Environment.notificationPublicKey. Subject: "mailto:name@host" or an https URL, no spaces or <> (Apple rejects it).
+// Without valid keys push is off; storing and /get-notifications keep working.
+let pushEnabled = false
+try {
+  if (process.env.VAPIDDETAILS_ONE && !/^(mailto:[^\s<>@]+@[^\s<>@]+|https:\/\/[^\s<>]+)$/.test(process.env.VAPIDDETAILS_ONE)) {
+    console.warn('web-push: VAPIDDETAILS_ONE must look like "mailto:name@host" or "https://host", Apple rejects other forms')
+  } else if (process.env.VAPIDDETAILS_ONE && process.env.VAPIDDETAILS_TWO && process.env.VAPIDDETAILS_THREE) {
+    webpush.setVapidDetails(process.env.VAPIDDETAILS_ONE, process.env.VAPIDDETAILS_TWO, process.env.VAPIDDETAILS_THREE)
+    pushEnabled = true
+  }
+} catch (error) {
+  console.warn('web-push: invalid VAPIDDETAILS_*', error.message)
+}
+if (!pushEnabled) console.warn('web-push off: set VAPIDDETAILS_ONE (subject), VAPIDDETAILS_TWO (public key), VAPIDDETAILS_THREE (private key)')
+// push service options: chat is urgent, stale after a day; topic = one undelivered push per room (also collapses the same message from several servers)
+const serverStart = Date.now()
+const pushOptions = room => ({ TTL: 86400, urgency: 'high', topic: crypto.createHash('sha256').update(room).digest('base64url').slice(0, 32) })
+// Declarative Web Push (Safari 18.4+): the system shows `notification` even when the service worker doesn't (no silent-push revocation);
+// "mutable" still wakes the service worker to replace it. Other browsers hand the same JSON to the service worker's push event.
+// Push payloads are capped at about 4 KB (after encryption), so only the fields the service worker needs go in, never the whole message.
+const pushPayload = (notification, subscription) => {
+  const nickname = typeof notification.nickname === 'string' ? notification.nickname.slice(0, 64) : ''
+  const text = typeof notification.text === 'string' ? notification.text : ''
+  const data = { room: notification.room, type: notification.type, hostAndPort: notification.hostAndPort, uid: notification.uid, nickname, text, timestamp: notification.timestamp, sendNotifications: notification.sendNotifications }
+  const payload = {
+    web_push: 8030,
+    notification: {
+      title: `Update @${notification.room}${nickname ? ` by ${nickname}` : ''}!`,
+      body: text || `There has been an update in the room: ${notification.room}`,
+      navigate: `${subscription.origin || 'https://decentral.ninja'}/?page=/chat&websocket-url=${encodeURIComponent(`${notification.hostAndPort}?keep-alive=86400000`)}&room=${encodeURIComponent(notification.room)}`,
+      tag: [notification.room, notification.uid, notification.timestamp].join('|'),
+      data
+    },
+    mutable: true
+  }
+  const json = JSON.stringify(payload)
+  if (Buffer.byteLength(json) < 3000) return json
+  // a very long room name: drop the optional parts
+  payload.notification.title = 'Update!'
+  payload.notification.body = 'There has been an update in a room.'
+  delete data.nickname
+  delete data.text
+  return JSON.stringify(payload)
+}
 const subscriptions = exports.subscriptions = new Map()
 const notifications = exports.notifications = {}
 const hostAndPort = exports.hostAndPort = {
@@ -152,58 +196,78 @@ class WSSharedDoc extends Y.Doc {
     }
     // SST: Notification
     const timeoutIDs = new Map()
+    // name is the websocket URL path, percent-encoded ("chat-with%20space"); the clients name the array, subscribe and fetch with the decoded room
+    let room = name
+    try {
+      room = decodeURIComponent(name)
+    } catch (error) {}
     // this.on('update', ...) does not register the specific change on the chat array but also grabs user changes and misses chat changes. https://docs.yjs.dev/api/y.doc#event-handler
-    const chat =  this.getArray(`${name}-chat-test-1`)// this could be simply 'chat' but since it has been in use with the name 'chat-test-1', we can not change it without breaking all older chats. So keep it!
+    const chat =  this.getArray(`${room}-chat-test-1`)// this could be simply 'chat' but since it has been in use with the name 'chat-test-1', we can not change it without breaking all older chats. So keep it!
     chat.observe(yjsEvent => {
-      // read the lastAdded change to crdt before Yjs merge
-      const lastAdded = Array.from(yjsEvent.changes.added).slice(-1)[0]?.content?.getContent?.()[0]
+      // read the changes now, before Yjs merges the items; one item can hold several messages
+      const added = Array.from(yjsEvent.changes.added).flatMap(item => item.content.getContent())
       const removed = Array.from(yjsEvent.changes.deleted).flatMap(item => item.content.getContent())
-      if (removed.length && Array.isArray(notifications[name])) notifications[name] = notifications[name].filter(notification => !removed.some(message => message?.timestamp === notification.timestamp && (!notification.uid || notification.uid === message?.uid)))
-      if (!lastAdded) return
-        clearTimeout(timeoutIDs.get(name))
-      timeoutIDs.set(name, setTimeout(() => {
-        let data
-        if ((data = structuredClone(lastAdded)) && data.sendNotifications === true) {
+      if (removed.length && Array.isArray(notifications[room])) notifications[room] = notifications[room].filter(notification => !removed.some(message => message?.timestamp === notification.timestamp && (!notification.uid || notification.uid === message?.uid)))
+      // only fresh messages: after a restart a reconnecting client syncs the whole old history again
+      const fresh = added.filter(message => message?.sendNotifications === true && Number.isFinite(message.timestamp) && Math.abs(Date.now() - message.timestamp) < 600000)
+      if (!fresh.length) return
+      // collect every message of the 1 s window (a plain debounce kept only the last one)
+      const pending = timeoutIDs.get(room) || { messages: [] }
+      clearTimeout(pending.id)
+      pending.messages.push(...fresh)
+      timeoutIDs.set(room, pending)
+      pending.id = setTimeout(() => {
+        timeoutIDs.delete(room)
+        // a doc loaded again (the room was empty for a while) gets its recent messages synced in again: skip the known ones
+        const known = new Set((notifications[room] || []).map(notification => notification.timestamp))
+        const stored = pending.messages.filter(message => !known.has(message.timestamp)).sort((a, b) => a.timestamp - b.timestamp).map(message => {
+          const data = structuredClone(message)
           // limit text length
-          if (data?.text?.length > notificationsTextMax) {
+          if (typeof data.text === 'string' && data.text.length > notificationsTextMax) {
             const textArr = [...data.text]
             textArr.length = notificationsTextMax
             data.text = textArr.join('') + '...'
           }
           const notification = {
-            room: name,
+            room: room,
             type: 'update',
             hostAndPort: `${hostAndPort.protocol}${hostAndPort.host}${hostAndPort.port ? `:${hostAndPort.port}` : ''}`,
             ...data
           }
-          if (subscriptions.has(name)) {
-            const list = subscriptions.get(name)
-            if (!list.length) return
-            Promise.allSettled(list.map(subscription => webpush.sendNotification(subscription, JSON.stringify(notification)))).then(results => {
-              const dead = new Set()
-              results.forEach((result, i) => {
-                if (result.status === 'rejected') {
-                  const statusCode = result.reason?.statusCode
-                  if (statusCode === 404 || statusCode === 410) {
-                    dead.add(list[i])
-                  } else {
-                    console.warn('webpush error (not pruning)', name, statusCode, result.reason?.body || result.reason?.message)
-                  }
-                }
-              })
-              if (dead.size) subscriptions.set(name, subscriptions.get(name).filter(sub => !dead.has(sub)))
-            })
-          }
-          if (Array.isArray(notifications[name])) {
-            // only keep the last notification
-            if (notifications[name][0]) notifications[name][0] = {timestamp: notifications[name][0].timestamp}
-            notifications[name].unshift(notification)
-            if (notifications[name].length > notificationsMax) notifications[name].length = notificationsMax // don't store more than notificationsMax notifications
+          // every message gets stored
+          if (Array.isArray(notifications[room])) {
+            // only the newest notification stays complete
+            if (notifications[room][0]) notifications[room][0] = { timestamp: notifications[room][0].timestamp }
+            notifications[room].unshift(notification)
+            if (notifications[room].length > notificationsMax) notifications[room].length = notificationsMax // don't store more than notificationsMax notifications
           } else {
-            notifications[name] = [notification]
+            notifications[room] = [notification]
           }
-        }
-      }, 1000))
+          return notification
+        })
+        if (!pushEnabled || !subscriptions.has(room)) return
+        // one push per subscriber and 1 s window: the newest message which is not the subscriber's own
+        const list = []
+        subscriptions.get(room).forEach(subscription => {
+          // messages older than this process came in by resync after a restart; the other servers pushed them already
+          const notification = stored.findLast(notification => notification.timestamp >= serverStart && (!subscription.uid || subscription.uid !== notification.uid))
+          if (notification) list.push([subscription, notification])
+        })
+        Promise.allSettled(list.map(([subscription, notification]) => webpush.sendNotification(subscription, pushPayload(notification, subscription), pushOptions(room)))).then(results => {
+          const dead = new Set()
+          results.forEach((result, i) => {
+            if (result.status === 'rejected') {
+              const statusCode = result.reason?.statusCode
+              if (statusCode === 404 || statusCode === 410) {
+                dead.add(list[i][0])
+              } else {
+                console.warn('webpush error (not pruning)', room, statusCode, result.reason?.body || result.reason?.message)
+              }
+            }
+          })
+          if (dead.size) subscriptions.set(room, subscriptions.get(room).filter(subscription => !dead.has(subscription)))
+        })
+      }, 1000)
     })
   }
 }
```

## Service worker + client — event-driven-web-components-yjs (NotificationServiceWorker.js, Notifications.js)

```diff
diff --git a/src/es/controllers/Notifications.js b/src/es/controllers/Notifications.js
index 007f530..57dcaa1 100644
--- a/src/es/controllers/Notifications.js
+++ b/src/es/controllers/Notifications.js
@@ -115,18 +115,14 @@ export const Notifications = (ChosenHTMLElement = WebWorker()) => class Notifica
           serviceWorkerRegistration.update()
           return serviceWorkerRegistration.pushManager.subscribe({
             userVisibleOnly: true,
-            // https://vapidkeys.com/
-            // @ts-ignore
-            applicationServerKey: self.Environment.notificationPublicKey || this.getAttribute('application-server-key') || 'BDky-QCE7l597P075T4kcg9ctjpR2h2RLmP8gnKWSkWlB_iJCIwK9Pny6W2GEkaFSq--ugcorrDVO_Bf9HuAQes'
+            applicationServerKey: this.applicationServerKey
           }).catch(async error => {
             if (error.name === 'InvalidStateError') {
               const existing = await serviceWorkerRegistration.pushManager.getSubscription()
               if (existing) await existing.unsubscribe()
               return serviceWorkerRegistration.pushManager.subscribe({
                 userVisibleOnly: true,
-                // https://vapidkeys.com/
-                // @ts-ignore
-                applicationServerKey: self.Environment.notificationPublicKey || this.getAttribute('application-server-key') || 'BDky-QCE7l597P075T4kcg9ctjpR2h2RLmP8gnKWSkWlB_iJCIwK9Pny6W2GEkaFSq--ugcorrDVO_Bf9HuAQes'
+                applicationServerKey: this.applicationServerKey
               })
             }
             console.warn(error)
@@ -484,6 +480,16 @@ export const Notifications = (ChosenHTMLElement = WebWorker()) => class Notifica
       }))
       this.bodyClicked = true
     }, { once: true })
+    // permission given earlier: subscribe right away (servers forget subscriptions on restart) and renew all remembered rooms, no click needed
+    if (self.Notification?.permission === 'granted') {
+      this.dispatchEvent(new CustomEvent(`${this.namespace}subscribe-notifications`, {
+        bubbles: true,
+        cancelable: true,
+        composed: true
+      }))
+      this.bodyClicked = true
+      this.serviceWorkerRegistration?.then(serviceWorkerRegistration => serviceWorkerRegistration.active?.postMessage(JSON.stringify({ key: 'resubscribe' })))
+    }
     this.dispatchEvent(new CustomEvent(`${this.namespace}get-room`, {
       detail: {
         resolve: this.roomResolve
@@ -533,11 +539,14 @@ export const Notifications = (ChosenHTMLElement = WebWorker()) => class Notifica
   setNotification (url, route, room) {
     if (!this.pushSubscription) return Promise.resolve()
     // Subscribe for notifications
-    return this.pushSubscription.then(pushSubscription => {
+    return this.pushSubscription.then(async pushSubscription => {
       if (!pushSubscription) return
-      return fetch(`${urlHttpProtocol(url)}/${route}`, {
+      // the uid lets the server skip the sender's own subscription
+      const uid = await Promise.race([this.uid, new Promise(resolve => setTimeout(resolve, 3000))])
+      const httpUrl = urlHttpProtocol(url)
+      return fetch(`${httpUrl}/${route}`, {
         method: 'POST',
-        body: JSON.stringify(Object.assign(JSON.parse(JSON.stringify(pushSubscription)), { room })),
+        body: JSON.stringify(Object.assign(JSON.parse(JSON.stringify(pushSubscription)), { room, uid })),
         headers: {
           'Content-Type': 'application/json'
         }
@@ -546,11 +555,22 @@ export const Notifications = (ChosenHTMLElement = WebWorker()) => class Notifica
           return response.text()
         }
         throw new Error(response.statusText)
-      // @ts-ignore
-      }).then(text => console.info('notification subscription', { this: this, text, url })).catch(error => console.error(error))
+      }).then(async text => {
+        // the service worker remembers room and server to renew the subscription (pushsubscriptionchange, server restart)
+        const serviceWorkerRegistration = await this.serviceWorkerRegistration
+        serviceWorkerRegistration?.active?.postMessage(JSON.stringify({ key: 'subscription', route, url: httpUrl, room, uid, applicationServerKey: this.applicationServerKey }))
+        // @ts-ignore
+        console.info('notification subscription', { this: this, text, url })
+      }).catch(error => console.error(error))
     })
   }
 
+  get applicationServerKey () {
+    // https://vapidkeys.com/
+    // @ts-ignore
+    return self.Environment.notificationPublicKey || this.getAttribute('application-server-key') || 'BDky-QCE7l597P075T4kcg9ctjpR2h2RLmP8gnKWSkWlB_iJCIwK9Pny6W2GEkaFSq--ugcorrDVO_Bf9HuAQes'
+  }
+
   /**
    * get all notifications from websocket
    *
@@ -704,11 +724,18 @@ export const Notifications = (ChosenHTMLElement = WebWorker()) => class Notifica
     const notificationsData = {}
     Object.keys(rooms).forEach(roomName => {
       const lastEntered = rooms[roomName].entered?.[0] || Date.now()
+      // one entry per message timestamp: the same message comes from every subscribed server (push) and from /get-notifications (fetch)
+      const looped = []
       // tread push messages
-      if (Array.isArray(pushMessages[roomName])) notificationsData[roomName] = pushMessages[roomName].filter(notification => notification && notification.timestamp > lastEntered)
+      if (Array.isArray(pushMessages[roomName])) {
+        notificationsData[roomName] = pushMessages[roomName].filter(notification => {
+          if (!notification || !(notification.timestamp > lastEntered) || looped.includes(notification.timestamp)) return false
+          looped.push(notification.timestamp)
+          return true
+        })
+      }
       // tread fetched messages
       const storageMessagesTimestamps = rooms[roomName].messagesTimestamps || []
-      const looped = []
       fetchMessages.forEach(fetchedNotification => {
         if (Array.isArray(fetchedNotification[roomName])) {
           if (!Array.isArray(notificationsData[roomName])) notificationsData[roomName] = []
diff --git a/src/es/serviceWorkers/NotificationServiceWorker.js b/src/es/serviceWorkers/NotificationServiceWorker.js
index f8511a3..23a0ca8 100644
--- a/src/es/serviceWorkers/NotificationServiceWorker.js
+++ b/src/es/serviceWorkers/NotificationServiceWorker.js
@@ -6,27 +6,34 @@ const NotificationServiceWorker = (ChosenExtend = class {}) => class Notificatio
     super()
 
     this.notificationsMax = 9
+    // localforage keys which are no room
+    this.reservedKeys = ['uid', 'keepAlive', 'subscriptions', 'applicationServerKey']
+    // read-modify-write on localforage one after the other (several servers push the same message at once)
+    this.storeQueue = Promise.resolve()
     localforage.config({name: 'notifications'})
     this.addNotificationclickEventListener()
     this.addMessageEventListener()
     this.addPushEventListener()
+    this.addPushsubscriptionchangeEventListener()
   }
 
   addNotificationclickEventListener () {
     self.addEventListener('notificationclick', event => {
       event.notification.close()
-      if (!event.notification.data) return
-      this.removeRoom(event.notification.data.room)
-      this.eventWaitUntil(event, this.clientList.then(async clientList => {
-        let client
-        if ((client = clientList.find(client => client.url.includes(`room=${event.notification.data.room}`) || clientList[0])) && typeof client.focus === 'function') {
-          client.focus()
-          client.postMessage(JSON.stringify({key: 'click', message: 'Push notification clicked!', ...event.notification.data}))
+      const data = event.notification.data
+      if (!data?.room) return
+      this.removeRoom(data.room)
+      event.waitUntil(this.clientList.then(async clientList => {
+        // the window with exactly this room, else any DCN window (it navigates on the 'click' message), else a new window
+        const client = clientList.find(client => this.isSameRoom(this.roomOf(client), data.room)) || clientList[0]
+        if (client && typeof client.focus === 'function') {
+          // focus can be refused (no user activation); the window still navigates on the message
+          client.focus().catch(error => console.warn(error))
+          client.postMessage(JSON.stringify({key: 'click', message: 'Push notification clicked!', ...data}))
         } else {
-          const keepAlivePromise = localforage.getItem('keepAlive')
-          this.eventWaitUntil(event, keepAlivePromise)
-          clients.openWindow(location.origin && event.notification.data.hostAndPort && event.notification.data.room
-            ? `${location.origin}/?page=/chat&websocket-url=${event.notification.data.hostAndPort}?keep-alive=${await keepAlivePromise || 86400000}&room=${event.notification.data.room}`
+          const keepAlive = await localforage.getItem('keepAlive') || 86400000
+          return clients.openWindow(location.origin && data.hostAndPort
+            ? `${location.origin}/?page=/chat&websocket-url=${encodeURIComponent(`${data.hostAndPort}?keep-alive=${keepAlive}`)}&room=${encodeURIComponent(data.room)}`
             : location.origin
           )
         }
@@ -43,6 +50,9 @@ const NotificationServiceWorker = (ChosenExtend = class {}) => class Notificatio
         this.cancelNotification(event)
         return (data = null)
       }
+      // the client tells which room it (un)subscribed at which server, so the worker can renew them (pushsubscriptionchange, server restart)
+      if (data.key === 'subscription' && data.url && data.room) return event.waitUntil(this.updateSubscriptions(data))
+      if (data.key === 'resubscribe') return event.waitUntil(self.registration.pushManager.getSubscription().then(subscription => this.resubscribeAll(subscription)))
       if (data.room) {
         if (data.key === 'requestClearNotifications') {
           this.removeRoom(data.room)
@@ -50,8 +60,8 @@ const NotificationServiceWorker = (ChosenExtend = class {}) => class Notificatio
         }
         if (data.key === 'requestPostMessageAllNotifications') {
           return this.clientList.then(clientList => {
-            let client
-            if ((client = clientList.find(client => client.url.includes(`room=${data.room}`)))) this.postMessageAllNotifications(client, 'requestPostMessageAllNotifications')
+            const client = clientList.find(client => this.isSameRoom(this.roomOf(client), data.room))
+            if (client) this.postMessageAllNotifications(client, 'requestPostMessageAllNotifications')
           })
         }
       }
@@ -78,51 +88,96 @@ const NotificationServiceWorker = (ChosenExtend = class {}) => class Notificatio
   }
 
   addPushEventListener () {
-    self.addEventListener('push', async event => {
-      /*
-      // IPHONE TEST (done, did not improve)
-      event.waitUntil(self.registration.showNotification('io damn iphone', {
-        body: 'this is a test',
-      }))
-      // IPHONE TEST END
-      */
-      const clientListPromise = this.clientList
-      this.eventWaitUntil(event, clientListPromise)
-      const clientVisibilityPromise = clientListPromise.then(clientList => {
-        let client
-        if ((client = clientList.find(client => client.url.includes(`room=${data.room}`)))) {
-          return client.visibilityState
-        } else {
-          return 'hidden'
-        }
-      })
-      this.eventWaitUntil(event, clientVisibilityPromise)
+    // synchronous listener: event.waitUntil must get the whole handling before the listener returns, else
+    // the notification comes after the push event ended (Chrome drops it, Safari counts a silent push)
+    self.addEventListener('push', event => {
       let data = null
       try {
-        data = event.data.json() || null
-      } catch (e) {
-        this.cancelNotification(event, undefined, await clientVisibilityPromise === 'hidden')
-        return (data = null)
-      }
-      if (!data.room) {
-        this.cancelNotification(event, data.uid || undefined, await clientVisibilityPromise === 'hidden')
-        return (data = null)
-      }
-      const uidPromise = localforage.getItem('uid')
-      this.eventWaitUntil(event, uidPromise)
+        data = event.data?.json() || null
+      } catch (error) {}
+      // Declarative Web Push shape (servers utils.js pushPayload); older servers send the notification data itself
+      if (data?.web_push === 8030) data = data.notification?.data || null
+      event.waitUntil(this.handlePush(data, !!event.notification))
+    })
+  }
 
-      if (await clientVisibilityPromise !== 'hidden') {
-        this.cancelNotification(event)
-      } else if(!data.sendNotifications) {
-        this.cancelNotification(event, data.uid, true)
-      } else if ((await uidPromise || []).includes(data.uid)) {
-        this.cancelNotification(event, data.uid, true)
-      } else {
-        this.eventWaitUntil(event, this.showNotification(data, event, true))
-      }
+  /**
+   * every push must end in a notification: Safari revokes the subscription after a few pushes without one
+   *
+   * @param {any} data
+   * @param {boolean} [isDeclarative=false] Safari 18.4+ shows the declarative notification when the worker shows none
+   * @return {Promise<void>}
+   */
+  async handlePush (data, isDeclarative = false) {
+    const [clientList, uids] = await Promise.all([this.clientList, localforage.getItem('uid')])
+    if (!data?.room || !data.sendNotifications || (uids || []).includes(data.uid)) return this.showSilent(data?.room || 'fallback')
+    const roomIsVisible = clientList.some(client => client.visibilityState === 'visible' && this.isSameRoom(this.roomOf(client), data.room))
+    if (roomIsVisible) {
+      // the user reads the room already: Chrome/Firefox get a silent, closed notification; Safari (iOS) must keep one, so it stays, without sound
+      return this.isSafari || isDeclarative
+        ? this.showNotification(data, undefined, true, { silent: true, store: false })
+        : this.showSilent(data.room)
+    }
+    return this.showNotification(data, undefined, true)
+  }
+
+  /**
+   * @param {string} tag
+   * @return {Promise<void>}
+   */
+  async showSilent (tag) {
+    await self.registration.showNotification('Update available', { body: 'Open DCN to see what changed.', tag: `silent|${tag}`, silent: true })
+    // Safari needs a visible notification, the others accept a closed one
+    if (!this.isSafari) (await self.registration.getNotifications({ tag: `silent|${tag}` })).forEach(notification => notification.close())
+  }
+
+  addPushsubscriptionchangeEventListener () {
+    // the push service renewed or dropped the subscription: subscribe again and move every room at every server to the new one
+    self.addEventListener('pushsubscriptionchange', event => {
+      event.waitUntil((async () => {
+        const applicationServerKey = event.oldSubscription?.options?.applicationServerKey || await localforage.getItem('applicationServerKey')
+        const subscription = event.newSubscription || await self.registration.pushManager.getSubscription() || (applicationServerKey ? await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }) : null)
+        return this.resubscribeAll(subscription, event.oldSubscription)
+      })())
     })
   }
 
+  /**
+   * remember which room is subscribed at which server, see Notifications.js setNotification
+   *
+   * @param {{route: 'subscribe'|'unsubscribe', url: string, room: string, uid?: string, applicationServerKey?: string}} data
+   * @return {Promise<void>}
+   */
+  updateSubscriptions (data) {
+    return (this.storeQueue = this.storeQueue.then(async () => {
+      if (data.applicationServerKey) await localforage.setItem('applicationServerKey', data.applicationServerKey)
+      const entries = (await localforage.getItem('subscriptions') || []).filter(entry => entry.url !== data.url || entry.room !== data.room)
+      if (data.route === 'subscribe') entries.push({ url: data.url, room: data.room, uid: data.uid })
+      await localforage.setItem('subscriptions', entries)
+    }).catch(error => console.warn(error)))
+  }
+
+  /**
+   * post the current push subscription to every remembered server and room (servers keep subscriptions only in memory)
+   *
+   * @param {PushSubscription|null} subscription
+   * @param {PushSubscription|null} [oldSubscription=null]
+   * @return {Promise<any>}
+   */
+  async resubscribeAll (subscription, oldSubscription = null) {
+    const entries = await localforage.getItem('subscriptions')
+    if (!subscription || !Array.isArray(entries)) return
+    const post = (entry, route, subscription) => fetch(`${entry.url}/${route}`, {
+      method: 'POST',
+      body: JSON.stringify({ ...subscription.toJSON(), room: entry.room, uid: entry.uid }),
+      headers: { 'Content-Type': 'application/json' }
+    })
+    return Promise.allSettled(entries.flatMap(entry => oldSubscription && oldSubscription.endpoint !== subscription.endpoint
+      ? [post(entry, 'unsubscribe', oldSubscription), post(entry, 'subscribe', subscription)]
+      : [post(entry, 'subscribe', subscription)]
+    ))
+  }
+
   // NOTE: self.removeEventListener('push'... does not work resp. adding after the initial face is not allowed
 
   /**
@@ -133,10 +188,11 @@ const NotificationServiceWorker = (ChosenExtend = class {}) => class Notificatio
    * @param {Event} event
    * @return {void}
    */
-  async showNotification (data, event, isPushEvent = false) {
+  async showNotification (data, event, isPushEvent = false, { silent = false, store = true } = {}) {
     if (!data) return this.cancelNotification(event, undefined, isPushEvent)
     try {
-      this.eventWaitUntil(event, self.registration.showNotification(
+      // one notification per message: the same message from several servers replaces itself without alert, a new message alerts
+      await self.registration.showNotification(
         data.room
           ? `Update @${data.room}${data.nickname ? ` by ${data.nickname}` : ''}!`
           : `Update${data.nickname ? ` by ${data.nickname}` : ''}`,
@@ -145,23 +201,31 @@ const NotificationServiceWorker = (ChosenExtend = class {}) => class Notificatio
             ? data.body || data.text
             : `There has been an update in the room: ${data.room}`,
           data,
-          tag: data.uid,
+          tag: [data.room, data.uid, data.timestamp].join('|'),
           renotify: false,
+          silent,
           lang: navigator.language,
-          requireInteraction: true,
-          vibrate: [300, 100, 400]
+          requireInteraction: !silent,
+          vibrate: silent ? undefined : [300, 100, 400]
         }
-      ))
-      let notifications = await localforage.getItem(data.room)
-      if (Array.isArray(notifications)) {
-        notifications.unshift(data)
-        if (notifications.length > this.notificationsMax) notifications.length = this.notificationsMax // don't store more than this.notificationsMax notifications
-      } else {
-        notifications = [data]
-      }
-      localforage.setItem(data.room, notifications).then(() => this.postMessageAllNotifications(undefined, 'showNotification'))
+      )
+      if (!store) return
+      const isNew = await (this.storeQueue = this.storeQueue.then(async () => {
+        let notifications = await localforage.getItem(data.room)
+        if (Array.isArray(notifications)) {
+          if (notifications.some(notification => notification.timestamp === data.timestamp && notification.uid === data.uid)) return false
+          notifications.unshift(data)
+          if (notifications.length > this.notificationsMax) notifications.length = this.notificationsMax // don't store more than this.notificationsMax notifications
+        } else {
+          notifications = [data]
+        }
+        await localforage.setItem(data.room, notifications)
+        return true
+      }).catch(error => console.warn(error)))
+      if (isNew) this.postMessageAllNotifications(undefined, 'showNotification')
     } catch (error) {
-      this.cancelNotification(event, data.uid || undefined, isPushEvent)
+      if (isPushEvent) return this.showSilent(data.room || 'fallback')
+      this.cancelNotification(event)
     }
   }
 
@@ -191,7 +255,7 @@ const NotificationServiceWorker = (ChosenExtend = class {}) => class Notificatio
   postMessageAllNotifications (client = null, message = undefined) {
     const notifications = {}
     localforage.iterate((value, key) => {
-      if (key !== 'uid' && key !== 'keepAlive') notifications[key] = value
+      if (!this.reservedKeys.includes(key)) notifications[key] = value
     }).then(async () => {
       const clients = client
         ? [client]
@@ -219,6 +283,44 @@ const NotificationServiceWorker = (ChosenExtend = class {}) => class Notificatio
     if (event && promise && typeof event.waitUntil === 'function' && event.eventPhase !== 0) event.waitUntil(promise)
   }
 
+  /**
+   * the room of a DCN window: the exact ?room= value (includes('room=chat-a') also matched chat-ab)
+   *
+   * @param {Client} client
+   * @return {string|null}
+   */
+  roomOf (client) {
+    try {
+      return new URL(client.url).searchParams.get('room')
+    } catch (error) {
+      return null
+    }
+  }
+
+  /**
+   * server room names come from the websocket path and can still be percent-encoded
+   *
+   * @param {string|null} a
+   * @param {string|null} b
+   * @return {boolean}
+   */
+  isSameRoom (a, b) {
+    if (!a || !b) return false
+    const decode = room => {
+      try {
+        return decodeURIComponent(room)
+      } catch (error) {
+        return room
+      }
+    }
+    return a === b || decode(a) === decode(b)
+  }
+
+  // all browsers on iOS are WebKit and follow Safari's push rules
+  get isSafari () {
+    return /Safari\//.test(navigator.userAgent) && !/Chrome\/|Chromium\/|Edg\/|Android/.test(navigator.userAgent)
+  }
+
   get clientList () {
     return clients.matchAll({
       type: 'window',
```
