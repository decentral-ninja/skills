# chat-m-providers

| Key | Value |
|---|---|
| Tag | `chat-m-providers` (registered by `p-chat`, website `src/es/components/pages/Chat.js:150`) |
| File | `src/es/chat/es/components/molecules/Providers.js` (submodule `chat`) |
| Class | `export default class Providers extends WebWorker(Shadow())` |
| Typedefs | `Origin`, `Status`, `Provider` (`:12`–`:39`); `ProviderNames` from yjs `EventDrivenYjs.js`; yjs `controllers/Providers.js` `Provider` in `renderProvider` JSDoc (`// @ts-check`) |
| In the DOM | in the header: `p-chat` → `o-header` → `chat-m-providers` (`Chat.js:56`) → `a-icon-states` (the providers icon) + `wct-dialog` → `#providers` → `#providers-graph`, links, `wct-load-template-tag[id]` → `chat-m-provider` per provider, `wct-details#set-providers-manually` |
| Listens on | `globalEventTarget` (`yjs-providers-data`, `yjs-providers-change`, `provider-dialog-show-event`, `p2p-graph-click`), itself (`submit-websocket-url`, `submit-webrtc-url`, `connect-provider`, `disconnect-provider`, `provider-dialog-closed`), the graph container (`p2p-graph-load`), the icon and the users link (`click`), `self` (`online`, `offline`, `resize`) |
| Dispatches from | itself |
| Needs | `c-providers` (`yjs-providers-data`: `getData`, `getCompleteProviders`, `getSessionProvidersByStatus`, `getWebsocketInfo`), `c-event-driven-yjs` (`yjs-get-room`, `yjs-get-providers`, `yjs-update-providers`), `c-notifications` (`yjs-delay-notification-fetching`), `chat-m-users` (`user-dialog-show-event`) |
| Lifecycle | connectedCallback: renders CSS and HTML (first time; then the users link listener), the listeners, once `yjs-get-room`, `online` from `navigator.onLine`. disconnectedCallback: removes them, closes the dialog |

The providers icon in the header (state and counter of connected providers) and the providers dialog: a graph of the connected providers, one `chat-m-provider` card per provider host, and the old manual input for websocket / WebRTC URLs.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `separator` | page (optional) | Provider key separator until the first data (default `<>`, `:57`) |
| `online` | itself | Online / offline; copied to the dialog |
| `active` | itself (`setActive`) | `id` of the selected provider card |

**Renders** (`renderHTML`, `:381`): `a-icon-states` (`default`, `connected` with counter, `disconnected`, `offline`, `performance-issue`, `no-active`; `toggleIconStates`, `:662`), `wct-dialog` (`closed-event-name="provider-dialog-closed"`): "Provider Data:", `#providers-graph`, links ("Users connection graph" → `user-dialog-show-event`, y-websocket on GitHub and Docker Hub), the cards, `wct-details` "Set (new) providers manually:" with `wct-input`s for `websocketUrls` / `webrtcUrls` (comma separated) and "set" buttons.

**Data flow** (`yjs-providers-data`, `:62`): marks the icon `updating`, debounced by `Environment.awarenessEventListenerDelay` (every 5th event doesn't clear the timer). Every `updateProviderPerformanceAfter` (default 120 s): `getWebsocketInfo` of each connected websocket, CPU / memory load in a web worker (`calcPerformanceLoad`, `:752`); a host at 99 % or more is a performance issue (icon, card) and gets `yjs-delay-notification-fetching` `{ error, origin }`. Dialog open: `renderData` (`:567`), else only the icon.

`renderData`: `yjs-get-providers` (current `websocketUrl` / `webrtcUrl`), icon, `renderProvidersList` (`:684`): `getCompleteProviders` → one card per host (`id` = `p_` + host with `-` for `.`), existing cards get `update()`, new ones a `wct-load-template-tag` with the JSON template (`renderProvider`, `:729`); graph of the connected ones (`renderP2pGraph`, `:733`); fills the manual inputs (not while focused).

**Selection** (`setActive`, `:617`): one card `active` (opens its details), scrolled into view; `Environment.replaceHosts` maps old ids. From `provider-dialog-show-event` `{ id, name, href }` (reopens the dialog; a provider without card gets one, status `fallback`) and from a provider node click in the own graph or, with `isActive`, in another graph (`p2p-graph-click`, host of the id).

**Connect / disconnect** (`connect-provider` / `disconnect-provider` from a card): takes the current URL list of that type, drops the same host, adds the new URL (connect) or not (disconnect), then `yjs-update-providers` `{ websocketUrl | webrtcUrl }`. The manual inputs send their value as is.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): provider hosts come from peers (CRDT) and from provider servers. The card data goes into an escaped JSON template (`:730`); the graph data too (`:742`, light). `id` (`:730`) is unquoted, but hosts can't contain space or `>`. Selectors from the id use `CSS.escape` (`:629`, `:694`), so a host with `'` or `"` (allowed by `new URL`) gets its card like any other. Guarded: `setActive` skips a provider whose `href` is no URL (`new URL` in `try`, `:632`); `providersDiv` (`:783`) and `isDialogOpen` (`:811`) read `this.dialog?.root?.`, so data arriving before `wct-dialog` is upgraded doesn't throw.

