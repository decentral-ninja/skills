# a-icon-states

| Key | Value |
|---|---|
| Tag | `a-icon-states` (registered by its users: `chat-m-notifications`, `chat-m-providers`, `chat-m-users`, `chat-m-rooms`, keys dialog, cards …) |
| File | `src/es/components/atoms/iconStates/IconStates.js` |
| Class | `export default class IconStates extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | chat header icons (`Notifications.js:239`, `Providers.js:383`, `Users.js:208`), `KeysDialog.js:350` …: `a-icon-states` → shadow `section` → the state children (from a `template` or the light DOM) + `a-loading` + `span` (counter) |
| Listens on | – |
| Dispatches from | – |
| Needs | `a-loading` (registers it, `:200`) |
| Lifecycle | connectedCallback: hidden until CSS and HTML are rendered, then applies `state` once. `attributeChangedCallback`: `state`, `counter` |

An icon switcher: of its children with `state="…"` it shows only the one matching its own `state` (and `<state>-hover` on hover), plus a counter bubble and an updating spinner.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `state` | producer | Observed; the child with the same `state` shows (`display: contents`), default `default` (`:39`–`:45`); its `title` becomes the host `title` (`:50`) |
| `counter` | producer | Observed; text of the counter `span` (`textContent`, `:35`); empty hides it |
| `show-counter-on-hover` | producer | Keeps the counter on hover (`:166`) |
| `updating` | producer | Shows `a-loading`, disabled colors (`:115`–`:118`) |
| `no-pointer-events-updating` | producer | No pointer events while `updating` (`:112`) |
| `loading-size` | producer | `a-loading` size, default 1.5 (`:181`) |
| `translate` | producer | Counter position, default `1.5em, 1.25em` (`:154`) |
| `title` | itself | From the active state child |

On the children: `state="<name>"` / `state="<name>-hover"`, `no-counter` (hides the counter for that state, `:45`), `title`.

**Renders** (`renderHTML`, `:177`): `section` → `a-loading` + `span`; the `template` content and every light-DOM child (except `slot`, `style`, `template`) are prepended and get `hover-on-parent-shadow-root-host`. The state CSS lives in its own protected `style` (`:225`), rewritten on every `state` change.

**Escaping (XSS):** the counter is set with `textContent`. `state` is put unquoted into CSS and `querySelector` attribute selectors (`:39`–`:45`, `:214`); all producers set it from constants (no peer or URL data).

**Listens to:** none.

**Dispatches:** none.

**User skills:** none (display only; the producers handle clicks).

**Mismatches / TODOs in the code**

- None open.
