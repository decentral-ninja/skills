# chat-m-key

| Key | Value |
|---|---|
| Tag | `chat-m-key` (registered by `chat-m-keys-dialog`, `KeysDialog.js:394`) |
| File | `src/es/chat/es/components/molecules/Key.js` (submodule `chat`) |
| Class | `export default class Key extends Intersection()` (`event-driven-web-components-prototypes/src/Intersection.js`) |
| Typedefs | none; uses `KEY_CONTAINER` from `Keys.js` (`// @ts-check`) |
| In the DOM | one per key in the keys dialog: `chat-m-keys-dialog` → `dialog` → `#keys` → `wct-load-template-tag` → `chat-m-key` (`KeysDialog.js:491`) → `section#grid` |
| Listens on | its own elements (`click`, `input`), itself (`close`, `wct-details-animationend`), `self` (`resize`), `self.Environment.activeRoute` or `document.body` (`yjs-default-key`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | nothing it asks for; the data comes in its `<template>`, `chat-m-keys-dialog` calls `update()` |
| Lifecycle | connectedCallback: renders CSS and HTML (first time), then `update(…, updateOrder: true, updateNameEls: false)`, `updateHeight`, `updateDefault`; adds the listeners. disconnectedCallback: removes them |

One card in the keys dialog: names, origin, history, the raw `jsonWebKey`, and buttons to select, download and mark for deletion.

**Data:** `chat-m-keys-dialog` puts `{ epoch, keyContainer, order }` as JSON into a child `<template>` (`KeysDialog.js:491`, template transport, see `dcn-core`: Templates and escaping); the constructor reads it (`:19`). Without a template the constructor takes them as arguments (`new Key(epoch, keyContainer, order)`). It sets its `epoch` attribute (`:26`), which the dialog uses as a selector (`chat-m-key[deleted][epoch]`, `KeysDialog.js:577`).

**Renders** (`renderHTML`, `:315`):

- `keyIcons`: key icon (`a-icon-states`: one key, or two for a `derived` pair) as `label` for `#checkbox`, `#download-icon`, `#trash-icon` (`a-icon-states`, `default` / `undo`).
- `title`: two `chat-a-key-name`: public (editable only if `private.origin.self`, `:341`) and private (always editable, `:342`).
- `body`: `wct-details` `#origin` (room, `chat-a-nick-name`, "self made" / "received", time), `#shared`, `#received`, `#encrypted`, `#decrypted` (hidden while empty), then the `jsonWebKey` in a `chat-a-glide-to-reveal`. All five share `open-event-name='key-details-open-<epoch>'`.

**Update** (`update(keyContainer, order, updateOrder, updateNameEls)`, `:469`): sets the CSS `order`, then on the next intersection (`doOnIntersection`, or at once if already `intersecting`): the names and epochs of both `chat-a-key-name` (unless `updateNameEls` is `false`) and the four history lists (`renderDetails`, `:486`: room, `chat-a-nick-name` except for `encrypted`, label, time). A list is only rewritten if its HTML changed.

**Performance** (`updateHeight`, `:539`): while not intersecting, `#grid` is hidden (`display: none`) and a `min-height` keeps the card's height, measured 350 ms after a change, on `resize` (200 ms debounce), and after a `wct-details` animation; a `close` clears it first. Comment `:538`: the dialog took ~1300 ms to open with many cards, ~350 ms after this.

**Buttons**

- Checkbox (`inputEventListener`, `:54`): sets / removes the `checked` attribute and dispatches `key-checked` `{ event, checked }`; `chat-m-keys-dialog` turns that into the room default key choice (see `references/chat-m-keys-dialog.md`).
- Trash (`:44`): toggles the icon state and the `deleted` attribute (line-through). Nothing is deleted yet: `chat-m-keys-dialog` deletes the marked cards on close. Hidden on the default key and on the active key in checkbox mode (CSS `:175`).
- Download (`:28`): one click saves two files (`text/plain`; Chromium adds `.txt`, Firefox no extension):
  - `decentral-ninja-key_<private name>_incl-private-data` (`:39`): the whole `keyContainer`, a backup of my own key with its history (origin, shared with / received from: public keys, uids, nicknames, rooms).
  - `decentral-ninja-key_<private name>` (`:41`): `private: null`, to give to others. Loaded elsewhere, `c-keys` fills a fresh `private` (`origin.self: false`, no history).

**Default key** (`updateDefault`, `:558`): `yjs-default-key` checks the box if its `epoch` is this card's, else unchecks it; on connect the `is-default` class (set by the dialog) decides.

**Trust in `private`** (by design): `c-keys` keeps the `private` part a received or uploaded container brings and only fills the gaps (`Keys.js:439`–`:445`), so the incl-private-data backup restores my own key with its history. An honest sender removes `private` before sharing (`Keys.js:850`); a crafted key file or key answer can still bring its own `origin.self`, origin and history. So `origin.self` (and "self made", the editable public name) only means "this file says so". Scripts that act on `origin.self` (e.g. the agent session's key guard, `dcn-workflow-agent-room`) inherit this.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): names and epoch escaped into the `chat-a-key-name` attributes (`:341`–`:342`); `uid` / `nickname` escaped in the origin (`:357`) and in the history lists (`:492`); rooms and `jsonWebKey` go through template transport (`:355`, `:410`, `:490`). `epoch` goes raw into `open-event-name='…'` (`:345` and the four other details); safe, `c-keys` only stores epochs without `'`.

Probe `probes/key-card-check.mjs` (Chromium, Firefox, 2026-12-14): crafted key file (`origin.self: true`, a `shared` entry whose `uid` holds `'` and an `onmouseover`). Stored as is (by design); "self made" with editable public name; the history `uid` attribute exact, no injected attribute; the download gave both files, and the public one loaded in a fresh client as a received key (`origin.self: false`, no history, public name kept); no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-default-key` | `globalEventTarget` | key container (`epoch`) | `updateDefault` |
| `ui` | `wct-details-animationend` | itself | | `updateHeight` |
| – | `close` | itself (from `wct-details`) | | `updateHeight(true)` |
| – | `click` | `#trash-icon`, `#download-icon` | | Mark / unmark for deletion; download |
| – | `input` | `#checkbox` | | `key-checked` |
| – | `resize` | `self` | | `updateHeight` (debounced) |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `ui` | `key-checked` | Checkbox changed | `{ event, checked }` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Pick a key | Keys dialog (checkbox mode) → check a card → `set` | `Key.js:54`, `KeysDialog.js:141` |
| Back up a key | Download icon; keep the `_incl-private-data` file | `Key.js:39` |
| Give a key file to someone | Download icon; pass on the file without suffix (`private: null`) | `Key.js:41` |
| Load a key file | Keys dialog `#upload-key` | `KeysDialog.js:100` |
| Delete a key | Trash icon, then close the keys dialog | `Key.js:44`, `KeysDialog.js:65` |
| Rename | Click a name, see `references/chat-m-key-name-dialog.md` | `Key.js:341` |

**Mismatches / TODOs in the code**

- None open.
