# c-fetch-css

| Key | Value |
|---|---|
| Tag | `c-fetch-css` |
| File | `src/es/event-driven-web-components-prototypes/src/FetchCss.js` |
| Class | `export default class FetchCss extends Shadow(WebWorker())` |
| Typedefs | `fetchCssEventDetail` `{ fetchCSSParams, resolve, node }`; `fetchCSSParams` from `Shadow.js` |
| Namespace / event names | per-event attribute (`fetch-css`) |
| Listens on | itself |
| Dispatches from | nothing |
| Answers | resolve only |
| Needs | nothing |
| Lifecycle | as `c-fetch-html`, attribute `fetch-css` on `document.body` |

Fetches, processes (namespacing, `replaces` regexes in a web worker) and appends CSS for `Shadow.fetchCSS`.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `fetch-css` | – | Renames the event |
| `no-storage` | – | No `sessionStorage` mirror |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer |
|---|---|---|---|---|---|
| `infra` | `fetch-css` | itself | `fetchCssEventDetail` | Fills defaults from `node` (`cssSelector`, `namespace`, `maxWidth` = `node.mobileBreakpoint`, …), fetches (`fetchStyleCache`, raw), processes (`processedStyleCache`), appends the styles in order to each `styleNode` | `resolve(fetchCSSParams[])` with `style` set |

`fetchCSSParams` (typedef in `Shadow.js`): `path`, `cssSelector?`, `namespace?`, `namespaceFallback?`, `styleNode?`, `style?`, `appendStyleNode?`, `error?`, `maxWidth?`, `importMetaUrl?`, `node?`, `replaces?` (`{ pattern, flags, replacement }[]`).

Cache mirror: `sessionStorage` key `FetchCssCache` (processed styles).

**Mismatches / TODOs in the code**

- None open.
