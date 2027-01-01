# Probe techniques

Learned while probing security and robustness bugs (2026-12, `probes/`). A probe proves a suspected bug on the current code, then the same probe proves the fix. Every probe runs offline: own y-websocket (`startYWebsocket(DCN_REPO, await freePort())` from `scripts/dcn.mjs`), dead proxy, never public providers.

## Isolation

- **Dead proxy**: `launch({ proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' } })`. Every request to a public host fails, localhost still works. Works in Chromium, Firefox and WebKit (unlike `--host-resolver-rules`, Chromium only).
- **`serviceWorkers: 'block'`** on the context, when a probe serves patched files: DCN's service worker would otherwise answer from its cache and the patch never loads.

## Serve a fix without touching the checkout

- `context.route(<regex for the file>, route => route.fulfill({ path: process.env.X_FIX, contentType: 'text/javascript; charset=utf-8' }))`, one `*_FIX` env per file (`CHAT_FIX`, `IPFS_FIX`, `NOTIF_FIX`, …). Same probe, two runs: without env = current code (must fail), with env = fix (must pass).
- To check what was really pushed: export the file from the remote (`git show origin/<branch>:<path> > /tmp/...`) and serve it the same way. A local submodule checkout often lags behind the remote.
- For many files at once use `DCN_OVERRIDES` (SKILL.md, Tests).
- **Old-code runs:** to compare with an older commit, check it out (`git stash` / a worktree) instead of swapping many files via `DCN_OVERRIDES`; a big override set hung the probe twice (2026-12-30, cause not found).

## Reach the controllers

- **Dispatch on `self.Environment.activeRoute`** (or from a view below it), never on `document.body`. The controllers listen on their `globalEventTarget` = `activeRoute`, a child of `body`: an event dispatched on `body` never reaches them, and the probe silently tests nothing. Always include a control case that must react (e.g. "subscribe on load happened"), so a dead dispatch shows as a failed control.

- **Keys arriving late:** a probe of a view that depends on a key (key status, decrypt, file key) also covers a key that arrives after the render (`yjs-new-key`, `yjs-received-key`, a key answer), not only keys present at load. Those paths set state differently (2026-12-30: `Message.js` stored a plain key container there instead of a Promise, so `KeyStatus.js` threw `.then is not a function`; found by `agent-room.test.mjs`, missed by the load-only probe).

## Find promises that never settle

DCN asks by event: `new Promise(resolve => el.dispatchEvent(new CustomEvent(name, { detail: { resolve, … } })))`. A listener that throws, returns early or is missing leaves the caller waiting forever, and a queue that waits on it blocks every later call.

- **Wrap every resolve**: an init script replaces `EventTarget.prototype.dispatchEvent`; when `event.detail.resolve` is a function, swap in a wrapper that records `{ name: event.type, from: this.tagName, state, ref: new WeakRef(this) }` in a Map and removes it once called. Called with a promise: mark it and remove it only when that promise settles. Walk the flows, wait a few seconds, list what is left.
- **Live or orphan**: report `ref.deref()?.isConnected`. A leftover from a component that a room switch already removed is garbage, not a hang; only connected senders count.
- **Queues**: for a queue released at the end of a listener, make the guarded call throw once (replace the method in the page) and check that the next call still runs and the queue is empty. Released only on success = every later call blocked; the fix is `try … finally`.
- Known noise: `yjs-request-room` from `c-event-driven-yjs` (`EventDrivenYjs.js` checks `this.room.done`, which a Promise never has, so it fires even when the room is known; nobody answers it).

## Network situations

- **Force a resync**: `context.routeWebSocket(/^ws:\/\/(localhost|127\.0\.0\.1):\d+/, ws => { const server = ws.connectToServer(); ws.onMessage(m => server.send(m)); server.onMessage(m => { if (!hold) ws.send(m) }) })`. Set `hold = true` during the remote change, then `hold = false` and `ws.close()`: y-websocket reconnects and gets every missed change in ONE sync update. `context.setOffline(true)` does not cut an open WebSocket.
- **Catch server endpoints**: `context.route(new RegExp('^' + origin + '/(un)?subscribe$'), route => { record(route.request().postData()); route.fulfill({ status: 200, body: 'ok' }) })` records what the page sends without a real server behind it.
- **IPFS gateways without a public host**: `context.route(url => url.hostname !== 'localhost' && /^\/(ipfs|api\/v0)\//.test(url.pathname), …)` per user context. Modes: `route.abort('connectionrefused')` (refuse fast), 404 (fast, no content), keep the route unanswered (hangs like an uncached lookup), or serve: answer `/api/v0/add` with the real cid (multipart body, cid computed in the page) and serve `cat` / ranges from a Map. Answer `OPTIONS` with CORS 204 first.
- **Hard reload (Shift+F5)**: `cdp.send('Page.reload', { ignoreCache: true })` on a CDP session, with `page.waitForEvent('load')` set up before the call (else the next `evaluate` hits the navigation). The page comes up not controlled by the service worker (`navigator.serviceWorker.controller === null`); DCN's `c-webtorrent` then asks the worker to claim it. Check right after `load` to see the bypass, later to see the claim. The registered worker is the root `ServiceWorker.js` (`sw-url`), not the webtorrent one: overrides for the worker go there (with `DCN_OVERRIDES_SW=1`).
- **Who emits an event**: hook the event in the page and keep `new Error().stack` of the first late one (time filter, once). A library's minified stack still names the path (e.g. webtorrent's wire `_transform` = protocol bytes, not payload). Cap logs by time window, not by count: a start burst fills a count cap and hides the late events.
- **Evil peers / gateways**: a local HTTP server that answers like the attacker would (wrong file for a cid, a file list pointing at another torrent). Compute real content ids in the page (the bundled unixfs importer, `cidVersion: 0, rawLeaves: false`), so a fix that verifies content gets a fair test, not one that rejects everything.

