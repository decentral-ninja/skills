# Maintenance: recurring checks

Checks to repeat on a schedule, not one-off tasks.

Why repeat them:
- New code lands in the website and in the submodules.
- Performance drifts with new code and bigger rooms (M12): check it with security, regularly.
- New XSS and robustness attack surfaces show up, and AI models keep getting better at finding them, for attackers and for us. Every run should use the newest techniques we know of. Before a run, look for new browser and sanitizer bypasses (Trusted Types, `Sanitizer` / `Document.parseHTML`, mXSS, DOM clobbering, CSS injection) and add probe cases for them.

When: after a bigger merge or a submodule bump, after a new browser release that changes the Sanitizer or Trusted Types, and at least once a quarter. Log every run in `worklog.md` (date, commits checked, results) and set **Last run** below.

## Pick up (next session)

> Agent, pick up:
> 1. Pull the website and the submodules (see `todo.md` Setup), and note the commits.
> 2. Find the code that changed since the last run: `git log --since=<last run>` per repo. Check the new code first, then run the full lists below.
> 3. Run each task. Prove every suspect with a Playwright probe in Chromium **and** Firefox, and in native **and** regex policy mode where it matters. Probes use `chromium.launch({ channel: 'chromium' })`, because the headless shell crashes the tab on `chat-add`.
> 4. Report findings to the maintainer with `file:line` and a minimal `-` / `+` diff, add them to `mismatch-diffs.md`, and update the affected docs (Escaping, Render guards, Mismatches).

Last run: 2026-12-17 (3d, chat `bf9cb3a`, yjs `64a4c1f`). Nothing open from that run.

## Tasks

