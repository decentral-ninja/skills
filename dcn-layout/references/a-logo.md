# a-logo

| Key | Value |
|---|---|
| Tag | `a-logo` (registered by the pages: `Index.js`, `Chat.js:104`, info pages) |
| File | `src/es/components/atoms/logo/Logo.js` |
| Class | `export default class Logo extends Shadow(WebWorker())` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | header of every page (favicon form, link to home), home page (big animated logo): `a-logo` → shadow `div.custom-loader` (while loading), then `svg.first` (logo) and `svg` (logo icon) |
| Listens on | itself (`click`), its `svg`s (`animationiteration`) |
| Dispatches from | itself |
| Needs | `img/logo.svg`, `img/logoIcon.svg`; a parent `o-header` uses its events |
| Lifecycle | constructor: `aria-*`, the listeners, sets `animation`. connectedCallback: hidden until CSS and HTML are rendered; then the `animationiteration` listeners; `click`. disconnectedCallback: removes them |

The decentral.ninja logo. Full SVG when open, small icon (`favicon`) when the header is closed. The star animation drives the header's auto close.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `favicon` | producer / `o-header` | Shows the small icon; observed: toggles `animation` and `aria-expanded` (`:85`) |
| `animation` | itself | CSS star animation; set without `favicon` / `no-animation`, removed with either |
| `no-animation` | producer | Keeps `animation` off (constructor and every iteration / `favicon` change); CSS `:not([no-animation])` |
| `href` / `target` | producer (optional) | Click opens `href` with `self.open` (`:31`) instead of the click event |
| `click-event-name` / `animationiteration-event-name` / `load-event-name` | producer (optional) | Event names |
| `base-url` / `url` / `icon-url` | producer (optional) | SVG paths: `url` the logo (default `img/logo.svg`), `icon-url` the icon (default `img/logoIcon.svg`), both relative to `base-url` (default: the module's URL) (`:314`, `:315`) |
| `namespace` | producer | `logo-default-` / `logo-invert-` CSS (`:284`); also the CSS variable prefix in the SVG colors (`:330`–`:342`) |
| `auto-width` | producer | CSS width (`:149`) |
| `transition-duration` | producer | ms, default 400 (`:28`) |
| `loaded` | itself | Both SVGs are rendered (`:355`) |
| `aria-label` / `aria-expanded` | itself | `show navigation menu`; `false` with `favicon` |

**Renders** (`renderHTML`, `:307`): a loader placeholder, then `fetchHTML` of both SVGs. In a web worker, regex replaces fix Inkscape labels and turn the fixed colors into `currentColor` or `var(--<namespace>…)`; then both SVGs are rendered.

**Escaping (XSS):** the SVGs are same-origin files; the attributes come from the page templates only.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | itself | | `self.open(href)` or `a-logo-click` |
| – | `animationiteration` | its `svg`s | | Updates `animation`, dispatches `a-logo-animationiteration` |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `ui` | `a-logo-click` | Click without `href` | `{ open(), close() }` (set / remove `favicon`) |
| `ui` | `a-logo-animationiteration` | Each SVG animation iteration | `{ open(), close(), origEvent }` |
| `ui` | `a-logo-load` | Both SVGs rendered (listener in `Header.js:30` commented out) | |

**User skills**

| Action | How | Code |
|---|---|---|
| Open / close the header | Click the logo | `Logo.js:30` |
| Go to the home page (chat, info pages) | Click the header logo (wrapped in `a href="?page=/"`) | `Chat.js:69` |

**Mismatches / TODOs in the code**

- None open.
