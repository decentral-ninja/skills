# emoji-picker

| Key | Value |
|---|---|
| Tag | `emoji-picker` (no `chat-` prefix) |
| File | `src/es/chat/es/components/atoms/emojis/EmojiPicker.js` (submodule `chat`) |
| Class | `export default class EmojiPicker extends Shadow()` |
| Typedefs | none |
| In the DOM | `emoji-button` (shadow DOM) → `emoji-picker` |
| Listens on | `#emojiNav`, `#emojiList`, `self` (`click`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `chat-a-input` listens to `emoji-clicked` |
| Lifecycle | connectedCallback: renders, listeners, shows the first category. disconnectedCallback: removes the listeners |

The emoji panel: a row of categories and the emojis of the chosen one. A click on an emoji sends it to the input field.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `transition-duration` | – | Read, default 400, not used |

Hidden by default; the class `visible` (set by `emoji-button`) shows it.

**Renders:** `#emojiNav` (one `button` per category, `id` = category id), `#emojiList` (one `button emoji="<emoji>"` per emoji).

**Categories** (`this.emojiCategories`, each with `ranges` of code points and/or a `list`): `favoritesGlobal` ⭐, `emojis` 😀, `animals` 🐰, `food-drinks` 🍔, `activities` ⚽, `travel` 🚗, `objects` 🛋️, `symbols` ❤. `flags` is commented out.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| – | `click` | `#emojiNav` | – | Renders the clicked category into `#emojiList` (ranges first, then the list) |
| – | `click` | `#emojiList` | – | Dispatches `emoji-clicked` with the button's `emoji` attribute |
| – | `click` | `self` | – | While `visible`: a click outside the picker (and not on `#emojiPickerToggler`) removes `visible` |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `ui` | `emoji-clicked` | Click on an emoji | `{ clickedEmoji }` |

`emoji-clicked` is `composed`, so it leaves the shadow DOMs of `emoji-picker` and `emoji-button` and reaches `chat-a-input`, which listens on itself and inserts the emoji at the cursor (see `chat-a-input.md`).

**User skills**

| Action | How | Code |
|---|---|---|
| Pick a category | click a `#emojiNav` button | `EmojiPicker.js:45` |
| Insert an emoji | click a `#emojiList` button → `emoji-clicked`; or dispatch `emoji-clicked` `{ clickedEmoji }` on `chat-a-input` | `EmojiPicker.js:79`, `Input.js:79` |

Note: `emojiCategories` was replaced on 2026-12-11 (CLDR groups, new category `people`, lists only). Recheck the category list above against the committed code.

**Mismatches / TODOs in the code**

- None open.
