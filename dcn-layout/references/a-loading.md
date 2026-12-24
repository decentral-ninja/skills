# a-loading

| Key | Value |
|---|---|
| Tag | `a-loading` (registered by `a-icon-states`, `a-icon-combinations`) |
| File | `src/es/components/atoms/loading/Loading.js`, CSS `default-/default-.css` |
| Class | `export default class Loading extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | inside `a-icon-states` (`IconStates.js:181`) and `a-icon-combinations` (`IconCombinations.js:149`): `a-loading` → shadow `div.custom-loader` |
| Listens on | – |
| Dispatches from | – |
| Needs | `namespace="loading-default-"` for any look |
| Lifecycle | connectedCallback: hidden until CSS and HTML are rendered |

A round CSS spinner. The icon atoms show it while `updating`.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | producer | `loading-default-` loads `default-/default-.css`; any other value: no spinner style (`:60`) |
| `size` | producer | em size, default 3.5; border and inset `size × 0.15` em (CSS `:4`–`:17`) |

**Renders** (`renderHTML`, `:76`): `div.custom-loader`.

**Template CSS** (`:67`): the fetched `default-.css` holds `${this.getAttribute('size') …}` placeholders. `eval` runs it as a template literal, so `size` lands in the CSS text.

**Escaping (XSS):** `eval` only runs the same-origin CSS file; `size` is a value inside it, not code. Producers set `size` from constants or the `loading-size` attribute of the page templates (`IconStates.js:181`, default 1.5; `KeysDialog.js:350` `loading-size="2"`).

**Listens to:** none.

**Dispatches:** none.

**User skills:** none (display only).

**Mismatches / TODOs in the code**

- None open.
