# Service worker

`ServiceWorker.js` (repo root) is `class ServiceWorker extends IpfsServiceWorker(NotificationServiceWorker())` and also loads the WebTorrent `worker-server.js`. It is registered by `c-webtorrent` (`sw-url`) and `c-notifications` (`sw-url`). It:

- serves WebTorrent file streams and IPFS web seeds (`c-webtorrent`, `c-ipfs`),
- shows push notifications and posts `notifications` / `click` messages to `c-notifications`,
- precaches the app files (`this.precache`, cache name = version; the list is updated by hand on version upgrades).
