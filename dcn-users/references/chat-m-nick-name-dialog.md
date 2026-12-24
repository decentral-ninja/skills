# chat-m-nick-name-dialog

| Key | Value |
|---|---|
| Tag | `chat-m-nick-name-dialog` (registered by `chat-m-users`, `molecules/Users.js:392`) |
| File | `src/es/chat/es/components/molecules/dialogs/NickNameDialog.js` (submodule `chat`) |
| Class | `export default class NickNameDialog extends SetStringDialog` (`dialogs/prototypes/SetStringDialog.js`, which extends the base `Dialog`, see `dcn-chat` → `references/chat-m-message-dialog.md`: Base `Dialog`) |
| Typedefs | `SetNicknameDetail` (yjs `controllers/Users.js:67`) for `yjs-set-nickname` (`// @ts-check`) |
| In the DOM | one, in the shadow root of `chat-m-users`: `chat-m-users` → `chat-m-nick-name-dialog` → `dialog` → `h4`, `wct-menu-icon#close`, `wct-grid` → `section` → `wct-input#input` + `wct-button` "set" + `#set-default-nickname-wrapper` (checkbox) |
| Listens on | itself (`submit-input`, `submit-search`), `self.Environment.activeRoute` or `document.body` (`yjs-nickname`), `document.body` (`open-nickname`, base `Dialog` via `show-event-name`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-users` (`yjs-get-nickname`, `yjs-set-nickname`, `yjs-nickname`) |
| Lifecycle | connectedCallback: `SetStringDialog` renders its HTML (first time), base `Dialog` connectedCallback, the two submit listeners, once `yjs-get-nickname`, then the `yjs-nickname` listener. disconnectedCallback: removes them, `close()` |

Sets the own nickname, and optionally saves it as the default nickname that new rooms propose. `chat-m-users` renders it once, after its own `yjs-get-nickname` (`Users.js:345`).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `open` | `chat-m-users`, `Users.js:352` | Only when `c-users` just generated a random nickname (`isNewlyGenerated`): base `Dialog` opens it on connect (`show-modal`) |
| `nickname-is-random` | `chat-m-users`, `Users.js:352` | The nickname is still the room's random one (`isRandom`): the input proposes the default nickname first, the checkbox starts checked |
| `namespace="dialog-top-slide-in-"` | `chat-m-users`, `Users.js:352` | Base `Dialog` CSS |
| `show-event-name="open-nickname"` | `chat-m-users`, `Users.js:352` | Base `Dialog` opens on `open-nickname` at `document.body` (from `chat-a-nick-name[self]`) |
| `nickname` | `chat-m-users`, `Users.js:352` | Own nickname at render (escaped). Not observed: later changes come with `yjs-nickname` |

**Renders** (`renderCustomHTML`, `:84`): `SetStringDialog.renderCustomHTML(nickname, nickname, …)`: `h4` "Change your nickname:", then the input with the nickname as value and placeholder, "set", and the checkbox "Set as default proposed nickname?" (`:99`). The nickname (`:86`):

- with `nickname-is-random`: `localStorage` `<roomNamePrefix>default-nickname`, else the `nickname` attribute, else `''`.
- without: the `nickname` attribute, else the default nickname, else `''`.

`roomNamePrefix` is `self.Environment.roomNamePrefix` or `chat-` (`:18`), so the default nickname is one for all rooms.

**Nickname updates** (`updateNickName`, `:104`): sets the input's `placeholder` and `value` as DOM properties. While the input has focus, the value waits for `blur`. Called on every `yjs-nickname` (`:20`) and once with the `yjs-get-nickname` answer when that nickname is not random (`:44`); a random one keeps the proposed default in the input.

**Set** (`setInputEventListener`, `:25`): Enter in the input (`submit-search`) or "set" (`submit-input`). It stops the event, closes the dialog, and reads the input (`inputField` of the event source, or of the button's previous sibling). It sends `yjs-set-nickname` `{ nickname }` without `resolve`, so `c-users` writes it into the Y.Map `users` and answers with `yjs-nickname` (`c-users`, yjs `Users.js:317`). An empty nickname: `c-users` ignores it (yjs `Users.js:318`). With the checkbox checked it also saves the value as default nickname (`:38`), an empty value too. The value is not trimmed (like `chat-m-key-name-dialog`).

**Close:** like `chat-m-key-name-dialog` (base `close()`); also on disconnect (`:77`).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): only the own nickname and the own `localStorage` reach this dialog. `chat-m-users` escapes the `nickname` attribute (`Users.js:352`); this dialog passes it on raw, `SetStringDialog` escapes `placeholder` and `value` (`SetStringDialog.js:99`). The default nickname from `localStorage` takes the same way. Updates go in as DOM properties (`:107`, `:111`). The HTML slots hold only static markup.

Probe `probes/nick-name-dialog-check.mjs` (Chromium, Firefox, 2026-12-15): new room → dialog open, the same random nickname as `c-users` proposed, checkbox checked; reload → same nickname, still `isRandom`; `nick & <b>"x'</b>` set → `c-users` and the default nickname exact, `isRandom: false`, dialog closed, no `<b>`; reopened with `open-nickname` → value and placeholder exact; empty set → nickname kept, default nickname now `''`, input stays empty; second new room (same `localStorage`) → opens and proposes the default nickname; no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-nickname` | `globalEventTarget` | `{ nickname }` | Nickname updates |
| `ui` | `open-nickname` | `document.body` (base `Dialog`) | `{ command: 'show-modal' }` | Opens |
| `ui` | `submit-search` | itself (from `wct-input`, Enter) | | See Set |
| `ui` | `submit-input` | itself (from `wct-button` "set") | | See Set |
| – | `click`, `keyup`, `close-dialog` | base `Dialog`: itself and its show / close nodes (`click`, `close-dialog`), `document` (`keyup`) | | See Base `Dialog` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-nickname` | First connect | `{ resolve }` → `{ nickname, isRandom, isNewlyGenerated }` |
| `user` | `yjs-set-nickname` | Set | `{ nickname }` (`SetNicknameDetail`) |
| – | `no-scroll`, `backdrop-clicked` | base `Dialog` | see Base `Dialog` |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Change the own nickname | Click the own name (pencil) → type → "set" or Enter | `NickName.js:39`, `NickNameDialog.js:25` |
| Save it as default for new rooms | Same, with "Set as default proposed nickname?" checked | `NickNameDialog.js:38` |
| Set it from a script | `yjs-set-nickname` `{ nickname }` **without** `resolve`, then wait for `yjs-nickname`: with a `resolve` c-users only resolves and skips `yjs-nickname` (`Users.js:326`), which c-chat needs for the next messages' nickname (`Chat.js:320`). User skill: `dcn-user-set-nickname` | yjs `Users.js:317` |

**Mismatches / TODOs in the code**

- None open.
