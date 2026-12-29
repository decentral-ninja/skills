---
name: dcn-boot-fetch
description: decentral.ninja (DCN) root helpers in index.html. c-fetch-html, c-fetch-css, c-fetch-modules (caches for Shadow.fetchHTML / fetchCSS / fetchModules) and c-storage (storage-set / get / merge, localStorage / sessionStorage). Use for loading HTML/CSS/modules, custom elements, or storage in DCN.
metadata:
  dcn-version: 2.5.14
---

# DCN boot and fetch helpers, storage

## Card

**Does:** documents DCN's root helpers in `index.html`: fetching HTML, CSS and modules, and `localStorage` / `sessionStorage`.
**Use when:** you change how DCN loads HTML, CSS or modules, defines custom elements, or reads and writes storage.

**Find:**
- `c-fetch-html`, `c-fetch-css`, `c-fetch-modules`: `references/c-fetch-html.md`, `references/c-fetch-css.md`, `references/c-fetch-modules.md`.
- `c-storage`: `references/c-storage.md`.

**Key facts:**
- All four listen on themselves. Event names are set per attribute, e.g. `<c-storage storage-set="my-set">`.
- `c-storage` sends errors only to `detail.resolve`. Exception: "Item not found" comes as `storage-data` with `error: true`.

**Never:** read `localStorage` from a script or an agent. It holds every key in `chat-keys` (AGENTS.md section 1, rule 1).
**Check:** claims against the code. Terms (answers, listener targets): `dcn-core`.
**More:** the details below.

## Details

Root controllers in `index.html`, all from the `event-driven-web-components-prototypes` submodule. For architecture terms (answers, listener targets, event names) see `dcn-core`.

| Tag | Does | Answers | Reference |
|---|---|---|---|
| `c-fetch-html` | Fetches and caches HTML for `Shadow.fetchHTML` | resolve only | `references/c-fetch-html.md` |
| `c-fetch-css` | Fetches, processes and appends CSS for `Shadow.fetchCSS` | resolve only | `references/c-fetch-css.md` |
| `c-fetch-modules` | Imports modules and defines custom elements for `Shadow.fetchModules` | resolve only | `references/c-fetch-modules.md` |
| `c-storage` | `localStorage` / `sessionStorage` as JSON, merges in a web worker | resolve or dispatch `storage-data` | `references/c-storage.md` |

Key facts:

- All four listen on **themselves** and use **per-event attribute** names (e.g. `<c-storage storage-set="my-set">`).
- Each fetch helper sets an attribute on `document.body` (`fetch-html="true"`, …) on connect. `Shadow` checks it; without it, `Shadow` fetches by itself.
- `c-storage` errors only go to `detail.resolve`, never dispatched. Exception: "Item not found" (`storage-get`) is dispatched as `storage-data` with `error: true`.

## Further docs

- Source repo: https://github.com/Weedshaker/event-driven-web-components-prototypes
- Web Storage API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API
- `navigator.storage.persist()`: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist
- Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API
