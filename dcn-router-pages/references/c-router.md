# c-router

| Key | Value |
|---|---|
| Tag | `c-router` |
| File | `src/es/event-driven-web-components-router/src/Router.js` |
| Class | `export default class Router extends HTMLElement` |
| Typedefs | `Route`, `RouteEventDetail` `{ info }`, `PreRouteEventDetail` `{ component }` |
| Namespace / event names | per-event attribute (`route`, `pre-route`) |
| Listens on | `self` (`hashchange` or `popstate`), `document.body` (`click`) |
| Dispatches from | itself |
| Needs | nothing |
| Lifecycle | constructor: wraps `history.pushState` / `replaceState` in a `Proxy` that routes after each call (`Router.js:167`). connectedCallback: adds the listeners for its mode, then routes the current URL, or resumes the saved URL, or routes the default (`:171`). disconnectedCallback: removes the listeners (`:196`) |

Imports the page for the current URL, defines its custom element and renders it as its only child. Routes are set in the `routes` attribute in `index.html` (see `references/pages.md`).

DCN uses `mode="search"`: URLs look like `?page=/chat&room=…`. A route's `regExp` (e.g. `/[#=]{1}\/chat/`) is tested against `location.search`.

Navigate by:

- a link with the `route` attribute: `<a href="?page=/how" route>` (clicks are caught on `document.body`)
- `history.pushState` / `history.replaceState`: both are wrapped by the router and trigger routing
- back/forward (`popstate`)

**`Route` fields**

| Field | Does |
|---|---|
| `name` | Tag name of the page |
| `path` | Module to import, relative to `Router.js` |
| `regExp` | One or more regexps as strings |
| `title` | Sets `document.title` |
| `createNew` | `true`: one page instance per URL. A string, e.g. `'room'`: one instance per value of that search param (`p-chat` per room). Otherwise one instance is reused |
| `attributes` | Set on the page element after creation |
| `scrollIntoView` | Scroll to the page after routing |
| `component`, `components` | Set by the router: the page instance(s) |

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `routes` | `index.html:40` | The `Route[]` (see above) |
| `version` | `index.html:40` (`self.Environment.version`, read from `self`) | Appended as `?<version>` to the import (cache busting) |
| `resume` | `index.html:40` | Saves the last URL in `localStorage` key `router-<value or 'resume'>` and goes back to it on start when the URL has no route |
| `mode` | `index.html:40` (`search`) | How it routes, see below |
| `hide` | – | Keeps old pages as hidden children instead of removing them |
| `route`, `pre-route` | – | Rename the events |

**Modes**

| Mode | Routes by |
|---|---|
| `hash` | `location.hash`, e.g. `#/chat` |
| `search` | URL search params, e.g. `?page=/chat` (DCN) |
| `slash` | URL path, e.g. `/chat`. Needs a rewrite rule on the web server that always serves `./index.html`, even for `./hello/world/index.html` |
| no attribute | `hash` and `slash` |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `hashchange` | `self` (mode `hash`) | – | Routes the new hash (`Router.js:122`) |
| – | `popstate` | `self` (modes `search`, `slash`) | – | Routes `location.search` or the path (`:142`) |
| – | `click` | `document.body` (modes `search`, `slash`) | – | A click on an `a[route][href]` (found in `composedPath`): `preventDefault`, then `history.pushState` to the `href` (`:129`) |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `answer` | `pre-route` | Right before rendering. `Environment.js` listens on `document` and sets `Environment.activeRoute` and `Environment.router` | `PreRouteEventDetail` `{ component }` |
| `answer` | `route` | After routing | `RouteEventDetail` `{ info }`: Promise of `{ route, location, rendered, transition }` or a `TypeError` |

Rendering uses the View Transitions API if available. A failed import gets a fresh `?<timestamp>` on the path, so the next try refetches (e.g. after being offline).

**Mismatches / TODOs in the code**

- `document.startViewTransition` (`Router.js:277`): nobody catches the transition's `ready` / `finished` promises, so overlapping route renders log an unhandled "Transition was skipped. New ViewTransition started" (Chromium, every `files-html.mjs` run on 5.0.0). Console noise only.
