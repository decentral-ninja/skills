---
name: dcn-agent-api
description: Make a nested Yjs type (Y.Map, Y.Array or Y.Text) inside an agent's own `agent-<name>` type in a decentral.ninja (DCN) room, by dispatching `yjs-api`. It is set into a key of a parent Map or pushed into a parent Array, and returns its path for dcn-agent-doc. Use when an agent needs structured shared data (one Map per task, a log per agent). Never for c-chat / c-users data (sacred).
---

# Agent API (nested types)

| | |
|---|---|
| Dispatch | `yjs-doc` { command: `getMap` / `getArray`, arguments: [`agent-<name>`], resolve } (`EventDrivenYjs.js:328`), then `yjs-api` { command: `Map` / `Array` / `Text`, resolve } (`EventDrivenYjs.js:371`: `new Y[command]()`) on `chat-a-input` |
| Listen | the `resolve` |
| Result | `{ created, path, kind }`; `path` goes to dcn-agent-doc |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { agentApi } from './scripts/agent-api.mjs'
import { agentDoc } from '../dcn-agent-doc/scripts/agent-doc.mjs'

const task = await agentApi(page, { name: 'agent-tasks', create: 'Map', key: 't1' })        // path ['t1']
await agentDoc(page, { name: 'agent-tasks', path: task.path, op: 'set', key: 'title', value: 'scan' })
const log = await agentApi(page, { name: 'agent-tasks', path: task.path, create: 'Array', key: 'log' })
await agentDoc(page, { name: 'agent-tasks', path: log.path, op: 'push', value: 'started' })
```

## Notes

- Constitution (`AGENTS.md`): c-chat and c-users are sacred. The skill works only below `agent-[\w-]+` names. `create` is whitelisted to Map / Array / Text, because `yjs-api` would construct any Y class (e.g. a `Y.Doc`).
- Parent Map: `key` is required. The same type already there is kept (`created: false`). Something else there throws, unless `replace: true`.
- Parent Array: the new type is pushed; `path` ends with its index.
- Watching an Array (own `observe` on a nested Array): one yjs Item can hold several values (consecutive pushes of one client merge; a client that resyncs gets a whole run in one Item). Read `event.changes.added` / `deleted` per `item.content.arr` entry (`flatMap`), or re-read the whole Array; never one value per Item (the c-chat "ghost" bug, dcn-chat c-chat.md).
- Nested data is plain (untrusted) like all CRDT data. Encrypt values with dcn-agent-doc `encrypt`.
- Test: `tests/agent-api.test.mjs` (guard; nested types made at alice, written at bob; two clients, each its own browser context like a private window, create their own log in one task Map at the same time and push in parallel: merged on both sides).
