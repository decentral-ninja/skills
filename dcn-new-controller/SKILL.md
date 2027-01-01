---
name: dcn-new-controller
description: Write a new decentral.ninja (DCN) controller (c-*) in house style: mixin, namespace, globalEventTarget, lifecycle, resolve or dispatch answers, registration with fetchModules. Tested template scripts/Skeleton.js. Use for "new controller", "add a c- component".
---

# DCN: write a new controller

## Card

**Does:** a recipe and a tested template for a new DCN controller (`c-*`): no visual work, only events in and answers out.
**Use when:** you add a controller to DCN or to one of its submodules. For the theory, read `dcn-core` → Views and controllers, Asking and answering, Listener targets, Lifecycle.

**Run:**
1. Copy `scripts/Skeleton.js`. Rename the mixin, the class and the default namespace (`skeleton-` → your prefix).
2. Replace the counting with your work. Keep the structure: listeners as arrow properties in the constructor, add in `connectedCallback`, remove the same ones in `disconnectedCallback`.
3. Ask other controllers once, in `connectedCallbackOnce`, with a resolve / promise pair (the template asks `yjs-get-room`).
4. Answer with `respond()`: `detail.resolve` if the asker passed one, else the answer event `<namespace><name>`.
5. Register the tag: add `{ path, name: 'c-<name>' }` to the page's `fetchModules` list and put the tag into the markup, inside every controller it asks.
6. Add each new event to `dcn-core/references/events.md` with its category, and write the controller's reference (`AGENTS.md` section 4b).
7. Test it like `tests/skeleton.test.mjs`: local DCN only, ask by events, detach and reattach.

**Expect:** the answer of your request event comes through `resolve` or as the answer event; after a detach nothing answers; after a reattach each event is handled once.

**Never:**
- Never write into `chat-test-1` or `users`, and never run doc-wide Yjs commands (constitution rule 2). Own Yjs data only in `agent-` types.
- Never call `setAttribute` in the constructor. `document.createElement` then reports an error and returns an `HTMLUnknownElement` instead of your class.
- Never render peer data. A controller does no visual work. If it builds HTML for a view anyway, escape at the sink (`dcn-core` → Templates and escaping).
- No polling, intervals or arbitrary timeouts as the mechanism. React to events (AGENTS.md section 2).
- No direct calls into other components. Only `CustomEvent`s.

**Test:** `tests/skeleton.test.mjs` (the template in a real room).

## Details

### The pattern, from the real controllers

| Part | What | Real code |
|---|---|---|
| Mixin | `export const Name = (ChosenHTMLElement = HTMLElement) => class Name extends ChosenHTMLElement` | `Rooms.js:22`; `Chat.js:58` (base `WebWorker()`, for work in a worker) |
| Must be the first export | `fetchModules` defines the tag from `module.default`, else calls the **first** export without arguments. So the mixin needs a default base class | `FetchModules.js:39-40` |
| Namespace | constructor option `{ namespace }` wins over the `namespace` attribute; default prefix last | `Users.js:511-521` (attribute get / set); template: read in the getter |
| Listeners | arrow properties in the constructor, so add and remove get the same function | `Rooms.js:40-197` |
| Resolve / promise pair | `this.xPromise = new Promise(resolve => (this.xResolve = resolve))`; the rest awaits the promise | `Rooms.js:199-207` |
| `connectedCallback` | `addEventListener` on the listener target, then `if (this.isConnected) this.connectedCallbackOnce()` | `Rooms.js:210-225` |
| `connectedCallbackOnce` | ask other controllers once, then replace itself with `() => {}` | `Rooms.js:227-246`, `Chat.js:387-408` |
| `disconnectedCallback` | remove every listener added in `connectedCallback` | `Rooms.js:248-259` |
| Answer | resolve or dispatch | `Rooms.js:64-72` (inline); template `respond()` |
| `globalEventTarget` | `this._globalEventTarget \|\| (this._globalEventTarget = self.Environment?.activeRoute \|\| document.body)` | `Rooms.js:323-326`, `Chat.js:469-472` |
| Registration | page markup nests the controllers; `fetchModules` list with `path` + `name` | `pages/Chat.js:88-94` (nesting), `:96`, `:142-146` (`c-rooms`) |

Paths: `Rooms.js`, `Users.js`, `Keys.js` = `src/es/event-driven-web-components-yjs/src/es/controllers/`; `Chat.js` = `src/es/chat/es/components/controllers/Chat.js`; `FetchModules.js` = `src/es/event-driven-web-components-prototypes/src/FetchModules.js`; `pages/Chat.js` = `src/es/components/pages/Chat.js`.

### Where to listen

- **`globalEventTarget`** for requests from anywhere in the page: views and other controllers reach you whatever their place in the DOM (`dcn-core` → Listener targets).
- **`this`** only for requests from your descendants, e.g. `c-chat` takes `chat-add` on itself (`Chat.js:375`) and `yjs-users` on `globalEventTarget` (`Chat.js:381`).
- **`self`** for window events (`visibilitychange`, `online`, …).

### Where to put the tag

- Inside `p-chat` (one per room): nest it inside every controller it asks, because requests bubble up. The template asks `yjs-get-room`, so it must sit inside `c-event-driven-yjs`.
- Above `c-router` (root, `index.html`): only when it serves all pages. Its `globalEventTarget` is then `document.body`.
- `c-router` can detach and reattach a page, so `connectedCallback` runs more than once. `connectedCallbackOnce` keeps one-time work from repeating.

### Naming the events

- `<namespace><verb>-<thing>` for requests (`yjs-get-rooms`, `skeleton-get-count`), `<namespace><thing>` for the answer event (`yjs-rooms`, `skeleton-count`).
- Requests to other controllers use their fixed names (`storage-get`, `yjs-get-room`).
- Every event: `bubbles`, `cancelable`, `composed`.

### Changing the namespace

The template reads the namespace on every call. Don't change the attribute while the element is connected: `disconnectedCallback` would remove listeners under the new name and keep the old ones.

## Test

`tests/skeleton.test.mjs`, with the local DCN (`dcn-playwright` → Tests): serves `scripts/Skeleton.js` by a route, defines it like `FetchModules.js:39-40`, puts it inside `c-chat`, asks from `c-chat`. Checks the resolve answer (count + room), the answer event, detach + reattach (3 adds while detached are lost, 1 add after reattach counts once), the namespace attribute, and the `createElement` trap.

## Mismatches

- `c-keys` and `c-rooms` ignore the `namespace` attribute: `Keys.js:118-120` and `Rooms.js:33-34` set a plain property, with no getter / setter on the attribute. Only the constructor option changes their prefix. No DCN markup sets it.
- `c-users`, `c-providers`, `c-notifications`, `c-event-driven-yjs` write the default namespace with `setAttribute` in the constructor (`Users.js:103-104` through the setter `:511-513`). That works for parsed markup (the elements upgrade) but not for `document.createElement`. The template avoids it.
