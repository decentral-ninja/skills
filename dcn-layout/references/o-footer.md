# o-footer

| Key | Value |
|---|---|
| Tag | `o-footer` (registered by the pages: `Index.js`, `Chat.js:119`, info pages) |
| File | `src/es/components/organisms/footer/Footer.js` |
| Class | `export default class Footer extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | every page: `o-footer` → shadow `footer` → the copyright link, then the light-DOM children (Chat: `chat-a-input`) |
| Listens on | – |
| Dispatches from | – |
| Needs | `Environment.stage`, `Environment.version` |
| Lifecycle | connectedCallback: hidden until CSS and HTML are rendered |

The page footer with the "© decentral.ninja / stage version" link.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | producer | `footer-default-` loads `default-/default-.css` (`:84`) |
| `aria-label` | itself | `Footer` |

**Renders** (`renderHTML`, `:99`): the existing `footer` or a new one. It prepends the link: on `decentral.ninja` to the GitHub org (`:104`); on any other host to the same path on `https://decentral.ninja` (`:106`), so a mirror or dev server links to the main site. Then every light-DOM child that is not the footer, a `slot` element or a `style` moves in.

**Escaping (XSS):** `:106` puts `location.href` (minus the origin) into an `href="…"` via `innerHTML`. The URL parser percent-encodes `"`, `<` and `>` in path, query and fragment, so the attribute can't be closed. Probe `probes/footer-check.mjs` (Chromium, Firefox, 2026-12-15; `"`, `'`, `<b>` in query and hash): the anchor has only `href` and `target`, no page errors.

**Listens to:** none.

**Dispatches:** none.

**User skills**

| Action | How | Code |
|---|---|---|
| Open the same page on decentral.ninja (from a mirror) | Click the footer link | `Footer.js:106` |

**Mismatches / TODOs in the code**

- The JSDoc `@css` / `@attribute` blocks (`:14`–`:17`) are empty.
