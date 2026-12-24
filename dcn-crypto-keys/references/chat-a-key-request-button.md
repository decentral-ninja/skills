# chat-a-key-request-button

| Key | Value |
|---|---|
| Tag | `chat-a-key-request-button` (registered by `chat-m-message`, `Message.js:547`) |
| File | `src/es/chat/es/components/atoms/keyRequestButton/KeyRequestButton.js` (submodule `chat`) |
| Class | `export default class KeyRequestButton extends Shadow()` |
| Typedefs | none; `ENCRYPTED` and `KEY_EPOCH` from `Crypto.js` (prototypes) |
| In the DOM | in the text of every encrypted message this client can't decrypt (`Message.js:653`, `processText`); in a file message's `request-key` slot (`Message.js:718`, `type=file`), filled by `v-webtorrent` when the file's key is missing (`Webtorrent.js:1386`) |
| Listens on | itself (`click`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-chat` (`chat-add` `key-request`), `c-keys` (`yjs-accept-key-from`) |
| Lifecycle | constructor: reads the `TextObj` from its `<template>` (or the constructor argument). connectedCallback: renders CSS and HTML (first time), `click` listener. disconnectedCallback: removes it |

"Click here to request key: "<public name>" to decrypt this message: "<first 10 chars of the ciphertext>..."". A click sends a public `key-request` for the message's key and puts that key's epoch on the own whitelist, so the answer will be accepted. Step 2 of the key flow in `dcn-chat` → `references/c-chat.md` (Key request / answer).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `type` | `chat-m-message` (`Message.js:718`, `file`, in the `v-webtorrent` markup) | Word in the text: `file`, else "message" |
| `requested` | itself | Click done, or `textObj.requested`: text "Requested", grey, `pointer-events: none` |

**Template** (`:17`): the `TextObj` of the encrypted message as escaped JSON (`Message.js:654`). Used: `encrypted.key.epoch`, `encrypted.public.name` (or `encrypted.key.public.name`), `encrypted.text`, `requested`; the whole `TextObj` goes into `replyToTextObj`. For files `v-webtorrent` writes a stand-in: `{ encrypted: { public: { name: 'unknown key' }, key: { epoch: <key-epoch of the magnet link> }, text: '' }, uid, timestamp }`.

**`requested`:** `Message.js:581` sets `requested: true` on the quoted message inside an own `key-request` (the reply quote), so the quote shows "Requested". The button in the original message only knows about its own click: after a reload it is clickable again and a second click sends a second `key-request`.

**One click per page load (by design, Weedshaker 2026-12-14):** against `key-request` spam by human users. The click listener is added with `once` (`:62`), like `chat-a-key-request-message`, so mouse and keyboard (Enter on the inner link) get one click; the click also sets `requested` (`:35`, grey, `pointer-events: none`, `:110`). Only a page reload makes the button clickable again. If the own `key-request` gets deleted (e.g. by the key holder's script, or unanswered), the button stays "Requested" until the page reloads. Scripts don't have this limit: they send `chat-add` `key-request` directly (see User skills).

**Click** (`:27`): `preventDefault`, `stopPropagation`, sets `requested`, then
1. `chat-add` `{ type: 'key-request', noDefaultEncryption: true, key: { public, ...encrypted.key }, replyToTextObj: textObj }`,
2. if `encrypted.key.epoch`: `yjs-accept-key-from` `{ command: 'set', keyEpochs: [[epoch, JSON.stringify(encrypted)]] }` (the encrypted message is the sample, see `references/c-keys.md`: Whitelist).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the public name (fallback "No name", `:162`) and the first 10 chars of `encrypted.text` (peer data, `:164`) are escaped. `type` goes in raw; only `Message.js` sets it, with a constant.

Probe `probes/key-request-button-check.mjs` (Chromium, Firefox, 2026-12-14; buttons built like `Message.js:653`, plus one real message whose key was deleted): plain ciphertext shows its first 10 chars; public name `<b>n</b>` and ciphertext `<b>bold</b…`, `<i>italic…`, `<style>xxx`, `<img src="`, `<a onblur=` all show as text, no elements; a `TextObj` without `encrypted.key` renders with its `encrypted.public.name`, no error; click → both events with the details above, then `requested` + `pointer-events: none`; real message: Tab / Shift+Tab reach the inner link, Enter sends both events; no `window.pwned`.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | itself | | Sends the request, see Click |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `chat-add` | Click | `{ type: 'key-request', noDefaultEncryption: true, key, replyToTextObj }` |
| `user` | `yjs-accept-key-from` | Click, if the key has an epoch | `{ command: 'set', keyEpochs: [[epoch, sample]] }` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Request the key of a message I can't read | Click (or Tab + Enter) "Click here to request key" in the message | `KeyRequestButton.js:27` |
| Request the key of a file | The same button in the file view (`type=file`) | `Message.js:718`, `Webtorrent.js:1386` |
| From a script | Both events of the Click section, the whitelist first is fine too; check with `chat-find` for an own open `key-request` with that epoch to avoid duplicates | `KeyRequestButton.js:36`, `:47` |

**Mismatches / TODOs in the code**

- `textObj.requested` comes from the template, which is the message's `TextObj`. If a peer's own message carries `requested: true`, the button starts disabled, for the mouse and for Enter (`clickEventListener` returns on `requested`). Not probed end to end through `c-chat`.

**Accessibility (nice to have, todo item 9)**

- Reachable: the inner `<a href=#>` is a Tab stop and Enter on it sends the request. Its accessible name is the whole text including the ciphertext snippet; the `requested` state is only visual.
