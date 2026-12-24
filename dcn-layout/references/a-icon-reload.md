# a-icon-reload

| Key | Value |
|---|---|
| Tag | `a-icon-reload` (registered by `Chat.js:109`) |
| File | `src/es/components/atoms/iconReload/IconReload.js` |
| Class | `export default class IconReload extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | chat header (`Chat.js:54`): `a-icon-reload` → shadow `wct-icon-mdx` (`reload.svg`, title "Reload due to connection problems!") |
| Listens on | itself (`click`, once), `globalEventTarget` (`yjs-users`, `yjs-providers-data`), `document.body` (`hint-reload`), `document` (`visibilitychange`), `self` (`online`, `offline`) |
| Dispatches from | – |
| Needs | `c-users` (`yjs-users`), `c-providers` (`yjs-providers-data`, `pingProvider`) |
| Lifecycle | connectedCallback: renders CSS and HTML (first time), the listeners, sets `online` from `navigator.onLine`. disconnectedCallback: removes them |

A reload button that shows only when the connection looks broken: online, but connected to users and to no reachable provider, or the webtorrent controller hints a reload.

**Attributes** (the CSS shows the icon from them)

| Attribute | Set by | Does |
|---|---|---|
| `online` | itself (`:59`) | `navigator.onLine` / `online` / `offline` events |
| `is-connected-to-users` | itself (`:146`) | `usersConnectedWithSelf.size - 1 > 0` |
| `is-connected-to-providers` | itself (`:150`) | Some connected session provider answers `pingProvider` with `success`; `webrtc-trystero` counts as success |
| `has-problems` | itself (`:51`) | `hint-reload` came |

**Checks** (`:25`, `:40`): `yjs-users` and `yjs-providers-data` are debounced (every 5th event doesn't clear the timer); the check runs only while `hasConnectionProblem()` (`:155`): an attribute is missing, or online + users + no providers. `visibilitychange` (tab visible again) re-checks with the last details.

**Renders** (`renderHTML`, `:133`): `wct-icon-mdx`.

**Escaping (XSS):** static markup; attributes are booleans.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | itself (once) | | `location.reload()` |
| `answer` | `yjs-users` | `globalEventTarget` | `{ getData }` | `is-connected-to-users` (debounced) |
| `answer` | `yjs-providers-data` | `globalEventTarget` | `{ getData }` | `is-connected-to-providers` (debounced) |
| `answer` | `hint-reload` | `document.body` | | `has-problems` |
| – | `visibilitychange` | `document` | | Re-check when visible |
| – | `online` / `offline` | `self` | | `online` |

**Dispatches:** none.

**User skills**

| Action | How | Code |
|---|---|---|
| Reload after connection problems | Click the reload icon in the chat header | `IconReload.js:19` |

**Mismatches / TODOs in the code**

- None open.
