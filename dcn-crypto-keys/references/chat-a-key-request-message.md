# chat-a-key-request-message

| Key | Value |
|---|---|
| Tag | `chat-a-key-request-message` (registered by `chat-m-message`, `Message.js:552`) |
| File | `src/es/chat/es/components/atoms/keyRequestMessage/KeyRequestMessage.js` (submodule `chat`) |
| Class | `export default class KeyRequestMessage extends Shadow()` |
| Typedefs | none; `KEY_CONTAINER` from `Keys.js` (via the answers) |
| In the DOM | the text of every `key-request` message (`Message.js:671`, `processText`), always with `unknown`, plus `answered` if `textObj.answered` |
| Listens on | itself (`click`), `self.Environment.activeRoute` or `document.body` (`yjs-received-key`, `yjs-key-deleted`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-keys` (`yjs-get-key`, `yjs-share-key`), `c-users` (`yjs-get-user`), `c-chat` (`chat-add` `key-answer`) |
| Lifecycle | constructor: reads the `key-request` `TextObj` from its `<template>` (or the constructor argument). connectedCallback: renders CSS and HTML (first time), `click` listener (`once: true`), the two key listeners. disconnectedCallback: removes them |

The key holder's side of a key request: shows "Click here to send the requested key: "<name>"" if I have the requested key, and a click sends it, encrypted for the requester. Step 3 of the key flow in `dcn-chat` → `references/c-chat.md` (Key request / answer).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `unknown` | `chat-m-message` (`Message.js:671`); itself in `update()` while the key isn't stored | "Key: "<name>" is unknown", `pointer-events: none`. `chat-m-message` hides a message of someone else with an `unknown` request (`Message.js:385`), so only key holders see requests |
| `answered` | `chat-m-message` (`Message.js:671`, from `textObj.answered`); itself after a click | Text "Answered with", `pointer-events: none` |
| `self` | itself (`textObj.isSelf`) | Own request: ""<name>" requested...", `pointer-events: none`, no key lookup |

**States** (`renderHTML`, `:179`; `update`, `:206`)

| Situation | Attributes | Text (name) |
|---|---|---|
| Own request | `self` (+ `unknown` from `Message.js`) | `"<request name>" requested...` |
| Requested key stored | none | "Click here to send the requested key:" + my key's public name (`keyContainer.public.name`, not the name in the request) |
| Requested key not stored | `unknown` | `Key: "<request name>" is unknown` |
| Answered | `answered` | "Answered with key:" + name |

Request name = `textObj.key?.public?.name`, else `textObj.public?.name`. Icon color from the epoch. A `key-request` without `key` (any peer can write one) renders as `unknown`.

**Re-render** (`keyUpdatedEventListener`, `:76`): on `yjs-received-key` (`decrypted`) or `yjs-key-deleted` (`deleted`) with the requested epoch, `update()` runs again: a received key turns an unknown request into a clickable one, a deleted key back into `unknown`.

**Click** (`:24`, `once`): only with a stored key.
1. `yjs-get-user` `{ uid: textObj.uid }` → the requester. Parses `user.publicKey384` and `user.publicKey`; none → `console.warn('Users publicKey is broken!')`, stop (also for an unknown uid: `user.publicKey` throws inside the `try`).
2. `yjs-share-key` `{ key: keyContainer, publicKey: publicKey384 || publicKey }` → `{ encrypted }` (ECDH, see `references/c-keys.md`); `error` → stop.
3. Sets `answered`, then `chat-add` `{ type: 'key-answer', noDefaultEncryption: true, sharedEncrypted, keyName: keyContainer.public.name, keyEpoch, receiver: user, replyToTextObj: textObj }`.

**One click per page load (by design, Weedshaker 2026-12-14):** against `key-answer` spam by human users. The click listener is added with `once` in `connectedCallback` (`:89`); `update()` re-renders the HTML but does not add it again, so only a page reload makes the request clickable again. An early return (no key yet, requester without public key, `shared.error`) uses up the click too. Usually several messages offer the click anyway, so a key arriving after the click (e.g. Bob sending a key after I shared my public key) is an edge case. Scripts don't have this limit: they send the three steps of Click directly.

The key goes to the public key that `c-users` holds for `textObj.uid`, not to a key named in the request. The cleanup after the answer: `references/c-chat.md` (Key exchange cleanup) and `m-chat`.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): all three names are escaped (`:188`, `:226`, `:237`). Probe: request name `req <i>name</i>` and own public name `own <b>pub</b>` show as text.

Probe `probes/key-request-message-check.mjs` (Chromium, Firefox, 2026-12-15; elements built like `Message.js:671` next to `chat-a-input`, `chat-add` caught and stopped, so nothing was sent): known key → "Click here to send…" with my public name; unknown → `unknown`; own → `self` "requested..."; click → `yjs-get-user`, `yjs-share-key`, `chat-add` `key-answer` with `sharedEncrypted`, then `answered`; a second click does nothing; unknown uid → stops after `yjs-get-user`, no error; Enter on the inner link = click; a real own `key-request` for an unknown key stays visible as "requested..."; a `TextObj` without `key` → `Key: "x" is unknown`, no page errors; after a click in `unknown` and a later `yjs-received-key`, the now clickable request ignores clicks until a reload (by design, see One click per page load).

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-received-key` | `globalEventTarget` | `{ decrypted }` | Requested epoch → `update(keyContainer)` |
| `answer` | `yjs-key-deleted` | `globalEventTarget` | `{ deleted }` | Requested epoch → `update()` (asks again) |
| – | `click` | itself | | Sends the key, see Click |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-key` | Render / `update()` without a key | `{ resolve, epoch }` |
| `user` | `yjs-get-user` | Click | `{ resolve, uid }` |
| `user` | `yjs-share-key` | Click, requester has a public key | `{ resolve, key, publicKey }` |
| `user` | `chat-add` | Click, key shared | `{ type: 'key-answer', noDefaultEncryption: true, sharedEncrypted, keyName, keyEpoch, receiver, replyToTextObj }` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| See who requests one of my keys | The request message (only shown if I hold the key) | `Message.js:671`, `:385` |
| Send the requested key | Click (or Tab + Enter) "Click here to send the requested key" | `KeyRequestMessage.js:24` |
| From a script | The three steps of Click; check the requester's public key first (an agent: only on its human's order, see `dcn-core`: Scripts and AIs in the chat) | `KeyRequestMessage.js:28`, `:46`, `:60` |

**Mismatches / TODOs in the code**

- None open.

**Accessibility (nice to have, todo item 9)**

- The inner `<a href=#>` is a Tab stop in every state, also in `self` / `unknown` / `answered` where it does nothing; `answered` is only visual.
