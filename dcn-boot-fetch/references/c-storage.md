# c-storage

| Key | Value |
|---|---|
| Tag | `c-storage` |
| File | `src/es/event-driven-web-components-prototypes/src/controllers/Storage.js` |
| Class | `export default class Storage extends WebWorker()` |
| Typedefs | `STORAGE`, `STORAGE_TYPE_INTERFACE` |
| Namespace / event names | per-event attribute |
| Listens on | itself |
| Dispatches from | itself |
| Answers | resolve or dispatch |
| Needs | nothing |
| Lifecycle | constructor: with `persist`, a one-time click listener on `document.body`. connectedCallback / disconnectedCallback: add / remove listeners |

Reads and writes `localStorage` or `sessionStorage` (`STORAGE_TYPE`), values as JSON. No IndexedDB, no OPFS. Which storage, first match wins: `detail.storageType`, the `storage-type` attribute, `localStorage`.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `storage-type` | – | `localStorage` (default) or `sessionStorage`, when the event has no `detail.storageType` (`Storage.js:51`, `:261`) |
| `persist` | `index.html:37` | Calls `navigator.storage.persist()` on the first click on `document.body` (it needs a user gesture) |
| one per event (its name) | – | Renames that event |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer |
|---|---|---|---|---|---|
| `dev` | `storage-set` | itself | `key`, `value`, `storageType?` | Writes `value` under `key` | `storage-data`, `command: 'set'` |
| `dev` | `storage-merge` | itself | `key`, `value`, `storageType?`, `concat?`, `maxLength?`, `uniqueArray?`, `uniqueMap?`, `arrayFilter?` | `Storage.deepMerge` of stored value and `value` in a web worker, then writes. Queued: one merge at a time | `storage-data`, `command: 'merge'` |
| `dev` | `storage-get` | itself | `key`, `storageType?` | Reads `key`. Not found: `value: {}`, `error: true`, `message: 'Item not found!'` | `storage-data`, `command: 'get'` |
| `dev` | `storage-remove` | itself | `key`, `storageType?` | Removes `key` | `storage-data`, `command: 'remove'` |
| `dev` | `storage-undo` | itself | `key`, `storageType?` | Restores the value from before the last set/merge/remove/undo (in memory only, `oldStorage`) | `storage-data`, `command: 'undo'` |
| `dev` | `storage-deep-merge` | itself | `target`, `source`, merge options | Only returns `Storage.deepMerge(target, source)`. Does not touch storage | resolve only, `{ value }` |

**Answer shape:** `{ key, value, command, message, error }`. Errors (missing key or value, JSON errors, nothing to undo) go to `detail.resolve` only, never dispatched; without `resolve` they are silent. Exception: "Item not found" is dispatched as `storage-data`.

**`Storage.deepMerge(target, source, concat = true, maxLength, uniqueArray, uniqueMap, arrayFilter)`:** source overwrites target and decides array vs. object. Arrays are concatenated by default (`concat: 'unshift'` puts the source first), then made unique, filtered and cut to `maxLength`.

**Mismatches / TODOs in the code**

- None open.
