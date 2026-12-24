# chat-m-user

| Key | Value |
|---|---|
| Tag | `chat-m-user` (registered by `chat-m-users`, `molecules/Users.js:397`) |
| File | `src/es/chat/es/components/molecules/User.js` (submodule `chat`) |
| Class | `export default class User extends Intersection()` |
| Typedefs | `User`, `UsersContainer`, `ConnectedUsers` (yjs `controllers/Users.js:16`–`43`) (`// @ts-check`) |
| In the DOM | one card per user in the users dialog: `chat-m-users` → `ol` (connected / not connected) → `wct-load-template-tag[uid]` → `chat-m-user` → `li` → `div` → `h2` + `table` |
| Listens on | itself (`close`, `wct-details-animationend`), `self` (`resize`) |
| Dispatches from | – (its children do, see `chat-a-nick-name`) |
| Needs | `chat-m-users` (data and updates) |
| Lifecycle | constructor: reads the data (see Data). connectedCallback: `hidden`, renders CSS and HTML (first time), then shows and sets the height; the three listeners. disconnectedCallback: removes them |

A user's card: nickname, "Yourself" / "Other user", whether the user is up to date with the newest message, and a table of the user's fields from the Y.Map `users`. All fields except `isSelf` come from the peer's own entry in the Y.Map, keys included.

**Data** (constructor, `:15`): from `template[user]` (`{ user, order }`) and `template[all-users]` (`{ allUsers }`), JSON with `jsonParseMapUrlReviver` (Maps), as `chat-m-users` renders it (`Users.js:487`). Without the templates: the constructor arguments `(user, allUsers, order)`.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `uid` | `chat-m-users` | The user's `uid`; `selfUid` for the `chat-m-connected-users` in the table |
| `self` | `chat-m-users` | Own card: other colors, no up-to-date row |
| `class="active"` | `chat-m-users` | The selected user (pointer, active colors) |
| `is-up-to-date` | `chat-m-users`, `update()` | The user saw the newest message (`Users.js:484`): green, else red; switches the up-to-date / outdated icon |
| `hex-color` | `chat-m-users` | Border and shadow color, from `getHexColor(uid)` |
| `intersecting` | itself | In view (`Intersection`) |
| `has-height` | itself | Keeps the height as `min-height` and hides the `li` while not in view (`:441`, performance) |

**Renders** (`renderHTML`, `:299`): `h2` with the nickname (`span#nickname`, without the `[browser - platform]` suffix, `:463`; no nickname → `uid`) and the user icon. The table: the up-to-date row (not `self`), then one row per field. Left out: `connectedUsersCount`, `mutuallyConnectedUsersCount`, `sessionEpoch`, `isSelf`, and `epoch` when `awarenessEpoch` exists. `localEpoch`, `awarenessEpoch` and `nickname` go to the top, the rest follows in key order. Labels: "Your / User nickname:", "first time visited:" (`localEpoch`), "last time visited:" (`awarenessEpoch` / `epoch`), "connected users:" (`mutuallyConnectedUsers`), "last connected users / providers:" (`connectedUsers`), "unique id:" (`uid`), else `<key>:`.

Values (`renderTableValue`, `:466`), first match wins:

| Field | Shown as |
|---|---|
| `connectedUsers`, `mutuallyConnectedUsers` | `chat-m-connected-users` (`show-lone-providers` for `connectedUsers`), nicknames filled from `allUsers` (`enrichUserWithFullUserNickname`, `:517`) |
| `publicKey`, `publicKey384` | `chat-a-glide-to-reveal` + copy button (`wct-dialog-clipboard`) |
| `nickname` | `chat-a-nick-name` (`self` on the own card) |
| a string containing `epoch` (not `uid`) | Local date (`parseEpoch`, website `src/es/Helpers.js:50`; broken JSON → 1970) |
| an object | JSON text |
| `locationOrigin` | link, `target=_blank` |
| else | text (non-strings, e.g. numbers, show empty: `escapeHTML` returns `''`) |

**Updates** (`update(user, allUsers, isUpToDate, order)`, `:398`, called by `chat-m-users` on every `yjs-users`, `Users.js:504`): sets `is-up-to-date` and the CSS `order` right away. The rest waits for the next time the card is in view (`doOnIntersection`): nickname, `awarenessEpoch`, `connectedUsers`, `mutuallyConnectedUsers`. Other fields, and fields a user adds later, show only after a new render.

**Height** (`updateHeight`, `:442`): 350 ms after a render or details animation (`wct-details-animationend`), and 200 ms after a resize, it saves the height as `min-height` and sets `has-height`; `close` clears it at once.

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): every field comes from the peer, so every sink escapes: key names (`:346`, `:471`), the nickname and its `uid` fallback (`:463`), `uid` in the single-quoted attributes (`:474`, `:495`), object values (`:499`), `locationOrigin` (`:501`), the rest (`:502`); the JSON templates are escaped (`:475`, `:487`, `:491`). `locationOrigin` becomes a link only for `http(s)://` (`:500`); anything else shows as escaped text (`:502`).

Probe `probes/user-check.mjs` (Chromium, Firefox, 2026-12-15; cards built like `Users.js:487` next to `chat-a-input`, plus `Users.renderUserTableList` with a broken epoch): crafted `locationOrigin`, `javascript:` origin, object value, key name, `uid` with `'`, markup `uid` without nickname: no element or attribute injected, no marker ran; non-`http(s)` origins get no link, an `https` origin does (case `locationOriginHttps`, 2026-12-17); a non-JSON epoch: card renders, list renders both cards, the broken one outdated; no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `close` | itself | | Clears the saved height |
| `ui` | `wct-details-animationend` | itself | | Saves the height |
| – | `resize` | `self` | | Saves the height (200 ms debounce) |

**Dispatches on its own:** none.

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| See a user's details | Users dialog → the user's card | `User.js:299` |
| Copy a user's public key | Card → copy icon next to `publicKey384` | `User.js:489` |
| Open a user's dialog / edit the own nickname | Click the nickname in the table (see `chat-a-nick-name`) | `User.js:495` |

**Mismatches / TODOs in the code**

- None open.
