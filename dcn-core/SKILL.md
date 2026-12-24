---
name: dcn-core
description: Start here for any work on decentral.ninja (DCN), the decentralized, end-to-end encrypted chat built from event driven vanilla JS web components. Component index (tag → file → skill), architecture (views and controllers talking only through DOM CustomEvents, resolve/dispatch answers, globalEventTarget, namespaces, lifecycle, base classes Shadow/WebWorker), naming of tags (p-, c-, v-, a-, m-, o-, wct-, chat-). Use for questions like "where is c-xyz", "how do components talk", "which event answers", "how to run DCN".
metadata:
  dcn-version: 2.5.14
  website-repo: https://github.com/decentral-ninja/website
---

# DCN core

Read this first. First visit? The onboarding is `AGENTS.md` at the skills repo root. Its MUST rules, short:
1. The origin's storage is sacred (Core rule below).
2. c-chat and c-users are sacred: never write their Yjs types (`chat-test-1`, `users`), no doc-wide Yjs commands; agents only use `agent-` prefixed types.
3. Keys never leave without a condition; delete only own messages (or an author's, on their keyed request).
4. The human sees what happens: agent actions show in the UI (or get reported in the chat); only `agent-` types and agent internals stay hidden.
5. Event driven first: reuse a skill, wait on events (listener first, then one state check), no polling or arbitrary timeouts.

Every component has its own skill (see Component index). Shared facts live here and in `references/`:

- `references/environment.md`: all `self.Environment` keys and their readers
- `references/persistent-data.md`: every storage key, IndexedDB, OPFS, with owner
- `references/service-worker.md`: what `ServiceWorker.js` does
- `references/events.md`: every event by category (`user`, `ui`, `infra`, `answer`, `dev`): which ones user skills / Playwright may dispatch

Paths are relative to the website repo root.

## Core rule: the origin's storage is sacred

Every scan, change and test checks this first (Weedshaker 2026-12-20): **nothing may run script in DCN's origin or read its `localStorage`, above all `chat-keys`.** The keys are stored as plain JWKs, so one script in the origin takes every key, including the private room keys. There is no real backstop: the meta policy only requires Trusted Types, its default policy passes `createScript` / `createScriptURL` unchanged and filters HTML with a regex (`Environment.js:114`), and there is no `script-src`.

- **Changes:** every value from the chat, a peer, a magnet, a file, a URL or IPFS is untrusted. Escape it at the sink (see Templates and escaping), never put it into `href` / `src` / `srcdoc` / event attributes unchecked, never open it as a top-level document (blob URLs inherit the origin). A foreign iframe gets `sandbox` without `allow-same-origin`, set before `src`. New channels into the page (`postMessage`, the planned iframe component / agent API) never reach `c-keys`, `c-storage` or storage.
- **Scans / reviews:** look for any path from untrusted input to script in the origin, or to storage access, and rate it severe. Also check new dependencies, service worker changes and same-origin deployments.
- **Origin of the DCN web:** the rule only holds if no foreign content shares DCN's origin. `decentral.ninja` is an own domain. DCN on an IPFS path gateway (`…/ipfs/<cid>`, e.g. the alternative links in `pages/Index.js:280`, `pages/Decentralization.js:120`) shares its origin with everything that gateway serves: a general IPFS issue, not severe for `decentral.ninja` (Weedshaker 2026-12-20). How to host it isolated: `dcn-files` → Self-hosting.
- **Tests:** a fix that touches rendering, files, URLs or messaging gets a probe that tries the injection and checks that `localStorage` is not reachable.

The `tests/` folders (e.g. `src/es/event-driven-web-components-yjs/tests/`) are not up to date: early testing code. Don't use them as a reference.

## Run

- `git submodule update --init --recursive`, then `npm install` (Node LTS; Node 18 broke `npm install`).
- `npm run serve`: live-server on <http://localhost:4200>. Enough for the pages and for chat over the public providers.
- `npm run websocket`: local y-websocket on port 1234 (keep-alive forever). For notifications, keep-alive and offline sync tests without the public servers. Point a room at it with `?websocket-url=ws%3A%2F%2Flocalhost%3A1234` (`dcn-providers`).
- `npm run webrtc`: local y-webrtc signaling on port 4444, for WebRTC tests.
- On localhost the service worker does not fetch from decentral.ninja (`ServiceWorker.js:25`).

## Working on the DCN code

For developers (and their agents) who change DCN itself. The website repo and its submodules hold human-written, human-reviewed code only: agent files (`AGENTS.md`, plans, probes, skills) live in this skills repo, not there.

- Plain JS, no build step, no framework, no bundler. Web APIs first. What the browser loads is the source.
- Submodules are separate repos: change and commit there first, push, then commit the new submodule pointer in the website repo.
- Components talk only through DOM CustomEvents (Asking and answering, below); no direct imports between views and controllers.
- Escape every peer-controlled value before it goes into HTML (Templates and escaping). Never trust the shape of peer data: `Array.isArray` before array methods, `?.` on optional fields, `JSON.parse` / `new URL` in a `try`.
- Lint before saying a task is done: `npx standard` (config and ignore list in `package.json`).
- Release: the version is `version` in `src/es/Environment.js` (also the cache busting of every import); `package.json` `version` follows it. Bump `this.version` in `ServiceWorker.js` and refresh `this.precache` (snippet in the comment above it). Keep `Environment.replaceHosts` in sync with `ServiceWorker.js`.
- Don't edit vendored / minified files (`*.min.js`, `dependencies/`, `webtorrent/dist/`, `keychain.bundle.js`); update them from upstream.
- Ignore the `default-/` demo folders and `*-default-` namespaces (placeholders, not used).

| Submodule (`src/es/…`) | Repo | What |
|---|---|---|
| `event-driven-web-components-prototypes` | Weedshaker/event-driven-web-components-prototypes | Base classes (`Shadow`, `Mutation`, `WebWorker`, …), fetch helpers, `c-crypto`, `c-storage` |
| `event-driven-web-components-router` | Weedshaker/event-driven-web-components-router | `c-router` |
| `event-driven-web-components-yjs` | Weedshaker/event-driven-web-components-yjs | `c-event-driven-yjs` and the chat controllers (keys, notifications, providers, users, rooms); servers `servers/y-websocket` (own submodule), `servers/y-webrtc` |
| `event-driven-web-components-webtorrent` | Weedshaker/event-driven-web-components-webtorrent | `c-ipfs`, `c-webtorrent`, `v-webtorrent` |
| `chat` | decentral-ninja/chat | `c-chat` and all chat views (`chat-a-*`, `chat-m-*`) |
| `web-components-toolbox` | Weedshaker/web-components-toolbox | Generic `wct-*` components (button, dialog, grid, icons, …) |

## Browser target

Modern browsers = [Baseline Widely available](https://web.dev/baseline) (in Chrome, Edge, Firefox and Safari incl. iOS for 30+ months; Weedshaker 2026-12-19). Note web features below that line as a browser incompatibility. Event / listener checks run in Chromium only; fixes are tested in Chromium and Firefox (`maintenance.md`).

Known incompatibilities of the events DCN listens to (todo item 5, 2026-12-19; everything else it attaches is Baseline Widely available):

- `beforeinstallprompt` / `appinstalled` (`index.html:113`): not Baseline, Chromium only. The install offer only appears there; other browsers just never fire it.
- `pushsubscriptionchange` (`NotificationServiceWorker.js`): not Baseline. The client re-subscribes on every load as well (`c-notifications`), which covers browsers that don't fire it.
- `unload` (bundled `y-websocket.js:1880`, `y-indexeddb.js:86`) and `beforeunload` (`EventDrivenYjs.js:1012`, bundled `y-webrtc.js:2906`): exist everywhere, but often don't fire on mobile (page frozen or discarded), and Chromium is phasing out `unload`. Cleanup on leave is best effort; `visibilitychange` (also listened to) is the reliable signal.

## Component index

The DOM from `index.html` down. Outer elements wrap inner ones. Paths are relative to the repo root.

| Tag | Where in the DOM | File | Skill → reference |
|---|---|---|---|
| `c-fetch-html` | `index.html`, root | `src/es/event-driven-web-components-prototypes/src/FetchHtml.js` | `dcn-boot-fetch` → `references/c-fetch-html.md` |
| `c-fetch-css` | `index.html` | `src/es/event-driven-web-components-prototypes/src/FetchCss.js` | `dcn-boot-fetch` → `references/c-fetch-css.md` |
| `c-fetch-modules` | `index.html` | `src/es/event-driven-web-components-prototypes/src/FetchModules.js` | `dcn-boot-fetch` → `references/c-fetch-modules.md` |
| `c-crypto` | `index.html` | `src/es/event-driven-web-components-prototypes/src/controllers/Crypto.js` | `dcn-crypto-keys` → `references/c-crypto.md` |
| `c-storage` | `index.html`, `persist` | `src/es/event-driven-web-components-prototypes/src/controllers/Storage.js` | `dcn-boot-fetch` → `references/c-storage.md` |
| `c-ipfs` | `index.html`, `preset-gateways` | `src/es/event-driven-web-components-webtorrent/src/controllers/Ipfs.js` | `dcn-files` → `references/c-ipfs.md` |
| `c-webtorrent` | `index.html`, `sw-url="./ServiceWorker.js"` | `src/es/event-driven-web-components-webtorrent/src/controllers/Webtorrent.js` | `dcn-files` → `references/c-webtorrent.md` |
| `v-webtorrent` | inside chat messages (registered by `chat-m-message`) | `src/es/event-driven-web-components-webtorrent/src/views/Webtorrent.js` | `dcn-files` → `references/v-webtorrent.md` |
| `c-router` | `index.html`, innermost root controller | `src/es/event-driven-web-components-router/src/Router.js` | `dcn-router-pages` → `references/c-router.md` |
| `p-*` pages | only child of `c-router` | `src/es/components/pages/*.js` | `dcn-router-pages` → `references/pages.md` |
| `c-event-driven-yjs` | `p-chat`, outermost | `src/es/event-driven-web-components-yjs/src/es/EventDrivenYjs.js` | `dcn-yjs` → `references/c-event-driven-yjs.md` |
| `c-keys` | `p-chat` | `src/es/event-driven-web-components-yjs/src/es/controllers/Keys.js` | `dcn-crypto-keys` → `references/c-keys.md` |
| `c-notifications` | `p-chat` | `src/es/event-driven-web-components-yjs/src/es/controllers/Notifications.js` | `dcn-notifications` → `references/c-notifications.md` |
| `c-providers` | `p-chat` | `src/es/event-driven-web-components-yjs/src/es/controllers/Providers.js` | `dcn-providers` → `references/c-providers.md` |
| `c-users` | `p-chat` | `src/es/event-driven-web-components-yjs/src/es/controllers/Users.js` | `dcn-users` → `references/c-users.md` |
| `c-rooms` | `p-chat` | `src/es/event-driven-web-components-yjs/src/es/controllers/Rooms.js` | `dcn-rooms` → `references/c-rooms.md` |
| `c-chat` | `p-chat`, innermost | `src/es/chat/es/components/controllers/Chat.js` | `dcn-chat` → `references/c-chat.md` |

```
index.html <body>
  c-fetch-html > c-fetch-css > c-fetch-modules > c-crypto > c-storage > c-ipfs > c-webtorrent > c-router
    p-chat (one per room)
      c-event-driven-yjs > c-keys > c-notifications > c-providers > c-users > c-rooms > c-chat > views
```

To find any other tag's file: search for `name: '<tag>'` (components register their children with `this.fetchModules([{ path, name }])`), or decode the prefix (see Naming below). The root controllers are defined in the module script at the bottom of `index.html`.

## Views and controllers

DCN uses the DOM itself as its architecture: web components that talk only through DOM events (`CustomEvent`).

- **Views** render HTML/CSS, e.g. `wct-button` (`Button.js`). They dispatch events on user actions and react to events.
- **Controllers** (`c-*`) do no visual work, e.g. `c-users` (`Users.js`). They listen for events, do the work and answer.

Like MVC, only with view and controller: there is no model, the DOM holds the app. No global state: each component keeps its own state (e.g. as attributes), reacts to events and dispatches events.

Read more: [DOM and the event driven architecture](https://dev.to/weedshaker/dom-and-the-event-driven-architecture-1519), [Build an event driven TodoMVC app](https://dev.to/weedshaker/build-an-event-driven-todomvc-app-with-8-lightweight-vanillajs-web-components-5b65). Examples: [realworld example app](https://github.com/mits-gossau/event-driven-web-components-realworld-example-app), [TodoMVC](https://github.com/mits-gossau/todomvc-app).

## Naming

Tag prefixes follow atomic design, with a few exceptions:

| Prefix | Meaning |
|---|---|
| `p-` | page |
| `c-` | controller |
| `v-` | view of a controller submodule (e.g. `v-webtorrent`) |
| `a-` / `m-` / `o-` | atom / molecule / organism |
| `wct-` | from the `web-components-toolbox` submodule |
| `chat-` | from the `chat` submodule |

Prefixes combine: `chat-a-key-status` = `chat` submodule, atom, `key-status` → `src/es/chat/es/components/atoms/keyStatus/KeyStatus.js`.

## Asking and answering

A component **asks** by dispatching a bubbling event (`bubbles`, `cancelable`, `composed`) with the request in `event.detail`. Usually it passes a `resolve` and waits:

```js
const result = await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-room', {
  detail: { resolve }, bubbles: true, cancelable: true, composed: true
})))
```

The controller **answers** in one of these ways (each controller has its own `respond()`, or answers inline):

| Variant | Behaviour | Who |
|---|---|---|
| Resolve only | `detail.resolve(result)`, never dispatches | Fetch helpers |
| Resolve or dispatch | `detail.resolve` if given, otherwise the answer event | `c-crypto`, `c-storage`, `c-event-driven-yjs`, `c-users`, mostly `c-notifications` |
| Resolve and/or dispatch | `detail.resolve` if given. The answer event if there is no `resolve`, or if `detail.dispatch` is true (then both). `detail.name` overrides the answer event's name (`c-crypto` also supports `detail.name`) | `c-ipfs`, `c-webtorrent`, `c-keys` |

Answer events bubble from the controller. Listen to them on `document.body` or on `globalEventTarget`.

Besides answers, controllers also **dispatch on their own**: on lifecycle steps (e.g. `webtorrent-ready`), timers, `document.body` clicks, `visibilitychange`, service worker messages, Yjs observers, and to ask other controllers. Each component section lists these under **Dispatches on its own**.

## Listener targets

Where a component attaches its `addEventListener`:

- **Itself** (`this.addEventListener`): only events from its descendants reach it. `c-fetch-*`, `c-crypto`, `c-storage`, `c-event-driven-yjs`, and some events of `c-users` and `c-webtorrent`.
- **`globalEventTarget`**: getter `this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)`, cached on first use. `Environment.activeRoute` is the current page, set on `pre-route` (see `references/environment.md`). Used by `c-ipfs`, `c-webtorrent`, `c-keys`, `c-notifications`, `c-users`, `c-rooms`, `v-webtorrent` and others.
  - Root controllers above `c-router` connect before the first route, so their `globalEventTarget` is `document.body`. Intended: events from pages bubble up to it.
  - Controllers inside a page get their page. So their order in the DOM does not matter: in `p-chat`, `c-keys` is outside of `c-rooms` and still reaches it.
- **`document.body`** directly: views that listen to answer events (e.g. `v-webtorrent`), one-time first-click listeners.
- **`self`** (window): `online`, `visibilitychange`, `blur`, `beforeunload`, `popstate`, `resize`.

Some controllers also set an attribute on `globalEventTarget` as a status flag, e.g. `webtorrent-ready="true"`, `yjs-load="true"`.

## Event names

- **Per-event attribute:** `c-fetch-*`, `c-crypto`, `c-storage`, `c-router`. Each event name can be renamed by an attribute of the same name, e.g. `<c-crypto crypto-encrypt="my-encrypt">`.
- **Namespace:** the others use `<namespace><event>`. The namespace comes from the `namespace` attribute. Mixin controllers also take a constructor option `{ namespace }` (option wins over attribute). Defaults: `ipfs-`, `webtorrent-`, `yjs-`. Events of other controllers are mostly dispatched with hard-coded names (e.g. `storage-get`, `yjs-get-room`).

## Lifecycle

Usual pattern in this code base:

| Step | Typical work |
|---|---|
| `constructor` | Define all listener functions as arrow properties (`this.xEventListener = event => …`), create resolve/promise pairs (e.g. `this.roomPromise` + `this.roomResolve`), register service workers |
| `connectedCallback` | `addEventListener` on the listener target, start intervals, then `if (this.isConnected) this.connectedCallbackOnce()` |
| `connectedCallbackOnce` | Work done once per instance, e.g. asking other controllers (`yjs-get-room`, `yjs-doc`). Replaces itself with `() => {}` at the end |
| `disconnectedCallback` | `removeEventListener`, clear intervals and timeouts |

Pages can be hidden and reattached by `c-router`, so `connectedCallback` may run more than once.

## Base classes and mixins

From `src/es/event-driven-web-components-prototypes/src/`:

| Base | Gives |
|---|---|
| `Shadow(ChosenHTMLElement)` | Shadow DOM, `fetchCSS`, `fetchHTML`, `fetchModules`, `renderCSS`/`renderHTML`. Uses the fetch helpers when `document.body` has their attribute, otherwise fetches itself |
| `Mutation(ChosenClass = Shadow())`, `Intersection(…)`, `Hover(…)`, `Resize(…)` | `MutationObserver` / `IntersectionObserver` / hover / resize helpers on top of `Shadow` |
| `WebWorker(ChosenHTMLElement)` | `this.webWorker(func, ...args)`: runs a pure function in a web worker (one worker per function) and returns a Promise. The function must not use outer scope |

The yjs and webtorrent submodules bring their own copy of the prototypes (`…-yjs/src/event-driven-web-components-prototypes/`, `…-webtorrent/src/event-driven-web-components-prototypes/`); DCN loads their `WebWorker.js` copies. The toolbox has its own prototypes too (`web-components-toolbox/src/es/components/prototypes/`, e.g. `Mutation.js`, `Anchor.js`) for the `wct-*` components.

**Bundled libraries** (vendored files, no npm at runtime; check them in the maintenance runs, `maintenance.md`):

| Library | File (from `src/es/`) | Version | Used by |
|---|---|---|---|
| Yjs | `event-driven-web-components-yjs/src/es/dependencies/yjs.js` | 13.6 (source `src/yjs/package.json` 13.6.1) | `c-event-driven-yjs` |
| y-indexeddb | `…-yjs/src/es/dependencies/y-indexeddb.js` | – | `c-event-driven-yjs` (`indexeddb`) |
| FingerprintJS | `…-yjs/src/es/dependencies/fp.min.js` | 4.0.1 | `c-event-driven-yjs` (`fingerprint`) |
| WebTorrent (fork) | `event-driven-web-components-webtorrent/src/webtorrent/dist/webtorrent.min.js` | 2.8.4 in the bundle (fork `package.json` 2.8.5) | `c-webtorrent` |
| Kubo RPC client + IPFS helpers | `…-webtorrent/src/ipfs/index.min.js`, `blockstore-core@7.0.1`, `ipfs-unixfs-importer@17.0.1` | see path | `c-ipfs` |
| wormhole-crypto | `event-driven-web-components-prototypes/src/controllers/wormhole-crypto-esm/keychain.bundle.js` | – | `c-crypto` (file streams) |
| qrcode | `web-components-toolbox/src/es/components/atoms/qrCodeSvg/qrcode.min.js` | – | `wct-qr-code-svg` (share dialog) |

Mixin pattern: `export const X = (ChosenHTMLElement = Base()) => class X extends ChosenHTMLElement { … }`. `c-fetch-modules` defines such a module by calling its first export without arguments. Plain classes are `export default class X extends …`.

## Crypto

Only `c-keys` talks to `c-crypto` (`crypto-*` events), for security and safety. Everything else encrypts and decrypts through `c-keys` (`yjs-encrypt`, `yjs-decrypt`, …), which also manages all keys.

## Templates and escaping

Peer data (CRDT, awareness) is untrusted: any client can write any field. Three layers keep it out of the DOM as markup:

1. **Template transport.** Components pass data as JSON in a child `<template>${escapeHTML(JSON.stringify(data))}</template>` and read it back with `template.content.textContent` (the parser decodes the entities, so the round trip is exact). Unescaped, a value containing `</template>` ends the template and the rest renders as HTML. Light `escapeHTML(str, true)` (only `<` `>`) is enough there. Comparisons (`isSame`) use the raw string; only the interpolation is escaped. Templates holding only constants or numbers stay unescaped (performance).
2. **Output escaping at the sink.** Every peer value in an HTML string (`innerHTML`, `insertAdjacentHTML`, `this.html`, attribute values) goes through `escapeHTML` (`event-driven-web-components-prototypes/src/helpers/Helpers.js`) or is validated before. Message text is light-escaped before `Message.processText`, which escapes the other fields it renders. `molecules/Chat.js` drops messages with an invalid `timestamp` / `uid` (`Chat.isValidTextObj`): both go into attributes and `querySelector`s (a `\'` is a valid CSS string escape but closes an HTML attribute). Values read back with `getAttribute` are decoded: escape again before putting them into HTML.
3. **Trusted Types policy.** The default policy's `createHTML` (`src/es/Environment.js`) sanitizes every HTML string: native `Document.parseHTML` where available, else a regex that removes tags with `on*` / `srcdoc` attributes and `javascript:` / `vbscript:` / `data:` URLs. Browsers without Trusted Types get the same regex from `Shadow.htmlPurify` (a no-op when the policy exists). It stops script, not markup: an escaping hole still lets fake UI or links in, so layers 1 and 2 are needed. Details: `references/environment.md`.

Test both policy paths: native, and the regex fallback (in Playwright, `delete Document.parseHTML` in an init script).

Display is not optimized for crafted input (by design, Weedshaker 2026-12-15): legit clients don't write markup into names, so entities showing as text (e.g. an escaped value in `setAttribute('title', …)`) are fine as long as nothing renders as HTML. Report only real escaping holes.

## Section layout

Every component reference (`<skill>/references/<tag>.md`) uses this layout:

1. **Header table**: Tag, File, Class, Typedefs, Namespace / event names, (views: In the DOM), Listens on, Dispatches from, Answers, Needs (requests it sends to other components), Lifecycle.
2. One or two sentences on what it does.
3. **Attributes**: table `Attribute | Set by | Does` (controllers too). `Set by` `–`: no DCN markup sets it, the default applies. Views: then **Renders**, its child elements.
4. **Escaping (XSS)**, right after Renders (or Attributes): if the component renders data, uses `escapeHTML`, `htmlPurify` or validates peer data, with `file:line` (see Templates and escaping).
5. **Listens to**: table `Cat. | Event | On | detail | Does` (controllers: plus `Answer`): every event with its category (see `references/events.md`). Views also list native events (`Cat.` `–`).
6. **Dispatches on its own**: table `Cat. | Event | When | detail`: events that are not an answer.
7. Details: flows, data shapes, special cases.
8. Views only: **User skills**: table `Action | How | Code`: what a user (or Playwright) can do with it, how (UI and/or event), `file:line`.
9. **Mismatches / TODOs in the code**: only open items that affect scripts working with the skills, or other open concerns (e.g. security, always with a fix). No fixed items, no fix history and no commit ids: describe the current code. Fix history goes to `worklog.md`.
10. Views, optional: **Accessibility**: open keyboard / screen reader findings. Nice to have, not blocking; also collected in `todo.md` item 9.

An empty section is one line, no empty table: `**Listens to:** none.` (a short reason may follow). Sections with entries use the table.

## Scripts and AIs in the chat

Chat rules for every script or AI that takes part in a DCN chat:

- **Nickname** always shows it is an AI: `🤖{AI}-<agent name>`, no spaces (`yjs-set-nickname`, `c-users`). The agent name is what its user calls it, e.g. `🤖{AI}-Bob`; an agent without a name uses its product name, e.g. `🤖{AI}-Claude`. 🤖 is `0x1F916`, also in DCN's emoji picker (`EmojiPicker.js:29`).
- **Key names** always start with that nickname: `<nickname>-<short context>`, e.g. `🤖{AI}-Bob-handover`. Set both the private and the public name (`yjs-set-key-private-name`, `yjs-set-key-public-name`), since others see the public one.
- **Deletes:** only own messages, plus unexpected `key-request`s for keys it originated (`private.origin.self`); any client may delete `key-request`s (`chat-delete`, `controllers/Chat.js:238`). `forceDelete` only for a user's own messages on that user's request, encrypted with a key whose role allows it (AGENTS.md 3b).
- **Living in a room** as its human's interface (answer, progress, approvals, rooms): `dcn-workflow-agent-room`.

## Further docs

- DCN website repo: https://github.com/decentral-ninja/website
- Submodules: [chat](https://github.com/decentral-ninja/chat), [event-driven-web-components-prototypes](https://github.com/Weedshaker/event-driven-web-components-prototypes), [event-driven-web-components-router](https://github.com/Weedshaker/event-driven-web-components-router), [event-driven-web-components-yjs](https://github.com/Weedshaker/event-driven-web-components-yjs), [event-driven-web-components-webtorrent](https://github.com/Weedshaker/event-driven-web-components-webtorrent), [web-components-toolbox](https://github.com/Weedshaker/web-components-toolbox)
- Web Components (Custom Elements, Shadow DOM): https://developer.mozilla.org/en-US/docs/Web/API/Web_components
- `CustomEvent`: https://developer.mozilla.org/en-US/docs/Web/API/CustomEvent
- Trusted Types: https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API