Probe `probes/providers-check.mjs` (Chromium, Firefox, 2026-12-16; static `renderProvidersList`, `setActive`, `isDialogOpen` next to `chat-a-input`): `good.test` and the host `a'b"c.test` are both listed, `setActive` and `isDialogOpen` run, no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-providers-data` | `globalEventTarget` | `{ getData }` | Performance check, icon, list if open (debounced) |
| `answer` | `yjs-providers-change` | `globalEventTarget` | | Same with the last `getData`, without `updating` |
| `ui` | `provider-dialog-show-event` | `globalEventTarget` | `{ id?, name?, href? }` | Reopens the dialog, selects / adds the card |
| `ui` | `p2p-graph-click` | `globalEventTarget` | `{ graphUserObj?, graphProviderObj?, isActive }` | Selects the provider card (see Selection) |
| `ui` | `p2p-graph-load` | the graph container `div#providers-graph` (`once`, per re-render) | | Next frame: removes the fixed `height` it set to avoid a jump while the new graph loads (`Providers.js:737`, `:747`) |
| `ui` | `connect-provider` / `disconnect-provider` | itself (from `chat-m-provider`) | `{ urlHrefObj }` | `yjs-update-providers` |
| `ui` | `submit-websocket-url` / `submit-webrtc-url` | itself (from `wct-input` / `wct-button`) | | `yjs-update-providers` with the input value |
| `ui` | `provider-dialog-closed` | itself (from `wct-dialog`) | | Cards update their order next time |
| – | `click` | icon / users link | | Opens the dialog / `user-dialog-show-event` |
| – | `online` / `offline`, `resize` | `self` | | `online`, icon; graph |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-room` | First connect | `{ resolve }` |
| `user` | `yjs-get-providers` | Every `renderData` | `{ resolve }` → `{ websocketUrl, webrtcUrl }` |
| `user` | `yjs-update-providers` | Connect / disconnect / manual set | `{ websocketUrl }` or `{ webrtcUrl }` |
| `user` | `yjs-delay-notification-fetching` | Performance issue found | `{ error: 'low on performance', origin }` |
| `ui` | `user-dialog-show-event` | "Users connection graph" link | |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| See how many providers are connected | Header providers icon, counter | `Providers.js:662` |
| Open the providers dialog | Click the icon; or `provider-dialog-show-event` `{ id?, name?, href? }` on `globalEventTarget` | `Providers.js:123`, `:134` |
| Connect / disconnect a provider | Card buttons (see `chat-m-provider`) | `Providers.js:174`, `:198` |
| Set all websocket / WebRTC URLs | "Set (new) providers manually:" → comma separated, no spaces → "set" | `Providers.js:141`, `:157` |
| Open the users graph | "Users connection graph" | `Providers.js:225` |

**Mismatches / TODOs in the code**

- Performance check, memory inverted: `calcPerformanceLoad` sets `memoryLoad: Math.round(os.freemem / os.totalmem * 100)` (`molecules/Providers.js:765`), the **free** memory in %, but the check treats it as load: `result.os?.memoryLoad < threshold` (`:91`, threshold 99). So a provider is flagged "performance issue" (and its notification fetching delayed, `yjs-delay-notification-fetching`) when ≥ 99 % of its memory is free, and never for being out of memory. Minimal fix: `memoryLoad: Math.round((1 - os.freemem / os.totalmem) * 100)` at `:765`. Not probed yet.
