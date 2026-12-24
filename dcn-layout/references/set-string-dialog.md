# SetStringDialog (prototype)

| Key | Value |
|---|---|
| Tag | none (base class); subclasses: `chat-m-room-name-aka-dialog` (`dcn-rooms`), `chat-m-key-name-dialog` (`dcn-crypto-keys`), `chat-m-nick-name-dialog` (`dcn-users`) |
| File | `src/es/chat/es/components/molecules/dialogs/prototypes/SetStringDialog.js` (submodule `chat`) |
| Class | `export default class SetStringDialog extends Dialog` (toolbox `molecules/dialog/Dialog.js`) |
| Typedefs | none (`// @ts-check`) |
| In the DOM | `dialog` → prepend slot, `wct-menu-icon#close`, append slot; then (async) `wct-grid` → `section` → prepend slot, `wct-input#input`, `wct-button` "set", append slot |
| Listens on | toolbox `Dialog` (show / close events, `submit-input` from the button) |
| Dispatches from | the subclasses |
| Needs | `wct-grid`, `wct-button`, `wct-input`, `wct-menu-icon` (registers them, `:71`) |
| Lifecycle | connectedCallback: `renderCustomHTML()` once (no `dialog` yet), then `Dialog.connectedCallback` |

Base for the "set one string" dialogs: a title area, one text input (max 500 chars) and a "set" button. Subclasses pass the texts and handle the submit.

**API**

`renderCustomHTML(placeholder, value, prependDialog = '', appendDialog = '', prependGridSection = '', appendGridSection = '')` (`:61`): must be called in sync (the JSDoc says so). Renders the `dialog`, then after `dialogPromise` and the module fetch appends the grid with the input.

| Getter | Returns |
|---|---|
| `grid` | `wct-grid` (`:109`) |
| `input` | `wct-input` inside the grid's shadow root (`:113`) |

**CSS** (`renderCSS`, `:31`): input and button side by side, full height, italic `p`.

**Escaping (XSS):** `placeholder` and `value` are escaped (`:99`; `escapeHTML` returns `''` for a non-string, so `null` is safe). The four slot parameters are raw HTML (JSDoc `:57`). The subclasses pass only constant markup into them (`KeyNameDialog.js:67`, `NickNameDialog.js:87`, `RoomNameAkaDialog.js:59`, see `dcn-rooms`: chat-m-room-name-aka-dialog).

**Listens to:** none of its own (the toolbox `Dialog` and the subclasses add theirs).

**Dispatches on its own:** none (the subclasses dispatch on submit).

**User skills:** none of its own (the subclasses: rename a room alias, name a key, change the nickname).

**Mismatches / TODOs in the code**

- None open.
