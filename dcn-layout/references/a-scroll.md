# a-scroll

| Key | Value |
|---|---|
| Tag | `a-scroll` (registered by `o-body`, `Body.js:281`) |
| File | `src/es/components/atoms/scroll/Scroll.js` |
| Class | `export default class Scroll extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | `o-body[scroll-icon]` (chat): `a-scroll` → shadow `div` → `wct-icon-mdx#show-modal` (`swipe-down.svg`, title "scroll down") |
| Listens on | – (`o-body` listens to its `click`) |
| Dispatches from | – |
| Needs | `wct-icon-mdx` (registers it, `:92`) |
| Lifecycle | connectedCallback: renders CSS and HTML (first time) |

The "scroll down" icon at the bottom of the chat. `o-body` shows it and handles the click.

**Attributes:** none read. Visibility comes from `o-body` CSS (`is-scrolled-bottom`, `scroll-icon-has-show-event`).

**Renders** (`renderHTML`, `:84`): `div` → `wct-icon-mdx` with `hover-on-parent-element`.

**Escaping (XSS):** static markup.

**Listens to:** none.

**Dispatches:** none.

**User skills**

| Action | How | Code |
|---|---|---|
| Jump to the newest messages | Click the scroll-down icon | `Body.js:86` |

**Mismatches / TODOs in the code**

- None open.
