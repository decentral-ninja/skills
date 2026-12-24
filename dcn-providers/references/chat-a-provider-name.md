# chat-a-provider-name

| Key | Value |
|---|---|
| Tag | `chat-a-provider-name` (registered by its users: `chat-m-connected-users`, `chat-m-provider`, `chat-m-message`) |
| File | `src/es/chat/es/components/atoms/providerName/ProviderName.js` (submodule `chat`) |
| Class | `export default class ProviderName extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | connected users (`ConnectedUsers.js:165`), provider fallbacks (`Provider.js:844`), "shared the following provider" messages (`Message.js:668`): `chat-a-provider-name[id]` → `span[name]` (light DOM, the data) + shadow `a` → `span.avatar` (`wct-icon-mdx#connected`) + `h4` |
| Listens on | itself (`click`), `globalEventTarget` (`yjs-providers-data`, `yjs-providers-change`) |
| Dispatches from | itself |
| Needs | `c-providers` (`yjs-get-providers-event-detail`, `yjs-providers-data`), `chat-m-providers` (`provider-dialog-show-event`) |
| Lifecycle | constructor: reads the name from `span[name]`. connectedCallback: renders CSS and HTML (first time), the listeners; once `yjs-get-providers-event-detail`. disconnectedCallback: removes the listeners |

A provider as link: colored avatar, the provider URL; marked when the own session is connected to it. A click opens the providers dialog at that provider.

**Data:** `span[name]` text (`:20`), `<provider name><><url>` (separator `<>` from yjs `Users.js`), e.g. `websocket<>wss://websocket.peerweb.site`.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `id` | producer | `p_` + host with `-` for `.` (`Environment.providerNamespace`); `detail.id` of the click |
| `provider-dialog-show-event` | producer | Click dispatches `provider-dialog-show-event`, else `provider-name-click` |
| `h-tag-name` | producer (optional) | Heading tag, default `h4` |
| `title` | itself | The URL part (`None` without `<>`) |
| `is-connected-with-self` | itself | The own session is connected to this provider: shows the `#connected` icon in the avatar |

**Renders** (`renderHTML`, `:200`): `a` → `span.avatar` (background `getHexColor` of the URL's host, else of the whole name) with `wct-icon-mdx#connected`, then the heading with the URL part.

**Connected** (`:50`, on `yjs-providers-data`, `yjs-providers-change` and once at connect): debounced by `Environment.awarenessEventListenerDelay` (every 5th event doesn't clear the timer), then `getData(false)` → `getSessionProvidersByStatus().connected`: connected if one entry contains the whole name, or its name part and its URL without scheme.

**Click** (`:22`): `preventDefault`, `stopPropagation`; `provider-dialog-show-event` `{ id, name, href }` (name and URL split at `<>`), or `provider-name-click` `{ name }`.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the name comes from peers (connected users' provider keys, shared provider messages). Escaped: the heading (`:209`). `title` is set with `setAttribute` from the raw value (`:202`), so it shows the text as is. The producers escape the name in `span[name]` (`ConnectedUsers.js:165`; `Provider.js:844`; `Message.js:516` light escape before `:668`).

**Render guards:** a name without `<>` renders `None`; the connected check (`:57`–`:61`) can't throw on it (name part = whole name, `:61` short-circuits).

Probe `probes/provider-name-check.mjs` (Chromium, Firefox, 2026-12-15; built like `ConnectedUsers.js:165` next to `chat-a-input`): a name with markup / `"`, a name without `<>`: nothing injected, text and `title` as is, no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | itself | | `provider-dialog-show-event` or `provider-name-click` |
| `answer` | `yjs-providers-data` | `globalEventTarget` | `{ getData }` | Connected check (debounced) |
| `answer` | `yjs-providers-change` | `globalEventTarget` | | Connected check with the last `getData` |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-providers-event-detail` | First connect | `{ resolve }` → providers event detail |
| `ui` | `provider-dialog-show-event` | Click, with `provider-dialog-show-event` | `{ id, name, href }` |
| `ui` | `provider-name-click` | Click, without it (no listener in DCN) | `{ name }` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Open a provider in the providers dialog | Click the provider name (connected users, fallbacks, shared provider message) | `ProviderName.js:22` |
| See if the own session uses a provider | Avatar with the connected icon | `ProviderName.js:63` |

**Mismatches / TODOs in the code**

- None open.
