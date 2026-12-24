# a-icon-combinations

| Key | Value |
|---|---|
| Tag | `a-icon-combinations` (registered by its users in the keys views) |
| File | `src/es/components/atoms/iconCombinations/IconCombinations.js`, CSS `double-keys-/double-keys-.css`, `add-key-/add-key-.css` |
| Class | `export default class IconCombinations extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | keys dialog / key cards: `a-icon-combinations` → shadow `section[part=section]` → the icons (from a `template` or the light DOM) + `a-loading` |
| Listens on | – |
| Dispatches from | – |
| Needs | `a-loading`, `wct-icon-mdx` (registers them, `:163`) |
| Lifecycle | connectedCallback: hidden until CSS and HTML are rendered |

Several icons combined into one, arranged by a namespace CSS (two keys, key + plus).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | producer | `icon-combinations-double-keys-` / `icon-combinations-add-key-` load their CSS (`:121`) |
| `updating` | producer | Shows `a-loading`, disabled colors (`:77`, `:80`) |
| `no-pointer-events-updating` | producer | No pointer events while `updating` (`:74`) |
| `icons-count` | itself | Number of icons (children without `a-loading`, `:162`) |

**Renders** (`renderHTML`, `:145`): `section` → `a-loading`; the `template` content and every light-DOM child (except `slot`, `style`, `template`) are prepended and get `hover-on-parent-shadow-root-host`.

**Escaping (XSS):** static markup; the icons come from the producers' templates.

**Listens to:** none.

**Dispatches:** none.

**User skills:** none (display only).

**Mismatches / TODOs in the code**

- None open.
