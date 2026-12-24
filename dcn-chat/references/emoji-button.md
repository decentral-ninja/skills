# emoji-button

| Key | Value |
|---|---|
| Tag | `emoji-button` (no `chat-` prefix) |
| File | `src/es/chat/es/components/atoms/emojis/EmojiButton.js` (submodule `chat`) |
| Class | `export default class EmojiButton extends Shadow()` |
| Typedefs | none |
| In the DOM | `chat-a-input` → `#inline-buttons` → `emoji-button` |
| Listens on | its own `button` |
| Dispatches from | nothing |
| Needs | nothing |
| Lifecycle | connectedCallback: renders, click listener. disconnectedCallback: removes it |

The 😃 button next to the message input. Shows and hides its `emoji-picker`.

**Attributes:** none.

**Renders:** `button#emojiPickerToggler` (😃), `emoji-picker`.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | `button#emojiPickerToggler` | – | Toggles the class `visible` on `emoji-picker` |

**Dispatches on its own:** nothing. The emoji itself comes from `emoji-picker` (`emoji-clicked`).

**User skills**

| Action | How | Code |
|---|---|---|
| Open / close the emoji picker | click `button#emojiPickerToggler` | `EmojiButton.js:17`, `:27` |

**Mismatches / TODOs in the code**

- None open.
