# chat-a-key-name

| Key | Value |
|---|---|
| Tag | `chat-a-key-name` (registered by `chat-m-key`, `Key.js:436`, `chat-a-key-status` and `chat-m-message`, `Message.js:557`) |
| File | `src/es/chat/es/components/atoms/keyName/KeyName.js` (submodule `chat`) |
| Class | `export default class KeyName extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | `chat-m-key` (public and private name, `Key.js:341`–`:342`), `chat-a-key-status` (private name, `no-avatar`, `KeyStatus.js:39`), `chat-m-message` in a `key-answer` (public name, `Message.js:672`) |
| Listens on | itself (`click`, only with `is-editable`), `self.Environment.activeRoute` or `document.body` (`yjs-key-property-modified`) |
| Dispatches from | – (its `chat-m-key-name-dialog` does) |
| Needs | `c-keys` (answers via `yjs-key-property-modified`) |
| Lifecycle | connectedCallback: renders CSS and HTML (first time), `click` listener if `is-editable`, `yjs-key-property-modified` listener. disconnectedCallback: removes them |

Shows a key name with a colored dot (color from the epoch, `getHexColor`). Editable names are a link that opens the rename dialog.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `name` | `chat-m-key` (`Key.js:341`, `:342`), `chat-m-message` (`Message.js:677`), `chat-a-key-status` (`KeyStatus.js:39`); itself on `yjs-key-property-modified` (`:50`) | The name; empty shows `None`. Observed: a change updates the text and `title`, and the open dialog's `name` (`:66`) |
| `epoch` | the same producers; `chat-m-key` updates it (`Key.js:482`, `:484`) | Key epoch: dot color, and which `yjs-key-property-modified` belongs to it. Observed: recolors, passes it to the dialog |
| `private` / `public` | the same producers | Which name it shows (`private.name` / `public.name` in `yjs-key-property-modified`) and edits |
| `is-editable` | `chat-m-key` (`Key.js:342`; `:341` only for own keys) | Renders an `a href="#"` with a pencil icon instead of a `span`; click opens `chat-m-key-name-dialog` |
| `no-avatar` | `chat-a-key-status` (`KeyStatus.js:39`) | Hides the dot |
| `h-tag-name` | – | Heading tag for the name, default `h4` |

**Renders** (`renderHTML`, `:186`, once per name): `a` (editable) or `span` → `span.avatar`, `<h4>` with the escaped name, pencil `wct-icon-mdx` if editable. Sets `name` and `title` to the raw name (`None` if empty).

**Click** (`:25`, only `is-editable`): ignores clicks from inside its dialog; else `preventDefault`, `stopPropagation`, and creates `chat-m-key-name-dialog` (`open="show-modal"`, `name`, `epoch`, `private` / `public`) the first time, or `show('show-modal')` if it is closed. See `references/chat-m-key-name-dialog.md`.

**Live update** (`:48`): on `yjs-key-property-modified` whose `modified.propNames` is its `private.name` / `public.name` and whose key epoch is its own, it sets `name` from the new key container. So every `chat-a-key-name` for that key follows a rename, wherever it is.

**Keyboard:** the editable link is focusable and shows a focus outline (probe: `solid 2px`; the global style overrides `*:focus { outline: none }`, `:111`). Enter opens the dialog. The modal then focuses its close icon (in Firefox, before the input is rendered); `wct-menu-icon` reacts to Enter on keydown (`MenuIcon.js:69`), so the keyup of the opening Enter doesn't close it again.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the name is escaped into the `h4` (`:196`) and into the dialog's `name` (`:34`); `name` / `title` attributes and later updates (`textContent`, `:71`) take the raw text. `epoch` goes raw into the dialog's `epoch='…'` (`:35`), after `getAttribute` decoded it. Reachable only on editable names (`chat-m-key`), whose epochs come from `c-keys` (stored epochs contain no `'`); the `key-answer` name with a peer's `keyEpoch` is never editable (probe).

Probe `probes/key-name-check.mjs` (Chromium, Firefox, 2026-12-14): focus outline shown; rename to `renamed <i>live</i>` through `yjs-set-key-private-name` updated text and `title` exactly, no `<i>` rendered; `key-answer` name not editable; Enter opens the dialog and it stays open (also with keydown and keyup split), Enter on the focused close icon closes it; no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-key-property-modified` | `globalEventTarget` | `{ modified: { propNames, keyContainer } }` | Follows a rename of its key |
| – | `click` | itself (`is-editable`) | | Opens the rename dialog |

**Dispatches on its own:** none.

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Rename a key | Click (or focus + Enter) an editable name, see `references/chat-m-key-name-dialog.md` | `KeyName.js:25` |

**Mismatches / TODOs in the code**

- None open.