| # | Task | Tool / probe | Reference |
|---|---|---|---|
| M1 | HTML sink sweep (XSS): every `${…}` in markup, `innerHTML`, `insertAdjacentHTML`, `outerHTML`, `this.html` | `probes/html-sink-scan.mjs [--unescaped] [--out=file] <dirs>` | `todo.md` 3d tables, `xss-todo.md` |
| M2 | `<template>` transport: every interpolation escaped in full | `grep -rnE "<template[^>]*>.\{" src/es --include=*.js`, plus multi-line templates; `probes/xss-roundtrip.mjs` | `xss-todo.md`, `dcn-core` Templates and escaping |
| M3 | URL sinks: `href`, `src`, iframe, `setAttribute` with peer URLs, and scheme checks | M1 output + grep `href=\|src=` | `JitsiDialog` `isAllowedSrc` |
| M4 | Selectors from runtime values (`querySelector`, `matches`, `closest`) | `probes/css-escape-scan.mjs <dir>` | `todo.md` 3d0 |
| M5 | Render-breaking guards: peer data that can make a render throw | grep `JSON.parse`, `new URL`, `.split(`, `.reduce(`, `.forEach(`, `classList.add` | `todo.md` 3d render table |
| M6 | Trusted Types policy: all copies the same, new bypasses tested | `xss-test.mjs native` / `regex`, `message-attr-check.mjs`, `entity-check.mjs` (HTML entities in message text: the light escape keeps `&`) | `src/es/Environment.js:114`, `xss-todo.md` Fix 2 |
| M7 | `escapeHTML` copies have not drifted (prototypes, toolbox, webtorrent's prototypes) | diff the three files | `todo.md` 3d Known |
| M8 | Re-run the existing probes against the current code. Security regressions first (each fixed 2026-12-28, each must keep passing): `torrent-swap-check.mjs` (peer can't swap a torrent: infoHash pin), `ipfs-gateway-check.mjs` (no LAN / loopback peer gateways, CID check), `ghost-delete-check.mjs RESYNC=1` (batch delete after resync leaves nothing), `intersection-break-check.mjs` (lazy list unpacks with a broken observer), `unsubscribe-push-check.mjs` (mute stops push). Run in Chromium and Firefox | `probes/*-check.mjs`, `probes/README.md` | each doc's probe line, `dcn-playwright` references/probe-techniques.md |
| M9 | y-websocket servers (Heroku `the-decentral-web` and the other default providers): all on the newest y-websocket commit, Node pin still supported, redeploy for Node security patches, the dependency chain still loads on the next Node | `/get-info` `version` per provider (once added, see Future updates), Heroku build log (`Resolving node version`), Dashboard → View logs after a restart | Future updates below |
| M10 | Bundled libraries: known CVEs, outdated versions, still in use | compare with the upstream releases / GitHub advisories | Bundled libraries below |
| M11 | `unload` / `beforeunload` listeners: they often don't fire on mobile (page frozen or discarded), and Chromium is phasing out `unload`. Cleanup on leave is best effort; `visibilitychange` (also listened to) is the reliable signal. Check for new ones, and whether a listener can move to `visibilitychange` / `pagehide` | `grep -rnE "addEventListener\('(before)?unload'" src/es --include=*.js`; today: `EventDrivenYjs.js:1012` (`beforeunload`), bundled `y-indexeddb.js:86` (`unload`), `y-webrtc.js:2831`, `y-webrtc-trystero.js:3376`, `:4627` (`beforeunload`) | `dcn-core` → Browser target |
| M12 | Performance under load (DCN gets slower under heavy load; not severe): a big room (thousands of messages: reading one from a fresh Playwright client needed `--max-old-space-size=4096`, the default headless page crashed), message bursts (~60 messages in a few minutes, in a fresh room), batch deletes (40 / 59 `chat-delete`s in a row). Measure, don't guess: time to render, `yjs-chat-update` handling, memory per tab; compare with the last run. Baseline 2026-12-28 (toolbox `d8ae9e56`: Intersection.js fix, LoadTemplateTag check dropped; Chromium, local): `probes/intersection-break-check.mjs normal HISTORY=800`, longest first-render task ~200 ms (300 messages ~75–80 ms); a change that triples it (seen: a sync `getBoundingClientRect` per tag, 661 ms) is a regression. Load probe 2026-12-28 `probes/m12-load-check.mjs` (big room, burst, batch delete; `PROFILE=1|a` CPU profile with callers, `CHAT_FIX=` serves a patched chat `molecules/Chat.js`): 3000 messages, viewer B open longest task 955 ms, burst 60 ~210 ms per update; sender A 50 deletes 720 s (~14 s each). Cause: chat `molecules/Chat.js:69` one `ul.querySelector` per message on every `yjs-chat-update` (N², worse on the sender: own messages unpacked, the query walks all descendants). Fix (Set of `timestamp|uid` from `ul.children`, 3 lines) handed over in DCN: at 1500, A 10 deletes 1799 → 452 ms, the querySelector cost gone. Same pattern, small N: `Users.js:497`, `KeysDialog.js:460`, `Providers.js:694`, `Provider.js:845`. Probe caveat: Playwright's locator per send (`_cached` / `query`) walks the whole DOM, so A's write time is mostly probe cost. Two more handed over (same file): `previousTop` from `event.detail.entry.boundingClientRect.top` instead of a forced `getBoundingClientRect` (`:194`, `:199`), and a debounced scroll-to-last timer (`:115`: one `scrollElIntoView` chain per burst, not one per own message). All 3 at 1500: A write 207 → 38 s, DOM 159k → 24k nodes (the parallel smooth-scroll chains unpacked old messages), 10 deletes 1799 → 143 ms; newest message still unpacked and in view on A (probe `aNewest`). querySelector in general (scan 2026-12-29): single queries and cached getters are cheap; the cost came from per-item queries inside render loops (fixed) and a DOM bloated by parallel scroll chains. Replacing the remaining single attribute queries in `ulGetScrollElFunc` / `ulGetMessageFunc` / `resizeCallback` by a JS walk over `ul.children` measured slower on the fixed 24k-node DOM (9 → 30 ms, 11-16 → 53 ms): reverted, keep native queries there. Viewer B at the bottom did not follow a fast burst from others (`probes/follow-check.mjs`: runs of 1 / 5 follow, 20 ends ~1300 px behind): the scroll event of `resizeCallback`'s own stick (`:293`) is handled in the next frame before the ResizeObserver, after more messages landed, so `scrollEventListener` (`:239`) sets `isNearBottom` false; fix handed over (remember `stuckScrollTop`, keep sticking while `scrollTop` is unchanged), probe: follows 20, stops after a user scroll up. Decrypt baseline 2026-12-30 (Chromium, local, `~/tools/tmp/perf-decrypt/`): one new encrypted message, unpack → `[decrypted]` 4–17 ms, render 3–10 ms, 1 `yjs-decrypt`, no growth at 0 / 100 / 300 messages (`probe-new-message.mjs`) nor after 12 room switches (`probe-room-switch.mjs`, worker posts flat 12–13 per message). Keychain is the hog (`probe-keychain.mjs <extraKeys> <burst> [overrideDir]`, burst 20, ms after the last send until all decrypted): 1 key (23 KB `chat-keys`) ~300, 51 keys (1.2 MB) ~750, 201 keys (4.6 MB) ~2860. Cause: yjs `Keys.js:749` `#setKeyProperty` rewrites all of `chat-keys` (parse ×2, deepMerge worker, structuredClone + stringify + setItem) before each `crypto-decrypt`, only to log `private.decrypted`. Fix handed over (log once per minute per epoch + uid + room, `#decryptLogged` Map): 201 keys 2860 → 730 ms. Same-origin tabs share `localStorage`: each open DCN tab repeats that rewrite per message. At a real keychain (Weedshaker 2026-12-30: `chat-keys` 199500 chars ≈ 9 keys) the rewrite alone is noise (burst 20: ~240 vs ~300 ms with fix); with 4 extra bob tabs on the room (`probe-keychain.mjs 8 20 "" 4`): without fix 407–718 ms, with fix 307–455 ms (3–4 runs each, noisy; one fix run timed out once, not reproduced in 3 reruns). So his ~2 s is not the keychain alone: tabs + browsers + real CPU / providers; next: a DevTools Performance trace from his machine. Same pattern elsewhere (`probe-storage.mjs <burst> [overrideDir] [extraTabs]`: wraps getItem / setItem + dispatchEvent with stacks; burst 20, one instrumented tab): per received message `chat-keys` parsed 5× (`yjs-get-key` from `KeyStatus.js:92` + `Message.js:838`, `#setKeyProperty`, undo copy `Storage.js:59`) + rewritten 1×; `chat-rooms` 2 merges (`Providers.js:174` merge-unique-active-room on every users / awareness event, `Rooms.js:294` saveRoom on every `yjs-chat-update`), each parse + undo-copy parse + rewrite. Amplifier: `Chat.js:89-90` bumps the awareness epoch on every new last message, also others' (no `isSelf`), so every tab's bump reaches every other tab: 4 extra tabs → `Providers.js:174` merges in one tab 21 → 56 per 20 messages (≈ N² across tabs). Same shape on send: `Keys.js:709` (`private.encrypted`). Fix set 2026-12-30 handed over (Keys.js decrypt log throttle, Providers.js:173 skip unchanged merge, Users.js:194 getData caches the promise, Storage.js:59 no extra clone), burst 20 one tab: `chat-keys` 100 reads / 20 writes → 60 / 0, `chat-rooms` 105 / 42 → 84 / 32, worker posts per message 12 → 10 (`probe-room-switch.mjs` logs posts per worker function), ms after last send 1 / 60 / 201 small keys 273 / 313 / 480 → 274 / 239 / 282. Data-loss check `probe-storage-integrity.mjs [overrideDir]` (burst + mid-burst rename + generate key): 9/9 with and without. Watch: `Users.js` getData race (result cached after the await) multiplied worker runs ×7 once decrypt got faster; timing changes can wake such latent races. Field report 2026-12-30 (Weedshaker, real main room ~464 msgs, many rooms via router): during ~1 h of driver progress churn (post + delete every 1-5 s) his tab froze, a progress message stayed "Decrypting...", it recovered by itself and DCN ran at normal speed again without a restart (temporary backlog, no permanent state); local repro `probe-progress-churn.mjs` clean. Re-check after the fix set lands. Open: B threw 3 pageerrors with message `undefined` (a non-Error throw / rejection) once on current code | Playwright Performance trace / CDP `Performance.getMetrics`, `performance.measureUserAgentSpecificMemory()` where available, on a local DCN with an own provider (no load on public providers) | `dcn-chat` m-chat.md (lazy list) |
| M14 | XSS hardening (regular, like the DOMPurify / OWASP advice to update the sanitizer often): the layers behind escaping stay intact and current. (1) Live CSP unchanged: `index.html:5` = `script-src 'self' 'unsafe-eval' blob:;object-src blob:;base-uri 'none'` + Trusted Types, no `'unsafe-inline'` / hash / host added, `index.html` holds no inline script (`curl -s https://decentral.ninja/index.html`, grep `Content-Security-Policy`, `<script`); (2) the probes still pass: message markup renders as text, handlers blocked by the CSP, uploads only sandboxed; (3) sanitizer layer current: policy / `htmlPurify` copies the same (M6, M7), new bypasses tried; if a library sanitizer comes in (DOMPurify, option E), check its release and tarball sha on every run and bump it. A bypass of one layer is a hardening item, not a severe finding, unless a probe proves the reach (see Learnings → Rating XSS) | `~/tools/tmp/xss-fix/probe-message-text.mjs`, `smoke-d2.mjs`, `probe-iframe-csp.mjs`, `~/tools/tmp/shadow-review/probe-purify-diff.mjs` (to move into `probes/`) | `dcn-core` → Core rule, Templates and escaping |
| M13 | Skills stay readable for weak models: every card passes the lint, cards and the fast path stay small. Compare the token counts with the last run; a card that grows past 40 lines means the skill is too big (split it) | `node scripts/skills-lint.mjs --all`, `node scripts/token-count.mjs` | `AGENTS.md` section 4b → Card first, `GLOSSARY.md` → Plain words |

## Bundled libraries

Vendored files, no npm at runtime (M10). Paths from `src/es/`.

| Library | File | Version | Used by |
|---|---|---|---|
| Yjs | `event-driven-web-components-yjs/src/es/dependencies/yjs.js` | 13.6 (source `src/yjs/package.json` 13.6.1) | `c-event-driven-yjs` |
| y-indexeddb | `…-yjs/src/es/dependencies/y-indexeddb.js` | – | `c-event-driven-yjs` (`indexeddb`) |
| FingerprintJS | `…-yjs/src/es/dependencies/fp.min.js` | 4.0.1 | **Not in use**, off since yjs `57f86dc` (2026-12-25): the calls are commented out (`EventDrivenYjs.js:831`, `Users.js:123`), so the lazy getter (`EventDrivenYjs.js:1314`) never imports the file. Before, every client computed its `visitorId` on each room join and published it to all peers (awareness and own `c-users` entry). Kept for a possible return; the `uid` is the `localEpoch` (`:833-835`, fingerprints were not stable) |
| WebTorrent (fork) | `event-driven-web-components-webtorrent/src/webtorrent/dist/webtorrent.min.js` | 2.8.4 in the bundle (fork `package.json` 2.8.5) | `c-webtorrent` |
| Kubo RPC client + IPFS helpers | `…-webtorrent/src/ipfs/index.min.js`, `blockstore-core@7.0.1`, `ipfs-unixfs-importer@17.0.1` | see path | `c-ipfs` |
| wormhole-crypto | `event-driven-web-components-prototypes/src/controllers/wormhole-crypto-esm/keychain.bundle.js` | – | `c-crypto` (file streams) |
| qrcode | `web-components-toolbox/src/es/components/atoms/qrCodeSvg/qrcode.min.js` | – | `wct-qr-code-svg` (share dialog) |

## Future updates (y-websocket server)

- **Node 26 for y-websocket (required before 2028-04-30, the end of Node 24 support).**
  - **Why:** Heroku's default became Node 26, and the server crashed on start (H10, 2026-12-17). Node 26 no longer has `SlowBuffer`, and `buffer-equal-constant-time` 1.0.1 reads `SlowBuffer.prototype` when it loads. It comes in through `web-push` 3.6.5 → `jws` 4.0.0 → `jwa` 2.0.0, loaded at `bin/utils.js:28`. Fixed for now with `"engines": { "node": "24.x" }` in y-websocket `package.json`.
  - **To do:** find a `web-push` (or `jws` / `jwa`) version that no longer uses `buffer-equal-constant-time`, update `package-lock.json`, and test locally on Node 26: `node ./bin/server.js` starts, and a subscribe plus one push works. Then set `engines.node` to `26.x` and deploy.
- **Version in `/get-info`.**
  - **Why:** nobody can tell from outside which code a provider runs. Example: Chrome shows "Update available" for the user's own messages because at least one server still runs y-websocket older than `54cfcf5` (no sender uid filter, `dcn-notifications` c-notifications.md: Mismatches). Checking it today means a test write to `/subscribe`.
  - **To do:** add `version` to the `/get-info` answer (`bin/server.js`): the git commit or `package.json` version, plus `node: process.version`. On Heroku the commit is in `SOURCE_VERSION` at build time (or `HEROKU_BUILD_COMMIT` with runtime dyno metadata). Show it in `chat-m-provider` next to the load, and let M9 compare every default provider against the newest y-websocket commit. Document the field in `dcn-providers` c-providers.md (`/get-info` fields).
- **Node 24 security patches:** `24.x` resolves to the newest 24 release on every build, but a running dyno keeps its Node until the next deploy. Redeploy after Node security releases (at least once a quarter, together with this maintenance run).

Scan over: website `src/es` (components, `Environment.js`, `Helpers.js`), chat, yjs, the webtorrent views and controllers, router, prototypes, and the toolbox `wct-*` components DCN uses. Skip `node_modules`, minified files, and the `default-` demo folders.

## Learnings (from 0, 2k, 3d0, 3d)

Sources of untrusted data, most dangerous first:
1. Peer data from the CRDT or awareness: messages, user fields (`uid`, nickname, `locationOrigin`, `connectedUsers`), keys (epoch, names), provider names and URLs.
2. Answers from provider servers, such as `/get-info` fallbacks, which get persisted into the room through `merge-unique-active-room`, and fetched notifications.
3. The URL: `?room=` is raw from `EventDrivenYjs.js:293`, plus the hash `#t_…` and magnet params.
4. Local storage and the user's own input.
5. Constants.

Data written straight into the Y.Map never passes an input field or a validator, so the probes write poison entries the same way: the `yjs-doc` event with `getMap`.

Escaping rules:
- `<template>` JSON transport: escape in full (`escapeHTML(JSON.stringify(…))`) when the HTML string is written. The `</template>` breakout happens while that string is parsed, so escaping after `JSON.parse` is too late. Escape once, at the inner template. Keep the raw value wherever it's compared with `textContent`.
- Output encoding at every sink. Use the full `escapeHTML` in attributes. The light `escapeHTML(str, true)` (`<` and `>` only) is fine for element content, but not inside attribute values.
- Watch the quote type: a `'`-quoted attribute needs `'` escaped (`uid='${…}'` was a hole). Validators must exclude the quote that's used (the epoch regex `^[\w{}":,-]+$` allows `"`, so `epoch='…'` is safe and `epoch="…"` would not be).
- `getAttribute` returns the decoded value. If it goes back into an HTML string, escape it again, or make sure a validator covers it. Examples: `KeyName.js:35` is covered by the epoch regex; `UploadDialog.js:497` is URI-encoded first; `wct-input` `aria-label` only gets constants from DCN.
- Never escape a value that's set with `textContent` or `setAttribute`: the entities would show up as text (`KeyName.js:190`).
- Regexes that pull URLs out of text must stop at quotes and whitespace (`Message.js:682`, `:697`), or the match leaks into the attribute.
- Prototype slots that don't escape (`SetStringDialog` prepend / append) are the caller's job.
- `escapeHTML` isn't available inside web worker functions (`Message.processText`), so escape before passing data in.

The Trusted Types policy is only the safety net, not the protection:
- It drops `on*`, `srcdoc`, and `javascript:` / `data:` URLs, but keeps `style`, other attributes, and markup without script (fake UI, links). That still counts as a finding.
- The regex path (browsers without `Document.parseHTML`) is weaker: before Fix 2 it missed `srcdoc` inside quoted values. Always test both modes.
- Browsers without Trusted Types run no policy at all, so raw `.innerHTML` is unprotected there. Since 6.0.0 the meta CSP is the hardening below it in every browser (iOS 17 included): no inline script, no `on…=` handler, no `javascript:` URL runs.

Rating XSS (learned 2026-12-30: a regex bypass in the policy got rated severe, but `Message.js:541` light-escapes message text before any sink, since July):
- Read these Learnings and `dcn-core` → Templates and escaping first: they already say which layer protects what.
- A bypass of a backup layer (policy regex, `htmlPurify`, CSP) is a hardening item. It is severe only when a probe proves the reach: a real message / peer value in a local room, end-to-end, handler fired.
- Trace the value from its source to the sink in the code (every escape on the way) before naming the reach.

Selectors:
- Build selectors with `CSS.escape` (`[attr='${CSS.escape(v)}']`, `#${CSS.escape(id)}`).
- A peer hostname passes `new URL()` with `'`, `(`, `{`, `"` or `[::1]`, so `p_` + hostname is no valid ident.
- A selector that throws inside a `reduce` kills the whole list. A `try` that silently skips hides the problem.

Robustness and render guards:
- Never trust the shape of peer data. Use an `Array.isArray` check before `.reduce` / `.forEach` / `.find`, `?.` on optional fields, and a type check before string methods.
- Put `JSON.parse` / `new URL` in a `try` or behind a helper (`parseEpoch`, website `src/es/Helpers.js:50`).
- One throw in shared code hurts every consumer: yjs `Users.js` `getData` runs in a worker, and an uncaught throw there means it never settles, so every `yjs-users` listener in the room went silent.
- In each finding, say what stops rendering (a card, a list, a dialog, the whole room) and how long it lasts (persisted in the CRDT means until someone cleans up the entry).
- Validate early where possible: `Chat.isValidTextObj` (finite timestamp, uid regex), the epoch regex in yjs `#setKey`, and the key-answer whitelist (`chat-keys-accept-from`).

Probing:
- Probe a suspect before you report it.
- Test the baseline (old commit or unfixed code) and the fix, in Chromium and Firefox. Revert local test edits afterwards.
- WebKit is worth a run for layout or scroll code. Reading rects synchronously in a scroll handler breaks its native `overflow-anchor`.
- Probes live in `probes/` (see `probes/README.md`). Start the dev server in the website repo with `npm run serve` (port 4200).
