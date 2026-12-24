# chat-m-key-name-dialog

| Key | Value |
|---|---|
| Tag | `chat-m-key-name-dialog` (registered by `chat-a-key-name`, `atoms/keyName/KeyName.js:212`) |
| File | `src/es/chat/es/components/molecules/dialogs/KeyNameDialog.js` (submodule `chat`) |
| Class | `export default class KeyNameDialog extends SetStringDialog` (`dialogs/prototypes/SetStringDialog.js`, which extends the base `Dialog`, see `dcn-chat` → `references/chat-m-message-dialog.md`: Base `Dialog`) |
| Typedefs | none (`// @ts-check`) |
| In the DOM | one per editable `chat-a-key-name`, made on the first click, in its shadow root: `chat-m-key` → `chat-a-key-name[is-editable]` → `chat-m-key-name-dialog` → `dialog` → `wct-grid` → `section` → `wct-input#input` + `wct-button` "set" |
| Listens on | itself (`submit-input`, `submit-search`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-keys` (`yjs-set-key-private-name`, `yjs-set-key-public-name`) |
| Lifecycle | connectedCallback: `SetStringDialog` renders its HTML (first time), base `Dialog` connectedCallback, then the two submit listeners. disconnectedCallback: removes them, `close()` |

Renames a key. `chat-a-key-name` opens it for the private name (always editable) or the public name (editable only on keys I made, `private.origin.self`, `Key.js:336`). Both names are set when the key is created. Keys live only in `localStorage` (`c-keys`); no CRDT type syncs key properties. The public name leaves the browser only with a key share, inside the shared `keyContainer` JSON. So a rename changes only my copy: who got the key earlier keeps the old name.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace="dialog-top-slide-in-"` | `chat-a-key-name`, `KeyName.js:31` | Base `Dialog` CSS |
| `open="show-modal"` | `chat-a-key-name`, `KeyName.js:31` | Base `Dialog` opens on connect |
| `name` | `chat-a-key-name`, `KeyName.js:31` | Current name: input value and placeholder. Observed: a later change (after the first render) sets both directly (`:52`) |
| `epoch` | `chat-a-key-name`, `KeyName.js:31` | Key epoch, sent with the rename |
| `private` / `public` | `chat-a-key-name`, `KeyName.js:31` | Which name: heading, help text and event name |

**Renders** (`renderCustomHTML`, `:64`): `SetStringDialog.renderCustomHTML(name, name, …)`: `dialog` → `h4` "Set the private / public key name:", a help line (private: "saved locally and not shared with anyone but helps you as a mental note"; public: "visible to the user with whom the key is shared"), `wct-menu-icon#close`, then `wct-grid` → `wct-input#input` (`maxlength="500"`, `submit-search`, `autofocus`) and `wct-button` "set" (`request-event-name="submit-input"`).

**Open:** a click on an editable `chat-a-key-name` (`KeyName.js:25`) creates the dialog the first time, later it calls `show('show-modal')` if it isn't open. Clicks inside the dialog are ignored there (`:26`).

**Set** (`setInputEventListener`, `:19`): Enter in the input (`submit-search`) or the "set" button (`submit-input`). It stops the event, closes the dialog (base `close()`, `:21`), and reads the input (`inputField` of the event source, or of the button's previous sibling for the button). An empty input only closes. Else it sends `yjs-set-key-private-name` or `yjs-set-key-public-name` `{ epoch, propertyValue, adjustRandomNames: true }` without `resolve`, so `c-keys` answers with the event `yjs-key-property-modified`. `chat-a-key-name` takes the new name from it (`KeyName.js:48`) and sets its `name`, which also updates the open dialog's input. With `adjustRandomNames` a public rename also replaces a private name that is still random (`no-key-name-…`), see `references/c-keys.md`. The value is not trimmed: spaces alone count as a name (the caller's responsibility, by design).

Probe `probes/key-name-dialog-check.mjs` (Chromium, Firefox, 2026-12-14): new key, public name clicked, `probe & <b>"x'</b>` set. The input was prefilled with the old name; `c-keys` stored the name exactly, the random private name followed; the dialog closed; no `<b>` rendered; reopened, the input showed the new name exactly; no page errors. `escape-fixes-check.mjs`: a name with `"` round-trips exactly through `chat-a-key-name` (`name`, `title`, shown text) into this dialog's input.

**Close:** "set", Enter, close icon, backdrop and Escape all go through the base `close()`: `open` removed, `closed` class (fade to `opacity: 0`, `top-slide-in-.css:22`), `tabindex="-1"` on the host (`updateTabindex`, `Dialog.js:97`), button blur, and a `no-scroll` release (without effect: DCN has no `General` page listening for `no-scroll`). Probe: after "set" and after the close icon the state is the same.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): `chat-a-key-name` escapes the name into this dialog's `name` attribute (`KeyName.js:34`); this dialog passes it on raw (`:66`) and `SetStringDialog` escapes it fully into `placeholder` and `value` (`SetStringDialog.js:99`; it does not escape the four HTML slots `prependDialog` … `appendGridSection`, so callers escape what they put there). Later changes go in as DOM properties (`:55`). Peer data reaches this dialog through the private name: a received key's private name is the sender's public name (`Keys.js:440`). Probe: special characters stay text. `epoch` goes raw into `epoch='…'` (`KeyName.js:35`); safe, because `c-keys` only stores epochs without `'` (`references/c-keys.md`: Adding a key).

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `submit-search` | itself (from `wct-input`, Enter) | | See Set |
| `ui` | `submit-input` | itself (from `wct-button` "set") | | See Set |
| – | `click`, `keyup`, `close-dialog` | base `Dialog`: itself and its show / close nodes (`click`, `close-dialog`), `document` (`keyup`) | | See Base `Dialog` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-set-key-private-name` | Set, `private` | `{ epoch, propertyValue, adjustRandomNames: true }` |
| `user` | `yjs-set-key-public-name` | Set, `public` | `{ epoch, propertyValue, adjustRandomNames: true }` |
| – | `no-scroll`, `backdrop-clicked` | base `Dialog` | see Base `Dialog` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Rename a key (private) | Keys dialog → click the private name on a card → type → "set" or Enter | `KeyName.js:25`, `KeyNameDialog.js:19` |
| Rename my key (public, shared with the key) | Same with the public name (own keys only) | `Key.js:336`, `KeyNameDialog.js:19` |
| Rename from a script | `yjs-set-key-private-name` / `yjs-set-key-public-name` `{ epoch, propertyValue, adjustRandomNames: true, dispatch: true, resolve }` (`dispatch: true`: c-keys resolves and still sends `yjs-key-property-modified` to the views, `Keys.js:279`; public name only on own keys, like the UI; bots: `<nickname>-<context>`, see `dcn-core`: Scripts and AIs in the chat). User skill: `dcn-user-rename-key` | `KeyNameDialog.js:24` |

**Mismatches / TODOs in the code**

- None open.
