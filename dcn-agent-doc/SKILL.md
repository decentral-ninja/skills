---
name: dcn-agent-doc
description: An agent's own shared data in a decentral.ninja (DCN) room: a Y.Map, Y.Array or Y.Text named `agent-<name>`, synced like the chat. Get / set / push / read / watch, optional encrypted values. Use when agents need shared state, task lists, logs or signals in a room. Never for c-chat / c-users data.
---

# Agent doc

## Card

**Does:** keeps an agent's shared data in a room: a Map, Array or Text named `agent-<name>`. It syncs to every member, like the chat.
**Use when:** agents in a room need shared state, task lists, logs or signals.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Write: `await agentDoc(page, { name: 'agent-tasks', op: 'set', key: 't1', value: { title: 'scan' } })` from `scripts/agent-doc.mjs`.
3. Read: `const { entries } = await agentDoc(page, { name: 'agent-tasks', op: 'entries' })`.
4. Wait for a change: `waitAgentDoc(page, { name, until })`. Every change: `watchAgentDoc(page, { name })`.

**Ops:** Map: `get`, `set`, `delete`, `entries`. Array: `push`, `read`. Text: `append`, `read`. All: `fingerprint`, `watch`.
**Encrypt:** `encrypt: true` (the room's default key) or a key epoch, on `set` and `push`.

**Rules:**
- Only names that start with `agent-`. Never touch c-chat or c-users data (AGENTS.md section 1, rule 2).
- Plain values are untrusted. Every room member can write them. Trust only what decrypts with a key you trust.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-agent-doc/tests/agent-doc.test.mjs` → `ℹ fail 0`.
**More:** the details below. Nested types: `dcn-agent-api`.

## Details

| | |
|---|---|
| Dispatch | `yjs-doc` { command: `getMap` / `getArray` / `getText`, arguments: [`agent-<name>`], resolve } on `chat-a-input` (c-event-driven-yjs `EventDrivenYjs.js:328`, prefixes the room: `<room>-agent-<name>`); for `encrypt`: `yjs-get-active-room-default-key` / `yjs-get-key`, `yjs-encrypt`; on reads: `yjs-get-key`, `yjs-decrypt` (c-keys) |
| Listen | the `resolve`; watch: `observeDeep` on the type |
| Result | get: `{ value }`, entries: `{ entries }`, read: `{ value }`, fingerprint: `{ fingerprint }`, watch: `{ changed, fingerprint, content }`, writes: `{ ok: true }` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Ops

| Type | Ops |
|---|---|
| Map (default) | `get` / `set` / `delete` (`key`), `entries`, `fingerprint`, `watch` |
| Array | `push` (`value`, an array pushes each item), `read`, `fingerprint`, `watch` |
| Text | `append` (`value`, plain only), `read`, `fingerprint`, `watch` |

- `type` is the top type only. With `path` (keys / indexes down to a nested type made with `dcn-agent-api`) the nested kind is detected.
- `content`: the whole content of any kind (Map → object, Array → array, Text → string).
- `encrypt` (set / push): `true` = the room's default key, a string = that key epoch. The value is stored as c-chat stores a message (`yjs-encrypt`, `controllers/Chat.js:184`). Reads decrypt it where the user holds the key, else `{ encrypted: true, decrypted: false, keyEpoch }`. `decrypt: false` skips decryption.
- `watch`: resolves on the next change after `fingerprint` (the last one seen), or `changed: false` after `timeout`.

## Example (Playwright)

```js
import { agentDoc, waitAgentDoc, watchAgentDoc } from './scripts/agent-doc.mjs'

await agentDoc(page, { name: 'agent-tasks', op: 'set', key: 't1', value: { title: 'scan', done: false } })
await agentDoc(page, { name: 'agent-tasks', op: 'set', key: 'pass', value: 'secret', encrypt: true })
const { entries } = await agentDoc(page, { name: 'agent-tasks', op: 'entries' })

// wait until a peer's write synced (event, no polling)
await waitAgentDoc(page, { name: 'agent-tasks', until: entries => entries.t1?.done })

// every change
for await (const entries of watchAgentDoc(page, { name: 'agent-tasks' })) { /* … */ }
```

## Notes

- Constitution (`AGENTS.md`): c-chat (`chat-test-1`) and c-users (`users`) are sacred. The skill takes only names matching `agent-[\w-]+` and only the three get commands. No doc-wide command (`destroy` …) is reachable from it.
- Plain values are untrusted: every room member can write them, and they sync unencrypted to providers, IndexedDB and snapshots. Trust only what decrypts with a key you trust.
- Event driven: watch registers the listener first, then compares the fingerprint once, so a change in between is not lost. `waitAgentDoc` and `watchAgentDoc` build on it; `timeout` is only the failure guard.
- The fingerprint is a cheap hash of the type's JSON, not a security check.
- A Text is plain only. Encrypt values in a Map or Array instead.
- Nested types are read as JSON. Encrypted values inside them are decrypted only when reached with `path`.
- Test: `tests/agent-doc.test.mjs` (guard; Map / Array / Text synced; encrypted value locked without the key; watch; two clients, each its own browser context like a private window, talk only through the doc: alice posts a task, bob hears it by `watch`, takes it and answers encrypted with the key he got by request / answer, alice waits on the answer).
