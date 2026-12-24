# chat-a-p2p-graph

| Key | Value |
|---|---|
| Tag | `chat-a-p2p-graph` (registered by `chat-m-users` `Users.js:357`, `chat-m-providers` `Providers.js:512`) |
| File | `src/es/chat/es/components/atoms/p2pGraph/P2pGraph.js` (submodule `chat`), library `p2p-graph.js` next to it (bundled [feross/p2p-graph](https://github.com/feross/p2p-graph) with d3, loaded as a script into `self.P2PGraph`) |
| Class | `export default class P2pGraph extends Intersection()` |
| Typedefs | `User` from `event-driven-web-components-yjs/src/es/controllers/Users.js` (template data) |
| In the DOM | the users dialog graphs (`Users.js:470`, `renderP2pGraph`, inside `wct-load-template-tag`), the providers dialog graph (`Providers.js:741`, with `providers`) |
| Listens on | `self` (`resize`), its SVG nodes (`click`), the `IntersectionObserver` (`Intersection()`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | nothing (reads its `<template>`) |
| Lifecycle | connectedCallback: `hidden` until CSS and HTML are rendered, `resize` listener. The graph is built on the first intersection (`doOnIntersection`), once per element. disconnectedCallback: removes `resize` |

Draws the force graph of users and providers from the JSON in its `<template>`. The parent replaces the whole element when the data changes (`renderP2pGraph` compares the template text).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `separator` | parent (`c-users` separator, default `<>`) | Splits a provider key `<provider name><><url>` to get the provider node id |
| `providers` | `chat-m-providers` | Providers graph: one fixed node "YOU" (`Self-777-MySelf`, class `is-self`) connected to every key in the data, no provider loop |
| `connected-users` | `chat-m-users` (show all connected users) | Provider edges from `user.connectedUsers`; default `user.mutuallyConnectedUsers` |
| `active` | `chat-m-users` | Node id (uid) clicked automatically after build, to highlight it |
| `updating` | itself | From `renderHTML` until the graph is built |
| `no-data` | itself | No nodes or no users: removes the `<div>`, dispatches `p2p-graph-no-data` |
| `intersecting` | itself | In view; without it and with `has-height` the children are `display: none` (performance, keeps the height) |
| `has-height` | itself | Min-height is fixed (`updateHeight`, `:261`), also after each `resize` (debounced 200 ms) |

**Template** (`:121`): `[[key, User], …]`, `User` reduced by the parent to `{ connectedUsers, isSelf, mutuallyConnectedUsers, nickname }` (`Users.js:463`). Parents put it light-escaped (`escapeHTML(…, true)`).

**Build** (`:115`): a user node per key (name = `nickname` without the ` [browser]` suffix, else the key; class `is-self` / `other`), then per provider key of the user a provider node (id = URL part after the separator without the scheme, e.g. `p.one`; classes `provider` and the id, the id only if it has no whitespace and isn't empty, `:176`) and an edge provider–user. Node colors from `getHexColor(id)`. Then `p2p-graph-load`, removes `updating`.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): node names (peer nicknames, provider ids) go into the SVG with d3 `.text()` (`p2p-graph.js:11402`), no HTML sink. The color CSS uses only the hex hash. Probe: nickname `<b>bold</b>` shows as text.

Probe `probes/p2p-graph-check.mjs` (Chromium, Firefox, 2026-12-15; graphs built like `Users.js:470` next to `chat-a-input`): normal data → 3 nodes, names as text, `p2p-graph-load`; a peer provider key with a space (`wss://a b`) or an empty key → the full graph still builds (provider node `a b` / empty name), `p2p-graph-load`, no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `resize` | `self` | | Debounced `updateHeight()` |
| – | `click` | each SVG node `g` | | Dispatches `p2p-graph-click` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `ui` | `p2p-graph-click` | Click on a user node / provider node | `{ graphUserObj, isActive }` / `{ graphProviderObj, isActive }`; the node object holds `id` (uid, or provider id without scheme, e.g. `localhost:1234`; `chat-m-providers` takes the host part, `Providers.js:246`); `isActive` = some node is dimmed (`[style="opacity: 0.2;"]`), i.e. the library highlights a node. `chat-m-users` (on itself) / `chat-m-providers` (on `globalEventTarget`) mark the matching list entry |
| `ui` | `p2p-graph-load` | Graph built (also with `no-data`) | none; parents remove their fixed `style` height |
| `ui` | `p2p-graph-no-data` | No nodes or users | none; no listener |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Highlight a user or provider in the list | Click its node in the graph | `P2pGraph.js:143`, `:176` |

**Mismatches / TODOs in the code**

- None open.

**Accessibility (nice to have, todo item 9)**

- The graph is mouse only: SVG nodes are no Tab stops and have no role or label. The lists next to it offer the same information.
