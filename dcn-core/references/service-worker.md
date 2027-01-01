# Service worker

`ServiceWorker.js` (repo root) is `class ServiceWorker extends IpfsServiceWorker(NotificationServiceWorker())` and also loads the WebTorrent `worker-server.js`. It is registered by `c-webtorrent` (`sw-url`) and `c-notifications` (`sw-url`). It:

- serves WebTorrent file streams and IPFS web seeds (`c-webtorrent`, `c-ipfs`),
- shows push notifications and posts `notifications` / `click` messages to `c-notifications`,
- precaches the app files (`this.precache`, cache name = version; the list is updated by hand on version upgrades),
- claims pages on `activate` and on the message `'claim'` (`ServiceWorker.js:260`–`:265`): a hard reload (Shift+F5) bypasses the worker and no `activate` follows, so `c-webtorrent` asks. The string also reaches `NotificationServiceWorker`'s listener: `JSON.parse` fails → `cancelNotification` → only `event.preventDefault()`, a no-op for messages.
