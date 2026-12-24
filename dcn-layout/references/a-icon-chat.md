# a-icon-chat

| Key | Value |
|---|---|
| Tag | `a-icon-chat` (registered by the home and info pages, `Index.js:314`–`:335`) |
| File | `src/es/components/atoms/iconChat/IconChat.js` |
| Class | `export default class IconChat extends Hover()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | home / info pages, in the "chat 👉" links (`Index.js:201`, `:303`, `How.js:41` …): `a-icon-chat` → shadow inline `svg` (Tabler "brand-wechat") |
| Listens on | Hover prototype (`hover-selector` parent) |
| Dispatches from | – |
| Needs | – |
| Lifecycle | connectedCallback: Hover prototype, renders CSS and HTML (first time) |

The chat icon next to the links that open the chat.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `hover-selector` | producer | Hover prototype: hover state follows the closest `a` |
| `size` | producer (optional) | CSS height, default `auto` (`:58`) |

**Renders** (`renderHTML`, `:72`): inline SVG.

**Escaping (XSS):** static markup.

**Listens to** (Hover prototype, only with `hover-selector`, `hover-level` or `hover-on-parent-*`)

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `mouseover` / `mouseout` | the hover target (the `hover-selector` match, e.g. the closest `a`) | – | Sets / clears the `hover` attribute and class (`Hover.js:29`, `:48`) |

**Dispatches on its own:** none.

**User skills:** none (display only; the surrounding link opens the chat).

**Mismatches / TODOs in the code**

- None open.
