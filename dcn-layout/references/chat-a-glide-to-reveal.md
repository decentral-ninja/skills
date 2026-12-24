# chat-a-glide-to-reveal

| Key | Value |
|---|---|
| Tag | `chat-a-glide-to-reveal` (registered by `chat-m-key`, `Key.js:445`, and `chat-m-user`, `User.js:384`) |
| File | `src/es/chat/es/components/atoms/glideToReveal/GlideToReveal.js` (submodule `chat`) |
| Class | `export default class GlideToReveal extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | key card (`Key.js:409`, the own JSON web key), user card (`User.js:480`, a peer's `publicKey` / `publicKey384`): `chat-a-glide-to-reveal` → shadow `section` → `ul.code` → one `li.digit` → `span` per character |
| Listens on | itself (`click`, `mouseout`), `ul` (`mousedown`, `mouseup`, `mousemove` while dragging) |
| Dispatches from | – |
| Needs | a `template` child with the text |
| Lifecycle | connectedCallback: hidden until CSS and HTML are rendered; the listeners. disconnectedCallback: removes them |

Shows a long string (a key) as a strip of digits; the hovered or clicked digit grows sharp, its neighbors blur out. Drag to scroll.

**Data:** `template.content.textContent` (`:160`), the decoded text of the producer's `template`.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `mousemove` | itself | Dragging: `grabbing` cursor (`:82`) |

CSS variable `--ul-max-height` (default `5em`; `User.js` sets `2.5em`).

**Renders** (`renderHTML`, `:159`): removes the `template`, then one `li.digit[tabindex=0]` → `span` per character (`key.split('')`).

**Click / drag** (`:15`–`:30`): a click marks the clicked `li` with `hover` (stays sharp); `mousedown` → `mousemove` scrolls `ul` by `movementY` until `mouseup` / `mouseout`.

**Escaping (XSS):** the producers escape the JSON (`Key.js:410`, `User.js:487`: `escapeHTML(JSON.stringify(...))`). `textContent` decodes it, and each character goes back raw into `<span>${curr}</span>` (`:168`). One character can't open a tag: `<` followed by `</span>` is parsed as text, and so is a lone `&`. So the peer `publicKey` can't inject markup here. Probe `probes/glide-check.mjs` (Chromium, Firefox, 2026-12-15; built like `User.js:487`, a key with `<img onerror>`, `&amp;`, `<b>`, quotes): the digits read back the exact JSON, nothing injected, no image request, no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | itself | | Marks the clicked digit (`preventDefault`, `stopPropagation`) |
| – | `mousedown` / `mouseup` / `mousemove` | `ul` | | Drag scroll |
| – | `mouseout` | itself | | Ends dragging |

**Dispatches:** none.

**User skills**

| Action | How | Code |
|---|---|---|
| Read a key digit by digit | Hover / click the digits, drag to scroll | `GlideToReveal.js:15` |

**Mismatches / TODOs in the code**

- None open.
