# chat-m-message-dialog

| Key | Value |
|---|---|
| Tag | `chat-m-message-dialog` (registered by `chat-m-message`) |
| File | `src/es/chat/es/components/molecules/dialogs/MessageDialog.js` (submodule `chat`) |
| Class | `export default class MessageDialog extends Dialog` (`web-components-toolbox/src/es/components/molecules/dialog/Dialog.js`, see Base `Dialog`) |
| Typedefs | none (the message is a `TextObj`, see `references/c-chat.md`) |
| In the DOM | `chat-m-message` (shadow root) → `chat-m-message-dialog` → `dialog`. Created on the first click on `#show-modal`, then kept and only shown again |
| Listens on | its own elements (`click`), itself (`message-rendered`, `click`, `close-dialog`), `document` (`keyup`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-chat` (`chat-delete`), `chat-a-input` (`reply-to-message`) |
| Lifecycle | connectedCallback: renders its HTML (first time), base `Dialog` connectedCallback (opens with `open`), listeners. disconnectedCallback: removes the listeners, `close()` |

The dialog of one message: shows the message (with its reply-to chain) and the controls reply, delete / undo, copy and share.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace="dialog-top-slide-in-"` | `chat-m-message`, `Message.js:68` | Base `Dialog` CSS |
| `open="show-modal"` | `chat-m-message`, `Message.js:68` | Opens as modal on connect (base `Dialog`, then removed) |
| `timestamp` | `chat-m-message`, `Message.js:68` | `t_<ms>`; the share link gets the hash `#t_<ms>` (anchor to this message, see `m-chat` Scroll position) |
| `self` | `chat-m-message`, `Message.js:68` | My message: delete is shown and works |
| `type` | `chat-m-message`, `Message.js:68` | `TextObj.type`, else `encrypted` or `default`. `key-request`: delete is shown and works for everyone, because key requests can be unwanted spam (maintainer); code comment: only key holders see key requests (`MessageDialog.js:76`) |
| `deleted` | `chat-m-message`, `Message.js:68` | Set by itself: marked for deletion, see Delete |

The `template` child holds the `TextObj` as JSON, with the decrypted text in `text`. Only `text` is used (copy); then the `template` is removed.

**Renders** (`renderCustomHTML`, `MessageDialog.js:154`): `dialog` → `wct-menu-icon#close`, `h4` "Message:", then `div#controls`: `div#reply` (`wct-icon-mdx[reply]`), `div#delete` (`wct-icon-mdx[delete]` / `wct-icon-mdx[undo]`, shown with `self` or `type=key-request`), `wct-dialog-clipboard#clipboard` (copies `text`), `chat-m-share-dialog` (`room-name`, `no-share-in-chat`, `is-active-room`, `take-snapshot-on-show`, `hash="#t_<ms>"`). `chat-m-message` inserts a copy of the message after the `h4` (`no-dialog`, `show-reply-to`, `next-show-reply-to="true"`, `reply-to-max-height="30dvh"`, `update-on-intersection`; `Message.js:82`).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): `chat-m-message` passes the `TextObj` as `escapeHTML(JSON.stringify(…))` (`Message.js:79`) and its `type` escaped (`Message.js:74`). The dialog puts `text` for the copy button into `wct-dialog-clipboard`'s `template` with `escapeHTML` again (`MessageDialog.js:174`), so a `</template>` in a message cannot end it early.

**Delete:** a click on `#delete` toggles `deleted` on the dialog and on the message copy (line-through); `undo` toggles back. Nothing is sent yet. `close()` with `deleted` dispatches `chat-delete` with the copy's `TextObj` and removes `#controls`. So the message is deleted when the dialog closes: close icon, backdrop click, Escape, or the element leaves the DOM. Reply removes `deleted` first, so replying never deletes. `c-chat` deletes only if `forceDelete`, my own `uid`, or `type: 'key-request'` (`controllers/Chat.js:238`). Key requests may be deleted by everyone (spam). `forceDelete` is a developer skill (`m-chat` key cleanup), never for user skills.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | `#reply` | | Removes `deleted` (dialog and message copy), `reply-to-message`, then `close()` |
| – | `click` | `#delete` (only with `self` or `type=key-request`) | | Toggles `deleted`, see Delete |
| `ui` | `message-rendered` | itself (from the message copy) | `{ message }` | After 200 ms scrolls the `dialog` to the bottom |
| – | `click`, `keyup`, `close-dialog` | base `Dialog`: itself and its show / close nodes (`click`, `close-dialog`), `document` (`keyup`) | | See Base `Dialog` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `chat-delete` | `close()` with `deleted` | the `TextObj` of the message copy |
| `ui` | `reply-to-message` | Click on `#reply` | `{ textObj, messageClone }` |
| – | `no-scroll`, `backdrop-clicked` | base `Dialog` | see Base `Dialog` |

**Base `Dialog`** (`web-components-toolbox/src/es/components/molecules/dialog/Dialog.js`, used by all `chat-m-*-dialog`s):

- `show(command)` (`show-modal` by default, or `command-show`) and `close()`, both wait for `dialogPromise`. `show` closes an open `dialog` first. `showModal` dispatches `no-scroll` `{ hasNoScroll: true, unlockNode }`, `close` dispatches `no-scroll` without `detail`; with `closed-event-name`: that event (default `dialog-closed-event`).
- Show nodes: every element in its root with an `id` starting with `show` or `id=open`; close nodes: `id` starting with `close`. Click on a show node: `show` (`id=show`) or `showModal`. Click on a close node, Escape (`keyup` on `document`), click on the backdrop (unless `no-backdrop-close`; also dispatches `backdrop-clicked`) or the event `close-dialog` on itself: `close()`.
- `show-event-name` / `close-event-name`: listens to these on `document.body` (e.g. `jitsi-dialog-show-event`, `components/pages/Chat.js:62`).
- `chat-m-message-dialog` overrides `showNodes` with `[]` (`MessageDialog.js:214`): the `#show-modal` icons in its root belong to `wct-dialog-clipboard` and `chat-m-share-dialog`; it is opened only by `chat-m-message` (`open`, `show()`).
- `renderHTML` moves its root children into the `dialog` (except show nodes, `slot`s, `style`; `#close` goes first).

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Open the dialog | Click `#show-modal` on a `chat-m-message`, see `references/chat-m-message.md` | `Message.js:57` |
| Delete my message | UI: `#delete`, then close the dialog. Event: dispatch `chat-delete` with the message's `TextObj` (`await el.textObj`) on the `chat-m-message`. Only own messages (`uid`) or `key-request`s; never `forceDelete` | `MessageDialog.js:25`, `:38` |
| Undo before closing | Click `undo` (same toggle) | `MessageDialog.js:38` |
| Reply to a message | UI: `#reply`. Event: dispatch `reply-to-message` `{ textObj, messageClone }`; `chat-a-input` shows it above the input, the next `chat-add` sends it as `replyTo`, see `references/chat-a-input.md` | `MessageDialog.js:47` |
| Copy the text | `#clipboard` → `#show-modal` (`navigator.clipboard.writeText`, decrypted text) | `MessageDialog.js:172` |
| Share a link to the message | `chat-m-share-dialog` → `#show-modal`; the room link gets `#t_<ms>`, see `references/chat-m-share-dialog.md` | `MessageDialog.js:176` |
| Close | `#close`, Escape or backdrop | base `Dialog` |

**Mismatches / TODOs in the code**

- None known.
