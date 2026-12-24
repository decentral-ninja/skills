# c-fetch-modules

| Key | Value |
|---|---|
| Tag | `c-fetch-modules` |
| File | `src/es/event-driven-web-components-prototypes/src/FetchModules.js` |
| Class | `export default class FetchModules extends HTMLElement` |
| Typedefs | `fetchModulesEventDetail` `{ fetchModulesParams, defineImmediately, resolve, node }`; `fetchModulesParams` `{ path, name, error?, constructorClass? }` from `Shadow.js` |
| Namespace / event names | per-event attribute (`fetch-modules`) |
| Listens on | itself |
| Dispatches from | nothing |
| Answers | resolve only |
| Needs | nothing |
| Lifecycle | as `c-fetch-html`, attribute `fetch-modules` on `document.body` |

Imports JS modules and defines their custom elements, for `Shadow.fetchModules`.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer |
|---|---|---|---|---|---|
| `infra` | `fetch-modules` | itself | `fetchModulesEventDetail` | `import(path)` (cache `fetchModulesCache`, runtime only), then `customElements.define(name, class)` if not defined yet. Class = `module.default`, or the first export called without arguments (mixins). `defineImmediately`: define each as soon as it is loaded, else all at the end | `resolve(fetchModulesParams[])` with `constructorClass` |

**Mismatches / TODOs in the code**

- None open.
