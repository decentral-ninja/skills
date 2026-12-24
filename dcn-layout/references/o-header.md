# o-header

| Key | Value |
|---|---|
| Tag | `o-header` (registered by the pages: `Index.js`, `Chat.js:99`, info pages) |
| File | `src/es/components/organisms/header/Header.js` |
| Class | `export default class Header extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | top of every page: `o-header` → shadow `header` (the light-DOM children moved in) |
| Listens on | itself (`a-logo-click`, `a-logo-animationiteration`, bubbling from `a-logo`) |
| Dispatches from | itself |
| Needs | an `a-logo` child (`this.logo`, `:247`) |
| Lifecycle | constructor: `aria-label`, `transition-duration`. connectedCallback: renders CSS and HTML (first time), then wires the logo listeners and opens or closes once. disconnectedCallback: removes the toggle listener (not with `toggle-once`) |

The page header. A logo click opens or closes it; when closed the logo switches to its small favicon form.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `open` | producer / itself | Opened (`open()` sets `open="true"`); at first connect: open, else close |
| `close` | itself (producer on Chat) | Set `transitionDuration * 2` ms after `close()` (`:229`) |
| `toggle-once` | producer | Only the first logo click toggles; the first `a-logo-animationiteration` closes and stops toggling (`:32`) |
| `height-auto` | producer | CSS: auto height (`:89`) |
| `logo-width` | producer | CSS width of the logo, default `var(--height)` (`:124`) |
| `transition-duration` | producer | ms, default 400 (`:21`) |
| `open-event-name` / `close-event-name` | producer | Names of the open / close events |
| `namespace` | producer | `header-default-` loads `default-/default-.css` (`:186`) |
| `count-header-children` | itself | Number of children in `header` (`:208`) |
| `aria-label` | itself | `Header` |

**Renders** (`renderHTML`, `:202`): the existing `header` or a new one; every light-DOM child that is not the header, a `slot` element or a `style` moves in.

**Open / close** (`:213`–`:245`): `open()` sets `open`, removes `close` and the logo's `favicon`, dispatches the open event. `close()` removes `open`, sets `close` after `2 × duration` and the logo's `favicon` after `duration / 2`, dispatches the close event. Without `toggle-once` every `a-logo-click` toggles; the first logo animation iteration closes the header unless the logo was clicked before (`:42`).

**Escaping (XSS):** no data is rendered; only producer attributes go into the CSS.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `a-logo-click` | itself | | `toggle()` |
| `ui` | `a-logo-animationiteration` | itself | `{ origEvent }` | `close()` once |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `ui` | `o-header-open` (or `open-event-name`) | `open()` (no listener in DCN) | |
| `ui` | `o-header-close` (or `close-event-name`) | `close()` (no listener in DCN) | |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Open / close the header | Click the logo | `Header.js:239` |

**Mismatches / TODOs in the code**

- The JSDoc `@css` / `@attribute` blocks (`:11`–`:14`) are empty.
