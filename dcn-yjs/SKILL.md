---
name: dcn-yjs
description: decentral.ninja (DCN) Yjs document per room. c-event-driven-yjs (yjs-doc, yjs-api, yjs-update-providers, yjs-get-room, yjs-load, awareness, yjs-take-snapshot, IndexedDB, uid). Use for CRDT data, providers (websocket, WebRTC, trystero), room setup, awareness or snapshots in DCN.
metadata:
  dcn-version: 2.5.14
---

# DCN Yjs: c-event-driven-yjs

## Card

**Does:** documents `c-event-driven-yjs`: one Yjs document per room, its providers and awareness. It is the core of DCN.
**Use when:** you change or need to understand CRDT data, providers, room setup, awareness or snapshots.

**Find:**
- Every event, its detail and answer: `references/c-event-driven-yjs.md`.
- Who may dispatch which event: `dcn-core/references/events.md`.

**Key facts:**
- One `Y.Doc` per room. Every peer holds a full copy and merges every change.
- Types: `chat-test-1` (messages, `c-chat`), `users` (`c-users`), `agent-<name>` (agents only).
- Nobody touches the `Y.Doc` object. Requests go in as events, answers and changes come out as events.
- The room is set once per instance.
- Yjs has no access control. Whoever knows the room name can write every type. Trust comes only from encryption.

**Never:** write `chat-test-1` or `users`, and never run doc-wide commands (AGENTS.md section 1, rule 2). Agent data: `dcn-agent-doc`.
**Check:** claims against the code.
**More:** the details below.

## Details

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-event-driven-yjs` | `p-chat`, outermost | One `Y.Doc` per room, synced via websocket / WebRTC / trystero providers and IndexedDB. All chat data goes through its events | `references/c-event-driven-yjs.md` |

## The core of DCN

Events are DCN's heart, the Yjs CRDT is its brain, the providers are its nervous system (AGENTS.md section 2). `c-event-driven-yjs` holds two of the three, brain and nervous system, and opens both to the heart: the only way in or out is DOM events.

**Brain: one `Y.Doc` per room.** Every peer holds a full copy and merges every change, in any order, without a server deciding (CRDT). The types are named `<room>-<name>` (`yjs-doc` with `getMap('x')` → `<room>-x`):

| Type | Kind | Owner |
|---|---|---|
| `chat-test-1` | `Y.Array` of messages | `c-chat` (`chat` `controllers/Chat.js:371`; the old name stays, renaming would break every older room) |
| `users` | `Y.Map` uid → user | `c-users` (`es/controllers/Users.js:395`) |
| `agent-<name>` | Map / Array / Text | agents only (`dcn-agent-doc`, `dcn-agent-api`) |

- `chat-test-1` and `users` are sacred (AGENTS.md rule 2): never write them from outside their controller, never run doc-wide commands.
- Yjs has no access control: whoever knows the room name and reaches one of its providers can write every type. Trust comes only from encryption (`dcn-crypto-keys`), and data from the doc is untrusted (`maintenance.md` Learnings: peer data first).
- Memory: the doc lives on in IndexedDB (`indexeddb` attribute, DB name = room: the room opens offline with what this device has seen), on the y-websocket servers for `?keep-alive=` ms after the room was last empty (`dcn-providers` → Room lifetime; not this component's `keep-alive` attribute), and in snapshots (`yjs-take-snapshot`: the whole doc as file `<room>.yjs` over WebTorrent / IPFS, `magnet` + `cid` in the URL, applied on start).

**Nervous system: the providers** carry the updates between the copies.

- `websocket`: one `WebsocketProvider` per URL (y-websocket fork; the URL's search params, e.g. `keep-alive`, go to the server with the room name). Also the server side of push notifications (`dcn-notifications`).
- `webrtc`: one `WebrtcProvider`, all URLs as signaling servers; the data goes peer to peer. `webrtc-trystero`: signaling over Nostr relays, no own server.
- Source of truth: the `websocket-url` / `webrtc-url` attributes; change them with `yjs-update-providers`, never via the URL (URL params are read once, in the constructor). Which servers exist and how they are doing: `dcn-providers`.
- **Awareness** rides on each provider: the short-lived "who is here" state. Every peer publishes its own `user` (`InitialUserValue`: `uid` = `localEpoch`, different in every room on purpose). On blur / `beforeunload` / disconnect the local state goes `null`, on `visibilitychange` back (`EventDrivenYjs.js:538`, `:547`). Leaving the page disconnects all providers unless `keep-alive` (`:1064`), coming back reconnects them (`reconnectAllProviders`, `:965`).

**Heart: events in, events out.** Nobody touches the `Y.Doc` object. Requests are dispatched to `c-event-driven-yjs` (it listens on **itself**, so from inside `p-chat`), answers and changes come back as events:

- `yjs-doc` runs a `Y.Doc` method (`getArray`, `getMap`, …) and answers with the type; `observe` + `observeDeep` turn every later change, local or from a peer, into an event (e.g. `yjs-chat-observe` for c-chat, `yjs-users-observe` for c-users).
- Awareness `update` / `change` per provider → `yjs-websocket-awareness-*` / `yjs-webrtc-awareness-*` → `c-users` writes the own user (with its `connectedUsers` per provider) into `users` → `c-providers` derives the room's providers from it (`yjs-providers-data`).
- A message, end to end: `chat-a-input` encrypts via `c-keys` (`yjs-encrypt`; `c-chat` does it too for some messages) → `chat-add` → `c-chat` writes into `chat-test-1` → providers sync → every peer's observer fires `yjs-chat-observe` → `c-chat` → `yjs-chat-update` → `m-chat` renders.
- Lifecycle signals: `yjs-load` (and attribute `yjs-load="true"` on `globalEventTarget`) once the doc is there, `yjs-providers-update` when providers change, `has-problems` when one can't be created.

Key facts:

- The room is set once per instance (URL param `room`, option, attribute, or `yjs-request-room`): one `p-chat` per room.
- Every event, its detail and answer: `references/c-event-driven-yjs.md`. Who may dispatch which: `dcn-core/references/events.md`.

## Further docs

- Source repo: https://github.com/Weedshaker/event-driven-web-components-yjs
- Yjs docs (shared types `Y.Map`, `Y.Array`, `Y.Text`, `Y.XmlFragment`, `Y.Doc` methods, observe / observeDeep, snapshots, updates): https://docs.yjs.dev, repo https://github.com/yjs/yjs. The `command` of `yjs-doc` is a `Y.Doc` method, the `command` of `yjs-api` a `Y` type.
- Awareness: https://docs.yjs.dev/api/about-awareness
- Providers: y-websocket https://github.com/yjs/y-websocket, y-webrtc https://github.com/yjs/y-webrtc, y-webrtc-trystero https://github.com/WinstonFassett/y-webrtc-trystero, persistence y-indexeddb https://github.com/yjs/y-indexeddb
- FingerprintJS (`fingerprint`, off since yjs `57f86dc`): https://github.com/fingerprintjs/fingerprintjs