## Fake browser features headless lacks

- **Push**: headless Chromium has no push service. `addInitScript` replaces `navigator.serviceWorker` with `{ register: async () => registration, ready: Promise.resolve(registration), addEventListener () {}, … }`, where `registration.pushManager.getSubscription/subscribe` return a fake subscription (`endpoint`, `toJSON()`) and `registration.active.postMessage` records the messages to the worker. Override `Notification.permission` with a getter for a "permission granted earlier" user.
- **No service worker support**: `addInitScript(() => Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => undefined, configurable: true }))`. Unlike `serviceWorkers: 'block'` (registration fails, `navigator.serviceWorker` still exists), the code takes its "no service worker" branch.
- **Broken IntersectionObserver**: `addInitScript` replaces `IntersectionObserver` with one that never calls back (silent) or throws in the constructor (throw), to test lazy loading fallbacks. To break only one element, gate `observe()` on a flag set right before the action (`dcn-chat/tests/own-send-unpacks.test.mjs`: history renders normally, only the new message's tag is never observed; once for an own send, once for another user's message on the receiver's page).
- **Old Safari (< 26, no `FileSystemFileHandle.createWritable`)**: `addInitScript` hides both `FileSystemFileHandle.prototype.createWritable` and `self.FileSystemWritableFileStream`. Hiding only `createWritable` is not enough: the polyfill in `webtorrent.min.js` brings it back, and the probe tests the polyfill instead.
- **WebKit = Private Browsing for OPFS**: Playwright's WebKit contexts are ephemeral, OPFS calls fail with `UnknownError`. A WebKit run covers Safari's Private Browsing path, not a normal Safari tab.

## Count what the code does

- **Count calls**: wrap the method on the live element (`const reset = controller.reset.bind(controller); controller.reset = (...args) => { calls++; return reset(...args) }`), and count events with capture listeners on `window`. Together they show both "asked for" and "really ran" (e.g. `reset` called, `webtorrent-did-reset` not fired because `checkIfStalled` skipped it).
- **Listener leaks**: `emitter.listenerCount(name)` on a WebTorrent torrent before and after N re-renders. Compare with the start value, not with 1: the library and other components add their own listeners.
- **Cause errors the real way**: an `error` event on the rendered element (`img.dispatchEvent(new Event('error'))`, what the browser fires), `torrent._destroy(new Error(…))` (webtorrent's own error path: peers removed, then `error`, then `close`). `torrent.emit('error')` skips the destroy and gives other values (e.g. `numPeers`).
- **Measure before you fix**: run the same test on the checkout and with the fix (`DCN_OVERRIDES`), log one JSON line per test with the counts. A suspicion the baseline numbers don't show (e.g. a reset cascade) is dropped, not fixed.

## Test the service worker itself

Run the real worker file in a Node `vm` context: stub `self` (= the context), `addEventListener` (keep the listeners), `registration` (`pushManager`, `showNotification`, `getNotifications`), `clients.matchAll`, `fetch` (record), and replace `localforage` after the file ran with an in-memory Map. Append `;globalThis.__X = <class factory>` to the source to reach the class, instantiate it, then drive it through its `message` / `push` listeners with fake events (`waitUntil` collects the promises). Tests the public interface, so the same test runs on the old and the new worker.

## Measure cost

- **Main-thread cost**: `new PerformanceObserver(list => …).observe({ type: 'longtask', buffered: true })` in an init script; report the longest task during first render. Compare old vs fix with the same history size (e.g. `HISTORY=800` messages). Chromium only.
- **Close the boot nickname modal first**: a fresh profile opens the nickname dialog as a modal at boot (`Users.js:352` renders it `open`, `Dialog.js:116` → `show-modal`). While it is open the whole document is inert, so every other modal and restyle measures as cheap. Close it before any style or dialog measurement, or the numbers are fake.

## Reading results

- Print one `ok` / `FAIL` line per check and a final `RESULT:` line; a probe exits normally either way (it documents, CI decides).
- A `node:test` file with several slow cases: `const only = key => ({ skip: !!process.env.DCN_ONLY && process.env.DCN_ONLY !== key })` on each test, so `DCN_ONLY=<key>` runs one. List the keys in the header.
- When a probe becomes a test: drop the baseline / fix switch (`DCN_OVERRIDES` branches), make every check unconditional, and keep the JSON log line.
- Note which engine ran. Run Chromium and Firefox for anything in the page; the Node vm part is engine free.
- Say what a probe does not cover (e.g. "worker checked in a vm, never against a real push service").
