---
name: dcn-yjs
description: decentral.ninja (DCN) Yjs document per room. c-event-driven-yjs (yjs-doc, yjs-api, yjs-get-providers, yjs-update-providers, yjs-providers-update, yjs-get-room, yjs-load, awareness events yjs-websocket-awareness-change / yjs-webrtc-awareness-change, yjs-set-local-state, yjs-take-snapshot, websocket-url / webrtc-url attributes, IndexedDB, InitialUserValue, uid, epochs). Use for CRDT data, providers (websocket, WebRTC, trystero), room setup, awareness or snapshots in DCN.
metadata:
  dcn-version: 2.5.14
---

# DCN Yjs: c-event-driven-yjs

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-event-driven-yjs` | `p-chat`, outermost | One `Y.Doc` per room, synced via websocket / WebRTC / trystero providers and IndexedDB. All chat data goes through its events | `references/c-event-driven-yjs.md` |

Key facts:

- Listens on **itself**: dispatch requests from inside `p-chat`.
- The room is set once per instance (URL param `room`, option, attribute, or `yjs-request-room`).
- Providers: the `websocket-url` / `webrtc-url` attributes are the source of truth. Change them with `yjs-update-providers`, never via the URL.
- `yjs-doc` with `getMap('x')` uses the name `<room>-x`. `observe` + `observeDeep` dispatch every change.
- Own user (`InitialUserValue`): `uid` = `localEpoch`, different in every room on purpose.

## Further docs

- Source repo: https://github.com/Weedshaker/event-driven-web-components-yjs
- Yjs docs (shared types `Y.Map`, `Y.Array`, `Y.Text`, `Y.XmlFragment`, `Y.Doc` methods, observe / observeDeep, snapshots, updates): https://docs.yjs.dev, repo https://github.com/yjs/yjs. The `command` of `yjs-doc` is a `Y.Doc` method, the `command` of `yjs-api` a `Y` type.
- Awareness: https://docs.yjs.dev/api/about-awareness
- Providers: y-websocket https://github.com/yjs/y-websocket, y-webrtc https://github.com/yjs/y-webrtc, y-webrtc-trystero https://github.com/WinstonFassett/y-webrtc-trystero, persistence y-indexeddb https://github.com/yjs/y-indexeddb
- FingerprintJS (`fingerprint`): https://github.com/fingerprintjs/fingerprintjs
