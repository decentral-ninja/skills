# Environment

`src/es/Environment.js` (loaded first in `index.html`) sets `self.Environment`. Read across the code as `self.Environment?.x` or `Environment.x`.

| Key | Value / meaning | Used by |
|---|---|---|
| `activeRoute`, `router` | Current page and `c-router`, set on `pre-route` | `globalEventTarget` everywhere |
| `version`, `stage`, `language`, `isTestingEnv` | From the script URL or `<html>` attributes. `version` is appended to imports for cache busting | all `fetchModules` paths, `c-router`, `c-users` |
| `roomNamePrefix` | `chat-`. Prefix of storage keys | `c-keys`, `c-notifications`, `c-rooms` |
| `updateNotificationsAfter` | 7000 ms (code default 5000) | `c-notifications` |
| `updateProviderPerformanceAfter` | 120000 ms | `chat-m-providers` |
| `opfsMobileQuota`, `opfsDesktopQuota` | 50 GB / 500 GB caps | `c-webtorrent` |
| `notificationPublicKey` | VAPID public key | `c-notifications` |
| `providers` | Default websocket / webrtc servers `{ name, url }[]` | `c-providers` (`getCompleteProviders`, status `default`). New rooms get their servers through `providerQuery` |
| `providerQuery` | Default `websocket-url` / `webrtc-url` query for new rooms | `p-index` |
| `keepAlive` | `432000000` ms (5 days). Readers fall back to `86400000` (1 day). Sent as `?keep-alive=` to websocket servers | `providerQuery`, `c-notifications`, chat |
| `trackers` | WebTorrent trackers, put in front | `c-webtorrent` |
| `jitsis` | Jitsi servers | chat |
| `ipfsGateways` | Extra IPFS gateways | `c-ipfs` |
| `replaceHosts` | `{ hostname, pattern, replacement, idPattern, idReplacement }[]`: hard host replacement. Keep in sync with `ServiceWorker.js` | `c-event-driven-yjs`, `c-notifications`, `c-providers`, chat |
| `alternativeWebsiteHosts` | Mirrors of the website | chat |
| `timestampNamespace`, `providerNamespace` | `t_`, `p_`: id prefixes | chat |
| `awarenessEventListenerDelay` | 1000 ms delay to react on `yjs-users` / `yjs-providers` | chat |
| `mobileBreakpoint()` | `767px` | `Shadow` |

**Trusted Types default policy (XSS):** `Environment.js` creates it (`Environment.js:114`) when the browser has `trustedTypes`, no default policy exists yet and `index.html` has the CSP meta tag `require-trusted-types-for 'script'`. It must run synchronously, so its code is copied from `web-components-toolbox/src/es/helpers/Environment.js` instead of imported. `createHTML` (`:122`): with `Sanitizer` and `Document.parseHTML` the native sanitizer, else a regex (`:124`) that removes every tag with an `on*` or `srcdoc` attribute, or with `href` / `src` / `action` / `formaction` / `poster` / `data` / `xlink:href` values starting with `javascript:`, `vbscript:`, `data:` (also entity-obfuscated). The browser then runs every HTML string assigned to `innerHTML` & co. through it. `Shadow.htmlPurify` (`event-driven-web-components-prototypes/src/Shadow.js:787`) returns the HTML unchanged when this policy exists; without it (browser without Trusted Types) it applies the same regex itself. The policy stops script, not markup: escaping stays the components' job, see `dcn-core`: Templates and escaping.
