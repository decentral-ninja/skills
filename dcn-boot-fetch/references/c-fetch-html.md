# c-fetch-html

| Key | Value |
|---|---|
| Tag | `c-fetch-html` |
| File | `src/es/event-driven-web-components-prototypes/src/FetchHtml.js` |
| Class | `export default class FetchHtml extends HTMLElement` |
| Typedefs | `fetchHtmlEventDetail` `{ paths, resolve, node }` |
| Namespace / event names | per-event attribute (`fetch-html`) |
| Listens on | itself |
| Dispatches from | nothing |
| Answers | resolve only |
| Needs | nothing |
| Lifecycle | constructor: loads the cache from `sessionStorage`. connectedCallback: sets `fetch-html="true"` on `document.body` (so `Shadow` knows the helper exists), adds the listener. disconnectedCallback: removes both |

Fetches and caches HTML for `Shadow.fetchHTML`. From [web-components-toolbox](https://github.com/weedshaker/web-components-toolbox); also works standalone with [event-driven-web-components-prototypes](https://github.com/Weedshaker/event-driven-web-components-prototypes).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `fetch-html` | – | Renames the event |
| `no-storage` | – | No `sessionStorage` mirror |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer |
|---|---|---|---|---|---|
| `infra` | `fetch-html` | itself | `fetchHtmlEventDetail` | `fetch(path)` for each path, cached by path in `fetchHtmlCache` | `resolve(htmls[])` |

Cache mirror: `sessionStorage` key `FetchHtmlCache`, written 1 s after a change.

**Mismatches / TODOs in the code**

- None open.
