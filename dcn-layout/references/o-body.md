# o-body

| Key | Value |
|---|---|
| Tag | `o-body` (registered by the pages: `Index.js`, `Chat.js:114`, info pages) |
| File | `src/es/components/organisms/body/Body.js` |
| Class | `export default class Body extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | every page: `o-body` → shadow `main` → `div.pattern` → `div.content` (the light-DOM children moved in), optional `a-scroll` |
| Listens on | `globalEventTarget` (`main-scroll`, `get-main-scroll-el`, `scroll-icon-show-event`), `main` (`scroll`), `a-scroll` (`click`) |
| Dispatches from | itself |
| Needs | `a-scroll` with `scroll-icon` (registers it, `:281`) |
| Lifecycle | constructor: `aria-label`, the listeners. connectedCallback: hidden until CSS and HTML are rendered; the listeners (scroll ones only with `a-scroll`). disconnectedCallback: removes them |

The scroll container of a page. The chat uses it to scroll `main` to the bottom and to read the scroll position.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `scroll-icon` | producer (Chat) | Renders `a-scroll`, wires the scroll listeners (`:276`) |
| `scroll-icon-only-show-on-event` | producer (Chat) | The icon shows only after `scroll-icon-show-event`; reaching the bottom or clicking it hides it again |
| `scroll-icon-has-show-event` | itself | `scroll-icon-show-event` came (`:83`) |
| `is-scrolled-bottom` | itself | `main` is within 75 px of the bottom (`:287`), checked 400 ms after the last `scroll` |
| `main-scroll-el` | producer (optional) | Name of the answer event, default `main-scroll-el` (`:75`) |
| `namespace` | producer | `body-default-` loads `default-/default-.css` (`:242`); always loads toolbox `reset.css` and `style.css` |
| `aria-label` | itself | `Body` |

**Renders** (`renderHTML`, `:257`): `main` → `div.pattern` → `div.content` (reuses existing ones); every light-DOM child that is not `main`, a `slot` element or a `style` moves into `div.content`. With `scroll-icon`: `a-scroll` after `main`.

**Scroll** (`mainScrollEventListener`, `:41`):
- `detail.onLoad`: keeps the distance from the bottom for the next animation frame (legacy, see the comment at `:42`).
- else: scrolls `main` to `detail.x` / `detail.y` (default bottom), `behavior` default `smooth`. It checks again every 200 ms and retries until the position is reached, up to 15 times, then scrolls `instant` and `smooth` once more.

**Scroll element** (`:68`): `get-main-scroll-el` answers `{ el: main, isScrolledBottom(), scrollTimer: 200 }` through `detail.resolve`, else dispatches `main-scroll-el`.

**Escaping (XSS):** no data is rendered.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `main-scroll` | `globalEventTarget` | `{ x?, y?, behavior?, onLoad? }` | Scrolls `main` |
| `ui` | `get-main-scroll-el` | `globalEventTarget` | `{ resolve? }` | Answers the scroll element |
| `ui` | `scroll-icon-show-event` | `globalEventTarget` | | Shows the scroll icon |
| – | `scroll` | `main` | | Updates `is-scrolled-bottom` (debounced 400 ms) |
| – | `click` | `a-scroll` | | Scrolls to the bottom |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `ui` | `main-scroll-el` (or the attribute) | `get-main-scroll-el` without `resolve` (no listener in DCN) | `{ el, isScrolledBottom, scrollTimer }` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Jump to the newest messages | Click the scroll-down icon | `Body.js:86` |

**Mismatches / TODOs in the code**

- The JSDoc `@css` / `@attribute` blocks (`:14`–`:17`) are empty.
